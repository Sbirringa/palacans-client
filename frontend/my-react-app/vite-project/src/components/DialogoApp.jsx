// src/components/DialogoApp.jsx  [palacan-ui2]
//
// Finestre di domanda e conferma dell'app, al posto di window.prompt e window.confirm: quelle del browser mostrano
// "palacans.com dice", hanno l'aspetto del sistema e non si possono tradurre ne' rendere belle. Qui: stesso stile
// dell'app, foglio dal basso sul telefono, Invio per confermare, Esc per annullare, azioni pericolose in rosso.
//
//   const nome = await chiediTesto({ titolo, etichetta, segnaposto, conferma, annulla });   // testo o null
//   const ok = await chiediConferma({ titolo, messaggio, conferma, annulla, pericolo });    // true / false
//
// <DialogoApp /> va montato una volta (Dashboard). Se non e' montato, si usano le finestre del browser: mai bloccati.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

let ascoltatore = null;
let prossimoId = 1;

function apri(richiesta) {
  if (!ascoltatore) {
    if (richiesta.tipo === 'testo') return Promise.resolve(window.prompt(richiesta.etichetta || richiesta.titolo || ''));
    return Promise.resolve(window.confirm(richiesta.messaggio || richiesta.titolo || ''));
  }
  return new Promise((risolvi) => ascoltatore({ ...richiesta, id: prossimoId++, risolvi }));
}

export const chiediTesto = (opzioni = {}) => apri({ ...opzioni, tipo: 'testo' });
export const chiediConferma = (opzioni = {}) => apri({ ...opzioni, tipo: 'conferma' });

export default function DialogoApp() {
  const [richiesta, setRichiesta] = useState(null);
  const [testo, setTesto] = useState('');
  const campo = useRef(null);

  useEffect(() => {
    ascoltatore = (r) => {
      setTesto(r.valore || '');
      setRichiesta((prima) => {
        if (prima) prima.risolvi(prima.tipo === 'testo' ? null : false);  // una sola alla volta: la vecchia si annulla
        return r;
      });
    };
    return () => { ascoltatore = null; };
  }, []);

  useEffect(() => {
    if (richiesta && richiesta.tipo === 'testo') requestAnimationFrame(() => campo.current && campo.current.focus());
  }, [richiesta]);

  if (!richiesta || typeof document === 'undefined') return null;
  const chiudi = (valore) => {
    richiesta.risolvi(valore);
    setRichiesta(null);
  };
  const annulla = () => chiudi(richiesta.tipo === 'testo' ? null : false);
  const conferma = () => {
    if (richiesta.tipo === 'testo') {
      const pulito = testo.trim();
      if (!pulito) return;
      chiudi(pulito);
    } else {
      chiudi(true);
    }
  };

  return createPortal(
    <div
      className="pa-dialogo-sfondo fixed inset-0 z-[400] flex items-end justify-center sm:items-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) annulla(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') annulla(); }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`pa-dialogo-${richiesta.id}`}
        className="pa-dialogo w-full max-w-sm p-5"
        onSubmit={(e) => { e.preventDefault(); conferma(); }}
      >
        <h3 id={`pa-dialogo-${richiesta.id}`} className="text-[17px] font-semibold tracking-tight text-[#F3F1EC]">
          {richiesta.titolo || richiesta.etichetta || richiesta.messaggio}
        </h3>
        {richiesta.tipo === 'conferma' && richiesta.messaggio && richiesta.titolo && (
          <p className="mt-2 text-[14px] leading-relaxed text-[#F3F1EC]/70">{richiesta.messaggio}</p>
        )}
        {richiesta.tipo === 'testo' && (
          <>
            {richiesta.etichetta && richiesta.titolo && <p className="mt-1 text-[13.5px] text-[#F3F1EC]/60">{richiesta.etichetta}</p>}
            <input
              ref={campo}
              value={testo}
              onChange={(e) => setTesto(e.target.value)}
              placeholder={richiesta.segnaposto || ''}
              maxLength={richiesta.lunghezzaMassima || 60}
              aria-label={richiesta.etichetta || richiesta.titolo || ''}
              className="pa-dialogo-campo mt-4 w-full rounded-xl px-3.5 py-3 text-[15px] text-[#F3F1EC] outline-none"
            />
          </>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={annulla} className="pa-dialogo-annulla rounded-full px-4 py-2 text-[14px] font-medium">
            {richiesta.annulla || 'Annulla'}
          </button>
          <button
            type="submit"
            disabled={richiesta.tipo === 'testo' && !testo.trim()}
            className={`rounded-full px-4 py-2 text-[14px] font-semibold disabled:opacity-40 ${richiesta.pericolo ? 'pa-dialogo-pericolo' : 'pa-dialogo-ok'}`}
          >
            {richiesta.conferma || 'OK'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
