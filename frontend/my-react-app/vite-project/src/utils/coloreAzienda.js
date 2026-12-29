// src/utils/coloreAzienda.js  [palacan-colore1]
//
// Il colore dell'insegna dell'azienda: uno di cinque, scelto dall'amministratore. Il server conosce solo il nome del colore.
// L'ultimo visto resta su questo dispositivo (solo il nome del colore), cosi' la schermata nasce gia' giusta e anche
// l'accesso ha il colore dell'azienda. Tutti e cinque sono chiari: la scritta scura si legge sempre (tests/colore1Azienda).
import { useEffect, useSyncExternalStore } from 'react';

export const COLORI_AZIENDA = { acqua: '#8ED8D5', pesca: '#FFC29A', glicine: '#C6C4FF', lime: '#D4E86B', sabbia: '#E6DAC4' };
export const COLORE_INIZIALE = 'acqua';
const VOCE = 'palacan_colore_azienda';
const OGNI = 60_000;
const valido = (c) => (Object.hasOwn(COLORI_AZIENDA, String(c)) ? c : COLORE_INIZIALE);

let attuale = null;
let ultima = { token: null, quando: 0 };
const ascoltatori = new Set();

export function coloreAzienda() {
  if (!attuale) {
    try { attuale = valido(localStorage.getItem(VOCE)); } catch (_) { attuale = COLORE_INIZIALE; }
  }
  return attuale;
}

/** null o un nome sconosciuto (azienda che non ha scelto): il colore iniziale. */
export function ricordaColore(colore) {
  const nuovo = valido(colore);
  try { localStorage.setItem(VOCE, nuovo); } catch (_) { /* resta in memoria */ }
  if (nuovo === attuale) return;
  attuale = nuovo;
  ascoltatori.forEach((f) => f());
}

export const stileColore = (colore) => ({ '--az-campo': COLORI_AZIENDA[valido(colore)] });

const segui = (f) => { ascoltatori.add(f); return () => ascoltatori.delete(f); };

/** Il colore da mostrare. Con token e chiedi lo rilegge dal server, al massimo una volta al minuto. */
export function useColoreAzienda(token = null, chiedi = null) {
  const colore = useSyncExternalStore(segui, coloreAzienda);
  useEffect(() => {
    if (!token || !chiedi) return;
    if (ultima.token === token && Date.now() - ultima.quando < OGNI) return;
    ultima = { token, quando: Date.now() };
    chiedi(token).then((r) => { if (r && 'colore' in r && ultima.token === token) ricordaColore(r.colore); }).catch(() => {});
  }, [token, chiedi]);
  return colore;
}

export function _azzeraColore() { attuale = null; ultima = { token: null, quando: 0 }; }
