// src/components/SceltaColore.jsx  [palacan-colore1]  Il colore dell'azienda, nell'Amministrazione. [palacan-colore3] Al server arriva
// chiuso; quello di partenza lo decide la licenza, quindi all'attivazione non si sceglie piu'.
// [palacan-colori2] quattordici pronti e il pannello con tutti gli altri.
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Palette } from 'lucide-react';
import { getColoreAzienda, impostaColoreAzienda } from '../apiService';
import { flushSync } from 'react-dom';
import { ALTRI_COLORI, COLORI_AZIENDA, mettiTinte, ricordaColore, tinteDi, useColoreAzienda } from '../utils/coloreAzienda';
import { tinteDaColore } from '../utils/tinteDaColore';
import PannelloColore from './PannelloColore';
import './accessoAzienda.css';

const TESTI = {
  it: { titolo: 'Il colore dell\'azienda', nota: 'Lo vedono tutte le persone dell\'azienda.', errore: 'Colore non salvato. Riprova.', acqua: 'Acqua', pesca: 'Pesca', glicine: 'Glicine', lime: 'Lime', sabbia: 'Sabbia', cielo: 'Cielo', blu: 'Blu', verde: 'Verde', giallo: 'Giallo', arancio: 'Arancio', rosso: 'Rosso', rosa: 'Rosa', viola: 'Viola', grafite: 'Grafite', tutti: 'Tutti i colori', tono: 'Tonalità', intensita: 'Intensità e luce', codice: 'Codice del colore', contagocce: 'Prendi un colore dallo schermo', prova: 'L\'app cambia mentre scegli. Gli altri la vedono quando salvi.', usa: 'Usa questo colore', annulla: 'Annulla' },
  en: { titolo: 'Company color', nota: 'Everyone in the company sees it.', errore: 'The color was not saved. Try again.', acqua: 'Aqua', pesca: 'Peach', glicine: 'Wisteria', lime: 'Lime', sabbia: 'Sand', cielo: 'Sky', blu: 'Blue', verde: 'Green', giallo: 'Yellow', arancio: 'Orange', rosso: 'Red', rosa: 'Pink', viola: 'Purple', grafite: 'Graphite', tutti: 'All colors', tono: 'Hue', intensita: 'Intensity and brightness', codice: 'Color code', contagocce: 'Pick a color from the screen', prova: 'The app changes as you choose. Others see it when you save.', usa: 'Use this color', annulla: 'Cancel' },
  fr: { titolo: 'La couleur de l\'entreprise', nota: 'Toutes les personnes de l\'entreprise la voient.', errore: 'Couleur non enregistrée. Réessayez.', acqua: 'Aqua', pesca: 'Pêche', glicine: 'Glycine', lime: 'Citron vert', sabbia: 'Sable', cielo: 'Ciel', blu: 'Bleu', verde: 'Vert', giallo: 'Jaune', arancio: 'Orange', rosso: 'Rouge', rosa: 'Rose', viola: 'Violet', grafite: 'Graphite', tutti: 'Toutes les couleurs', tono: 'Teinte', intensita: 'Intensité et luminosité', codice: 'Code de la couleur', contagocce: 'Prélever une couleur à l\'écran', prova: 'L\'application change pendant que vous choisissez. Les autres la voient quand vous enregistrez.', usa: 'Utiliser cette couleur', annulla: 'Annuler' },
  es: { titolo: 'El color de la empresa', nota: 'Lo ven todas las personas de la empresa.', errore: 'No se ha guardado el color. Inténtalo de nuevo.', acqua: 'Agua', pesca: 'Melocotón', glicine: 'Glicinia', lime: 'Lima', sabbia: 'Arena', cielo: 'Cielo', blu: 'Azul', verde: 'Verde', giallo: 'Amarillo', arancio: 'Naranja', rosso: 'Rojo', rosa: 'Rosa', viola: 'Violeta', grafite: 'Grafito', tutti: 'Todos los colores', tono: 'Tono', intensita: 'Intensidad y brillo', codice: 'Código del color', contagocce: 'Tomar un color de la pantalla', prova: 'La app cambia mientras eliges. Los demás la ven cuando guardas.', usa: 'Usar este color', annulla: 'Cancelar' },
  de: { titolo: 'Die Farbe der Firma', nota: 'Alle in der Firma sehen sie.', errore: 'Farbe nicht gespeichert. Versuche es erneut.', acqua: 'Aqua', pesca: 'Pfirsich', glicine: 'Glyzinie', lime: 'Limette', sabbia: 'Sand', cielo: 'Himmel', blu: 'Blau', verde: 'Grün', giallo: 'Gelb', arancio: 'Orange', rosso: 'Rot', rosa: 'Rosa', viola: 'Violett', grafite: 'Graphit', tutti: 'Alle Farben', tono: 'Farbton', intensita: 'Intensität und Helligkeit', codice: 'Farbcode', contagocce: 'Farbe vom Bildschirm aufnehmen', prova: 'Die App ändert sich beim Auswählen. Die anderen sehen es, wenn du speicherst.', usa: 'Diese Farbe verwenden', annulla: 'Abbrechen' },
};
const PRONTI = [...Object.keys(COLORI_AZIENDA).map((nome) => [nome, nome]), ...Object.entries(ALTRI_COLORI)];  // nome, valore per il server
export const LINGUE_COLORE = Object.keys(TESTI);
export const testoColore = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;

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
  // [palacan-colori2] il pannello: chiuso senza salvare (anche cambiando sezione) tornano le tinte dell'azienda
  const [aperto, setAperto] = useState(false);
  const coloreRef = useRef(colore);
  coloreRef.current = colore;
  useEffect(() => (aperto ? () => mettiTinte(tinteDi(coloreRef.current)) : undefined), [aperto]);
  const suoColore = !PRONTI.some(([, v]) => v === colore);
  const scegli = async (evento, nuovo) => {
    setAperto(false);
    if (nuovo === colore) return;
    setSalva(true);
    if (evento) conCerchio(evento, () => ricordaColore(nuovo));
    else ricordaColore(nuovo);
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
        {PRONTI.map(([nome, v]) => {
          const c = tinteDi(v);
          return (
            <button key={nome} type="button" aria-pressed={!aperto && colore === v} disabled={salva} onClick={(e) => scegli(e, v)}>
              <span style={{ '--c0': c.d, '--c1': c.g1, '--c2': c.g2 }} aria-hidden="true" />{x[nome]}
            </button>
          );
        })}
        <button type="button" className="az-tutti-colori" aria-pressed={aperto || suoColore} aria-expanded={aperto} disabled={salva} onClick={() => setAperto((a) => !a)}>
          <span aria-hidden="true"><Palette size={24} strokeWidth={1.8} /></span>{x.tutti}
        </button>
      </div>
      {aperto && <PannelloColore inizio={suoColore ? colore : ALTRI_COLORI[PRONTI.find(([, v]) => v === colore)?.[0]] || tinteDi(colore).g1} testi={x} onProva={(hex) => mettiTinte(tinteDaColore(hex))} onSalva={(hex) => scegli(null, hex)} onAnnulla={() => setAperto(false)} />}
    </section>
  );
}
