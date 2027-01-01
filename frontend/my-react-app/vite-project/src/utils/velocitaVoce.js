// src/utils/velocitaVoce.js  [palacan-foto1]
// Velocita' di ascolto dei vocali: 1, 1,5 o 2 volte. Una per tutti, ricordata su questo dispositivo.
import { useSyncExternalStore } from 'react';

export const VELOCITA = [1, 1.5, 2];
const CHIAVE = 'palacan_velocita_voce';
const ascolta = new Set();
let scelta = null;
export function velocita() {
  if (scelta === null) {
    try { scelta = Number(localStorage.getItem(CHIAVE)); } catch (_) { scelta = 1; }
    if (!VELOCITA.includes(scelta)) scelta = 1;
  }
  return scelta;
}
export function prossimaVelocita() {
  scelta = VELOCITA[(VELOCITA.indexOf(velocita()) + 1) % VELOCITA.length];
  try { localStorage.setItem(CHIAVE, String(scelta)); } catch (_) { /* vale per questa pagina */ }
  ascolta.forEach((f) => f());
  return scelta;
}
export const useVelocita = () => useSyncExternalStore((f) => { ascolta.add(f); return () => ascolta.delete(f); }, velocita);
