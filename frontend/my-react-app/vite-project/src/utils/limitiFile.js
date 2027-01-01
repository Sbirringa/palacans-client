// src/utils/limitiFile.js  [palacan-limiti2]
//
// Quanto si puo' mandare. I numeri li decide il proprietario dal suo pannello; qui si leggono dal server (senza accesso, sono
// uguali per tutti) e si tengono sul dispositivo. Senza rete valgono gli ultimi letti, la prima volta quelli di base.
import { useSyncExternalStore } from 'react';
import { API_URL } from '../apiService';

const BASE = { free: { file: 25, video: 50, invio: 200, mese_gb: 1 }, azienda: { file: 100, video: 100, invio: 500 } };
const CHIAVE = 'palacan_limiti_file';
const OGNI_MS = 5 * 60 * 1000;
const MB = 1024 * 1024;

const buono = (n, massimo) => Number.isInteger(n) && n >= 1 && n <= massimo;
/** Solo numeri sensati: una risposta strana non cambia niente. */
export function puliti(x) {
  const [f, a] = [x?.free, x?.azienda];
  if (!f || !a || ![f.file, f.video, a.file, a.video].every((n) => buono(n, 200)) || ![f.invio, a.invio].every((n) => buono(n, 2000)) || !buono(f.mese_gb, 1000)) return null;
  return { free: { file: f.file, video: f.video, invio: f.invio, mese_gb: f.mese_gb }, azienda: { file: a.file, video: a.video, invio: a.invio } };
}
function salvati() {
  try { return puliti(JSON.parse(localStorage.getItem(CHIAVE))); } catch (_) { return null; }
}

let attuali = salvati() || BASE;
let ultima = 0;
const ascolto = new Set();

export const limitiFile = () => attuali;
export const useLimitiFile = () => useSyncExternalStore((f) => { ascolto.add(f); return () => ascolto.delete(f); }, limitiFile, limitiFile);
export const limiteMese = () => attuali.free.mese_gb * 1024 * MB;

/** Chiede i numeri al server, al massimo ogni 5 minuti. Mai un errore. */
export async function aggiornaLimiti(adesso = Date.now()) {
  if (adesso - ultima < OGNI_MS) return attuali;
  ultima = adesso;
  try {
    const r = await fetch(`${API_URL}/file/limiti`, { credentials: 'omit' });
    const nuovi = r.ok ? puliti(await r.json()) : null;
    if (nuovi && JSON.stringify(nuovi) !== JSON.stringify(attuali)) {
      attuali = nuovi;
      try { localStorage.setItem(CHIAVE, JSON.stringify(nuovi)); } catch (_) { /* memoria bloccata */ }
      ascolto.forEach((f) => f());
    }
    if (!nuovi) ultima = 0;
  } catch (_) {
    ultima = 0;  // senza rete: si riprova alla prossima occasione
  }
  return attuali;
}
