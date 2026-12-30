// src/utils/versioneSito.js  [palacan-aggiorna1]
//
// Una finestra lasciata aperta continua a usare il codice con cui e' stata caricata: dopo una pubblicazione resta indietro
// anche per giorni (niente correzioni di sicurezza, grafica vecchia). Qui si confronta il file principale di questa pagina con
// quello indicato da /index.html (mai in cache, vedi nginx.conf). Al sito si chiede solo la sua pagina: nessun dato dell'utente.
import { useEffect, useState } from 'react';

const OGNI = 15 * 60_000;
const NOME = /\/assets\/(index-[\w-]+\.js)/;

export const fileDellaPagina = (doc = document) => {
  for (const s of doc.querySelectorAll('script[type="module"][src]')) {
    const m = String(s.getAttribute('src')).match(NOME);
    if (m) return m[1];
  }
  return null;  // in sviluppo e nelle prove: niente da confrontare
};

/** true solo se il sito risponde con una pagina valida che indica un file diverso; in ogni dubbio false. */
export async function versioneNuova(mio = fileDellaPagina(), chiedi = fetch) {
  if (!mio) return false;
  try {
    const r = await chiedi('/index.html', { cache: 'no-store', credentials: 'omit' });
    if (!r.ok) return false;
    const suo = (await r.text()).match(NOME);
    return Boolean(suo && suo[1] !== mio);
  } catch (_) {
    return false;
  }
}

/** Si guarda quando si torna sulla finestra e ogni quarto d'ora, solo a finestra visibile. Una volta trovata, basta cosi'. */
export function useVersioneNuova() {
  const [nuova, setNuova] = useState(false);
  useEffect(() => {
    if (nuova || !fileDellaPagina()) return undefined;
    let fermo = false;
    let ultima = Date.now();
    const guarda = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < 60_000) return;
      ultima = Date.now();
      if (await versioneNuova() && !fermo) setNuova(true);
    };
    const giro = setInterval(guarda, OGNI);
    document.addEventListener('visibilitychange', guarda);
    window.addEventListener('focus', guarda);
    return () => { fermo = true; clearInterval(giro); document.removeEventListener('visibilitychange', guarda); window.removeEventListener('focus', guarda); };
  }, [nuova]);
  return nuova;
}
