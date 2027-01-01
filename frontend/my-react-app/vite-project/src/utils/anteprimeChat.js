// src/utils/anteprimeChat.js  [palacan-antep1]
//
// Anteprima dell'ultimo messaggio nell'elenco delle chat. Il server non la puo' dare (i messaggi sono cifrati
// end-to-end): l'elenco diceva sempre "Nessun messaggio". Ora il dispositivo ricorda, CIFRATA nella cronologia locale
// (voce "anteprime_chat"), l'ultima riga che ha gia' decifrato in ogni chat.
//   - NON va nel backup e non lascia il dispositivo;
//   - rispetta i messaggi a tempo: con l'auto-eliminazione attiva l'anteprima scade insieme al messaggio (e se il
//     messaggio e' gia' nel registro degli scaduti sparisce subito);
//   - se nella chat ci sono messaggi nuovi non ancora aperti, l'elenco mostra "N messaggi nuovi" invece di una riga
//     vecchia;
//   - si svuota con l'uscita dall'account (la cronologia locale si cancella) e con la chat lasciata.
import { useEffect, useState } from 'react';
import { leggiDato, salvaDato } from './cronologiaLocale';
import { utenteCorrenteNomi } from './nomiStanze';
import { scadutiDi } from './scadenzaMessaggi';
import { EVENTO_APERTE, EVENTO_CHIUSE, apriMappa, sigillaMappa } from './sigilloStanze';  // [palacan-reparti1]

export const VOCE_ANTEPRIME = 'anteprime_chat';
export const EVENTO_ANTEPRIME = 'palacan:anteprime-chat';
export const MAX_TESTO = 90;
const MAX_CHAT = 2000;
const MINUTO = 60 * 1000;

let utente = null;
let anteprime = {};
let caricamento = null;
let attesa = null;
let chiusi = {};  // [palacan-reparti1] chat aziendali che ora non si aprono: restano salvate cosi' come sono

const idChat = (v) => String(v ?? '').trim();

function avvisa() {
  try { window.dispatchEvent(new CustomEvent(EVENTO_ANTEPRIME)); } catch (_) { /* prove */ }
}

function salva() {
  if (!utente) return;
  const perChi = utente;
  clearTimeout(attesa);
  attesa = setTimeout(() => {
    sigillaMappa(perChi, { ...anteprime }, (id) => id, chiusi).then((m) => salvaDato(perChi, VOCE_ANTEPRIME, m)).catch(() => {});  // [palacan-reparti1]
  }, 400);
}

export async function prontoAnteprime() {
  const io = utenteCorrenteNomi();
  if (!io) return false;
  if (io !== utente) {
    utente = io;
    anteprime = {};
    caricamento = (async () => {
      const salvate = await apriMappa(await leggiDato(io, VOCE_ANTEPRIME).catch(() => null));  // [palacan-reparti1]
      chiusi = salvate.chiusi;
      anteprime = { ...salvate.mappa, ...anteprime };
      avvisa();
    })();
  }
  await caricamento;
  return utente === io;
}

// [palacan-reparti1] le chat aziendali si sono aperte (si rileggono) o chiuse (via dalla memoria e dallo schermo)
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener(EVENTO_APERTE, () => { if (utente) { utente = null; prontoAnteprime().catch(() => {}); } });
  window.addEventListener(EVENTO_CHIUSE, () => { clearTimeout(attesa); utente = null; anteprime = {}; avvisa(); });
}

/** [palacan-reparti1] Tolti da quella chat: via anche la copia chiusa. */
export function dimenticaAnteprimaChiusa(roomId) {
  const id = idChat(roomId).toLowerCase();
  if (chiusi[id]) { delete chiusi[id]; salva(); }
  dimenticaAnteprima(roomId);
}

/** Testo da mostrare per un messaggio (una riga, al massimo MAX_TESTO caratteri), o null. */
export function testoAnteprima(messaggio, traduci) {
  const grezzo = (typeof traduci === 'function' ? traduci(messaggio?.text) : null) || messaggio?.text || messaggio?.body;
  if (typeof grezzo !== 'string') return null;
  const riga = grezzo.replace(/\s+/g, ' ').trim();
  if (!riga) return null;
  return riga.length > MAX_TESTO ? `${riga.slice(0, MAX_TESTO - 1)}…` : riga;
}

/**
 * Ricorda (o toglie, con ultimo = null) l'anteprima di una chat.
 * minuti: auto-eliminazione attiva della chat (null = nessuna).
 */
export async function ricordaAnteprima(roomId, ultimo, { minuti = null, mio = false, traduci = null, ora = Date.now() } = {}) {
  const id = idChat(roomId);
  if (!id || !(await prontoAnteprime())) return false;
  const testo = ultimo ? testoAnteprima(ultimo, traduci) : null;
  if (!testo) {
    if (!anteprime[id]) return false;
    delete anteprime[id];
    salva();
    avvisa();
    return true;
  }
  const idMessaggio = String(ultimo.id ?? ultimo.client_msg_id ?? '');
  const prima = anteprime[id];
  if (prima && prima.id === idMessaggio && prima.testo === testo && prima.mio === Boolean(mio)) return false;
  const durata = Number.isInteger(minuti) && minuti > 0 ? minuti * MINUTO : null;
  const visto = prima && prima.id === idMessaggio ? prima.visto : ora;
  anteprime[id] = { id: idMessaggio, testo, mio: Boolean(mio), visto, scade: durata ? visto + durata : null };
  const chiavi = Object.keys(anteprime);
  if (chiavi.length > MAX_CHAT) {
    chiavi.sort((a, b) => (anteprime[a].visto || 0) - (anteprime[b].visto || 0));
    for (const k of chiavi.slice(0, chiavi.length - MAX_CHAT)) delete anteprime[k];
  }
  salva();
  avvisa();
  return true;
}

export function dimenticaAnteprima(roomId) {
  const id = idChat(roomId);
  if (!anteprime[id]) return;
  delete anteprime[id];
  salva();
  avvisa();
}

/** Anteprima ancora valida (non scaduta) di una chat, o null. */
export function anteprimaDi(roomId, ora = Date.now()) {
  const id = idChat(roomId);
  const a = anteprime[id];
  if (!a) return null;
  if (a.scade && ora >= a.scade) return null;
  try {
    if (utente && a.id && scadutiDi(utente, id).has(a.id)) return null;
  } catch (_) { /* registro non pronto */ }
  return a;
}

/** Per l'elenco: si ridisegna quando le anteprime cambiano e ogni 30 s (quelle a tempo scadono da sole). */
export function usaAnteprime() {
  const [, setGiro] = useState(0);
  useEffect(() => {
    const aggiorna = () => setGiro((n) => n + 1);
    prontoAnteprime().then(aggiorna).catch(() => {});
    window.addEventListener(EVENTO_ANTEPRIME, aggiorna);
    const timer = setInterval(aggiorna, 30 * 1000);
    return () => {
      window.removeEventListener(EVENTO_ANTEPRIME, aggiorna);
      clearInterval(timer);
    };
  }, []);
  return anteprimaDi;
}

export function _azzeraAnteprime() {
  clearTimeout(attesa);
  utente = null;
  anteprime = {};
  caricamento = null;
}
