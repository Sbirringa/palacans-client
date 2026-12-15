// src/components/SuggerimentoGesti.jsx  [palacan-ui2]
//
// La prima volta che si apre una chat, un fumetto spiega i gesti sui messaggi. Una volta sola per dispositivo.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Hand, X } from 'lucide-react';

export const CHIAVE_SUGGERIMENTO = 'palacan_suggerimento_gesti_v1';

export function suggerimentoGiaVisto(archivio = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { return Boolean(archivio && archivio.getItem(CHIAVE_SUGGERIMENTO)); } catch (_) { return true; }
}

export function segnaSuggerimentoVisto(archivio = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { if (archivio) archivio.setItem(CHIAVE_SUGGERIMENTO, '1'); } catch (_) { /* senza memoria: torna la prossima volta */ }
}

export default function SuggerimentoGesti({ attivo, t, durataMs = 9000 }) {
  const [visibile, setVisibile] = useState(false);
  useEffect(() => {
    if (!attivo || suggerimentoGiaVisto()) return undefined;
    setVisibile(true);
    segnaSuggerimentoVisto();
    const via = setTimeout(() => setVisibile(false), durataMs);
    return () => clearTimeout(via);
  }, [attivo, durataMs]);
  if (!visibile || typeof document === 'undefined') return null;
  return createPortal(
    <div className="pa-suggerimento fixed left-1/2 z-[250] flex w-[min(92vw,26rem)] -translate-x-1/2 items-start gap-3 rounded-2xl px-4 py-3" role="status">
      <Hand size={18} className="mt-0.5 shrink-0 text-[#9DB4FF]" aria-hidden="true" />
      <p className="flex-1 text-[13.5px] leading-snug text-[#F3F1EC]">
        {t('dashboard.chat_bubble.hint_gestures', 'Press and hold a message to react, reply or delete it. Swipe it right to reply.')}
      </p>
      <button type="button" onClick={() => setVisibile(false)} aria-label={t('dashboard.common.close', 'Close')} className="shrink-0 rounded-full p-1 text-[#F3F1EC]/60 hover:text-[#F3F1EC]">
        <X size={16} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
