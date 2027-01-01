// src/components/RegoleMessaggi.jsx  [palacan-messaggi1]
// Amministrazione: i dipendenti possono eliminare i messaggi? E quanto spazio dei file e' occupato.
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cambiaRegoleAzienda, getRegoleAzienda } from '../apiService';
import { statoFile } from '../utils/invioFile';
import { megabyte, testoAllegato } from './testiAllegati';
import './allegati.css';

export const REGOLE_CAMBIATE = 'palacan-regole-azienda';  // [palacan-app74] avvisa la chat aperta sotto l'Amministrazione

export default function RegoleMessaggi({ authToken, showToast }) {
  const { i18n } = useTranslation();
  const x = testoAllegato(i18n?.language);
  const [acceso, setAcceso] = useState(null);
  const [spazio, setSpazio] = useState(null);
  useEffect(() => {
    let via = false;
    getRegoleAzienda(authToken).then((r) => { if (!via) setAcceso(r?.messaggi_eliminabili !== false); }).catch(() => {});
    statoFile(null, authToken).then((s) => { if (!via && s?.attivo) setSpazio(s.spazio); }).catch(() => {});
    return () => { via = true; };
  }, [authToken]);
  const cambia = async (e) => {
    const nuovo = e.target.checked;
    setAcceso(nuovo);
    try { await cambiaRegoleAzienda(nuovo, authToken); window.dispatchEvent(new Event(REGOLE_CAMBIATE)); } catch (_) { setAcceso(!nuovo); showToast?.(x.azienda.errore, 'error'); }
  };
  if (acceso === null) return null;
  const parte = spazio?.totale ? spazio.usati / spazio.totale : 1;
  const gb = (b) => (b >= 1073741824 ? `${new Intl.NumberFormat(i18n?.language, { maximumFractionDigits: 1 }).format(b / 1073741824)} GB` : megabyte(b, i18n?.language));
  return (
    <section className="al-regole" aria-labelledby="al-regole-titolo">
      <h2 id="al-regole-titolo">{x.azienda.titolo}</h2>
      <label>{x.azienda.elimina}<input type="checkbox" role="switch" checked={acceso} onChange={cambia} /></label>
      <p>{x.azienda.eliminaNota}</p>
      {spazio && (
        <div>
          <strong><span>{x.azienda.spazio}</span><span>{gb(spazio.usati)} {x.di} {gb(spazio.totale)}</span></strong>
          <span className={`al-barra ${parte >= 0.8 ? 'al-rossa' : ''}`} style={{ '--p': Math.min(1, parte) }}><i /></span>
          {parte >= 0.8 && <p role="status" style={{ marginTop: 8 }}>{x.azienda.pieno}</p>}
        </div>
      )}
    </section>
  );
}
