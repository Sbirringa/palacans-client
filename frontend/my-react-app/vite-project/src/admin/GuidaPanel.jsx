// src/admin/GuidaPanel.jsx  [palacan-guida1]
//
// Scheda "Guida" dell'Amministrazione: tutte le funzioni, argomento per argomento (testi in testiGuida.js, 5 lingue).
// I nomi di schede e pulsanti arrivano dai testi dell'app ([[chiave]] -> t(chiave)): sempre uguali a quello che si vede.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { T } from './theme';
import { linguaAttiva } from '../components/testiHome';
import { SEZIONI, testiGuida, pezziGuida } from './testiGuida';

function Frase({ testo }) {
  const { t } = useTranslation();
  return (
    <>
      {pezziGuida(testo).map((p, i) => (p.chiave
        ? <strong key={i} className={`font-medium ${T.text}`}>{t(p.chiave)}</strong>
        : <React.Fragment key={i}>{p.testo}</React.Fragment>))}
    </>
  );
}

export default function GuidaPanel() {
  const { i18n } = useTranslation();
  const g = testiGuida(linguaAttiva(i18n));
  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h2 className={`text-base font-semibold ${T.text}`}>{g.titolo}</h2>
        <p className={`mt-1 text-sm ${T.textMuted}`}>{g.intro}</p>
      </div>
      {SEZIONI.map((chiave, i) => {
        const s = g.sezioni[chiave];
        if (!s) return null;
        return (
          <details key={chiave} open={i === 0} className={`group rounded-2xl border ${T.borderSoft} ${T.surface} p-4`}>
            <summary className={`cursor-pointer list-none text-sm font-medium ${T.text}`}>
              <span className={`mr-2 ${T.textFaint}`}>{i + 1}.</span>{s.titolo}
            </summary>
            <ol className={`mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed ${T.textMuted}`}>
              {s.passi.map((passo, j) => <li key={j}><Frase testo={passo} /></li>)}
            </ol>
            {s.nota && <p className={`mt-3 text-xs leading-relaxed ${T.textFaint}`}><Frase testo={s.nota} /></p>}
          </details>
        );
      })}
    </div>
  );
}
