// src/components/SceltaColore.jsx  [palacan-colore1]  I cinque colori dell'azienda: all'attivazione e nell'Amministrazione.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { getColoreAzienda, impostaColoreAzienda } from '../apiService';
import { flushSync } from 'react-dom';
import { COLORI_AZIENDA, TINTE_AZIENDA, ricordaColore, useColoreAzienda } from '../utils/coloreAzienda';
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

/** [palacan-azienda58] Il colore nuovo si apre in cerchio dal punto toccato (dove il browser lo sa fare e chi guarda non ha
    ridotto le animazioni); altrimenti cambia e basta. */
function conCerchio(evento, cambia) {
  const fermo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || fermo) { cambia(); return; }
  const r = evento.currentTarget.getBoundingClientRect();
  const h = document.documentElement;
  h.style.setProperty('--az-x', `${r.left + r.width / 2}px`);
  h.style.setProperty('--az-y', `${r.top + r.height / 2}px`);
  h.classList.add('az-tinta-nuova');
  const passaggio = document.startViewTransition(() => flushSync(cambia));
  passaggio.finished.finally(() => h.classList.remove('az-tinta-nuova'));
}

/** Amministrazione: si tocca e vale subito per tutti; se il server non lo salva, torna quello di prima. */
export function ColoreAzienda({ authToken, showToast }) {
  const { i18n } = useTranslation();
  const x = testoColore(i18n?.language);
  const colore = useColoreAzienda(authToken, getColoreAzienda);
  const [salva, setSalva] = useState(false);
  const scegli = async (evento, nuovo) => {
    if (nuovo === colore) return;
    setSalva(true);
    conCerchio(evento, () => ricordaColore(nuovo));
    try {
      await impostaColoreAzienda(nuovo, authToken);
      ricordaColore(nuovo);  // [palacan-aggiorna1] se nel frattempo era arrivata una lettura con quello di prima
    } catch (_) {
      ricordaColore(colore);
      showToast?.(x.errore, 'error');
    } finally {
      setSalva(false);
    }
  };
  return (
    <section className="az-tinte" aria-labelledby="az-tinte-titolo">
      <h2 id="az-tinte-titolo">{x.titolo}</h2>
      <p>{x.nota}</p>
      <div>
        {Object.entries(TINTE_AZIENDA).map(([nome, c]) => (
          <button key={nome} type="button" aria-pressed={colore === nome} disabled={salva} onClick={(e) => scegli(e, nome)}>
            <span style={{ '--c0': c.d, '--c1': c.g1, '--c2': c.g2 }} aria-hidden="true" />{x[nome]}
          </button>
        ))}
      </div>
    </section>
  );
}
