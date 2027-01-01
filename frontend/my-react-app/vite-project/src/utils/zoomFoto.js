// src/utils/zoomFoto.js  [palacan-foto1]
// Ingrandire una foto a tutto schermo: due dita, doppio tocco o doppio clic, rotella. Ingrandita si sposta col dito o col mouse.
import { useCallback, useEffect, useRef, useState } from 'react';

export const MASSIMO = 6;
export const DOPPIO = 2.5;
const fermo = { s: 1, x: 0, y: 0 };

/** Nuova posizione ingrandendo verso il punto (px, py), misurato dal centro del riquadro. */
export function verso(v, s, px, py) {
  const n = Math.min(MASSIMO, Math.max(1, s));
  if (n === 1) return fermo;
  const k = n / v.s;
  return { s: n, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
}

/** Mai trascinare la foto fuori dallo schermo. */
export function dentro(v, foto, riquadro) {
  const lim = (lato, spazio) => Math.max(0, (lato * v.s - spazio) / 2);
  const [mx, my] = [lim(foto.w, riquadro.w), lim(foto.h, riquadro.h)];
  return { s: v.s, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
}

export function useZoom() {
  const box = useRef(null);
  const foto = useRef(null);
  const dita = useRef(new Map());
  const prima = useRef(null);
  const ultimoTocco = useRef(0);
  const [v, setV] = useState(fermo);
  const ora = useRef(v);
  ora.current = v;
  const metti = useCallback((n) => {
    const b = box.current;
    const f = foto.current;
    const q = b && f ? dentro(n, { w: f.offsetWidth, h: f.offsetHeight }, { w: b.clientWidth, h: b.clientHeight }) : n;
    ora.current = q;
    setV(q);
  }, []);
  const punto = (e) => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  const alterna = useCallback((e) => { const [x, y] = punto(e); metti(ora.current.s > 1 ? fermo : verso(ora.current, DOPPIO, x, y)); }, [metti]);

  useEffect(() => {  // la rotella va fermata davvero (passive: false), altrimenti ingrandisce tutta la pagina
    const b = box.current;
    if (!b) return undefined;
    const gira = (e) => { e.preventDefault(); const [x, y] = punto(e); metti(verso(ora.current, ora.current.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), x, y)); };
    b.addEventListener('wheel', gira, { passive: false });
    return () => b.removeEventListener('wheel', gira);
  }, [metti]);

  const misura = () => { const p = [...dita.current.values()]; return { d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1, c: [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] }; };
  const giu = (e) => {
    if (e.button) return;
    dita.current.set(e.pointerId, punto(e));
    if (dita.current.size === 2) prima.current = { ...misura(), v: ora.current };
    else if (ora.current.s > 1) e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const muovi = (e) => {
    const da = dita.current.get(e.pointerId);
    if (!da) return;
    const a = punto(e);
    dita.current.set(e.pointerId, a);
    if (dita.current.size === 2 && prima.current) {
      const m = misura();
      const n = verso(prima.current.v, prima.current.v.s * (m.d / prima.current.d), ...prima.current.c);
      metti({ s: n.s, x: n.x + m.c[0] - prima.current.c[0], y: n.y + m.c[1] - prima.current.c[1] });
    } else if (dita.current.size === 1 && ora.current.s > 1) metti({ s: ora.current.s, x: ora.current.x + a[0] - da[0], y: ora.current.y + a[1] - da[1] });
  };
  const su = (e) => {
    const era = dita.current.size;
    dita.current.delete(e.pointerId);
    if (dita.current.size < 2) prima.current = null;
    if (era !== 1 || e.pointerType !== 'touch' || e.type !== 'pointerup') return;
    const t = e.timeStamp;  // doppio tocco: il telefono non manda "dblclick" quando lo zoom della pagina e' fermo
    if (t - ultimoTocco.current < 300) { ultimoTocco.current = 0; alterna(e); } else ultimoTocco.current = t;
  };
  return {
    box, foto, ingrandita: v.s > 1,
    stile: { transform: `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.s})`, transition: dita.current.size ? 'none' : undefined },
    gesti: { onPointerDown: giu, onPointerMove: muovi, onPointerUp: su, onPointerCancel: su, onDoubleClick: (e) => { if (e.nativeEvent.pointerType !== 'touch') alterna(e); } },
  };
}
