// src/components/BarraNav.jsx  [palacan-dic25]
//
// La barra delle voci in alto, uguale sulla home e su tutte le pagine pubbliche, su computer e su telefono:
// Home, Chi siamo, le altre pagine, Privacy e Termini, sempre visibili (niente menu da aprire). Se non ci stanno tutte, la barra
// scorre di lato: col dito, con la rotella del mouse o con il trackpad; ai bordi le voci sfumano per far capire che
// ce ne sono altre. All'apertura la voce della pagina in cui sei viene portata al centro.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BRAND, SPETTRO, FONT } from './palacanBrand';

// tutte le voci, nell'ordine del sito
export function vociNav(t) {
  return [
    { label: t.nav.home, href: '/' },
    { label: t.nav.about, href: '/chi-siamo' },  // [palacan-dic29] subito dopo Home
    { label: t.nav.security, href: '/sicurezza' },
    { label: t.nav.technology, href: '/tecnologia' },
    { label: t.nav.openSource, href: '/open-source' },
    { label: t.nav.documents, href: '/documenti' },
    { label: t.nav.ecosystem, href: '/ecosistema' },
    { label: t.nav.faq, href: '/faq' },
    { label: t.nav.privacy, href: '/privacy' },
    { label: t.nav.terms, href: '/termini' },
  ];
}

// sfumatura ai bordi solo dove ci sono altre voci nascoste
export function mascheraBordi(sinistra, destra) {
  if (!sinistra && !destra) return 'none';
  return `linear-gradient(to right, ${sinistra ? 'transparent' : '#000'} 0, #000 28px, #000 calc(100% - 28px), ${destra ? 'transparent' : '#000'} 100%)`;
}

export default function BarraNav({ voci, idEvidenza = 'barra-nav' }) {
  const rif = useRef(null);
  const [sopra, setSopra] = useState(null);
  const [bordi, setBordi] = useState({ sinistra: false, destra: false });
  const { pathname } = useLocation();

  const aggiorna = useCallback(() => {
    const el = rif.current;
    if (!el) return;
    const sinistra = el.scrollLeft > 2;
    const destra = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setBordi((b) => (b.sinistra === sinistra && b.destra === destra ? b : { sinistra, destra }));
  }, []);

  // la voce della pagina aperta al centro della barra (senza muovere la pagina), anche dopo un cambio di pagina
  useEffect(() => {
    const el = rif.current;
    if (!el) return;
    const attiva = el.querySelector('[aria-current="page"]');
    if (attiva && el.scrollWidth > el.clientWidth) {
      const ra = attiva.getBoundingClientRect();
      const rb = el.getBoundingClientRect();
      el.scrollLeft = Math.max(0, el.scrollLeft + (ra.left - rb.left) - (rb.width - ra.width) / 2);
    }
    aggiorna();
  }, [pathname, aggiorna]);

  useEffect(() => {
    const el = rif.current;
    if (!el) return undefined;
    // rotella del mouse verticale = scorrimento della barra, solo se la barra scorre
    const rotella = (e) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', rotella, { passive: false });
    window.addEventListener('resize', aggiorna);
    return () => {
      el.removeEventListener('wheel', rotella);
      window.removeEventListener('resize', aggiorna);
    };
  }, [aggiorna, voci.length]);

  const maschera = mascheraBordi(bordi.sinistra, bordi.destra);
  return (
    <nav aria-label="Main" className="w-fit min-w-0 max-w-full">
      <style>{'.barra-nav-scorri{scrollbar-width:none}.barra-nav-scorri::-webkit-scrollbar{display:none}'}</style>
      <div
        className="rounded-full"
        style={{ background: 'rgba(243,241,236,0.03)', boxShadow: `inset 0 0 0 1px ${BRAND.linea}`, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
      >
        <div
          ref={rif}
          onScroll={aggiorna}
          className="barra-nav-scorri overflow-x-auto overscroll-x-contain rounded-full"
          style={{ maskImage: maschera, WebkitMaskImage: maschera }}
        >
          <ul className="flex w-max items-center p-1" onMouseLeave={() => setSopra(null)}>
            {voci.map((v) => (
              <li key={v.href} className="relative" onMouseEnter={() => setSopra(v.href)}>
                <NavLink
                  to={v.href}
                  end
                  onFocus={(e) => { setSopra(v.href); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                  className="relative block whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] outline-none focus-visible:ring-1"
                  style={{ fontFamily: FONT, '--tw-ring-color': BRAND.luce }}
                >
                  {({ isActive }) => (
                    <>
                      {(sopra === v.href || (sopra === null && isActive)) && (
                        <motion.span
                          layoutId={idEvidenza}
                          className="absolute inset-0 rounded-full"
                          style={{ background: isActive ? 'rgba(243,241,236,0.1)' : 'rgba(243,241,236,0.07)' }}
                          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                        />
                      )}
                      <span className="relative" style={{ color: isActive || sopra === v.href ? BRAND.luce : BRAND.nebbia, transition: 'color .2s' }}>{v.label}</span>
                      {isActive && <span aria-hidden="true" className="absolute bottom-[4px] left-1/2 h-px w-4 -translate-x-1/2" style={{ background: SPETTRO }} />}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  );
}
