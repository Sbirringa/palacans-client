// src/components/ImpostazioniLingua.jsx  [palacan-lingua1]
// "Lingua" nel menu dell'account, sotto "I miei dispositivi": le 5 lingue scritte ciascuna nella propria lingua (come
// iOS e WhatsApp: chi non capisce la lingua attuale ritrova comunque la sua). La scelta vale subito e resta.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages, Check, ChevronDown } from 'lucide-react';
import { LINGUE_APP, linguaAttuale, scegliLingua } from '../utils/linguaAccount';

export default function ImpostazioniLingua({ username }) {
  const { t, i18n } = useTranslation();
  const [aperto, setAperto] = useState(false);
  const attuale = linguaAttuale(i18n);
  const nomeAttuale = LINGUE_APP.find((l) => l.code === attuale)?.nome || 'English';
  return (
    <div className="pa-suoni pa-lingua">
      <p className="pa-suoni-titolo">{t('dashboard.account_menu.language_title')}</p>
      <button
        type="button"
        className="pa-suoni-riga"
        aria-expanded={aperto}
        aria-controls="pa-lingua-elenco"
        onClick={() => setAperto((v) => !v)}
      >
        <span className="pa-suoni-icona" aria-hidden="true"><Languages size={17} /></span>
        <span className="pa-suoni-testo">
          <span className="pa-suoni-etichetta">{nomeAttuale}</span>
          <span className="pa-suoni-nota">{t('dashboard.account_menu.language_hint')}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="pa-lingua-freccia" data-aperto={aperto ? 'si' : 'no'} />
      </button>
      {aperto ? (
        <div id="pa-lingua-elenco" role="radiogroup" aria-label={t('dashboard.account_menu.language_title')} className="pa-lingua-elenco">
          {LINGUE_APP.map((l) => {
            const scelta = l.code === attuale;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={scelta}
                lang={l.code}
                className="pa-lingua-voce"
                data-scelta={scelta ? 'si' : 'no'}
                onClick={async () => {
                  await scegliLingua(username, l.code, i18n);
                  setAperto(false);
                }}
              >
                <span>{l.nome}</span>
                {scelta ? <Check size={16} aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
