// src/components/ConsumoFile.jsx  [palacan-limiti1]
// Impostazioni (solo account personali): quanto si e' mandato questo mese, in percentuale e in MB.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Images } from 'lucide-react';
import { inizioProssimoMese, useConsumo } from '../utils/consumoFile';
import { aggiornaLimiti, useLimitiFile } from '../utils/limitiFile';  // [palacan-limiti2]
import { megabyte, testoAllegato } from './testiAllegati';
import './allegati.css';

export default function ConsumoFile({ username }) {
  const { i18n } = useTranslation();
  const lingua = i18n?.resolvedLanguage || i18n?.language || 'en';
  const x = testoAllegato(lingua);
  const usati = useConsumo(username);
  const gb = useLimitiFile().free.mese_gb;
  useEffect(() => { aggiornaLimiti(); }, []);
  if (usati === null) return null;
  const parte = Math.min(1, usati / (gb * 1073741824));
  const percento = usati && parte < 0.01 ? '<1' : Math.floor(parte * 100);
  const giorno = new Intl.DateTimeFormat(lingua, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(inizioProssimoMese());
  return (
    <div className="pa-suoni">
      <p className="pa-suoni-titolo">{x.mese.titolo}</p>
      <div className={`al-consumo ${parte >= 0.9 ? 'al-quasi' : ''}`}>
        <span className="pa-suoni-icona" aria-hidden="true"><Images size={17} /></span>
        <div>
          <p><strong>{percento}%</strong><span>{megabyte(usati, lingua)} {x.di} {gb} GB</span></p>
          <span className={`al-barra ${parte >= 0.9 ? 'al-rossa' : ''}`} role="progressbar" aria-label={x.mese.titolo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(parte * 100)} style={{ '--p': parte }}><i /></span>
          <small>{parte >= 1 ? x.mese.finito : x.mese.nota} {x.mese.riparte.replace('{giorno}', giorno)}</small>
        </div>
      </div>
    </div>
  );
}
