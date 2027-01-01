// src/components/AvvisoSenzaRete.jsx  [palacan-reparti1]  Aziende: senza internet le chat restano chiuse, e lo si dice.
import { useTranslation } from 'react-i18next';
import { WifiOff } from 'lucide-react';
import { testoReparti } from './testiReparti';
import './allegati.css';

export default function AvvisoSenzaRete({ visibile }) {
  const { i18n } = useTranslation();
  if (!visibile) return null;
  return <div className="al-senza-rete" role="status"><WifiOff size={20} aria-hidden="true" /><span>{testoReparti(i18n?.language).senzaRete}</span></div>;
}
