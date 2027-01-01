// src/utils/preparaAllegati.js  [palacan-allegati1]
//
// Dal file scelto a quello da mandare: limiti, foto rimpicciolite e senza metadati (posizione, telefono, data), piccola
// anteprima sfocata che viaggia nel messaggio. Tutto sul dispositivo.
import { limitiFile } from './limitiFile';  // [palacan-limiti2] i numeri li decide il proprietario dal pannello
import { MAX_VOCI, genereDi, nomePulito, tipoPulito } from './allegatiMessaggio';
import { togliDati } from './togliDati';  // [palacan-posizione1]

export const MB = 1024 * 1024;
/** [palacan-limiti1] tutti i file di un invio insieme */
export const totaleMassimo = (azienda) => limitiFile()[azienda ? 'azienda' : 'free'].invio * MB;
/** Quanto pesera': una foto viene ridotta, quasi mai supera i 3 MB (il conto vero si rifa' prima di mandare). */
export const pesoStimato = (f, originale = false) => (!originale && genereDi(f.type) === 'immagine' ? Math.min(f.size, 3 * MB) : f.size);
const LATO = 2048;
const LATO_MINI = 28;

export const limiteByte = (tipo, azienda) => limitiFile()[azienda ? 'azienda' : 'free'][genereDi(tipo) === 'video' ? 'video' : 'file'] * MB;

/** { buoni, scartati: [{ nome, motivo: 'grande'|'vuoto'|'troppi'|'insieme', limiteMb }] } */
export function scegli(files, { azienda = false, gia = 0, giaByte = 0, originale = false } = {}) {
  let peso = giaByte;
  const buoni = [];
  const scartati = [];
  for (const f of files) {
    const limite = limiteByte(f.type, azienda);
    if (!f.size) scartati.push({ nome: nomePulito(f.name), motivo: 'vuoto' });
    else if (f.size > limite) scartati.push({ nome: nomePulito(f.name), motivo: 'grande', limiteMb: limite / MB });
    else if (gia + buoni.length >= MAX_VOCI) scartati.push({ nome: nomePulito(f.name), motivo: 'troppi' });
    else if (peso + pesoStimato(f, originale) > totaleMassimo(azienda)) scartati.push({ nome: nomePulito(f.name), motivo: 'insieme', limiteMb: totaleMassimo(azienda) / MB });  // [palacan-limiti1]
    else {
      buoni.push(f);
      peso += pesoStimato(f, originale);
    }
  }
  return { buoni, scartati };
}

export function dentro(larga, alta, lato) {
  const k = Math.min(1, lato / Math.max(larga, alta));
  return { larga: Math.max(1, Math.round(larga * k)), alta: Math.max(1, Math.round(alta * k)) };
}

function disegna(sorgente, larga, alta) {
  const tela = document.createElement('canvas');
  tela.width = larga;
  tela.height = alta;
  const c = tela.getContext('2d');
  c.fillStyle = '#fff';  // JPEG non ha la trasparenza: senza, diventerebbe nera
  c.fillRect(0, 0, larga, alta);
  c.drawImage(sorgente, 0, 0, larga, alta);
  return tela;
}
const inBlob = (tela, qualita) => new Promise((ok, ko) => tela.toBlob((b) => (b ? ok(b) : ko(new Error('immagine non disegnabile'))), 'image/jpeg', qualita));
const miniDi = (sorgente, larga, alta) => {
  const m = dentro(larga, alta, LATO_MINI);
  return disegna(sorgente, m.larga, m.alta).toDataURL('image/jpeg', 0.5).split(',')[1];
};

async function foto(file, originale) {
  const immagine = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = immagine;
    const base = { larga: width, alta: height, mini: miniDi(immagine, width, height) };
    if (originale || tipoPulito(file.type) === 'image/gif') return { blob: await togliDati(file), ...base };  // com'e', senza i dati nascosti (le GIF restano animate)
    const d = dentro(width, height, LATO);
    return { blob: await inBlob(disegna(immagine, d.larga, d.alta), 0.82), ...base, ...d, nome: nomePulito(file.name).replace(/\.[^.]+$/, '') + '.jpg' };
  } finally {
    immagine.close?.();
  }
}

async function filmato(file, secondiGirati) {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  try {
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = ko; setTimeout(ko, 8000); v.src = url; });
    const { videoWidth: larga, videoHeight: alta, duration } = v;
    return { blob: file, larga, alta, mini: miniDi(v, larga, alta), secondi: Number.isFinite(duration) ? duration : secondiGirati };
  } finally {
    v.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

const eHeic = (f) => /^image\/hei[cf]/.test(tipoPulito(f.type)) || /\.hei[cf]$/i.test(f.name || '');

/** { blob, nome, tipo, larga, alta, mini, secondi }. Dalla libreria le foto si alleggeriscono; con "originale" (voce File) la
 *  qualita' resta quella di partenza. In tutti e due i casi posizione, data e dati del telefono si tolgono: se non si riesce,
 *  errore e non parte niente. */
export async function prepara(file, { originale = false } = {}) {
  const semplice = { nome: nomePulito(file.name), tipo: tipoPulito(file.type) };
  const genere = genereDi(file.type);
  if (genere === 'immagine' || (eHeic(file) && !originale)) {
    try {
      const fatto = await foto(file, originale);
      return { ...semplice, ...fatto, tipo: fatto.nome ? 'image/jpeg' : semplice.tipo };
    } catch (_) {
      // il browser non la sa aprire: parte come documento, pulita
      return { ...semplice, tipo: 'application/octet-stream', blob: await togliDati(file) };
    }
  }
  const blob = await togliDati(file);  // i documenti tornano com'erano
  if (genere === 'video') {
    try { return { ...semplice, ...await filmato(blob, file.secondiGirati) }; } catch (_) { /* anteprima non riuscita: parte lo stesso */ }
  }
  return { ...semplice, blob };
}
