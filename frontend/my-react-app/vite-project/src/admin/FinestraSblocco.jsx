// src/admin/FinestraSblocco.jsx  [palacan-sblocco1]
//
// "Sbloccare questa persona?": l'azienda decide se chi rientra puo' leggere anche i messaggi scritti mentre era bloccato
// (assenza, telefono perso) oppure riparte da adesso. La prima scelta e' gia' selezionata. Stesso stile delle finestre
// dell'app (components/DialogoApp.jsx): Invio conferma, Esc o un tocco fuori annulla.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

export default function FinestraSblocco({ nome, inCorso = false, onAnnulla, onSblocca }) {
  const { t } = useTranslation();
  const [riparte, setRiparte] = useState(false);
  const prima = useRef(null);

  useEffect(() => {
    if (prima.current) prima.current.focus();
  }, []);

  const annulla = () => { if (!inCorso) onAnnulla(); };
  const scelte = [
    { valore: false, titolo: t('admin.users_table.unblock_read_all'), spiegazione: t('admin.users_table.unblock_read_all_hint') },
    { valore: true, titolo: t('admin.users_table.unblock_from_now'), spiegazione: t('admin.users_table.unblock_from_now_hint') },
  ];

  return createPortal(
    <div
      className="pa-dialogo-sfondo fixed inset-0 z-[400] flex items-end justify-center sm:items-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) annulla(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') annulla(); }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pa-sblocco-titolo"
        className="pa-dialogo w-full max-w-md p-5"
        onSubmit={(e) => { e.preventDefault(); if (!inCorso) onSblocca(riparte); }}
      >
        <h3 id="pa-sblocco-titolo" className="text-[17px] font-semibold tracking-tight text-[#F3F1EC]">
          {t('admin.users_table.unblock_title')}
        </h3>
        <p className="mt-1 break-words text-[14px] text-[#F3F1EC]/70">{nome}</p>
        <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-labelledby="pa-sblocco-titolo">
          {scelte.map((s, i) => (
            <label
              key={String(s.valore)}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${riparte === s.valore ? 'border-[#9DB4FF]/60 bg-[#9DB4FF]/10' : 'border-white/10'}`}
            >
              <input
                ref={i === 0 ? prima : null}
                type="radio"
                name="pa-sblocco"
                checked={riparte === s.valore}
                onChange={() => setRiparte(s.valore)}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 appearance-auto accent-[#9DB4FF]"
              />
              <span className="min-w-0">
                <span className="block text-[14.5px] font-medium text-[#F3F1EC]">{s.titolo}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-[#F3F1EC]/65">{s.spiegazione}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={annulla} disabled={inCorso} className="pa-dialogo-annulla rounded-full px-4 py-2 text-[14px] font-medium disabled:opacity-40">
            {t('admin.users_table.unblock_cancel')}
          </button>
          <button type="submit" disabled={inCorso} className="pa-dialogo-ok rounded-full px-4 py-2 text-[14px] font-semibold disabled:opacity-40">
            {t('admin.users_table.unblock_confirm')}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
