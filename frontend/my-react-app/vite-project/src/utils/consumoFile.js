// src/utils/consumoFile.js  [palacan-limiti1]
//
// Quanto ha mandato questo mese un account personale (foto, video, audio e file). Il conto lo tiene l'app e non il server:
// il server non sa chi manda un file, e non deve saperlo. Ogni dispositivo ha il suo contatore, dentro i dati personali del
// backup cifrato: la somma e' uguale su tutti i propri dispositivi. Il mese e' quello UTC, uguale dappertutto.
import { useEffect, useState } from 'react';
import { leggiDato, salvaDato } from './cronologiaLocale';

export const VOCE_CONSUMO = 'consumo_file';
export const EVENTO_CONSUMO = 'palacan-consumo-file';
const FORMA_MESE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const meseDi = (adesso = new Date()) => adesso.toISOString().slice(0, 7);
export const inizioProssimoMese = (adesso = new Date()) => new Date(Date.UTC(adesso.getUTCFullYear(), adesso.getUTCMonth() + 1, 1));

const valido = (x) => (x && typeof x === 'object' && FORMA_MESE.test(x.mese) && x.da && typeof x.da === 'object' && !Array.isArray(x.da) ? x : null);

/** Due copie (backup e dispositivo): vale il mese piu' recente; nello stesso mese, per ogni dispositivo il numero piu' alto. */
export function unisciConsumo(a, b) {
  const [x, y] = [valido(a), valido(b)];
  if (!x || !y) return x || y || {};
  if (x.mese !== y.mese) return x.mese > y.mese ? x : y;
  const da = { ...x.da };
  for (const [k, v] of Object.entries(y.da)) da[k] = Math.max(Number(da[k]) || 0, Number(v) || 0);
  return { mese: x.mese, da };
}

// Il nome del contatore di QUESTO dispositivo: a caso, e fuori dal backup (due dispositivi non devono avere lo stesso).
let diPagina = null;
function mio(io) {
  const chiave = `palacan_contatore_file_${io}`;
  try {
    const gia = localStorage.getItem(chiave);
    if (/^[0-9a-f]{16}$/.test(gia || '')) return gia;
  } catch (_) { /* memoria bloccata: vale per questa pagina */ }
  if (!diPagina) diPagina = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(chiave, diPagina); } catch (_) { /* come sopra */ }
  return diPagina;
}

export async function consumoDelMese(io, adesso = new Date()) {
  try {
    const x = valido(await leggiDato(io, VOCE_CONSUMO));
    return x && x.mese === meseDi(adesso) ? Object.values(x.da).reduce((n, v) => n + Math.max(0, Number(v) || 0), 0) : 0;
  } catch (_) {
    return 0;
  }
}

let coda = Promise.resolve();
/** Aggiunge i byte mandati. Uno alla volta: due invii insieme non si perdono. */
export function aggiungiConsumo(io, byte, adesso = new Date()) {
  coda = coda.then(async () => {
    const mese = meseDi(adesso);
    const x = valido(await leggiDato(io, VOCE_CONSUMO));
    const da = x && x.mese === mese ? { ...x.da } : {};
    da[mio(io)] = (Number(da[mio(io)]) || 0) + Math.max(0, Math.round(byte));
    await salvaDato(io, VOCE_CONSUMO, { mese, da });
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CONSUMO));
  }).catch(() => {});
  return coda;
}

/** Per le schermate: byte usati nel mese, sempre aggiornati; null finche' si legge. */
export function useConsumo(io) {
  const [usati, setUsati] = useState(null);
  useEffect(() => {
    let via = false;
    const leggi = () => consumoDelMese(io).then((n) => { if (!via) setUsati(n); });
    leggi();
    window.addEventListener(EVENTO_CONSUMO, leggi);
    return () => { via = true; window.removeEventListener(EVENTO_CONSUMO, leggi); };
  }, [io]);
  return usati;
}
