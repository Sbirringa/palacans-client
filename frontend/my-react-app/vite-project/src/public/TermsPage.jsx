// frontend/src/public/TermsPage.jsx  [palacan-dic12]
//
// Termini di utilizzo in 5 lingue (testiLegali.js): eta' minima 16 anni, account e chiavi, cosa non e' permesso,
// aziende, codice pubblico, responsabilita', legge applicabile. Prima erano solo in italiano e generici.
// [palacan-consenso3] due documenti: uso personale (/termini) e aziende (/termini?per=aziende).
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';  // [palacan-consenso3]
import { BRAND } from '../components/palacanBrand';
import PublicLayout from './PublicLayout';
import PaginaLegale from './PaginaLegale';
import { useTestiLegali, TESTI_LEGALI } from './testiLegali';

const SCELTA = {
  en: ['Personal use', 'Companies'], it: ['Uso personale', 'Aziende'], fr: ['Usage personnel', 'Entreprises'], es: ['Uso personal', 'Empresas'], de: ['Private Nutzung', 'Unternehmen'],
};

export default function TermsPage() {
  const vai = useNavigate();
  const aziende = new URLSearchParams(useLocation().search).get('per') === 'aziende';
  const testi = useTestiLegali();
  const lingua = Object.keys(TESTI_LEGALI).find((l) => TESTI_LEGALI[l] === testi) || 'en';
  return (
    <PublicLayout>
      <div className="not-prose" role="group" aria-label={testi.terms.title} style={{ display: 'inline-flex', padding: 4, marginBottom: 32, borderRadius: 999, boxShadow: `inset 0 0 0 1px ${BRAND.linea}` }}>
        {SCELTA[lingua].map((nome, i) => {
          const scelta = aziende === (i === 1);
          return (
            <button
              key={nome} type="button" aria-pressed={scelta} className="pl-focus"
              onClick={() => vai(i === 1 ? '/termini?per=aziende' : '/termini', { replace: true, preventScrollReset: true })}
              style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, fontSize: 15, background: scelta ? BRAND.luce : 'transparent', color: scelta ? BRAND.abisso : BRAND.nebbia }}
            >{nome}</button>
          );
        })}
      </div>
      <PaginaLegale testi={testi} pagina={aziende ? 'termsCompany' : 'terms'} lingua={lingua} />
    </PublicLayout>
  );
}
