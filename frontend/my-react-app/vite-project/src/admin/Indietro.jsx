// src/admin/Indietro.jsx  [palacan-azienda58]
// Dal dettaglio (una persona, un reparto, un ruolo) all'elenco. Chi usa un lettore di schermo sente "Indietro: Persone":
// cosi' non si confonde con la voce "Persone" delle sezioni.
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import { testoCasa } from '../components/testiCasaAzienda';

export default function Indietro({ a, onClick }) {
  const { i18n } = useTranslation();
  return (
    <button type="button" className="az-indietro" onClick={onClick} aria-label={`${testoCasa(i18n?.language).indietroA}: ${a}`}>
      <ChevronLeft size={20} aria-hidden="true" />{a}
    </button>
  );
}
