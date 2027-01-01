// src/utils/ruotaMedia.js  [palacan-video1]
//
// "Ruota", nell'anteprima della fotocamera: con il blocco della rotazione acceso l'iPhone non dice al sito che e' tenuto di
// traverso, e la foto o il video vengono girati. La foto si ridisegna; del video si cambia solo il verso scritto nell'indice
// (nessuna ricompressione, e' immediato). Solo MP4: negli altri formati il verso non si puo' scrivere.
import { leggi, scatole, testo, vista } from './togliDati';

const VERSI = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]];  // 0, 90, 180, 270 gradi in senso orario
const MASSIMO_INDICE = 64 * 1024 * 1024;

export const siRuota = (file) => file.type.startsWith('image/') || file.type.startsWith('video/mp4');

/** Cambia il verso nella traccia video (moov intero in b). true se fatto. */
export function giraIndice(b) {
  const v = vista(b);
  const [moov] = scatole(b, 0, b.length);
  let fatto = false;
  for (const trak of scatole(b, moov.dentro, moov.fine).filter((s) => s.tipo === 'trak')) {
    const tkhd = scatole(b, trak.dentro, trak.fine).find((s) => s.tipo === 'tkhd');
    if (!tkhd) continue;
    const m = tkhd.dentro + (b[tkhd.dentro] === 1 ? 52 : 40);
    const [larga, alta] = [v.getUint32(m + 36), v.getUint32(m + 40)];
    if (!larga || !alta) continue;  // traccia audio
    const ora = [0, 4, 12, 16].map((i) => Math.sign(v.getInt32(m + i)));
    const giro = (Math.max(0, VERSI.findIndex((x) => x.every((n, i) => n === ora[i]))) + 1) % 4;
    const [a, c, d, e] = VERSI[giro];
    const [tx, ty] = [[0, 0], [alta, 0], [larga, alta], [0, larga]][giro];
    [a * 65536, c * 65536, 0, d * 65536, e * 65536, 0].forEach((n, i) => v.setInt32(m + i * 4, n));
    v.setUint32(m + 24, tx);
    v.setUint32(m + 28, ty);
    v.setUint32(m + 32, 0x40000000);
    fatto = true;
  }
  return fatto;
}

async function giraVideo(file) {
  for (let i = 0; i + 8 <= file.size;) {
    const t = await leggi(file, i, Math.min(file.size, i + 16));
    let n = vista(t).getUint32(0);
    if (n === 1 && t.length === 16) n = Number(vista(t).getBigUint64(8)); else if (n === 0) n = file.size - i;
    if (n < 8) break;
    if (testo(t, 4, 4) === 'moov' && n <= MASSIMO_INDICE) {
      const b = await leggi(file, i, i + n);
      if (!giraIndice(b)) break;
      const nuovo = new File([file.slice(0, i), b, file.slice(i + n)], file.name, { type: file.type });
      nuovo.secondiGirati = file.secondiGirati;
      return nuovo;
    }
    i += n;
  }
  throw new Error('verso');
}

async function giraFoto(file) {
  const i = await createImageBitmap(file);
  try {
    const tela = document.createElement('canvas');
    tela.width = i.height;
    tela.height = i.width;
    const c = tela.getContext('2d');
    c.translate(i.height, 0);
    c.rotate(Math.PI / 2);
    c.drawImage(i, 0, 0);
    const b = await new Promise((ok, ko) => tela.toBlob((x) => (x ? ok(x) : ko(new Error('verso'))), 'image/jpeg', 0.95));
    return new File([b], file.name, { type: 'image/jpeg' });
  } finally {
    i.close?.();
  }
}

/** Un quarto di giro in senso orario. Restituisce un file nuovo. */
export const ruota = (file) => (file.type.startsWith('image/') ? giraFoto(file) : giraVideo(file));
