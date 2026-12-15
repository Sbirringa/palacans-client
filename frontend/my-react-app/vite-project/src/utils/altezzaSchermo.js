// src/utils/altezzaSchermo.js  [palacan-mobile1]
//
// L'app occupa esattamente la parte VISIBILE dello schermo, anche con la tastiera aperta.
// Su iPhone la tastiera non rimpicciolisce la pagina: Safari la fa scorrere per mostrare il campo di scrittura, e
// l'intestazione della chat usciva dallo schermo. Qui si legge l'area visibile (visualViewport) e la si scrive in due
// variabili CSS che usa il tema dell'app (styles/palacan-tema.css):
//   --app-height  altezza dell'area visibile (senza la tastiera)
//   --app-top     di quanto il browser ha spostato l'area visibile verso il basso
// Su Android (interactive-widget=resizes-content) e sul computer l'area visibile e' la pagina: nessuna differenza.
import { useEffect } from 'react';

/** Scrive le due variabili leggendo l'area visibile. Restituisce i valori scritti (servono alle prove). */
export function aggiornaAltezzaSchermo(finestra = window, radice = document.documentElement) {
  const vv = finestra.visualViewport;
  const altezza = Math.round(vv && vv.height > 0 ? vv.height : finestra.innerHeight);
  const sopra = Math.round(vv && vv.offsetTop > 0 ? vv.offsetTop : 0);
  radice.style.setProperty('--app-height', `${altezza}px`);
  radice.style.setProperty('--app-top', `${sopra}px`);
  return { altezza, sopra };
}

/** Segue l'area visibile finche' il componente e' montato (un aggiornamento per fotogramma). */
export function usaAltezzaSchermo(finestra = typeof window !== 'undefined' ? window : null) {
  useEffect(() => {
    if (!finestra) return undefined;
    const radice = finestra.document.documentElement;
    const vv = finestra.visualViewport;
    let fotogramma = 0;
    const aggiorna = () => {
      finestra.cancelAnimationFrame(fotogramma);
      fotogramma = finestra.requestAnimationFrame(() => aggiornaAltezzaSchermo(finestra, radice));
    };
    aggiornaAltezzaSchermo(finestra, radice);
    if (vv) {
      vv.addEventListener('resize', aggiorna);
      vv.addEventListener('scroll', aggiorna);
    }
    finestra.addEventListener('resize', aggiorna);
    finestra.addEventListener('orientationchange', aggiorna);
    return () => {
      finestra.cancelAnimationFrame(fotogramma);
      if (vv) {
        vv.removeEventListener('resize', aggiorna);
        vv.removeEventListener('scroll', aggiorna);
      }
      finestra.removeEventListener('resize', aggiorna);
      finestra.removeEventListener('orientationchange', aggiorna);
      radice.style.removeProperty('--app-height');
      radice.style.removeProperty('--app-top');
    };
  }, [finestra]);
}
