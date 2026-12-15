// src/utils/olmMessaggiAperti.js  [palacan-doppioni1]
//
// Messaggi Olm (da dispositivo a dispositivo) GIA' APERTI su questo dispositivo. Un messaggio Olm si puo' aprire una
// volta sola: la chiave che lo apre si consuma (un messaggio pre-key consuma anche la chiave usa e getta). Se lo stesso
// messaggio torna una seconda volta (riconsegnato dopo un ricaricamento della pagina, una conferma che non e' arrivata al
// server, un canale che si riconnette) non si puo' piu' aprire, e prima sembrava una sessione rotta: "chiave
// sconosciuta: gia' usata qui", sostituzione di tutte le chiavi usa e getta sul server, segnale di sblocco al mittente
// che rifaceva le sessioni. Signal e Matrix scartano i doppioni in silenzio: qui si fa lo stesso.
// Si ricorda solo un'impronta (SHA-256, i primi 16 byte) di chiave del mittente + tipo + messaggio CIFRATO: niente
// testo, niente chiavi segrete. Solo su questo dispositivo, mai al server; gli ultimi MASSIMO, per non crescere.
export const MASSIMO = 2000;
const PREFISSO = 'palacan_olm_aperti_';

const chiave = (io) => PREFISSO + String(io || '').trim().toLowerCase();

function leggi(io) {
  try {
    const v = JSON.parse(localStorage.getItem(chiave(io)) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch (_) {
    return [];
  }
}

function base64(byte) {
  let s = '';
  for (const b of byte) s += String.fromCharCode(b);
  return btoa(s);
}

/** Impronta del messaggio cifrato, o null se il browser non sa calcolarla (allora niente controllo doppioni). */
export async function improntaMessaggioOlm(chiaveMittente, tipo, corpo) {
  try {
    if (corpo == null || typeof crypto === 'undefined' || !crypto.subtle) return null;
    const dati = new TextEncoder().encode(`${chiaveMittente || ''}|${Number(tipo)}|${String(corpo)}`);
    const h = await crypto.subtle.digest('SHA-256', dati);
    return base64(new Uint8Array(h).slice(0, 16));
  } catch (_) {
    return null;
  }
}

/** Vero se questo messaggio e' gia' stato aperto qui (quindi una nuova copia e' un doppione). */
export function messaggioGiaAperto(io, impronta) {
  if (!io || !impronta) return false;
  return leggi(io).includes(impronta);
}

/** Dopo un'apertura riuscita. */
export function segnaMessaggioAperto(io, impronta) {
  if (!io || !impronta) return false;
  try {
    const elenco = leggi(io).filter((x) => x !== impronta);
    elenco.push(impronta);
    localStorage.setItem(chiave(io), JSON.stringify(elenco.slice(-MASSIMO)));
    return true;
  } catch (_) {
    return false;
  }
}

/** Errore per un doppione: nessuna delle parole che fanno partire riparazioni o session_reset. */
export function erroreDoppione() {
  const e = new Error('OLM_DOPPIONE: messaggio gia\' aperto su questo dispositivo');
  e.code = 'OLM_DOPPIONE';
  e.doppione = true;
  return e;
}

export function eDoppione(errore) {
  return Boolean(errore && (errore.code === 'OLM_DOPPIONE' || errore.doppione === true));
}

/** Solo per le prove. */
export function _azzeraPerProve(io) {
  try { localStorage.removeItem(chiave(io)); } catch (_) { /* niente */ }
}
