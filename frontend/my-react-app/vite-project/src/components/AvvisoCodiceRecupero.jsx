// src/components/AvvisoCodiceRecupero.jsx  [palacan-recupero1]
//
// L'amministratore senza un codice di recupero che protegga la chiave dell'azienda lo vede appena la chiave e' pronta.
// "Piu' tardi" lo nasconde fino al prossimo accesso: poi torna, finche' il codice non c'e'.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound } from 'lucide-react';
import { codiceMancante, EVENTO_CODICE_MANCANTE } from '../utils/codiceRecupero';
import { testoRecupero } from './testiRecupero';

export default function AvvisoCodiceRecupero({ onApri }) {
  const { i18n } = useTranslation();
  const [manca, setManca] = useState(codiceMancante);
  const [dopo, setDopo] = useState(false);
  useEffect(() => {
    const aggiorna = () => setManca(codiceMancante());
    aggiorna();
    window.addEventListener(EVENTO_CODICE_MANCANTE, aggiorna);
    return () => window.removeEventListener(EVENTO_CODICE_MANCANTE, aggiorna);
  }, []);
  if (!manca || dopo) return null;
  const testo = (k) => testoRecupero(k, i18n?.language);
  return (
    <div
      role="alert"
      data-testid="avviso-codice-recupero"
      className="fixed inset-x-3 bottom-3 z-[89] mx-auto max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 shadow-2xl"
    >
      <div className="flex items-start gap-2">
        <KeyRound size={18} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="font-medium">{testo('titolo')}</p>
          <p className="text-xs opacity-80">{testo('corpo')}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onApri} className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800">
              {testo('crea')}
            </button>
            <button type="button" onClick={() => setDopo(true)} className="rounded-lg border border-amber-600/40 px-3 py-1.5 text-xs font-medium hover:bg-amber-100">
              {testo('dopo')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
