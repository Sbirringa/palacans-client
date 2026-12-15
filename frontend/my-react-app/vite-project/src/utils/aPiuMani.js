// src/utils/aPiuMani.js  [palacan-vel1]
// Esegue fn su ogni elemento con al massimo `quante` chiamate in corso insieme (invece di una alla volta).
// Un errore di un elemento non ferma gli altri: chi chiama gestisce i suoi errori dentro fn, come prima nel ciclo.
export async function aPiuMani(lista, quante, fn) {
  const elementi = Array.isArray(lista) ? lista : [];
  let prossimo = 0;
  const mano = async () => {
    while (prossimo < elementi.length) {
      const posto = prossimo;
      prossimo += 1;
      try {
        await fn(elementi[posto], posto);
      } catch (_) {
        /* come prima: un elemento che fallisce non ferma l'elenco */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, quante), elementi.length) }, mano));
}
