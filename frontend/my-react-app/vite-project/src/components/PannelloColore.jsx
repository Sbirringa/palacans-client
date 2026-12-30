// src/components/PannelloColore.jsx  [palacan-colori2]
//
// Il pannello con tutti i colori: riquadro (saturazione e luce), striscia della tonalita', codice e contagocce. Dito, mouse
// e tastiera. Mentre si sceglie cambia tutta l'app, solo per chi sceglie: gli altri la vedono quando si salva.
import { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';
import { daHsv, inHsv, eEsadecimale } from '../utils/tinteDaColore';

const stringi = (x) => Math.min(1, Math.max(0, x));

export default function PannelloColore({ inizio, testi: x, onProva, onSalva, onAnnulla, salva = false }) {
  const [c, setC] = useState(() => inHsv(inizio));
  const [scritto, setScritto] = useState(null);  // il codice mentre lo si scrive
  const riquadro = useRef(null);
  const hex = daHsv(c);
  const provaRef = useRef(onProva);
  provaRef.current = onProva;
  useEffect(() => {
    const giro = requestAnimationFrame(() => provaRef.current(hex));  // al massimo una volta per fotogramma
    return () => cancelAnimationFrame(giro);
  }, [hex]);

  const daPunto = (e) => {
    const r = riquadro.current.getBoundingClientRect();
    if (!r.width) return;
    setScritto(null);
    setC((v) => ({ ...v, s: stringi((e.clientX - r.left) / r.width), v: 1 - stringi((e.clientY - r.top) / r.height) }));
  };
  const daTasti = (e) => {
    const passo = e.shiftKey ? 0.1 : 0.02;
    const [s, v] = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] }[e.key] || [];
    if (s === undefined) return;
    e.preventDefault();
    setScritto(null);
    setC((p) => ({ ...p, s: stringi(p.s + s), v: stringi(p.v + v) }));
  };
  const scrivi = (testo) => {
    const codice = `#${testo.replace(/[^0-9A-Fa-f]/g, '').slice(0, 6)}`.toUpperCase();
    setScritto(codice);
    if (eEsadecimale(codice)) setC(inHsv(codice));
  };
  const contagocce = async () => {
    try { scrivi((await new window.EyeDropper().open()).sRGBHex); setScritto(null); } catch (_) { /* chiuso senza scegliere */ }
  };

  return (
    <div className="az-pannello-colore" role="group" aria-label={x.tutti} style={{ '--tono': daHsv({ h: c.h, s: 1, v: 1 }), '--ora': hex }}>
      <div
        ref={riquadro} className="az-riquadro-colore" role="slider" tabIndex={0} aria-label={x.intensita}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.s * 100)} aria-valuetext={`${Math.round(c.s * 100)}%, ${Math.round(c.v * 100)}%`}
        onKeyDown={daTasti}
        onPointerDown={(e) => { if (e.button > 0) return; e.currentTarget.setPointerCapture?.(e.pointerId); daPunto(e); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture?.(e.pointerId)) daPunto(e); }}
      >
        <i style={{ left: `${c.s * 100}%`, top: `${(1 - c.v) * 100}%` }} aria-hidden="true" />
      </div>
      <input
        className="az-striscia-colore" type="range" min="0" max="359" value={Math.round(c.h) % 360} aria-label={x.tono}
        onChange={(e) => { setScritto(null); setC((v) => ({ ...v, h: Number(e.target.value) })); }}
      />
      <div className="az-codice-colore">
        <span aria-hidden="true" />
        <input
          type="text" name="codice_colore" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label={x.codice}
          value={scritto ?? hex} onChange={(e) => scrivi(e.target.value)} onBlur={() => setScritto(null)}
        />
        {'EyeDropper' in window && <button type="button" onClick={contagocce} aria-label={x.contagocce} title={x.contagocce}><Pipette size={20} aria-hidden="true" /></button>}
      </div>
      <p>{x.prova}</p>
      <div className="az-piede">
        <button type="button" className="az-bottone az-quieto" onClick={onAnnulla} disabled={salva}>{x.annulla}</button>
        <button type="button" className="az-bottone" onClick={() => onSalva(hex)} disabled={salva}>{x.usa}</button>
      </div>
    </div>
  );
}
