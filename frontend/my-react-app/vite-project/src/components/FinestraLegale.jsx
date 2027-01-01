// src/components/FinestraLegale.jsx  [palacan-consenso1]
//
// Termini o Privacy in una finestra sopra la registrazione, con gli stessi testi delle pagine pubbliche (testiLegali.js).
// A tutto schermo sul cellulare, al centro sul PC. Si chiude con il pulsante, con Esc o toccando fuori.
import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BRAND, FONT } from './palacanBrand';
import { DATA_TESTI_LEGALI, TITOLARE, useTestiLegali } from '../public/testiLegali';

export default function FinestraLegale({ pagina, testoChiudi, onChiudi }) {
  const testi = useTestiLegali();
  const p = testi[pagina];
  const riquadro = React.useRef(null);
  const chiudi = React.useRef(onChiudi);
  chiudi.current = onChiudi;

  React.useEffect(() => {
    riquadro.current?.focus();
    const tasti = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); chiudi.current(); return; }
      if (e.key !== 'Tab' || !riquadro.current) return;
      const voci = [...riquadro.current.querySelectorAll('button, a[href]')];  // il fuoco non esce dalla finestra
      const [prima, ultima] = [voci[0], voci[voci.length - 1]];
      const qui = document.activeElement;
      if (e.shiftKey && (qui === prima || qui === riquadro.current)) { e.preventDefault(); ultima.focus(); }
      else if (!e.shiftKey && qui === ultima) { e.preventDefault(); prima.focus(); }
    };
    document.addEventListener('keydown', tasti, true);
    return () => document.removeEventListener('keydown', tasti, true);
  }, []);

  return createPortal(
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[130] flex items-stretch justify-center sm:items-center sm:p-6"
      style={{ background: 'rgba(5,6,11,0.72)', fontFamily: FONT }}
      onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onChiudi(); }}
    >
      <div
        ref={riquadro}
        role="dialog"
        aria-modal="true"
        aria-labelledby="finestra-legale-titolo"
        tabIndex={-1}
        className="flex w-full flex-col outline-none sm:max-h-[86vh] sm:max-w-[680px] sm:rounded-3xl"
        style={{ background: '#0F111B', color: BRAND.luce, boxShadow: `inset 0 0 0 1px ${BRAND.linea}, 0 30px 90px rgba(0,0,0,0.6)`, paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 px-6 py-4 sm:px-8" style={{ boxShadow: `inset 0 -1px 0 ${BRAND.linea}` }}>
          <h2 id="finestra-legale-titolo" className="text-[20px]" style={{ fontWeight: 400, letterSpacing: '-0.02em' }}>{p.title}</h2>
          <button type="button" onClick={onChiudi} aria-label={testoChiudi} className="pa-focus inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/[0.06]" style={{ color: BRAND.luce }}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="pa-pannello min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6 text-[15px] leading-[1.7] sm:px-8" style={{ color: 'rgba(243,241,236,0.86)' }}>
          <p className="text-[13px]" style={{ color: BRAND.nebbia }}>{`${testi.updated}: ${DATA_TESTI_LEGALI.split('-').reverse().join('/')}`}</p>
          {p.sections.map((s) => (
            <section key={s.key} className="mt-7 space-y-3">
              <h3 className="text-[17px]" style={{ color: BRAND.luce, fontWeight: 500 }}>{s.title}</h3>
              {(s.paragraphs || []).map((r) => <p key={r}>{r}</p>)}
              {s.key === 'controller' && TITOLARE.email ? <p>{testi.contactLabel}: <a href={`mailto:${TITOLARE.email}`} className="underline underline-offset-[3px]">{TITOLARE.email}</a></p> : null}
              {s.items ? <ul className="list-disc space-y-2 pl-5">{s.items.map((r) => <li key={r}>{r}</li>)}</ul> : null}
              {s.after ? <p>{s.after}</p> : null}
            </section>
          ))}
        </div>
        <div className="shrink-0 px-6 py-4 sm:px-8" style={{ boxShadow: `inset 0 1px 0 ${BRAND.linea}` }}>
          <button type="button" onClick={onChiudi} className="pa-focus w-full rounded-full px-5 py-3 text-[15px] font-medium" style={{ background: BRAND.luce, color: BRAND.abisso }}>{testoChiudi}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
