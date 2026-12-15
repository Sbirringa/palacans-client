// src/utils/indietroChat.js  [palacan-mobile1]
//
// Il tasto "indietro" del telefono (o del browser) dentro una chat torna all'elenco delle chat, come in ogni app di
// messaggi. Prima aprire una chat non lasciava traccia nella cronologia del browser: "indietro" (anche il gesto dal
// bordo dello schermo su iPhone) usciva dall'app e mostrava la pagina di prima, per esempio l'accesso a meta'.
// Quando si apre una chat si aggiunge UN passo alla cronologia (stesso indirizzo, niente nell'URL):
//   - "indietro" del browser  -> si chiude la chat (onIndietro)
//   - freccia dell'app        -> la chat si chiude e il passo aggiunto si toglie, cosi' la cronologia resta pulita
// Passare da una chat all'altra non aggiunge altri passi.
import { useEffect, useRef } from 'react';

export const SEGNO_CHAT = 'palacanChat';

export function usaIndietroDallaChat({ attivo = true, aperta = false, onIndietro } = {}, finestra = typeof window !== 'undefined' ? window : null) {
  const passoAggiunto = useRef(false);
  const callback = useRef(onIndietro);
  callback.current = onIndietro;

  useEffect(() => {
    if (!finestra || !attivo) return;
    const storia = finestra.history;
    if (aperta && !passoAggiunto.current) {
      try {
        storia.pushState({ ...(storia.state || {}), [SEGNO_CHAT]: true }, '');
        passoAggiunto.current = true;
      } catch (_) {
        /* cronologia non disponibile: la freccia dell'app funziona comunque */
      }
    } else if (!aperta && passoAggiunto.current) {
      passoAggiunto.current = false;
      try {
        if (storia.state && storia.state[SEGNO_CHAT]) storia.back();
      } catch (_) {
        /* niente da togliere */
      }
    }
  }, [attivo, aperta, finestra]);

  useEffect(() => {
    if (!finestra) return undefined;
    const suIndietro = () => {
      if (!passoAggiunto.current) return;
      passoAggiunto.current = false;
      if (typeof callback.current === 'function') callback.current();
    };
    finestra.addEventListener('popstate', suIndietro);
    return () => finestra.removeEventListener('popstate', suIndietro);
  }, [finestra]);
}
