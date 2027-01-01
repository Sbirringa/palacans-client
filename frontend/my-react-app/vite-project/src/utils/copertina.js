// src/utils/copertina.js  [palacan-video1]
//
// La copertina di un video: il primo fotogramma, nitido. Su iPhone un video non ancora toccato e' un riquadro vuoto, e chi lo
// riceveva vedeva solo una macchia sfocata. La copertina viaggia DENTRO il messaggio cifrato: il server non la vede.
import { giaCopiato } from './archivioFile';
import { scaricaFile } from './invioFile';

export const MAX_COPERTINA = 24000;  // caratteri base64, circa 18 KB
const LATO = 480;
const LATO_QUI = 960;  // quella che si vede solo su questo dispositivo

/** Apre un video senza mostrarlo e lo passa a "usa" quando il primo fotogramma c'e'. */
export async function conVideo(blob, usa) {
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  let limite = null;
  try {
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = ko; limite = setTimeout(ko, 8000); v.src = url; });
    return await usa(v);
  } finally {
    clearTimeout(limite);
    v.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

function disegna(sorgente, larga, alta, lato, qualita) {
  const k = Math.min(1, lato / Math.max(larga, alta, 1));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(larga * k));
  tela.height = Math.max(1, Math.round(alta * k));
  tela.getContext('2d').drawImage(sorgente, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/jpeg', qualita);
}

/** Per il messaggio: base64 di un JPEG che sta nel limite, oppure undefined. */
export function copertinaPer(sorgente, larga, alta) {
  for (const [lato, q] of [[LATO, 0.6], [LATO, 0.4], [320, 0.5], [320, 0.3]]) {
    const b = disegna(sorgente, larga, alta, lato, q).split(',')[1];
    if (b && b.length <= MAX_COPERTINA) return b;
  }
  return undefined;
}

export const fotogramma = (sorgente, larga, alta) => disegna(sorgente, larga, alta, LATO_QUI, 0.8);

const fatti = new WeakMap();
/** Il primo fotogramma di un video che sta su questo dispositivo, da mostrare subito. null se non si riesce. */
export function fotogrammaDi(blob) {
  if (blob.primo) return Promise.resolve(blob.primo);  // girato nell'app: c'e' gia'
  if (!fatti.has(blob)) fatti.set(blob, conVideo(blob, (v) => fotogramma(v, v.videoWidth, v.videoHeight)).catch(() => null));
  return fatti.get(blob);
}

const MASSIMO_QUI = 30 * 1024 * 1024;
const daQui = new Map();
/** Video mandati prima che le copertine esistessero: se il file e' gia' su questo dispositivo la copertina si ricava da li', senza rete. */
export function copertinaDaQui(voce, io) {
  if (voce.byte > MASSIMO_QUI) return Promise.resolve(null);
  if (!daQui.has(voce.id)) {
    daQui.set(voce.id, (async () => {
      if (!await giaCopiato(io, voce.id)) return null;
      return fotogrammaDi(await scaricaFile({ voce, io }));
    })().catch(() => null).then((r) => { if (!r) daQui.delete(voce.id); return r; }));
  }
  return daQui.get(voce.id);
}
export function dimenticaCopertine(ids = [...daQui.keys()]) { ids.forEach((id) => daQui.delete(id)); }

/** Una copia degli allegati senza copertine, per la memoria piccola del browser (ci stanno anche le chiavi: non si riempie). */
export function senzaCopertine(mappa) {
  return Object.fromEntries(Object.entries(mappa).map(([k, m]) => [k, m?.allegati?.voci?.some((v) => v.copertina)
    ? { ...m, allegati: { ...m.allegati, voci: m.allegati.voci.map(({ copertina: _via, ...v }) => v) } } : m]));
}
