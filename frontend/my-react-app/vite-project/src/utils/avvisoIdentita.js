// src/utils/avvisoIdentita.js  [palacan-vel2]
//
// Avviso "identita' cambiata" come Signal e Matrix. Con la firma incrociata (L4c) ci si fida della PERSONA, cioe'
// della sua chiave principale, e dei dispositivi che quella chiave ha firmato. Un dispositivo nuovo FIRMATO dalla
// chiave principale gia' nota del contatto (telefono nuovo, ripristino dal backup) non e' un cambio d'identita':
// l'avviso si chiude da solo e non si mostra nulla. L'avviso resta solo se:
//   - e' cambiata la chiave principale (tipo 'principale': quello si' e' un cambio d'identita'), oppure
//   - il contatto non ha (ancora) una chiave principale nota (app vecchia: regole di prima), oppure
//   - il dispositivo nuovo non risulta firmato (si riprova: il dispositivo si firma da solo poco dopo l'accesso).
// La firma si controlla davvero (filtraDispositiviFirmati: autofirma della chiave principale e firma del
// dispositivo), mai fidandosi del server. Nessun dato nuovo salvato: solo l'avviso tolto, come "Ho capito".
// fiduciaContatti si carica solo quando serve (porta con se' le chiavi principali e il collegamento al server).
import {
  getPeerIdentityChangeWarning,
  acknowledgePeerIdentityChange,
  haVerificatoContatto,
  segnalaCambioIdentita,
  aggiungiChiaviNoteDelContatto,
} from '../olmService';

/** Quando si (ri)controlla la firma del dispositivo nuovo, dal momento in cui si apre la chat. */
export const ATTESE_CONTROLLO_MS = [0, 4000, 15000, 45000];

/** Per questo avviso vale la pena controllare la firma? (chiave di un dispositivo nuovo, non la chiave principale) */
export function serveControllo(avviso) {
  return Boolean(avviso && avviso.tipo !== 'principale' && avviso.newKey);
}

// [palacan-sigillo1] solo lettura: nessuna chiave usa e getta consumata a ogni controllo dell'avviso
const dispositiviDalServer = (utente, token) => import('../apiService').then((m) => m.getDispositiviDi(utente, token));

/**
 * Controlla se la chiave nuova del contatto e' di un suo dispositivo firmato. Esiti:
 *   'nessuno'  nessun avviso (gia' tolto);
 *   'chiuso'   dispositivo firmato dalla chiave principale nota: avviso tolto;
 *   'resta'    l'avviso resta (cambio della chiave principale, o contatto senza chiave principale);
 *   'riprova'  per ora non risulta firmato (o il server non risponde): si riprova piu' tardi.
 */
export async function controllaDispositivoNuovo({ io, peer, token, prendiDispositivi = dispositiviDalServer }) {
  const avviso = getPeerIdentityChangeWarning(io, peer);
  if (!avviso) return 'nessuno';
  if (!token || !serveControllo(avviso)) return 'resta';
  const { principaleDelContatto, filtraDispositiviFirmati } = await import('./fiduciaContatti');
  if (!principaleDelContatto(io, peer)) return 'resta';  // contatto senza chiave principale (app vecchia): regole di prima
  let bundles;
  try {
    bundles = await prendiDispositivi(peer, token);
  } catch (_) {
    return 'riprova';
  }
  const { ammessi } = await filtraDispositiviFirmati({
    io,
    utente: peer,
    bundles,
    haVerificato: haVerificatoContatto,
    segnalaCambio: segnalaCambioIdentita,
    aggiungiNote: aggiungiChiaviNoteDelContatto,
  });
  const ora = getPeerIdentityChangeWarning(io, peer);
  if (!ora) return 'nessuno';
  if (ora.tipo === 'principale') return 'resta';  // nel frattempo e' cambiata la chiave principale: avviso vero
  if (ora.newKey !== avviso.newKey) return 'riprova';  // nel frattempo e' arrivata un'altra chiave
  const firmato = (Array.isArray(ammessi) ? ammessi : []).some((b) => b && b.identity_key === avviso.newKey);
  if (!firmato) return 'riprova';
  acknowledgePeerIdentityChange(io, peer);
  return 'chiuso';
}
