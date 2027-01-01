// src/utils/togliDati.js  [palacan-posizione1]
//
// Posizione, data e dati del telefono nascosti dentro foto e video: si tolgono SEMPRE, prima di cifrare, qualunque voce del
// menu si usi. L'immagine e il video non si ricomprimono: si tolgono solo i pezzi che parlano di chi ha scattato e dove.
// Il formato si riconosce dai primi byte, non dal nome. Se un file e' rovinato e non si puo' pulire, errore: non parte.
// Documenti (PDF, Word, zip...) non si toccano: sono il contenuto che la persona ha scelto di mandare.

const ROVINATO = () => new Error('foto_non_leggibile');
const MASSIMO_INDICE = 64 * 1024 * 1024;  // l'indice di un video di ore sta in pochi MB: oltre, il file e' finto
export const testo = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
export const vista = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
export const leggi = async (blob, da = 0, a = blob.size) => new Uint8Array(await blob.slice(da, a).arrayBuffer());

// ── JPEG ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Come va girata la foto: l'unico dato da tenere, altrimenti si vedrebbe storta. */
function orientamento(exif) {
  try {
    const t = testo(exif, 0, 4) === 'Exif' ? exif.subarray(6) : exif;
    const v = vista(t);
    const le = t[0] === 0x49;
    const ifd = v.getUint32(4, le);
    for (let i = 0; i < v.getUint16(ifd, le); i += 1) {
      const e = ifd + 2 + i * 12;
      if (v.getUint16(e, le) === 0x0112) { const n = v.getUint16(e + 8, le); return n >= 2 && n <= 8 ? n : 0; }
    }
  } catch (_) { /* dati rovinati: si tolgono e basta */ }
  return 0;
}
const giroSolo = (n) => [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, n, 0, 0, 0, 0, 0, 0];  // 26 byte: solo il verso
const exifMinimo = (n) => new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, ...giroSolo(n)]);
function controllo(b) {  // la somma di controllo dei pezzi PNG
  let c = -1;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return ~c >>> 0;
}
function exifPng(n) {
  const b = new Uint8Array([0, 0, 0, 26, 0x65, 0x58, 0x49, 0x66, ...giroSolo(n), 0, 0, 0, 0]);
  vista(b).setUint32(34, controllo(b.subarray(4, 34)));
  return b;
}

function jpeg(b) {
  const pezzi = [b.subarray(0, 2)];
  let giro = 0;
  let i = 2;
  for (;;) {
    while (b[i] === 0xff && b[i + 1] === 0xff) i += 1;
    if (b[i] !== 0xff || i + 2 > b.length) throw ROVINATO();
    const m = b[i + 1];
    if (m === 0xd9) break;
    if (i + 4 > b.length) throw ROVINATO();
    const fine = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (fine > b.length || fine < i + 4) throw ROVINATO();
    const exif = m === 0xe1 && testo(b, i + 4, 4) === 'Exif';
    if (exif && !giro) giro = orientamento(b.subarray(i + 4, fine));
    // restano: struttura, JFIF (APP0), profilo dei colori (APP2 ICC) e Adobe (APP14). Via Exif, XMP, IPTC, commenti e il resto
    const icc = m === 0xe2 && testo(b, i + 4, 11) === 'ICC_PROFILE';
    if (!((m >= 0xe1 && m <= 0xef && !icc && m !== 0xee) || m === 0xfe)) pezzi.push(b.subarray(i, fine));
    if (m === 0xda) {  // dati dell'immagine: fino al prossimo segno vero
      let j = fine;
      while (j < b.length - 1 && !(b[j] === 0xff && b[j + 1] !== 0 && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7) && b[j + 1] !== 0xff)) j += 1;
      if (j >= b.length - 1) { pezzi.push(b.subarray(fine)); i = -1; break; }  // manca la fine: capita, l'immagine si apre lo stesso
      pezzi.push(b.subarray(fine, j));
      i = j;
    } else i = fine;
  }
  // dopo la fine alcuni telefoni attaccano altre immagini, con dentro di nuovo la posizione: si taglia
  if (i >= 0) pezzi.push(new Uint8Array([0xff, 0xd9]));
  if (giro) pezzi.splice(1, 0, exifMinimo(giro));
  return pezzi;
}

// ── PNG, WebP, GIF ────────────────────────────────────────────────────────────────────────────────────────────────────
function png(b) {
  const v = vista(b);
  const pezzi = [b.subarray(0, 8)];
  for (let i = 8; i + 12 <= b.length;) {
    const fine = i + 12 + v.getUint32(i);
    if (fine > b.length) throw ROVINATO();
    const tipo = testo(b, i + 4, 4);
    const giro = tipo === 'eXIf' ? orientamento(b.subarray(i + 8, fine - 4)) : 0;
    if (giro) pezzi.push(exifPng(giro));
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(tipo)) pezzi.push(b.subarray(i, fine));
    if (tipo === 'IEND') return pezzi;
    i = fine;
  }
  throw ROVINATO();
}

function webp(b) {
  const v = vista(b);
  const pezzi = [];
  let n = 4;
  const finale = Math.min(b.length, v.getUint32(4, true) + 8);
  for (let i = 12; i + 8 <= finale;) {
    const lungo = v.getUint32(i + 4, true);
    const fine = Math.min(finale, i + 8 + lungo + (lungo % 2));
    if (i + 8 + lungo > b.length) throw ROVINATO();
    const tipo = testo(b, i, 4);
    if (tipo !== 'EXIF' && tipo !== 'XMP ') {
      const p = b.slice(i, fine);
      if (tipo === 'VP8X') p[8] &= ~0x0c;  // non dice piu' che ci sono Exif e XMP
      pezzi.push(p);
      n += p.length;
    }
    i = fine;
  }
  const testa = b.slice(0, 12);
  vista(testa).setUint32(4, n, true);
  return [testa, ...pezzi];
}

function gif(b) {
  const tavola = (x) => (x & 0x80 ? 3 * 2 ** ((x & 7) + 1) : 0);
  const salta = (i) => { let j = i; while (b[j]) j += b[j] + 1; if (j >= b.length) throw ROVINATO(); return j + 1; };
  let i = 13 + tavola(b[10]);
  const pezzi = [b.subarray(0, i)];
  while (i < b.length) {
    if (b[i] === 0x3b) { pezzi.push(b.subarray(i, i + 1)); return pezzi; }
    let fine;
    let via = false;
    if (b[i] === 0x2c) fine = salta(i + 11 + tavola(b[i + 9]));
    else if (b[i] === 0x21) {
      fine = salta(i + 2);
      via = b[i + 1] === 0xfe || (b[i + 1] === 0xff && !['NETSCAPE2.0', 'ANIMEXTS1.0'].includes(testo(b, i + 3, 11)));  // resta solo "ripeti"
    } else throw ROVINATO();
    if (!via) pezzi.push(b.subarray(i, fine));
    i = fine;
  }
  return pezzi;
}

// ── TIFF e RAW che ne derivano (DNG, NEF, ARW, CR2) ───────────────────────────────────────────────────────────────────
function tiff(b) {
  const c = b.slice();
  const v = vista(c);
  const le = c[0] === 0x49;
  const misura = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
  const visti = new Set();
  const azzera = (e) => {
    const n = (misura[v.getUint16(e + 2, le)] || 1) * v.getUint32(e + 4, le);
    const dove = v.getUint32(e + 8, le);
    if (n > 4 && dove + n <= c.length) c.fill(0, dove, dove + n);
    c.fill(0, e + 8, e + 12);
  };
  const giro = (ifd, gps) => {
    if (!ifd || visti.has(ifd) || visti.size > 200) return;
    visti.add(ifd);
    const quanti = v.getUint16(ifd, le);
    for (let i = 0; i < quanti; i += 1) {
      const e = ifd + 2 + i * 12;
      const tag = v.getUint16(e, le);
      if (gps) azzera(e);
      else if (tag === 0x8825) {  // l'elenco della posizione: si svuota e si stacca
        giro(v.getUint32(e + 8, le), true);
        v.setUint16(e, 0xfde8, le); v.setUint16(e + 2, 4, le); v.setUint32(e + 4, 1, le); v.setUint32(e + 8, 0, le);
      } else if ([700, 0x83bb, 0x0132, 0x9003, 0x9004, 0xa431].includes(tag)) azzera(e);  // XMP, IPTC, date, numero di serie
      else if (tag === 0x8769) giro(v.getUint32(e + 8, le), false);
      else if (tag === 0x014a) {  // le altre immagini dentro lo stesso file
        const n = v.getUint32(e + 4, le);
        for (let k = 0; k < Math.min(n, 50); k += 1) giro(n === 1 ? v.getUint32(e + 8, le) : v.getUint32(v.getUint32(e + 8, le) + k * 4, le), false);
      }
    }
    if (!gps) giro(v.getUint32(ifd + 2 + quanti * 12, le), false);
  };
  giro(v.getUint32(4, le), false);
  return [c];
}

// ── MP4, MOV, HEIC, AVIF: scatole dentro scatole ──────────────────────────────────────────────────────────────────────
export function scatole(b, da, a) {
  const v = vista(b);
  const r = [];
  for (let i = da; i + 8 <= a;) {
    let n = v.getUint32(i);
    let testa = 8;
    if (n === 1) { if (i + 16 > a) throw ROVINATO(); n = Number(v.getBigUint64(i + 8)); testa = 16; } else if (n === 0) n = a - i;
    if (n < testa || i + n > a) { if (a - i < 16 || v.getUint32(i) === 0) break; throw ROVINATO(); }
    r.push({ tipo: testo(b, i + 4, 4), inizio: i, dentro: i + testa, fine: i + n });
    i += n;
  }
  return r;
}
/** Una scatola diventa spazio vuoto: stessa grandezza, cosi' tutto il resto del file resta al suo posto. */
const svuota = (b, s) => { b.set([0x66, 0x72, 0x65, 0x65], s.inizio + 4); b.fill(0, s.dentro, s.fine); };

/** I campioni di una traccia: [inizio, fine] nel file. */
function campioni(b, stbl) {
  const v = vista(b);
  const t = Object.fromEntries(scatole(b, stbl.dentro, stbl.fine).map((s) => [s.tipo, s]));
  const [sz, sc, co] = [t.stsz, t.stsc, t.stco || t.co64];
  if (!sz || !sc || !co) return [];
  const fisso = v.getUint32(sz.dentro + 4);
  const gruppi = v.getUint32(co.dentro + 4);
  const regole = v.getUint32(sc.dentro + 4);
  const r = [];
  let n = 0;
  let k = 0;
  const totale = v.getUint32(sz.dentro + 8);
  for (let g = 0; g < gruppi && n < totale; g += 1) {
    while (k + 1 < regole && v.getUint32(sc.dentro + 8 + (k + 1) * 12) <= g + 1) k += 1;
    const quanti = v.getUint32(sc.dentro + 8 + k * 12 + 4);
    const inizio = t.stco ? v.getUint32(co.dentro + 8 + g * 4) : Number(v.getBigUint64(co.dentro + 8 + g * 8));
    let fine = inizio;
    for (let q = 0; q < quanti && n < totale; q += 1, n += 1) fine += fisso || v.getUint32(sz.dentro + 12 + n * 4);
    r.push([inizio, fine]);
  }
  return r;
}

const scatoleCanon = (b, s) => { try { return scatole(b, s.dentro + 16, s.fine).find((x) => x.tipo === 'CMT4'); } catch (_) { return null; } };

/** L'indice del video: via le schede con luogo, telefono e data. Restituisce i tratti del file da azzerare. */
function indice(b) {
  const via = [];
  const data = (s) => { const n = b[s.dentro] === 1 ? 16 : 8; b.fill(0, s.dentro + 4, s.dentro + 4 + n); };
  const [moov] = scatole(b, 0, b.length);
  for (const s of scatole(b, moov.dentro, moov.fine)) {
    const canon = s.tipo === 'uuid' && scatoleCanon(b, s);
    if (canon) svuota(b, canon);  // RAW di Canon (CR3): via solo la scheda del GPS, il resto serve ad aprirlo
    else if (['udta', 'meta', 'uuid'].includes(s.tipo)) svuota(b, s);
    else if (s.tipo === 'mvhd') data(s);
    else if (s.tipo === 'trak') {
      const parti = scatole(b, s.dentro, s.fine);
      const mdia = parti.find((x) => x.tipo === 'mdia');
      const sotto = mdia ? scatole(b, mdia.dentro, mdia.fine) : [];
      const hdlr = sotto.find((x) => x.tipo === 'hdlr');
      const genere = hdlr ? testo(b, hdlr.dentro + 8, 4) : '';
      if (!['vide', 'soun', 'text', 'sbtl', 'subt', 'clcp', 'tmcd', 'pict', 'auxv'].includes(genere)) {
        // traccia di dati (le videocamere ci scrivono il GPS secondo per secondo): via la traccia e quello che contiene
        const minf = sotto.find((x) => x.tipo === 'minf');
        const stbl = minf && scatole(b, minf.dentro, minf.fine).find((x) => x.tipo === 'stbl');
        if (stbl) via.push(...campioni(b, stbl));
        svuota(b, s);
        continue;
      }
      for (const p of parti) { if (['udta', 'meta', 'uuid'].includes(p.tipo)) svuota(b, p); else if (p.tipo === 'tkhd') data(p); }
      for (const p of sotto) { if (['udta', 'meta'].includes(p.tipo)) svuota(b, p); else if (p.tipo === 'mdhd') data(p); }
    }
  }
  return via;
}

/** Spazio vuoto lungo uguale. Una scheda Exif di soli zeri fa rifiutare la foto a qualche programma: se ne scrive una vera, senza voci. */
function vuoto(n, genere) {
  const b = new Uint8Array(n);
  if (genere === 'Exif' && n >= 18) b.set([0, 0, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]);
  else if (genere) b.fill(0x20);
  return b;
}

/** HEIC e AVIF: dove stanno le schede Exif e XMP. null = scritte in un modo che non si conosce. */
function schedeFoto(b) {
  const v = vista(b);
  const [meta] = scatole(b, 0, b.length);
  const dentro = scatole(b, meta.dentro + 4, meta.fine);
  const [iinf, iloc, idat] = ['iinf', 'iloc', 'idat'].map((t) => dentro.find((s) => s.tipo === t));
  if (!iinf || !iloc) return [];
  const cerca = new Map();
  const v0 = b[iinf.dentro] === 0;
  for (const s of scatole(b, iinf.dentro + 4 + (v0 ? 2 : 4), iinf.fine)) {
    const ver = b[s.dentro];
    if (s.tipo !== 'infe' || ver < 2) continue;
    const id = ver === 2 ? v.getUint16(s.dentro + 4) : v.getUint32(s.dentro + 4);
    const genere = testo(b, s.dentro + (ver === 2 ? 8 : 10), 4);
    if (['Exif', 'mime', 'uri '].includes(genere)) cerca.set(id, genere);
  }
  const ver = b[iloc.dentro];
  let i = iloc.dentro + 4;
  const numero = (n) => { let x = 0; for (let q = 0; q < n; q += 1) x = x * 256 + b[i + q]; i += n; return x; };
  const mis = numero(2);
  const [o, l, base, ind] = [mis >> 12, (mis >> 8) & 15, (mis >> 4) & 15, ver ? mis & 15 : 0];
  const r = [];
  for (let n = numero(ver < 2 ? 2 : 4); n > 0; n -= 1) {
    const id = numero(ver < 2 ? 2 : 4);
    const modo = ver ? numero(2) & 15 : 0;
    numero(2);
    const partenza = numero(base);
    for (let e = numero(2); e > 0; e -= 1) {
      numero(ind);
      const da = partenza + numero(o);
      const lungo = numero(l);
      if (!cerca.has(id)) continue;
      if (modo === 0) r.push([da, da + lungo, cerca.get(id)]);
      else if (modo === 1 && idat) b.set(vuoto(lungo, cerca.get(id)), idat.dentro + da);
      else return null;
    }
    if (i > iloc.fine) throw ROVINATO();
  }
  return r;
}

async function contenitore(blob) {
  const pezzi = [];  // [inizio, fine, byte nuovi | null = com'era]
  const via = [];
  for (let i = 0; i + 8 <= blob.size;) {
    const t = await leggi(blob, i, Math.min(blob.size, i + 16));
    const v = vista(t);
    let n = v.getUint32(0);
    if (n === 1 && t.length === 16) n = Number(v.getBigUint64(8));
    else if (n === 0) n = blob.size - i;
    const tipo = testo(t, 4, 4);
    if (n < 8) throw ROVINATO();
    const fine = Math.min(blob.size, i + n);  // un video interrotto puo' dichiarare piu' di quello che c'e'
    if (['moov', 'meta', 'udta', 'uuid'].includes(tipo)) {
      if (fine - i > MASSIMO_INDICE || i + n > blob.size) throw ROVINATO();
      const b = await leggi(blob, i, fine);
      if (tipo === 'moov') via.push(...indice(b));
      else if (tipo === 'meta' && scatole(b, 0, b.length)[0].fine > 24) {
        const s = schedeFoto(b);
        if (!s) throw ROVINATO();
        via.push(...s);
      } else svuota(b, { inizio: 0, dentro: 8, fine: b.length });
      pezzi.push([i, fine, b]);
    } else pezzi.push([i, fine, null]);
    i = fine;
  }
  // i tratti da azzerare stanno nei dati: si ricompone il file senza leggerlo tutto in memoria
  const tratti = via.filter(([a, b]) => b > a && a >= 0 && b <= blob.size).sort((a, b) => a[0] - b[0]);
  const parti = [];
  for (const [da, a, nuovi] of pezzi) {
    if (nuovi) { parti.push(nuovi); continue; }
    let qui = da;
    for (const [x, y, genere] of tratti) {
      const [s, f] = [Math.max(x, qui), Math.min(y, a)];
      if (f <= s) continue;
      parti.push(blob.slice(qui, s), vuoto(f - s, genere));
      qui = f;
    }
    parti.push(blob.slice(qui, a));
  }
  return parti;
}

/** Il file senza posizione, data e dati del telefono. Quello che non e' foto o video torna com'era. */
export async function togliDati(blob) {
  const t = await leggi(blob, 0, 16);
  if (t.length < 12) return blob;
  const quattro = testo(t, 0, 4);
  const marca = testo(t, 4, 4);
  let fai = null;
  if (t[0] === 0xff && t[1] === 0xd8 && t[2] === 0xff) fai = jpeg;
  else if (quattro === '\x89PNG') fai = png;
  else if (quattro === 'RIFF' && testo(t, 8, 4) === 'WEBP') fai = webp;
  else if (quattro === 'GIF8') fai = gif;
  else if (quattro === 'II*\0' || quattro === 'MM\0*') fai = tiff;
  try {
    if (fai) return new Blob(fai(await leggi(blob)), { type: blob.type });
    if (['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(marca)) return new Blob(await contenitore(blob), { type: blob.type });
  } catch (_) {
    throw ROVINATO();
  }
  return blob;
}
