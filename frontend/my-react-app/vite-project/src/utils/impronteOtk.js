// src/utils/impronteOtk.js  [palacan-otk1]
//
// Diagnostica SOLO sul dispositivo per le "chiavi usa e getta sconosciute" (OTK_MISMATCH). Il 10/12 un messaggio e'
// arrivato con una chiave usa e getta che il PC non conosceva; la riparazione automatica ha funzionato in 5 secondi, ma
// ha anche cancellato dal server la prova di dove venisse quella chiave. Prima ipotesi (un secondo gruppo che cancella
// il primo dall'account) SMENTITA da un test con la crittografia vera; server verificato pulito. Per vedere la causa al
// primo colpo, ogni dispositivo ricorda l'INIZIO (6 caratteri) delle chiavi usa e getta PUBBLICHE che ha pubblicato,
// per gruppo; davanti a una chiave sconosciuta il registro dice se era stata pubblicata qui (e poi persa) o mai.
// Privacy: chiavi pubbliche, solo l'inizio, solo in questo dispositivo; nel registro solo parole fisse e numeri. Non va
// mai al server. Da togliere con la diagnostica (punto 8).
const CHIAVE = 'palacan_otk_pubblicate';
const CHIAVE_USATE = 'palacan_otk_usate';  // [palacan-otk2]
export const USATE_RICORDATE = 300;
export const GRUPPI_RICORDATI = 12;
export const LUNGHEZZA_INIZIO = 6;

function leggi() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE) || '[]');
    return Array.isArray(v) ? v.filter((g) => g && Array.isArray(g.p) && Number.isFinite(g.n)) : [];
  } catch (_) {
    return [];
  }
}

const inizio = (chiave) => String(chiave || '').trim().slice(0, LUNGHEZZA_INIZIO);

/** Dopo ogni generazione: le chiavi pubbliche del gruppo ({ id: chiave } o elenco). Restituisce il numero del gruppo. */
export function ricordaOtkPubblicate(chiavi, adesso = Date.now()) {
  try {
    const elenco = (Array.isArray(chiavi) ? chiavi : Object.values(chiavi || {})).map(inizio).filter(Boolean);
    if (!elenco.length) return null;
    const gruppi = leggi();
    const n = (gruppi.length ? gruppi[gruppi.length - 1].n : 0) + 1;
    gruppi.push({ n, t: Math.floor(adesso / 1000), p: elenco });
    localStorage.setItem(CHIAVE, JSON.stringify(gruppi.slice(-GRUPPI_RICORDATI)));
    return n;
  } catch (_) {
    return null;
  }
}

// [palacan-otk2] 18:23 del 10/12: chiave sconosciuta anche sull'iPhone, di un gruppo che lo stesso iPhone usava senza
// errori (una sola "sconosciuta" nel registro su ~40 sessioni aperte verso di lui). Tre cause possibili, tre esiti:
//   gia' usata qui        -> la stessa chiave consegnata due volte (o un messaggio ripetuto non riconosciuto);
//   pubblicata qui        -> l'account sul dispositivo e' tornato indietro (chiave persa);
//   mai pubblicata qui    -> chiave di un altro account/dispositivo.
// Un messaggio pre-key di Olm comincia con versione 3 e la chiave usa e getta (campo 1, 32 byte): in base64 "Awog" e
// poi la chiave, allineata. Si ricorda solo l'inizio (6 caratteri) di chiavi PUBBLICHE, solo qui.
function leggiUsate() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE_USATE) || '[]');
    return Array.isArray(v) ? v.filter((u) => u && typeof u.p === 'string' && Number.isFinite(u.t)) : [];
  } catch (_) {
    return [];
  }
}

/** Inizio della chiave usa e getta dentro un messaggio pre-key ("Awog..."), o null. */
export function chiaveDaPrekey(corpo) {
  const testo = String(corpo || '');
  return testo.startsWith('Awog') && testo.length >= 4 + LUNGHEZZA_INIZIO ? testo.slice(4, 4 + LUNGHEZZA_INIZIO) : null;
}

/** Dopo ogni sessione in entrata nata da un messaggio pre-key: la chiave usa e getta consumata qui. */
export function ricordaOtkUsata(corpo, adesso = Date.now()) {
  try {
    const p = chiaveDaPrekey(corpo);
    if (!p) return false;
    const usate = leggiUsate();
    usate.push({ p, t: Math.floor(adesso / 1000) });
    localStorage.setItem(CHIAVE_USATE, JSON.stringify(usate.slice(-USATE_RICORDATE)));
    return true;
  } catch (_) {
    return false;
  }
}

/** La chiave nominata nell'errore ("unknown one-time key: XXXX"), o null. */
export function chiaveDallErrore(errore) {
  const testo = String((errore && errore.message) || errore || '');
  const m = testo.match(/unknown one-time key:\s*([A-Za-z0-9+/=_-]{6,})/);
  return m ? m[1] : null;
}

/**
 * Esito per il registro (parole fisse e numeri): { evento, numero }.
 *   pubblicata qui (numero = gruppo), mai pubblicata qui (numero = gruppi ricordati), non leggibile.
 */
let adessoMs = () => Date.now();  // [palacan-otk2] sostituibile nelle prove
export function _usaOrologio(f) { adessoMs = f; }

export function esitoChiaveSconosciuta(errore) {
  const chiave = chiaveDallErrore(errore);
  if (!chiave) return { evento: 'chiave sconosciuta: non leggibile dall\'errore', numero: null };
  const cercata = inizio(chiave);
  const usata = [...leggiUsate()].reverse().find((u) => u.p === cercata);  // [palacan-otk2]
  if (usata) {
    const minuti = Math.max(0, Math.round((adessoMs() / 1000 - usata.t) / 60));
    return { evento: 'chiave sconosciuta: gia\' usata qui, minuti fa', numero: minuti };
  }
  const gruppi = leggi();
  const trovato = [...gruppi].reverse().find((g) => g.p.includes(cercata));
  if (trovato) return { evento: 'chiave sconosciuta: era stata pubblicata qui, gruppo', numero: trovato.n };
  return { evento: 'chiave sconosciuta: mai pubblicata qui, gruppi ricordati', numero: gruppi.length };
}

/** Solo per le prove. */
export function _azzeraImpronteOtk() {
  try {
    localStorage.removeItem(CHIAVE);
    localStorage.removeItem(CHIAVE_USATE);
  } catch (_) { /* niente */ }
  adessoMs = () => Date.now();
}
