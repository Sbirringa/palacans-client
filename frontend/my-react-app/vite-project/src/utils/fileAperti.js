// src/utils/fileAperti.js  [palacan-allegati2]
// File aperti in questa pagina: id -> indirizzo locale. Se ne tengono 40; quelli sullo schermo ("in uso") non si tolgono mai,
// altrimenti con tante foto una gia' mostrata diventerebbe un riquadro rotto.
import { dimenticaCopertine } from './copertina';

const MASSIMO = 40;
const aperti = new Map();
const dati = new Map();  // [palacan-foto1] id -> il file gia' aperto, per salvarlo subito (su iPhone dopo un'attesa non si puo' piu')
const inUso = new Map();  // id -> quanti riquadri lo mostrano
const togli = (id) => { URL.revokeObjectURL(aperti.get(id)); aperti.delete(id); dati.delete(id); };
function sfoltisci(tranne) {
  for (const id of [...aperti.keys()]) {
    if (aperti.size <= MASSIMO) return;
    if (id !== tranne && !inUso.get(id)) togli(id);
  }
}

export const giaAperto = (id) => aperti.get(id) || null;
export const datiAperti = (id) => dati.get(id) || null;
export function ricordaAperto(id, blob) {
  if (aperti.has(id)) return aperti.get(id);  // aperto intanto da un altro riquadro
  const url = URL.createObjectURL(blob);
  aperti.set(id, url);
  dati.set(id, blob);
  sfoltisci(id);
  return url;
}
/** Un riquadro lo mostra: resta finche' non chiama la funzione restituita. */
export function trattieni(id) {
  inUso.set(id, (inUso.get(id) || 0) + 1);
  return () => {
    const n = inUso.get(id) - 1;
    if (n > 0) inUso.set(id, n); else inUso.delete(id);
  };
}
/** Messaggio eliminato o scaduto, uscita dall'account: via anche dalla memoria. */
export function dimenticaAperti(ids = [...aperti.keys()]) {
  dimenticaCopertine(arguments.length ? ids : undefined);  // [palacan-video1]
  for (const id of ids) if (aperti.has(id)) togli(id);
}
