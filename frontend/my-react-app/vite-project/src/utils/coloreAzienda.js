// src/utils/coloreAzienda.js  [palacan-colore1]
//
// Il colore dell'insegna dell'azienda: uno di cinque, scelto dall'amministratore. Il server non lo conosce: ne ha solo
// la copia chiusa con la chiave dell'azienda [palacan-colore3] (apiService). L'ultimo visto resta su questo dispositivo (solo il nome del colore), cosi' la schermata nasce gia' giusta e anche
// l'accesso ha il colore dell'azienda. Tutti e cinque sono chiari: la scritta scura si legge sempre (tests/colore1Azienda).
import { useEffect, useSyncExternalStore } from 'react';
import { eEsadecimale, tinteDaColore } from './tinteDaColore';  // [palacan-colori2]

export const COLORI_AZIENDA = { acqua: '#8ED8D5', pesca: '#FFC29A', glicine: '#C6C4FF', lime: '#D4E86B', sabbia: '#E6DAC4' };
// [palacan-azienda58] le tinte della schermata: fondo profondo, due luci, chiaro, bolla propria di giorno e di notte,
// [palacan-notte1] di notte e' scuro davvero: n0 fondo, n1 foglio, n2 riquadri, quasi neri con una punta del colore dell'azienda.
// Il colore resta su nome, pulsanti, bolla propria e un alone leggero.
// Il testo bianco sul fondo e quello scuro sul chiaro si leggono sempre (tests/azienda58Tema).
export const TINTE_AZIENDA = {
  acqua: { d: '#0B4A4D', g1: '#23A79C', g2: '#0D6F92', p: '#8ED8D5', t: '#D9F1EE', ts: '#134A4A', n0: '#070D0E', n1: '#0F1617', n2: '#1D2728' },
  pesca: { d: '#742C20', g1: '#D2683C', g2: '#A5364F', p: '#FFC29A', t: '#FFE8DB', ts: '#63301F', n0: '#0E0A08', n1: '#171210', n2: '#292220' },
  glicine: { d: '#332B7A', g1: '#7565DC', g2: '#2F63C2', p: '#C6C4FF', t: '#E8E7FF', ts: '#3A3478', n0: '#0A0A10', n1: '#121219', n2: '#23232E' },
  lime: { d: '#33470F', g1: '#7D9726', g2: '#2F7A45', p: '#D4E86B', t: '#EEF5CD', ts: '#3B4D14', n0: '#090C07', n1: '#11140E', n2: '#22271D' },
  sabbia: { d: '#4D3920', g1: '#A57D42', g2: '#7C4636', p: '#E6DAC4', t: '#F5EEE0', ts: '#574326', n0: '#0D0B08', n1: '#161410', n2: '#282520' },
};
export const COLORE_INIZIALE = 'acqua';
const VOCE = 'palacan_colore_azienda';
const OGNI = 60_000;
const RIGUARDA = 120_000;  // [palacan-aggiorna1] a finestra visibile
// [palacan-colori2] oltre ai cinque: altri pronti (il server li riceve come codice) e qualunque colore dal pannello
export const ALTRI_COLORI = { cielo: '#1E9BD7', blu: '#2563EB', verde: '#16A34A', giallo: '#F2B705', arancio: '#F97316', rosso: '#DC2626', rosa: '#E0529C', viola: '#8B3FD9', grafite: '#5B6470' };
const conNome = (c) => Object.hasOwn(COLORI_AZIENDA, String(c));
const valido = (c) => (conNome(c) ? c : eEsadecimale(c) ? String(c).toUpperCase() : COLORE_INIZIALE);
export const tinteDi = (colore) => { const c = valido(colore); return conNome(c) ? TINTE_AZIENDA[c] : tinteDaColore(c); };
export const chiaroDi = (colore) => { const c = valido(colore); return conNome(c) ? COLORI_AZIENDA[c] : tinteDaColore(c).p; };
/** Le tinte sulla pagina: quelle dell'azienda, o quelle che l'amministratore sta provando nel pannello. */
export const mettiTinte = (tinte) => Object.entries(tinte).forEach(([k, v]) => document.documentElement.style.setProperty(`--az-${k}`, v));

let attuale = null;
let ultima = { token: null, quando: 0 };  // [palacan-colore3] daAprire: colore chiuso e chiave non ancora qui
const ascoltatori = new Set();

export function coloreAzienda() {
  if (!attuale) {
    try { attuale = valido(localStorage.getItem(VOCE)); } catch (_) { attuale = COLORE_INIZIALE; }
  }
  return attuale;
}

/** null o un nome sconosciuto (azienda che non ha scelto): il colore iniziale. */
export function ricordaColore(colore) {
  const nuovo = valido(colore);
  try { localStorage.setItem(VOCE, nuovo); } catch (_) { /* resta in memoria */ }
  if (nuovo === attuale) return;
  attuale = nuovo;
  ascoltatori.forEach((f) => f());
}

export const stileColore = (colore) => ({ '--az-campo': chiaroDi(colore), ...Object.fromEntries(Object.entries(tinteDi(colore)).map(([k, v]) => [`--az-${k}`, v])) });  // [palacan-azienda58] anche le tinte

const segui = (f) => { ascoltatori.add(f); return () => ascoltatori.delete(f); };

/** Il colore da mostrare. Con token e chiedi lo rilegge dal server, al massimo una volta al minuto. [palacan-aggiorna1] Si rilegge
    anche tornando sulla finestra e ogni due minuti: se l'amministratore lo cambia, i dipendenti lo vedono senza ricaricare. */
export function useColoreAzienda(token = null, chiedi = null) {
  const colore = useSyncExternalStore(segui, coloreAzienda);
  useEffect(() => {
    if (!token || !chiedi) return undefined;
    const leggi = () => {
      if (ultima.token === token && Date.now() - ultima.quando < OGNI) return;
      ultima = { token, quando: Date.now() };
      chiedi(token).then((r) => {
        if (ultima.token !== token) return;
        if (r?.daAprire) ultima.daAprire = true;
        else if (r && 'colore' in r) ricordaColore(r.colore);
      }).catch(() => {});
    };
    const oraLeggibile = () => { if (ultima.daAprire) { ultima = { token: null, quando: 0 }; leggi(); } };  // [palacan-colore3]
    const seVisibile = () => { if (document.visibilityState === 'visible') leggi(); };
    leggi();
    const giro = setInterval(seVisibile, RIGUARDA);
    document.addEventListener('visibilitychange', seVisibile);
    window.addEventListener('focus', seVisibile);
    window.addEventListener('palacan:colore-leggibile', oraLeggibile);
    return () => { clearInterval(giro); document.removeEventListener('visibilitychange', seVisibile); window.removeEventListener('focus', seVisibile); window.removeEventListener('palacan:colore-leggibile', oraLeggibile); };
  }, [token, chiedi]);
  return colore;
}

export function _azzeraColore() { attuale = null; ultima = { token: null, quando: 0 }; }
