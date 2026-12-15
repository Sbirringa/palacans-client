// src/utils/suoniMessaggi.js  [palacan-suoni1]
//
// Suoni e vibrazione dei messaggi anche nel browser (senza file audio: Web Audio, niente da scaricare).
//   - messaggio in arrivo in un'altra chat (o con la scheda in secondo piano): due note morbide + vibrazione breve;
//   - messaggio in arrivo nella chat aperta: una nota sola, piu' bassa;
//   - messaggio inviato: un "tic" leggero;
//   - mai nelle chat silenziate; al massimo un suono ogni 1,2 secondi (una raffica di messaggi non diventa un concerto);
//   - interruttori "Suoni dei messaggi" e "Vibrazione" nel menu dell'account (salvati sul dispositivo).
// Limiti dei browser: si sente solo dopo il primo tocco sulla pagina; la vibrazione vera esiste su Android (Chrome); su
// iPhone si usa il tocco dell'interruttore nativo (utils/tocco.js), solo subito dopo un gesto; con l'app chiusa servono
// le notifiche push (passo separato).
import { useEffect, useRef, useState } from 'react';
import { tocco, toccoDisponibile } from './tocco';

const CHIAVE = 'palacan_suoni_v1';
export const EVENTO_PREFERENZE = 'palacan:suoni-cambiati';
const PAUSA_MS = 1200;
const RECENTE_MS = 2 * 60 * 1000;

export function leggiPreferenze() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
    return { suoni: v?.suoni !== false, vibrazione: v?.vibrazione !== false };
  } catch (_) {
    return { suoni: true, vibrazione: true };
  }
}

export function salvaPreferenze(nuove) {
  const p = { ...leggiPreferenze(), ...nuove };
  try { localStorage.setItem(CHIAVE, JSON.stringify(p)); } catch (_) { /* resta per questa pagina */ }
  try { window.dispatchEvent(new CustomEvent(EVENTO_PREFERENZE, { detail: p })); } catch (_) { /* prove */ }
  return p;
}

export function usaPreferenzeSuoni() {
  const [p, setP] = useState(leggiPreferenze);
  useEffect(() => {
    const aggiorna = () => setP(leggiPreferenze());
    window.addEventListener(EVENTO_PREFERENZE, aggiorna);
    window.addEventListener('storage', aggiorna);
    return () => {
      window.removeEventListener(EVENTO_PREFERENZE, aggiorna);
      window.removeEventListener('storage', aggiorna);
    };
  }, []);
  return [p, (nuove) => setP(salvaPreferenze(nuove))];
}

export const vibrazioneDisponibile = () => toccoDisponibile();

let contesto = null;
let sbloccoPronto = false;
let ultimoSuono = 0;

function prendiContesto() {
  if (contesto) return contesto;
  // [palacan-suoni2] [palacan-notifiche9c] prima del primo tocco o tasto sulla pagina il browser non lascia partire l'audio (e scrive l'avviso
  // "AudioContext was not allowed to start"): l'audio si crea solo dopo il primo gesto, prima si resta in silenzio.
  if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  const Classe = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!Classe) return null;
  try { contesto = new Classe(); } catch (_) { contesto = null; }
  return contesto;
}

function installaSblocco() {
  if (sbloccoPronto || typeof window === 'undefined') return;
  sbloccoPronto = true;
  const sblocca = () => {
    const c = prendiContesto();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', sblocca, { capture: true, passive: true });
  window.addEventListener('keydown', sblocca, { capture: true });
}

function nota(c, frequenza, inizio, durata, volume) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequenza;
  gain.gain.setValueAtTime(0, inizio);
  gain.gain.linearRampToValueAtTime(volume, inizio + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, inizio + durata);
  osc.connect(gain).connect(c.destination);
  osc.start(inizio);
  osc.stop(inizio + durata + 0.02);
}

export const SUONI = Object.freeze({
  arrivo: { note: [[880, 0, 0.16, 0.12], [1175, 0.12, 0.22, 0.1]], vibra: [70] },
  arrivo_aperta: { note: [[660, 0, 0.14, 0.06]], vibra: null },
  inviato: { note: [[1320, 0, 0.06, 0.04]], vibra: null },
});

/** Suona (se permesso). Restituisce true se ha suonato o vibrato. */
export function suonaMessaggio(tipo, { ora = Date.now(), preferenze = leggiPreferenze() } = {}) {
  const s = SUONI[tipo];
  if (!s || ora - ultimoSuono < PAUSA_MS) return false;
  let fatto = false;
  if (preferenze.suoni) {
    const c = prendiContesto();
    if (c) {
      if (c.state === 'suspended') c.resume().catch(() => {});
      try {
        const t0 = c.currentTime + 0.02;
        for (const [f, dopo, durata, volume] of s.note) nota(c, f, t0 + dopo, durata, volume);
        fatto = true;
      } catch (_) { /* audio non disponibile */ }
    }
  }
  if (preferenze.vibrazione && s.vibra && vibrazioneDisponibile() && tocco(s.vibra)) fatto = true;
  if (fatto) ultimoSuono = ora;
  return fatto;
}

export function _azzeraSuoni() {
  ultimoSuono = 0;
}

const idStanza = (s) => String((s && (s.id ?? s.room_id ?? s.roomId)) ?? '');
// [palacan-ios1] il messaggio provvisorio (id locale) e quello confermato dal server (id nuovo, stesso client_msg_id)
// sono LO STESSO messaggio: prima il cambio di id faceva suonare "inviato" due volte
const chiaveMessaggio = (m) => (m ? String(m.client_msg_id || m.clientMsgId || m.id || '') : '');
const nonLetti = (s) => Number(s?.unread_count ?? s?.unreadCount ?? 0) || 0;
const silenziata = (s) => Boolean(s?.notifications_muted ?? s?.notificationsMuted);
const mio = (m, io) => m?.type === 'self' || (io && String(m?.sender || '').toLowerCase() === String(io).toLowerCase());
const recente = (m, ora) => {
  const t = Date.parse(m?.created_at || m?.createdAt || '');
  return Number.isNaN(t) || ora - t < RECENTE_MS;
};

/**
 * Decide quale suono fare confrontando prima e dopo (funzione pura, per le prove).
 * prima/dopo: { stanzaAperta, ultimo: {id, ...} | null, nonLetti: { id: n } }
 */
export function sceltaSuono(prima, dopo, { io, stanze = [], nascosta = false, ora = Date.now() } = {}) {
  if (!prima) return null;
  if (prima.stanzaAperta === dopo.stanzaAperta && dopo.ultimo && prima.ultimo !== undefined
      && chiaveMessaggio(dopo.ultimo) !== chiaveMessaggio(prima.ultimo) && recente(dopo.ultimo, ora)) {  // [palacan-ios1]
    const aperta = stanze.find((s) => idStanza(s) === dopo.stanzaAperta);
    if (mio(dopo.ultimo, io)) return 'inviato';
    if (!silenziata(aperta)) return nascosta ? 'arrivo' : 'arrivo_aperta';
  }
  for (const s of stanze) {
    const id = idStanza(s);
    if (!id || id === dopo.stanzaAperta || silenziata(s)) continue;
    if (nonLetti(s) > (prima.nonLetti[id] ?? nonLetti(s))) return 'arrivo';
  }
  return null;
}

/** Hook per la Dashboard: suona quando arriva o parte un messaggio. */
export function usaSuoniMessaggi({ stanze, messaggi, stanzaAperta, io }) {
  const prima = useRef(null);
  useEffect(() => {
    const elenco = Array.isArray(stanze) ? stanze : [];
    const lista = Array.isArray(messaggi) ? messaggi : [];
    const aperta = stanzaAperta == null ? '' : String(stanzaAperta);
    const dopo = {
      stanzaAperta: aperta,
      // undefined = chat appena aperta, messaggi non ancora caricati: si prende la base senza suonare
      ultimo: lista.length ? lista[lista.length - 1] : (prima.current && prima.current.stanzaAperta === aperta ? prima.current.ultimo : undefined),
      nonLetti: Object.fromEntries(elenco.map((s) => [idStanza(s), nonLetti(s)])),
    };
    const base = prima.current && prima.current.stanzaAperta !== aperta ? { ...dopo, ultimo: undefined } : prima.current;
    const tipo = sceltaSuono(base, dopo, {
      io, stanze: elenco, nascosta: typeof document !== 'undefined' && document.visibilityState === 'hidden',
    });
    if (tipo) {
      installaSblocco();
      suonaMessaggio(tipo);
    }
    prima.current = dopo;
  }, [stanze, messaggi, stanzaAperta, io]);
}

if (typeof window !== 'undefined') installaSblocco();
