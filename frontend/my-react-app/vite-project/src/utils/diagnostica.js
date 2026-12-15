// src/utils/diagnostica.js  [palacan-diag1]
//
// Righe di diagnostica leggibili anche nel sito pubblicato, sul telefono, con il pannello ?debug=1.
// La build di produzione toglie console.log (vite.config.js: contengono identificativi di stanze e sessioni), quindi le
// righe [DIAG] scritte con console.log nel sito vero non arrivavano mai al pannello: "Debug log (0)".
// Qui le righe vanno in una piccola memoria (solo in questa pagina, mai salvata, mai inviata) e il pannello le mostra.
// REGOLA: solo numeri e parole fisse. Mai id di chat, nomi, segreti, chiavi o contenuti.
// Da togliere prima dell'apertura al pubblico insieme al pannello ?debug=1.

export const EVENTO_DIAGNOSTICA = 'palacan:diagnostica';
const MASSIMO = 60;
const memoria = [];

export function diagnostica(riga) {
  const testo = String(riga);
  const voce = `[${new Date().toLocaleTimeString()}] DIAG: ${testo}`;
  memoria.push(voce);
  if (memoria.length > MASSIMO) memoria.splice(0, memoria.length - MASSIMO);
  try {
    window.dispatchEvent(new CustomEvent(EVENTO_DIAGNOSTICA, { detail: voce }));
  } catch (_) {
    /* senza finestra (prove): resta in memoria */
  }
  console.log(testo);  // in sviluppo e nelle prove; nella build pubblicata la toglie vite.config.js
}

/** Le righe scritte finora (il pannello le mostra anche se si apre dopo). */
export function righeDiagnostica() {
  return memoria.slice();
}

/** Solo per le prove. */
export function _azzeraDiagnostica() {
  memoria.length = 0;
}
