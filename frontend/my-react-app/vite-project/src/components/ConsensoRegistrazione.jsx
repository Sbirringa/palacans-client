// src/components/ConsensoRegistrazione.jsx  [palacan-consenso1]
//
// Le due conferme per creare un account personale: eta' minima (la stessa dei Termini, ETA_MINIMA) e accettazione dei Termini.
// Mai gia' spuntate. Termini e Privacy si leggono in una finestra sopra il modulo: quello che si e' scritto non si perde.
// Aziende [palacan-consenso2]: quando si attiva la licenza l'amministratore accetta i Termini a nome dell'azienda (niente eta').
// Dipendenti [palacan-consenso3]: al primo accesso, quando scelgono la loro password. Aziende e dipendenti leggono e accettano i
// Termini per le aziende, i personali i loro: sono due documenti (src/public/testiTerminiAzienda.js).
// Non si manda niente di nuovo al server: senza le due spunte l'account non si crea.
import React, { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Check } from 'lucide-react';
import { BRAND, FONT } from './palacanBrand';
import { consensoCompleto, testiConsenso } from './testiConsenso';

const FinestraLegale = React.lazy(() => import('./FinestraLegale.jsx'));  // i testi legali si scaricano solo se si aprono

function Spunta({ id, attiva, manca, onCambia, disabled, children }) {
  return (
    <div className="flex items-start gap-1">
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center" style={{ marginLeft: -11 }}>
        <input
          id={id}
          type="checkbox"
          checked={attiva}
          onChange={(e) => onCambia(e.target.checked)}
          disabled={disabled}
          aria-invalid={manca || undefined}
          aria-describedby={manca ? 'consenso-manca' : undefined}
          className="peer absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none flex h-[22px] w-[22px] items-center justify-center rounded-[7px] transition-[background,box-shadow] duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[#9DB4FF] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#0B0D16]"
          style={{
            background: attiva ? `var(--cs-testo, ${BRAND.luce})` : 'rgba(243,241,236,0.04)',
            boxShadow: `inset 0 0 0 1.5px ${attiva ? `var(--cs-testo, ${BRAND.luce})` : manca ? 'var(--cs-errore, #F49A9A)' : 'var(--cs-bordo, rgba(243,241,236,0.38))'}`,
          }}
        >
          {attiva && <Check size={15} strokeWidth={3} color={`var(--cs-segno, ${BRAND.abisso})`} />}
        </span>
      </span>
      <div className="py-[11px] text-[14px] leading-[1.55]" style={{ color: `var(--cs-testo, ${BRAND.luce})`, fontFamily: FONT }}>{children}</div>
    </div>
  );
}

function Collegamento({ onApri, disabled, children }) {
  return (
    <button type="button" onClick={onApri} disabled={disabled} aria-haspopup="dialog" className="pa-focus rounded underline decoration-1 underline-offset-[3px]" style={{ color: 'var(--cs-link, #B9C8FF)' }}>{children}</button>
  );
}

// i colori dell'accesso aziendale (accessoAzienda.css), chiaro e scuro
const COLORI_AZIENDA = { '--cs-testo': 'var(--az-testo)', '--cs-segno': 'var(--az-carta)', '--cs-bordo': 'var(--az-bordo)', '--cs-link': 'var(--az-testo)', '--cs-errore': 'var(--az-errore)' };

export default function ConsensoRegistrazione({ valore, onCambia, manca = false, disabled = false, azienda = false, dipendente = false }) {
  const { i18n } = useTranslation();
  const t = testiConsenso(i18n?.language);
  const [aperta, setAperta] = React.useState(null);  // 'terms' | 'termsCompany' | 'privacy'
  const tornaA = React.useRef(null);
  const apri = (pagina) => (e) => { tornaA.current = e.currentTarget; setAperta(pagina); };
  const chiudi = () => { setAperta(null); tornaA.current?.focus?.(); };
  return (
    <div role="group" aria-label={dipendente ? t.gruppoDipendente : azienda ? t.gruppoAzienda : t.gruppo} style={azienda ? COLORI_AZIENDA : undefined}>
      {!azienda && (
        <Spunta id="consenso-eta" attiva={valore.eta} manca={manca && !valore.eta} disabled={disabled} onCambia={(eta) => onCambia({ ...valore, eta })}>
          <label htmlFor="consenso-eta" className="cursor-pointer">{t.eta}</label>
        </Spunta>
      )}
      <Spunta id="consenso-termini" attiva={valore.termini} manca={manca && !valore.termini} disabled={disabled} onCambia={(termini) => onCambia({ ...valore, termini })}>
        <label htmlFor="consenso-termini" className="cursor-pointer">{azienda && !dipendente ? t.accettoAzienda : t.accetto} </label>
        <Collegamento onApri={apri(azienda ? 'termsCompany' : 'terms')} disabled={disabled}>{azienda ? t.terminiAzienda : t.termini}</Collegamento>
        <label htmlFor="consenso-termini" className="cursor-pointer"> {t.eLetto} </label>
        <Collegamento onApri={apri('privacy')} disabled={disabled}>{t.privacy}</Collegamento>
        {t.fine}
      </Spunta>
      {manca && !consensoCompleto(valore, azienda) && (
        <p id="consenso-manca" role="alert" className="mt-1 flex items-start gap-2 text-[13px] leading-relaxed" style={{ color: 'var(--cs-errore, #F4B3B3)', fontFamily: FONT }}>
          <AlertCircle className="mt-[3px] h-3.5 w-3.5 shrink-0" />{dipendente ? t.mancaDipendente : azienda ? t.mancaAzienda : t.manca}
        </p>
      )}
      {aperta && (
        <Suspense fallback={null}>
          <FinestraLegale pagina={aperta} testoChiudi={t.chiudi} onChiudi={chiudi} />
        </Suspense>
      )}
    </div>
  );
}
