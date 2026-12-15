// src/utils/stanzeLasciate.js  [palacan-rifiniture1]
//
// Chat lasciate che tornavano: l'elenco delle chat private vive sul dispositivo e nel backup cifrato, e il backup si
// UNISCE a quello del dispositivo (ripristino e sincronia ogni 5 minuti). Uscendo da una chat su un dispositivo, la
// chat restava nel backup (o su un altro dispositivo) e al giro dopo ricompariva.
// Ora uscire lascia un segno cifrato nella voce "stanze_lasciate" (dati personali, anche nel backup): per ogni chat
// quando la si e' lasciata e, se ci si rientra con un invito, quando si e' rientrati. Vale il piu' recente dei due.
// Il server non vede niente: e' cifrato come il resto dei dati personali.
//
//   { "<id chat>": { lasciata: <ms>, rientrata: <ms | assente> } }

export const VOCE_LASCIATE = 'stanze_lasciate';
export const MAX_LASCIATE = 2000;

const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const comeOggetto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// lasciata e non rientrata dopo
export function eLasciata(voce) {
  return Boolean(voce) && numero(voce.lasciata) > numero(voce.rientrata);
}

// Unione di due registri (backup, altri dispositivi): per ogni chat, l'uscita e il rientro piu' recenti.
export function unisciLasciate(a, b) {
  const x = comeOggetto(a);
  const y = comeOggetto(b);
  const unito = {};
  for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) {
    const lasciata = Math.max(numero(x[id] && x[id].lasciata), numero(y[id] && y[id].lasciata));
    const rientrata = Math.max(numero(x[id] && x[id].rientrata), numero(y[id] && y[id].rientrata));
    if (!lasciata && !rientrata) continue;
    unito[id] = rientrata ? { lasciata, rientrata } : { lasciata };
  }
  return limita(unito);
}

// Tiene le piu' recenti (il registro non cresce all'infinito).
export function limita(registro) {
  const voci = Object.entries(comeOggetto(registro));
  if (voci.length <= MAX_LASCIATE) return Object.fromEntries(voci);
  const quando = ([, v]) => Math.max(numero(v && v.lasciata), numero(v && v.rientrata));
  return Object.fromEntries(voci.sort((p, q) => quando(q) - quando(p)).slice(0, MAX_LASCIATE));
}

// Elenco delle chat senza quelle lasciate. Restituisce { elenco, tolte }.
export function senzaLasciate(elenco, registro) {
  const e = comeOggetto(elenco);
  const r = comeOggetto(registro);
  const uscita = {};
  let tolte = 0;
  for (const [id, voce] of Object.entries(e)) {
    if (eLasciata(r[id])) tolte += 1;
    else uscita[id] = voce;
  }
  return { elenco: uscita, tolte };
}
