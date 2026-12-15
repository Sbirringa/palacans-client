// src/components/MenuMessaggio.jsx  [palacan-ui2]
//
// Menu di un messaggio (tieni premuto, o tasto destro): lo sfondo si scurisce, sopra le reazioni rapide, sotto le azioni.
// Come iMessage e Telegram. Si chiude toccando fuori, con Esc o scegliendo un'azione. Solo aspetto e chiamate gia'
// esistenti (reagisci, rispondi, elimina, seleziona): nessuna logica nuova di cifratura.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Reply, Copy, CheckSquare, Trash2, Plus } from 'lucide-react';

export const REAZIONI_RAPIDE = ['👍', '❤️', '😂', '😮', '😢'];
const LARGHEZZA = 232;

/** Dove mettere il menu: vicino alla bolla, sempre dentro lo schermo. */
export function posizioneMenu(rettangolo, isSelf, finestra = { innerWidth: 390, innerHeight: 800 }) {
  const larghezza = Math.min(LARGHEZZA, finestra.innerWidth - 24);
  const altezzaStimata = 300;
  const r = rettangolo || { top: finestra.innerHeight / 3, left: 12, right: finestra.innerWidth - 12, bottom: finestra.innerHeight / 3 };
  const top = Math.max(12, Math.min(r.top - 56, finestra.innerHeight - altezzaStimata - 12));
  const left = isSelf
    ? Math.max(12, Math.min(r.right - larghezza, finestra.innerWidth - larghezza - 12))
    : Math.max(12, Math.min(r.left, finestra.innerWidth - larghezza - 12));
  return { top, left, width: larghezza };
}

export default function MenuMessaggio({
  aperto, rettangolo, isSelf, testo, reazioneMia, t,
  onReagisci, onAltreEmoji, onRispondi, onCopia, onSeleziona, onElimina, onChiudi,
}) {
  useEffect(() => {
    if (!aperto) return undefined;
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aperto, onChiudi]);

  if (!aperto || typeof document === 'undefined') return null;
  const pos = posizioneMenu(rettangolo, isSelf, window);
  const voce = (etichetta, Icona, azione, pericolo = false) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => { onChiudi(); azione(); }}
      className={`pa-menu-voce flex w-full items-center justify-between px-4 py-3 text-left text-[15px] ${pericolo ? 'text-[#FF8F85]' : 'text-[#F3F1EC]'}`}
    >
      <span>{etichetta}</span>
      <Icona size={17} aria-hidden="true" />
    </button>
  );

  return createPortal(
    <div
      className="pa-menu-sfondo fixed inset-0 z-[300]"
      onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}
      onContextMenu={(e) => { e.preventDefault(); onChiudi(); }}
    >
      <div className="pa-menu absolute flex flex-col gap-2" style={{ top: pos.top, left: pos.left, width: pos.width }}>
        <div className="pa-menu-reazioni flex items-center justify-between rounded-full px-2 py-1.5" role="group" aria-label={t('dashboard.chat_bubble.react_aria', 'React')}>
          {REAZIONI_RAPIDE.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={emoji}
              aria-pressed={reazioneMia === emoji}
              onClick={() => { onChiudi(); onReagisci(emoji); }}
              className={`pa-menu-emoji flex h-9 w-9 items-center justify-center rounded-full text-[22px] ${reazioneMia === emoji ? 'pa-menu-emoji-mia' : ''}`}
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            aria-label={t('dashboard.chat_bubble.more_emoji_aria', 'More emoji')}
            onClick={() => { onChiudi(); onAltreEmoji(); }}
            className="pa-menu-emoji flex h-9 w-9 items-center justify-center rounded-full text-[#9DB4FF]"
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        {testo ? <div className={`pa-menu-anteprima ${isSelf ? 'self-end' : 'self-start'}`}>{testo}</div> : null}
        <div className="pa-menu-azioni overflow-hidden rounded-2xl" role="menu">
          {onRispondi && voce(t('dashboard.chat_bubble.menu_reply', 'Reply'), Reply, onRispondi)}
          {testo && onCopia && voce(t('dashboard.chat_bubble.menu_copy', 'Copy'), Copy, onCopia)}
          {onSeleziona && voce(t('dashboard.chat_bubble.menu_select', 'Select'), CheckSquare, onSeleziona)}
          {onElimina && voce(t('dashboard.chat_bubble.menu_delete', 'Delete'), Trash2, onElimina, true)}
        </div>
      </div>
    </div>,
    document.body,
  );
}
