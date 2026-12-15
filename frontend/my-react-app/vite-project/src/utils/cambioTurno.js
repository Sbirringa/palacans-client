// src/utils/cambioTurno.js  [palacan-turno1]
//
// Conversazioni a due: quando l'altra persona risponde, la prossima chiave di chat in uscita e' nuova.
// Perche': con Megolm chi copiasse la chiave di una chat leggerebbe i messaggi successivi fino al cambio di chiave.
// La chiave nuova nasce sul dispositivo e viaggia in Olm (che si rinnova a ogni scambio) e nella busta post-quantum:
// chi l'aveva copiata la perde dopo un botta e risposta, come con Signal.
// Tetto: al massimo una chiave nuova ogni TURNO_MIN_MS per chat. Il backup conserva ogni chiave, e senza tetto in una
// chat molto viva crescerebbe senza fine.
// Qui c'e' solo un segno sul dispositivo ("ha risposto"): nessuna cifratura, nessun orario, niente al server.

export const TURNO_MIN_MS = 15 * 60 * 1000;

const PREFISSO = 'palacan_turno_';

function nome(valore) {
  return String(valore ?? '').trim().toLowerCase();
}

function chiave(io, stanza) {
  return `${PREFISSO}${nome(io)}_${String(stanza ?? '').trim()}`;
}

// Un messaggio verificato di qualcun altro in questa chat: si segna. I propri messaggi (anche dagli altri propri
// dispositivi) non contano. Mai un'eccezione.
export function segnaRispostaRicevuta(io, stanza, mittente) {
  const a = nome(io);
  const m = nome(mittente);
  if (!a || !m || a === m || !String(stanza ?? '').trim()) return false;
  try {
    localStorage.setItem(chiave(a, stanza), '1');
    return true;
  } catch (_) {
    return false;
  }
}

export function rispostaRicevuta(io, stanza) {
  try {
    return localStorage.getItem(chiave(io, stanza)) === '1';
  } catch (_) {
    return false;
  }
}

export function dimenticaRisposta(io, stanza) {
  try {
    localStorage.removeItem(chiave(io, stanza));
  } catch (_) {
    /* archivio non disponibile: niente da togliere */
  }
}

// Si cambia chiave solo se: la chat e' a due (un solo altro), l'altro ha risposto, e la chiave di adesso ha almeno
// TURNO_MIN_MS (sessioneVecchia: olmService.shouldRotateOutboundSessionByAge con TURNO_MIN_MS).
export function turnoDaRinnovare({ io, stanza, altri, sessioneVecchia } = {}) {
  return Array.isArray(altri) && altri.length === 1 && rispostaRicevuta(io, stanza) && Boolean(sessioneVecchia);
}
