// src/utils/temaAzienda.js  [palacan-azienda58]
//
// L'aspetto delle aziende: mette su <html> la classe "az-tema" (i colori sono in src/styles/azienda.css), il modo chiaro o
// scuro e le tinte del colore scelto dall'amministratore. Il modo si ricorda solo su questo dispositivo: "auto" segue il
// sistema. Senza un'azienda aperta non resta niente: l'app personale non cambia.
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { coloreAzienda, mettiTinte, tinteDi } from './coloreAzienda';

const VOCE = 'palacan_aspetto_azienda';
export const ASPETTI = ['auto', 'chiaro', 'scuro'];
const ascoltatori = new Set();
let scelto = null;

const sistema = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null);
export function aspetto() {
  if (!scelto) {
    try { const v = localStorage.getItem(VOCE); scelto = ASPETTI.includes(v) ? v : 'auto'; } catch (_) { scelto = 'auto'; }
  }
  return scelto;
}
export function impostaAspetto(nuovo) {
  scelto = ASPETTI.includes(nuovo) ? nuovo : 'auto';
  try { localStorage.setItem(VOCE, scelto); } catch (_) { /* vale finche' la pagina e' aperta */ }
  ascoltatori.forEach((f) => f());
}
/** "chiaro" o "scuro": quello scelto, oppure quello del sistema. */
export const modoAttuale = () => (aspetto() === 'auto' ? (sistema()?.matches ? 'scuro' : 'chiaro') : aspetto());

const segui = (f) => {
  ascoltatori.add(f);
  const m = sistema();
  m?.addEventListener?.('change', f);
  return () => { ascoltatori.delete(f); m?.removeEventListener?.('change', f); };
};
export const useAspetto = () => useSyncExternalStore(segui, aspetto);

export function usaTemaAzienda(attivo, colore) {
  const modo = useSyncExternalStore(segui, modoAttuale);
  useLayoutEffect(() => {
    if (!attivo) return undefined;
    const h = document.documentElement;
    const tinte = tinteDi(colore || coloreAzienda());
    h.classList.add('az-tema');
    h.dataset.azModo = modo;
    mettiTinte(tinte);
    return () => {
      h.classList.remove('az-tema');
      delete h.dataset.azModo;
      Object.keys(tinte).forEach((k) => h.style.removeProperty(`--az-${k}`));
    };
  }, [attivo, modo, colore]);
}

/** [palacan-notte1] il riquadro delle emoji (prima sempre bianco): chiaro solo in un'azienda in modo chiaro, l'app personale e' scura. */
export const temaEmoji = () => (document.documentElement.dataset.azModo === 'chiaro' ? 'light' : 'dark');

export function _azzeraAspetto() { scelto = null; }
