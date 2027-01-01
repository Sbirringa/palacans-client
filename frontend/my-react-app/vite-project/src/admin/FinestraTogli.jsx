// src/admin/FinestraTogli.jsx  [palacan-reparti1]
//
// "Togli dal reparto": l'amministratore sceglie, persona per persona, se distruggere anche i vecchi messaggi (gia' scelto) o
// lasciarli in sola lettura. Con "destinazioni" e' la finestra "Sposta" [palacan-sposta1]: si sceglie anche il reparto nuovo, e lo
// storico e' gia' scelto (chi cambia reparto spesso deve ancora consultare il lavoro fatto). Stesso stile e stessi tasti di FinestraSblocco.jsx.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { conNomi, testoReparti } from '../components/testiReparti';

export default function FinestraTogli({ nome, reparto, destinazioni = null, inCorso = false, onAnnulla, onTogli }) {
  const { i18n } = useTranslation();
  const x = testoReparti(i18n?.language);
  const sposta = Boolean(destinazioni);
  const [storico, setStorico] = useState(sposta);
  const [verso, setVerso] = useState('');
  const manca = sposta && !verso;
  const prima = useRef(null);
  useEffect(() => { prima.current?.focus(); }, []);
  const annulla = () => { if (!inCorso) onAnnulla(); };
  const cancella = { valore: false, titolo: x.cancella, nota: x.cancellaNota, consigliato: !sposta };
  const lascia = { valore: true, titolo: x.lascia, nota: x.lasciaNota, consigliato: sposta };
  const scelte = sposta ? [lascia, cancella] : [cancella, lascia];
  return createPortal(
    <div
      className="pa-dialogo-sfondo fixed inset-0 z-[400] flex items-end justify-center sm:items-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) annulla(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') annulla(); }}
    >
      <form
        role="dialog" aria-modal="true" aria-labelledby="pa-togli-titolo" aria-describedby="pa-togli-da"
        className="pa-dialogo max-h-[92dvh] w-full max-w-md overflow-y-auto p-5"
        onSubmit={(e) => { e.preventDefault(); if (!inCorso && !manca) onTogli(...(sposta ? [storico, verso] : [storico])); }}
      >
        <h3 id="pa-togli-titolo" className="break-words text-[17px] font-semibold tracking-tight text-[#F3F1EC]">{conNomi(sposta ? x.spostaTitolo : x.titolo, nome, reparto)}</h3>
        <p id="pa-togli-da" className="mt-1 text-[14px] leading-relaxed text-[#F3F1EC]/70">{sposta ? x.spostaDa : x.da}</p>
        {sposta ? (
          <label className="mt-4 block text-[14px] font-medium text-[#F3F1EC]">
            {x.nuovo}
            <select
              ref={prima} required value={verso} onChange={(e) => setVerso(e.target.value)} disabled={inCorso}
              className="mt-1.5 block h-12 w-full appearance-auto rounded-xl border border-white/20 bg-transparent px-3 text-[16px] font-normal text-[#F3F1EC]"
            >
              <option value="">{x.scegli}</option>
              {destinazioni.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        ) : null}
        <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-labelledby="pa-togli-titolo">
          {scelte.map((s, i) => (
            <label
              key={String(s.valore)}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${storico === s.valore ? 'border-[#9DB4FF]/60 bg-[#9DB4FF]/10' : 'border-white/10'}`}
            >
              <input
                ref={i === 0 && !sposta ? prima : null} type="radio" name="pa-togli" checked={storico === s.valore} onChange={() => setStorico(s.valore)}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 appearance-auto accent-[#9DB4FF]"
              />
              <span className="min-w-0">
                <span className="block text-[14.5px] font-medium text-[#F3F1EC]">{s.titolo}{s.consigliato ? <span className="font-normal text-[#F3F1EC]/65"> ({x.consigliato})</span> : null}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-[#F3F1EC]/65">{s.nota}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[#F3F1EC]/65">{x.limite}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={annulla} disabled={inCorso} className="pa-dialogo-annulla rounded-full px-4 py-2 text-[14px] font-medium disabled:opacity-40">{x.annulla}</button>
          <button type="submit" disabled={inCorso || manca} className="pa-dialogo-ok rounded-full px-4 py-2 text-[14px] font-semibold disabled:opacity-40">{sposta ? x.sposta : x.togli}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
