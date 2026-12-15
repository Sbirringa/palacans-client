// src/utils/paginaRipresa.js  [palacan-mobile1]
//
// Pagina ripresa dalla cache del browser (tasto "indietro" dopo aver lasciato il sito, gesto dal bordo su iPhone):
// il browser rimostrava una fotografia della pagina com'era, per esempio l'accesso fermo su "Accesso in corso", o una
// chat dopo l'uscita dall'account. Si ricarica sempre: si riparte dallo stato vero, mai da una fotografia vecchia.
export function installaRicaricaSeRipresa(finestra = window, ricarica = () => finestra.location.reload()) {
  const suRipresa = (evento) => {
    if (evento && evento.persisted) ricarica();
  };
  finestra.addEventListener('pageshow', suRipresa);
  return () => finestra.removeEventListener('pageshow', suRipresa);
}
