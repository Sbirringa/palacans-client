// src/components/MenuMessaggio.jsx  [palacan-ui2]
//
// Menu di un messaggio (tieni premuto, o tasto destro): lo sfondo si scurisce, sopra le reazioni rapide, sotto le azioni.
// Come iMessage e Telegram. Si chiude toccando fuori, con Esc o scegliendo un'azione. Solo aspetto e chiamate gia'
// esistenti (reagisci, rispondi, elimina, seleziona): nessuna logica nuova di cifratura.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Reply, Copy, CheckSquare, Download, Pencil, Trash2, Plus } from 'lucide-react';

export const REAZIONI_RAPIDE = ['👍', '❤️', '😂', '😮', '😢'];
const LARGHEZZA = 232;

/** Dove mettere il menu: vicino alla bolla, sempre dentro lo schermo. */
export function posizioneMenu(rettangolo, isSelf, finestra = { innerWidth: 390, innerHeight: 800 }, altezza = 300) {
  const larghezza = Math.min(LARGHEZZA, finestra.innerWidth - 24);
  const r = rettangolo || { top: finestra.innerHeight / 3, left: 12, right: finestra.innerWidth - 12, bottom: finestra.innerHeight / 3 };
  const top = Math.max(12, Math.min(r.top - 56, finestra.innerHeight - altezza - 12));
  const left = isSelf
    ? Math.max(12, Math.min(r.right - larghezza, finestra.innerWidth - larghezza - 12))
    : Math.max(12, Math.min(r.left, finestra.innerWidth - larghezza - 12));
  return { top, left, width: larghezza };
}

export default function MenuMessaggio({
  aperto, rettangolo, isSelf, testo, reazioneMia, t,
  onReagisci, onAltreEmoji, onRispondi, onCopia, onSeleziona, onModifica, testoModifica, onSalva, testoSalva, elimina, onChiudi,  // [palacan-messaggi1]
}) {
  useEffect(() => {
    if (!aperto) return undefined;
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aperto, onChiudi]);

  // [palacan-elimina1] la conferma sta nel menu: sotto una foto alta finiva fuori dallo schermo
  const [conferma, setConferma] = useState(false);
  // il menu nasce sotto il dito ancora appoggiato: quando si alza, quel tocco non deve scegliere la voce che ci capita sotto
  const premuto = useRef(false);
  useEffect(() => { if (aperto) premuto.current = false; }, [aperto]);
  useEffect(() => { setConferma(Boolean(aperto && rettangolo?.elimina)); }, [aperto, rettangolo]);

  // [palacan-app70] l'altezza vera del menu, misurata prima di mostrarlo: con "Modifica" in piu' (o un messaggio lungo) la stima
  // fissa lasciava "Elimina" fuori dallo schermo per i messaggi in fondo alla chat
  const menu = useRef(null);
  const [altezza, setAltezza] = useState(300);
  useLayoutEffect(() => { if (aperto && menu.current?.scrollHeight) setAltezza(menu.current.scrollHeight); }, [aperto, testo, onModifica, elimina, conferma]);

  if (!aperto || typeof document === 'undefined') return null;
  const pos = posizioneMenu(rettangolo, isSelf, window, altezza);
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

  const scelta = (etichetta, azione) => <button type="button" onClick={() => { onChiudi(); azione(); }} className="pa-menu-voce flex w-full items-center px-4 py-3 text-left text-[15px] text-[#FF8F85]">{etichetta}</button>;

  return createPortal(
    <div
      className="pa-menu-sfondo fixed inset-0 z-[300]"
      onPointerDown={(e) => { e.stopPropagation(); premuto.current = true; }}
      onClickCapture={(e) => { if (!premuto.current && e.detail > 0) { e.preventDefault(); e.stopPropagation(); } }}
      onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}
      onContextMenu={(e) => { e.preventDefault(); onChiudi(); }}
    >
      <div ref={menu} className="pa-menu absolute flex flex-col gap-2" style={{ top: pos.top, left: pos.left, width: pos.width, ...(altezza > window.innerHeight - 24 ? { maxHeight: window.innerHeight - 24, overflowY: 'auto' } : {}) }}>
        {onReagisci && !conferma && <div className="pa-menu-reazioni flex items-center justify-between rounded-full px-2 py-1.5" role="group" aria-label={t('dashboard.chat_bubble.react_aria', 'React')}>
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
        </div>}  {/* [palacan-reparti1] niente reazioni in sola lettura */}
        {testo ? <div className={`pa-menu-anteprima ${isSelf ? 'self-end' : 'self-start'}`}>{testo}</div> : null}
        {conferma && elimina ? (
          <div className="pa-menu-azioni shrink-0 overflow-hidden rounded-2xl" role="alertdialog" aria-label={elimina.titolo}>
            <p className="px-4 pb-2 pt-3.5 text-[15px] font-semibold text-[#F3F1EC]">{elimina.titolo}{elimina.nota && <small className="mt-1 block text-[13.5px] font-normal text-[#B4B8C4]">{elimina.nota}</small>}</p>
            {elimina.perMe && scelta(t('dashboard.chat_bubble.delete_for_me'), elimina.perMe)}
            {elimina.perTutti && scelta(t('dashboard.chat_bubble.delete_for_all'), elimina.perTutti)}
            <button type="button" onClick={onChiudi} className="pa-menu-voce flex w-full items-center px-4 py-3 text-left text-[15px] text-[#F3F1EC]">{t('dashboard.chat_bubble.cancel')}</button>
          </div>
        ) : <div className="pa-menu-azioni shrink-0 overflow-hidden rounded-2xl" role="menu">
          {onRispondi && voce(t('dashboard.chat_bubble.menu_reply', 'Reply'), Reply, onRispondi)}
          {testo && onCopia && voce(t('dashboard.chat_bubble.menu_copy', 'Copy'), Copy, onCopia)}
          {onSalva && voce(testoSalva, Download, onSalva)}  {/* [palacan-foto1] */}
          {onModifica && voce(testoModifica, Pencil, onModifica)}
          {onSeleziona && voce(t('dashboard.chat_bubble.menu_select', 'Select'), CheckSquare, onSeleziona)}
          {elimina && (
            <button type="button" role="menuitem" onClick={() => setConferma(true)} className="pa-menu-voce flex w-full items-center justify-between px-4 py-3 text-left text-[15px] text-[#FF8F85]">
              <span>{t('dashboard.chat_bubble.menu_delete', 'Delete')}</span><Trash2 size={17} aria-hidden="true" />
            </button>
          )}
        </div>}
      </div>
    </div>,
    document.body,
  );
}
