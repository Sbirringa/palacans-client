// src/components/AvvisoVersione.jsx  [palacan-aggiorna1]
// "C'e' una versione nuova": la pagina si ricarica solo quando lo dice la persona (mai a meta' di un messaggio o di una
// chiamata). Le bozze sono gia' salvate su questo dispositivo. Uguale per l'app personale e per le aziende.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, X } from 'lucide-react';
import { useVersioneNuova } from '../utils/versioneSito';

const TESTI = {
  it: ['C\'è una versione nuova di Palacans.', 'Aggiorna', 'Più tardi'],
  en: ['There\'s a new version of Palacans.', 'Update', 'Later'],
  fr: ['Une nouvelle version de Palacans est disponible.', 'Mettre à jour', 'Plus tard'],
  es: ['Hay una versión nueva de Palacans.', 'Actualizar', 'Más tarde'],
  de: ['Es gibt eine neue Version von Palacans.', 'Aktualisieren', 'Später'],
};
export const LINGUE_VERSIONE = Object.keys(TESTI);

export default function AvvisoVersione({ ricarica = () => window.location.reload() }) {
  const { i18n } = useTranslation();
  const nuova = useVersioneNuova();
  const [dopo, setDopo] = useState(false);
  if (!nuova || dopo) return null;
  const [testo, aggiorna, tardi] = TESTI[String(i18n?.language || 'en').slice(0, 2)] || TESTI.en;
  return (
    <div className="pa-versione" role="status">
      <span>{testo}</span>
      <button type="button" className="pa-versione-ok" onClick={ricarica}><RefreshCw size={16} aria-hidden="true" />{aggiorna}</button>
      <button type="button" className="pa-versione-dopo" onClick={() => setDopo(true)} aria-label={tardi} title={tardi}><X size={18} aria-hidden="true" /></button>
    </div>
  );
}
