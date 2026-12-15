// src/utils/registroOlm.js  [palacan-olm1]
//
// Registro degli eventi dell'account Olm su questo dispositivo: quando nascono chiavi usa e getta, quando l'account si
// salva (o NON riesce a salvarsi), quando si ricarica diverso dalla copia in memoria, quando si ripristina dal backup,
// quando una sessione non si apre e come si ripara. Serve a vedere la causa vera la prossima volta che l'account "torna
// indietro" (stasera dimostrato: chiavi sul server che il suo account non conosceva piu').
// REGOLA: solo parole fisse e numeri. Mai nomi, chiavi, identificativi, contenuti. Resta sul dispositivo (le ultime
// MASSIMO righe), non viene mai inviato; si vede nel pannello ?debug=1. Da togliere insieme al pannello (punto 8).
import { diagnostica } from './diagnostica';

const CHIAVE = 'palacan_registro_olm';
export const MASSIMO_RIGHE = 60;
// [palacan-d1diag] Niente data ne' ora nelle righe: sul dispositivo restava la cronologia di QUANDO l'app aveva lavorato (chi
// prendeva il telefono la leggeva). Per capire un problema basta l'ordine degli eventi. Le righe salvate prima perdono
// la data alla prima lettura.
const DATA_IN_TESTA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} /;
const senzaData = (r) => r.replace(DATA_IN_TESTA, '');

function leggi() {
  try {
    const righe = JSON.parse(localStorage.getItem(CHIAVE) || '[]');
    return Array.isArray(righe) ? righe.filter((r) => typeof r === 'string').map(senzaData) : [];  // [palacan-d1diag]
  } catch (_) {
    return [];
  }
}

/** Una riga nel registro: evento = parole fisse, numero = facoltativo (mai altro). */
export function registraOlm(evento, numero = null) {
  const testo = String(evento || '').slice(0, 80);
  if (!testo) return;
  const n = Number.isFinite(numero) ? ` ${Math.trunc(numero)}` : '';
  const riga = `${testo}${n}`;  // [palacan-d1diag] senza data ne' ora
  try {
    const righe = leggi();
    righe.push(riga);
    localStorage.setItem(CHIAVE, JSON.stringify(righe.slice(-MASSIMO_RIGHE)));
  } catch (_) {
    /* memoria piena o assente: resta almeno nel pannello */
  }
  try {
    diagnostica(`[OLM] ${testo}${n}`);
  } catch (_) {
    /* senza pannello */
  }
}

export function righeRegistroOlm() {
  return leggi();
}

/** All'avvio: le ultime righe del registro nel pannello ?debug=1 (sopravvivono ai ricaricamenti). */
export function mostraRegistroOlm(quante = 20) {
  const righe = leggi().slice(-quante);
  try {  // [palacan-d1diag] le righe salvate con la data si riscrivono senza
    const grezze = localStorage.getItem(CHIAVE);
    if (grezze && /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} /.test(grezze)) localStorage.setItem(CHIAVE, JSON.stringify(leggi()));
  } catch (_) {
    /* memoria assente: niente da riscrivere */
  }
  try {
    diagnostica(`[OLM] registro: ${righe.length} righe salvate (le ultime ${quante})`);
    for (const r of righe) diagnostica(`[OLM] ${r}`);
  } catch (_) {
    /* senza pannello */
  }
  return righe.length;
}
