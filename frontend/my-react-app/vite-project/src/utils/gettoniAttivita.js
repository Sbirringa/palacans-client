// src/utils/gettoniAttivita.js  [palacan-attivita1]
//
// Blocco A, passo A3b: ATTIVITA' CON I GETTONI. Il server non sa chi ha creato un'attivita' ne' a chi e' assegnata.
// - Chi la crea genera sul dispositivo due gettoni casuali (32 byte): uno di MODIFICA (modifica, cancella e cambia lo
//   stato) e, se c'e' un assegnatario, uno di STATO (solo segnare fatta / da fare). Al server va solo l'impronta SHA-256
//   di ciascuno (backend/routes/tasks.py); per agire si presenta il gettone nell'intestazione X-Palacan-Task-Token.
// - L'assegnatario (id e nome) e il creatore viaggiano DENTRO il contenuto cifrato con la chiave Megolm della stanza.
// - Il gettone di stato arriva all'assegnatario in busta sigillata, una per dispositivo, firmata con la chiave
//   principale del creatore (tipo "palacan.attivita_stato", in TIPI_FIRMATI): il server vede solo il destinatario.
// - I gettoni restano sul dispositivo e nel backup cifrato (voce "gettoni_attivita"): un nuovo dispositivo li ritrova.
// L'amministratore dell'azienda resta sempre abilitato (lo decide il server, come prima).
// LIMITE DICHIARATO: chi riceve la busta non puo' chiedere al server se il gettone e' quello giusto (il server non mostra
// le impronte); un gettone falso semplicemente non funziona. Se ne tengono fino a 3 per attivita' e si presenta per primo
// quello mandato dal creatore indicato nel contenuto cifrato.

import * as cronologia from './cronologiaLocale';
import * as buste from './busteSigillate';

export const VOCE_GETTONI_ATTIVITA = 'gettoni_attivita';
export const TIPO_BUSTA_STATO = 'palacan.attivita_stato';
export const INTESTAZIONE_GETTONE = 'X-Palacan-Task-Token';
const MASSIMO_DA_BUSTE = 3;
const FORMA_GETTONE = /^[A-Za-z0-9_-]{43}$/;
const FORMA_ID = /^[A-Za-z0-9-]{1,64}$/;

let archivio = null;
let invia = null;
let utente = null;

/** Solo per le prove: archivio e invio delle buste finti. */
export function _usaDipendenzeAttivita({ archivio: a, invia: b } = {}) {
  if (a !== undefined) archivio = a;
  if (b !== undefined) invia = b;
  utente = null;
}

const leggi = (io, voce) => (archivio ? archivio.leggiDato(io, voce) : cronologia.leggiDato(io, voce));
const salva = (io, voce, valore) => (archivio ? archivio.salvaDato(io, voce, valore) : cronologia.salvaDato(io, voce, valore));
const mandaBusta = (...a) => (invia ? invia(...a) : buste.inviaGettoneAttivitaSigillato(...a));

/** L'utente di questa pagina: lo imposta App quando crea o decifra le attivita'. */
export function impostaUtenteGettoni(io) {
  if (io) utente = String(io);
}
export const utenteGettoni = () => utente;

function base64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function nuovoGettone() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return base64url(b);
}

/** SHA-256 esadecimale del gettone (come hashlib.sha256(gettone.encode()).hexdigest() sul server). */
export async function improntaGettone(gettone) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(gettone)));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Gettoni di un'attivita' nuova e le loro impronte per il server. */
export async function preparaGettoniAttivita({ conAssegnatario = false } = {}) {
  const modifica = nuovoGettone();
  const stato = conAssegnatario ? nuovoGettone() : null;
  return {
    modifica,
    stato,
    improntaModifica: await improntaGettone(modifica),
    improntaStato: stato ? await improntaGettone(stato) : null,
  };
}

async function tutti(io) {
  const v = await Promise.resolve(leggi(io, VOCE_GETTONI_ATTIVITA)).catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/** Il creatore tiene il gettone di modifica (vale anche per lo stato). Mai un'eccezione. */
export async function conservaGettoniAttivita(io, attivita, { modifica = null } = {}) {
  try {
    const id = String(attivita || '');
    if (!io || !FORMA_ID.test(id) || !FORMA_GETTONE.test(String(modifica || ''))) return false;
    const t = await tutti(io);
    t[id] = { ...(t[id] || {}), m: modifica };
    await salva(io, VOCE_GETTONI_ATTIVITA, t);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Busta "palacan.attivita_stato" ricevuta (gia' aperta da busteSigillate, che ne ha verificato la firma).
 * Si accetta solo firmata dalla chiave principale di un ALTRO utente. Esito: 'conservato' | 'rifiutato'.
 */
export async function riceviGettoneStato(io, evento) {
  try {
    const dentro = evento && evento.content;
    const da = evento && evento.sender;
    if (!io || !dentro || !da || da === io) return 'rifiutato';
    if (evento._firmata !== true) {
      console.warn("Gettone dell'attivita' scartato: mittente non autenticato dalla sua chiave principale");
      return 'rifiutato';
    }
    const id = String(dentro.attivita || '');
    const g = String(dentro.gettone || '');
    if (!FORMA_ID.test(id) || !FORMA_GETTONE.test(g)) return 'rifiutato';
    const t = await tutti(io);
    const voce = t[id] || {};
    const altri = (Array.isArray(voce.s) ? voce.s : []).filter((x) => x && x.g !== g);
    voce.s = [...altri, { g, da: String(da) }].slice(-MASSIMO_DA_BUSTE);
    t[id] = voce;
    await salva(io, VOCE_GETTONI_ATTIVITA, t);
    return 'conservato';
  } catch (_) {
    return 'rifiutato';
  }
}

/**
 * Il gettone da presentare per un'attivita' ("stato" o "modifica"), o null (allora decide il server: l'amministratore
 * resta abilitato, e le attivita' create prima dei gettoni seguono la regola di prima).
 */
export async function gettoneAttivita(task, uso = 'stato', io = utente) {
  try {
    if (!io || !task || task.id == null) return null;
    const voce = (await tutti(io))[String(task.id)];
    if (!voce) return null;
    if (voce.m) return voce.m;
    if (uso !== 'stato') return null;
    const ricevuti = Array.isArray(voce.s) ? voce.s : [];
    const dalCreatore = task.creatore ? ricevuti.filter((x) => x.da === task.creatore) : [];
    const scelto = (dalCreatore.length ? dalCreatore : ricevuti).slice(-1)[0];
    return scelto ? scelto.g : null;
  } catch (_) {
    return null;
  }
}

/** Gettone di stato all'assegnatario, in busta sigillata firmata. false se non e' partito niente. Mai un'eccezione. */
export async function consegnaGettoneStato({ io, token, destinatario, attivita, stanza = null, gettone } = {}) {
  try {
    if (!io || !token || !destinatario || destinatario === io || !FORMA_GETTONE.test(String(gettone || ''))) return false;
    return Boolean(await mandaBusta(io, token, {
      destinatario,
      contenuto: { attivita: String(attivita), stanza: stanza || null, gettone },
    }));
  } catch (_) {
    return false;
  }
}
