// src/components/PasswordDaConsegnare.jsx  [palacan-provv1]
//
// Persona appena aggiunta in un'azienda nuova: la password provvisoria l'ha generata l'app e si vede solo qui, una volta.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy } from 'lucide-react';
import { testoProvvisoria } from './testiProvvisoria';

export default function PasswordDaConsegnare({ nome, password, onFatto }) {
  const { i18n } = useTranslation();
  const x = testoProvvisoria(i18n?.language);
  const [copiata, setCopiata] = useState(false);
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopiata(true);
    } catch (_) { /* appunti non disponibili: si copia a mano */ }
  };
  return (
    <div role="group" aria-label={x.titolo} className="space-y-3 rounded-2xl border border-[#14B8A6]/40 bg-[#14B8A6]/10 p-4">
      <p className="text-sm font-medium text-[#F3F2F7]">{x.titolo} <strong className="break-all">{nome}</strong></p>
      <div className="flex items-center gap-2">
        <code data-testid="password-provvisoria" className="min-w-0 flex-1 select-all break-all rounded-xl bg-black/30 px-3 py-2.5 font-mono text-base text-[#F3F2F7]">{password}</code>
        <button type="button" onClick={copia} aria-label={copiata ? x.copiata : x.copia} title={copiata ? x.copiata : x.copia} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#F3F2F7] hover:bg-white/15">
          {copiata ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        </button>
      </div>
      <p className="text-xs leading-relaxed text-[#C9CAD6]">{x.nota}</p>
      <button type="button" onClick={onFatto} className="h-11 w-full rounded-xl bg-white/10 text-sm font-medium text-[#F3F2F7] hover:bg-white/15">{x.fatto}</button>
    </div>
  );
}
