// src/utils/gestiBolla.js  [palacan-ui2]
//
// Gesti sulla bolla di un messaggio, come in iMessage, WhatsApp e Telegram:
//   - tieni premuto (o tasto destro sul computer)  -> menu del messaggio (reazioni rapide + azioni)
//   - scorri verso destra                          -> rispondi
//   - doppio tocco                                  -> reazione rapida (cuore)
// Il tocco semplice non fa niente: nessuna sorpresa. Lo scorrimento verticale della chat resta libero
// (la bolla ha touch-action: pan-y, vedi palacan-tema.css).
import { useRef, useState, useCallback } from 'react';
import { tocco } from './tocco';  // [palacan-suoni1] vibra anche su iPhone

export const DURATA_PRESSIONE_MS = 420;
export const SOGLIA_RISPOSTA_PX = 64;
export const MAX_SCORRIMENTO_PX = 84;
export const TOLLERANZA_PX = 10;
export const DOPPIO_TOCCO_MS = 300;

/** Logica pura dello scorrimento: quanto spostare la bolla e se a fine gesto si risponde. */
export function calcolaScorrimento(dx, dy) {
  if (dx <= 0 || Math.abs(dy) > Math.abs(dx)) return { spostamento: 0, rispondi: false };
  const spostamento = Math.min(dx, MAX_SCORRIMENTO_PX);
  return { spostamento, rispondi: dx >= SOGLIA_RISPOSTA_PX };
}

export function usaGestiBolla({ attivo = true, onTieniPremuto, onRispondi, onDoppioTocco } = {}) {
  const inizio = useRef(null);
  const timer = useRef(null);
  const premuto = useRef(false);
  const ultimoTocco = useRef(0);
  const [spostamento, setSpostamento] = useState(0);

  const ferma = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const apriMenu = useCallback((elemento) => {
    premuto.current = true;
    ferma();
    tocco(10);  // [palacan-suoni1] Android: vibrazione; iPhone: tocco dell'interruttore nativo
    if (typeof onTieniPremuto === 'function') onTieniPremuto(elemento ? elemento.getBoundingClientRect() : null);
  }, [ferma, onTieniPremuto]);

  const onPointerDown = useCallback((e) => {
    if (e.button) premuto.current = false;  // [palacan-app70] tasto destro: dopo aver chiuso il menu con Esc non si riapriva piu'
    if (!attivo || (e.button !== undefined && e.button !== 0)) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('button, a, input, textarea')) return;
    premuto.current = false;
    const elemento = e.currentTarget;
    inizio.current = { x: e.clientX, y: e.clientY };
    ferma();
    timer.current = setTimeout(() => apriMenu(elemento), DURATA_PRESSIONE_MS);
  }, [attivo, apriMenu, ferma]);

  const onPointerMove = useCallback((e) => {
    if (!inizio.current) return;
    const dx = e.clientX - inizio.current.x;
    const dy = e.clientY - inizio.current.y;
    if (Math.abs(dx) > TOLLERANZA_PX || Math.abs(dy) > TOLLERANZA_PX) ferma();
    if (typeof onRispondi === 'function' && !premuto.current) setSpostamento(calcolaScorrimento(dx, dy).spostamento);
  }, [ferma, onRispondi]);

  const fine = useCallback((e, annullato = false) => {
    ferma();
    const partenza = inizio.current;
    inizio.current = null;
    setSpostamento(0);
    if (!partenza || annullato || premuto.current) return;
    const { rispondi } = calcolaScorrimento(e.clientX - partenza.x, e.clientY - partenza.y);
    if (rispondi && typeof onRispondi === 'function') {
      premuto.current = true;  // il clic che segue non conta come tocco
      tocco(12);  // [palacan-suoni1]
      onRispondi();
    }
  }, [ferma, onRispondi]);

  const onClick = useCallback((e) => {
    if (premuto.current) {  // dopo una pressione lunga o uno scorrimento il clic non vale
      premuto.current = false;
      return;
    }
    if (!attivo || (e.target && typeof e.target.closest === 'function' && e.target.closest('button, a, input, textarea'))) return;
    const adesso = Date.now();
    if (adesso - ultimoTocco.current < DOPPIO_TOCCO_MS) {
      ultimoTocco.current = 0;
      if (typeof onDoppioTocco === 'function') { tocco(14); onDoppioTocco(); }  // [palacan-suoni1]
      return;
    }
    ultimoTocco.current = adesso;
  }, [attivo, onDoppioTocco]);

  const onContextMenu = useCallback((e) => {
    if (!attivo) return;
    e.preventDefault();
    if (!premuto.current) apriMenu(e.currentTarget);
  }, [attivo, apriMenu]);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e) => fine(e),
    onPointerCancel: (e) => fine(e, true),
    onClick,
    onContextMenu,
    spostamento,
    stile: spostamento ? { transform: `translateX(${spostamento}px)`, transition: 'none' } : undefined,
  };
}
