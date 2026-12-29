// src/components/SceltaColore.jsx  [palacan-colore1]  I cinque colori dell'azienda: all'attivazione e nell'Amministrazione.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { getColoreAzienda, impostaColoreAzienda } from '../apiService';
import { COLORI_AZIENDA, ricordaColore, stileColore, useColoreAzienda } from '../utils/coloreAzienda';
import { misureNome } from './testiAccessoAzienda';
import './accessoAzienda.css';

const TESTI = {
  it: { titolo: 'Il colore dell\'azienda', nota: 'Lo vedono tutte le persone dell\'azienda.', errore: 'Colore non salvato. Riprova.', acqua: 'Acqua', pesca: 'Pesca', glicine: 'Glicine', lime: 'Lime', sabbia: 'Sabbia' },
  en: { titolo: 'Company color', nota: 'Everyone in the company sees it.', errore: 'The color was not saved. Try again.', acqua: 'Aqua', pesca: 'Peach', glicine: 'Wisteria', lime: 'Lime', sabbia: 'Sand' },
  fr: { titolo: 'La couleur de l\'entreprise', nota: 'Toutes les personnes de l\'entreprise la voient.', errore: 'Couleur non enregistrée. Réessayez.', acqua: 'Aqua', pesca: 'Pêche', glicine: 'Glycine', lime: 'Citron vert', sabbia: 'Sable' },
  es: { titolo: 'El color de la empresa', nota: 'Lo ven todas las personas de la empresa.', errore: 'No se ha guardado el color. Inténtalo de nuevo.', acqua: 'Agua', pesca: 'Melocotón', glicine: 'Glicinia', lime: 'Lima', sabbia: 'Arena' },
  de: { titolo: 'Die Farbe der Firma', nota: 'Alle in der Firma sehen sie.', errore: 'Farbe nicht gespeichert. Versuche es erneut.', acqua: 'Aqua', pesca: 'Pfirsich', glicine: 'Glyzinie', lime: 'Limette', sabbia: 'Sand' },
};
export const LINGUE_COLORE = Object.keys(TESTI);
export const testoColore = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;

export default function SceltaColore({ valore, onScegli, disabled = false }) {
  const { i18n } = useTranslation();
  const x = testoColore(i18n?.language);
  return (
    <div className="az-colori" role="group" aria-label={x.titolo}>
      <span>{x.titolo}</span>
      <div>
        {Object.entries(COLORI_AZIENDA).map(([nome, tinta]) => (
          <button key={nome} type="button" className="az-colore" style={{ '--az-tinta': tinta }} aria-label={x[nome]} title={x[nome]} aria-pressed={valore === nome} disabled={disabled} onClick={() => onScegli(nome)}>
            {valore === nome && <Check size={20} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Amministrazione: si tocca e vale subito per tutti; se il server non lo salva, torna quello di prima. */
export function ColoreAzienda({ authToken, nomeAzienda, showToast }) {
  const { i18n } = useTranslation();
  const x = testoColore(i18n?.language);
  const colore = useColoreAzienda(authToken, getColoreAzienda);
  const [salva, setSalva] = useState(false);
  const scegli = async (nuovo) => {
    if (nuovo === colore) return;
    setSalva(true);
    ricordaColore(nuovo);
    try {
      await impostaColoreAzienda(nuovo, authToken);
    } catch (_) {
      ricordaColore(colore);
      showToast?.(x.errore, 'error');
    } finally {
      setSalva(false);
    }
  };
  return (
    <section className="az-anteprima" style={stileColore(colore)}>
      {nomeAzienda && <p style={misureNome(nomeAzienda)}>{nomeAzienda}</p>}
      <SceltaColore valore={colore} onScegli={scegli} disabled={salva} />
      <small>{x.nota}</small>
    </section>
  );
}
