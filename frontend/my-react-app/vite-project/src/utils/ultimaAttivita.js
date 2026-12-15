// src/utils/ultimaAttivita.js  [palacan-m3b]
//
// Ordine delle chat senza orari del server. Il server non sa piu' quando una chat e' stata creata ne' quando c'e' stato
// l'ultimo messaggio. L'ordine lo decide il dispositivo:
//   - l'ora dell'ultimo messaggio letto in ogni chat, presa dal messaggio cifrato (solo i membri la leggono);
//   - se il numero d'ordine dell'ultimo messaggio di una chat (ultimo_numero, che il server conosce comunque) e'
//     cresciuto dall'ultima volta, nella chat e' arrivato qualcosa di nuovo: conta come "adesso".
// Tutto resta sul dispositivo (localStorage di questo utente), mai sul server.

import { diagnostica } from './diagnostica';  // [palacan-l1b] DIAG dell'ordine (da togliere prima del lancio)
const chiave = (utente) => `palacan_ultima_attivita_${utente}`;
let utente = null;

export function impostaUtenteAttivita(nome) {
  utente = nome ? String(nome).trim() || null : null;
}

function leggi() {
  if (!utente) return {};
  try {
    const mappa = JSON.parse(localStorage.getItem(chiave(utente)) || '{}');
    return mappa && typeof mappa === 'object' ? mappa : {};
  } catch (_) {
    return {};
  }
}

function scrivi(mappa) {
  if (!utente) return;
  try {
    localStorage.setItem(chiave(utente), JSON.stringify(mappa));
  } catch (_) {
    /* spazio esaurito: l'ordine resta quello di prima */
  }
}

const idDi = (stanza) => String((stanza && (stanza.id ?? stanza.room_id ?? stanza.roomId)) ?? '').trim();

// Segna l'ora di un messaggio della stanza (la piu' recente vince). Restituisce l'ora com'e' (si puo' usare in linea).
export function segnaAttivita(stanza, quando) {
  const s = String(stanza ?? '').trim();
  const ms = quando ? Date.parse(quando) : NaN;
  if (!utente || !s || !Number.isFinite(ms) || ms > Date.now() + 5 * 60 * 1000) return quando;
  const mappa = leggi();
  const voce = mappa[s] || {};
  if (!voce.t || ms > voce.t) {
    mappa[s] = { ...voce, t: ms };
    scrivi(mappa);
    // [palacan-l1] l'app riordina la lista subito (prima restava ferma fino alla rilettura dell'elenco dal server)
    try {
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('palacan:attivita', { detail: { stanza: s } }));
    } catch (_) { /* senza finestra (prove): niente avviso */ }
  }
  return quando;
}

export function ultimaAttivita(stanza) {
  const voce = leggi()[String(stanza ?? '').trim()];
  return voce && voce.t ? voce.t : null;
}

// Elenco delle stanze con l'ora dell'ultima attivita' nota al dispositivo, dalla piu' recente. A parita' (o senza ora)
// resta l'ordine ricevuto.
export function ordinaStanze(stanze, adesso = Date.now()) {
  if (!Array.isArray(stanze)) return stanze;
  const mappa = leggi();
  let cambiato = false;
  const salite = new Set();  // [palacan-l1b] DIAG: chat appena salite per un numero cresciuto
  const elenco = stanze.map((stanza, posto) => {
    const id = idDi(stanza);
    const voce = { ...(mappa[id] || {}) };
    const numero = Number(stanza && (stanza.ultimo_numero ?? stanza.ultimoNumero));
    if (id && Number.isFinite(numero)) {
      // [palacan-l1b] il numero ricordato puo' solo crescere: un elenco vecchio (quello salvato in memoria all'avvio) non lo
      // abbassa piu'; prima lo abbassava e al giro dopo la chat "saliva" in cima senza niente di nuovo
      if (typeof voce.n !== 'number' || numero > voce.n) {
        if (typeof voce.n === 'number') { voce.t = Math.max(voce.t || 0, adesso); salite.add(id); }
        voce.n = numero;
        mappa[id] = voce;
        cambiato = true;
      }
    }
    const dalServer = stanza && (stanza.last_message_at ?? stanza.lastMessageAt);
    // [palacan-l1] vale l'ora PIU' RECENTE fra quella scritta nella chat e quella del dispositivo. Prima vinceva sempre la
    // prima: e dal secondo giro la "prima" era l'ora vecchia che questa stessa funzione aveva scritto nella chat.
    const msServer = dalServer ? Date.parse(dalServer) : NaN;
    const msLocale = typeof voce.t === 'number' ? voce.t : NaN;
    const vinceLocale = Number.isFinite(msLocale) && !(Number.isFinite(msServer) && msServer >= msLocale);
    const ms = vinceLocale ? msLocale : msServer;
    const quando = vinceLocale ? new Date(msLocale).toISOString() : null;
    const pronta = quando ? { ...stanza, last_message_at: quando, lastMessageAt: quando } : stanza;
    return { stanza: pronta, ms: Number.isFinite(ms) ? ms : 0, posto, fonte: vinceLocale ? 'L' : (Number.isFinite(msServer) ? 'S' : '-') };  // [palacan-l1b] fonte: DIAG
  });
  if (cambiato && utente) scrivi(mappa);
  const ordinato = elenco.sort((x, y) => (y.ms - x.ms) || (x.posto - y.posto));
  diagnosticaOrdine(ordinato, salite, adesso);  // [palacan-l1b] DIAG: da togliere prima del lancio
  return ordinato.map((x) => x.stanza);
}


// [palacan-l1b] DIAG (da togliere prima del lancio): l'ordine appena deciso. Per ogni chat solo le ultime 4 cifre, da dove
// viene l'ora (L = dispositivo, S = server, - = nessuna), da quanti minuti, "+" se e' appena salita per un numero cresciuto.
// Si scrive solo quando l'ordine (o la fonte) cambia.
let ultimoOrdine = '';
function diagnosticaOrdine(ordinato, salite, adesso) {
  try {
    const voci = ordinato.slice(0, 12).map((x) => {
      const id = idDi(x.stanza);
      const minuti = x.ms ? Math.max(0, Math.round((adesso - x.ms) / 60000)) : null;
      return { chiave: `${id.slice(-4)}${x.fonte}${salite.has(id) ? '+' : ''}`, testo: `...${id.slice(-4)}${salite.has(id) ? '+' : ''}${x.fonte}${minuti === null ? '' : `${minuti}m`}` };
    });
    const firma = voci.map((v) => v.chiave).join(' ');
    if (!firma || firma === ultimoOrdine) return;
    ultimoOrdine = firma;
    diagnostica(`[DIAG] ordine delle chat: ${voci.map((v) => v.testo).join(' ')}`);
  } catch (_) { /* solo diagnostica */ }
}
