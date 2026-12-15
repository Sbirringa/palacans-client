// src/utils/controlliRicezione.js  [palacan-kric1]
//
// Controlli su quello che ARRIVA (revisione del crypto layer, R1). Il crypto layer di App.jsx li chiama con una riga
// sola; tutta la logica e i test stanno qui.
//   K1  chiave di stanza inoltrata "da un mio dispositivo": si accetta solo se l'avevo chiesta io da poco (per quella
//       chiave), se viene da un MIO dispositivo attivo e firmato dalla mia chiave principale (come Matrix: inoltri solo
//       da propri dispositivi verificati, solo per richieste fatte) e se la chiave ha davvero l'identificativo dichiarato.
//       Prima bastava che il server dicesse "viene da te": il server poteva far entrare una chiave sua e mostrare
//       messaggi falsi a nome di chiunque.
//   K4  messaggio di gruppo decifrato con una chiave nata in un'ALTRA stanza: rifiutato (il server non puo' spostare
//       un messaggio vero da una chat a un'altra).
//   K6  replay: lo stesso messaggio cifrato (stessa chiave, stesso indice) ripresentato con un altro id: rifiutato.
//   K5  nome di un gruppo privato dentro una chiave di stanza: vale solo se lo manda il CREATORE dello stato firmato
//       (stessa regola dei messaggi "nome_stanza"). Il nome arriva comunque con lo stato firmato.
//   K7  membri della stanza non letti (rete o server): si INVIA solo dopo averli letti. Prima la sessione di invio
//       restava quella di prima (magari condivisa anche con chi e' appena uscito) e il messaggio partiva lo stesso.
import Olm from '../crypto/olm.js';
import * as apiService from '../apiService';
import { ammessoDaChiavePrincipale } from './fiduciaContatti';
import { leggiCreatore } from './creatoriChiavi';
import { statoConosciuto } from './statoGruppo';

const t = (v) => (v == null ? '' : String(v).trim());
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const avvisati = new Set();
function avvisaUnaVolta(chiave, testo) {
  if (avvisati.has(chiave)) return;
  if (avvisati.size > 1000) avvisati.clear();
  avvisati.add(chiave);
  console.warn(testo);
}

// ------------------------------------------------------------------ K1 inoltri dai propri dispositivi
export const VALIDITA_RICHIESTA_PROPRIA_MS = 10 * 60 * 1000;
const richiesteProprie = new Map(); // session_id -> quando l'ho chiesta ai miei dispositivi

export function segnaRichiestaPropria(sessionId, ora = Date.now()) {
  const sid = t(sessionId);
  if (!sid) return;
  if (richiesteProprie.size > 1000) richiesteProprie.clear();
  richiesteProprie.set(sid, ora);
}

export function richiestaPropriaAperta(sessionId, ora = Date.now()) {
  const quando = richiesteProprie.get(t(sessionId));
  return typeof quando === 'number' && ora - quando >= 0 && ora - quando < VALIDITA_RICHIESTA_PROPRIA_MS;
}

/** L'identificativo vero della chiave esportata (null se non si importa). */
export function idDellaChiaveEsportata(sessionKey) {
  let s = null;
  try {
    s = new Olm.InboundGroupSession();
    s.import_session(t(sessionKey));
    return s.session_id();
  } catch (_) {
    return null;
  } finally {
    try { if (s) s.free(); } catch (_) { /* gia' liberata */ }
  }
}

export async function inoltroProprioAccettabile({ io, sessionId, sessionKey, curva, token = null, api = apiService, ora = Date.now() }) {
  const me = t(io);
  const sid = t(sessionId);
  const chiave = t(curva);
  try {
    if (!me || !sid || !chiave || !t(sessionKey)) return false;
    if (!richiestaPropriaAperta(sid, ora)) {
      avvisaUnaVolta(`k1r|${sid}`, `⚠️ [K1] chiave inoltrata "da un mio dispositivo" mai chiesta (${sid.slice(0, 8)}...): rifiutata`);
      return false;
    }
    if (idDellaChiaveEsportata(sessionKey) !== sid) {
      avvisaUnaVolta(`k1i|${sid}`, `⚠️ [K1] chiave inoltrata con un identificativo diverso da quello dichiarato: rifiutata`);
      return false;
    }
    const miei = await api.getDispositiviDi(me, token);  // solo i dispositivi ATTIVI, senza consumare chiavi monouso
    const bundle = (Array.isArray(miei) ? miei : []).find((b) => b && t(b.identity_key) === chiave) || null;
    if (!bundle || !(await ammessoDaChiavePrincipale({ io: me, utente: me, bundle, bundles: miei }))) {
      avvisaUnaVolta(`k1d|${sid}|${chiave}`, `⚠️ [K1] chiave inoltrata da un dispositivo che non e' un mio dispositivo firmato: rifiutata`);
      return false;
    }
    return true;
  } catch (_) {
    return false;  // non verificabile adesso: si richiede piu' tardi (mai accettata alla cieca)
  }
}

// ------------------------------------------------------------------ K4 stanza giusta, K6 niente replay
const indiciVisti = new Map(); // "session_id|indice" -> id del messaggio
const MAX_INDICI = 50000;

export function messaggioDiGruppoAmmesso({ io, sessionId, stanza, messageId, indice }) {
  try {
    const sid = t(sessionId);
    const qui = t(stanza);
    const voce = io && sid ? leggiCreatore(io, sid) : null;
    if (voce && t(voce.stanza) && qui && t(voce.stanza) !== qui) {
      avvisaUnaVolta(`k4|${sid}|${qui}`, `⚠️ [K4] messaggio in una stanza diversa da quella della sua chiave (${sid.slice(0, 8)}...): rifiutato`);
      return false;
    }
    const id = t(messageId);
    if (sid && UUID.test(id) && Number.isInteger(indice) && indice >= 0) {
      const k = `${sid}|${indice}`;
      const gia = indiciVisti.get(k);
      if (gia && gia !== id) {
        avvisaUnaVolta(`k6|${k}`, `⚠️ [K6] stesso messaggio cifrato ripresentato con un altro id (${sid.slice(0, 8)}... #${indice}): rifiutato`);
        return false;
      }
      if (!gia) {
        if (indiciVisti.size >= MAX_INDICI) indiciVisti.delete(indiciVisti.keys().next().value);
        indiciVisti.set(k, id);
      }
    }
    return true;
  } catch (_) {
    return true;  // un errore del controllo non nasconde i messaggi (le altre verifiche restano)
  }
}

// ------------------------------------------------------------------ K5 nome del gruppo dalla chiave
export function nomeDaChiaveAmmesso(stanza, mittente) {
  try {
    const stato = statoConosciuto(t(stanza));
    if (!stato || !t(stato.creatore)) return false;  // senza stato firmato il nome arriva con lo stato stesso
    return t(stato.creatore) === t(mittente);
  } catch (_) {
    return false;
  }
}

// ------------------------------------------------------------------ K7 membri non letti: niente invio
const membriNonLettiIn = new Set();
export function segnaMembriLetti(stanza) { membriNonLettiIn.delete(t(stanza)); }
export function segnaMembriNonLetti(stanza) { if (t(stanza)) membriNonLettiIn.add(t(stanza)); }
export function membriNonLetti(stanza) { return membriNonLettiIn.has(t(stanza)); }

// Solo per le prove.
export function _azzeraControlliRicezione() {
  richiesteProprie.clear();
  indiciVisti.clear();
  avvisati.clear();
  membriNonLettiIn.clear();
}
