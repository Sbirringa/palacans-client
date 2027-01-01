// src/utils/allegatiMessaggio.js  [palacan-allegati1]
//
// Gli allegati dentro il messaggio cifrato: { text: '📎 foto.jpg', allegati: { v: 1, dida, voci: [...] } }.
// "text" c'e' sempre: un'app non ancora aggiornata mostra il nome del file invece di niente.
// Quello che arriva lo ha scritto un altro (anche con un'app modificata): si controlla tutto PRIMA di usarlo e si
// ricostruisce solo cio' che e' ammesso. Una voce non valida si scarta; il messaggio resta.
import { VERSIONE, daBase64, inBase64, pianoFile } from './allegatiCifrati';

export const MAX_VOCI = 10;
export const MAX_AUDIO_S = 60;
const TETTO_BYTE = 200 * 1024 * 1024;  // rete di sicurezza: i limiti veri li decide il server
const MAX_DIDA = 4000;
const MAX_NOME = 120;
const MAX_MINI = 2400;
const MAX_COPERTINA = 24000;  // [palacan-video1]
const MAX_COPERTINE = 3;
const JPEG64 = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
const GENERI = {
  immagine: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac'],
};
const ICONE = { immagine: '📷', video: '🎬', audio: '🎤', file: '📎' };

/** Nome mostrabile: niente percorsi, caratteri invisibili o che girano il testo ("fattura[RLO]fdp.exe" sembra un pdf). */
export function nomePulito(nome) {
  const pulito = String(nome ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (pulito.length <= MAX_NOME) return pulito || 'file';
  const punto = pulito.lastIndexOf('.');
  const coda = punto > 0 && pulito.length - punto <= 12 ? pulito.slice(punto) : '';
  return `${pulito.slice(0, MAX_NOME - coda.length - 1)}…${coda}`;
}

export const tipoPulito = (tipo) => String(tipo ?? '').split(';')[0].trim().toLowerCase();

/** Come si mostra: SVG, HTML e tutto il resto sono "file" (solo da scaricare), mai aperti nella pagina. */
export function genereDi(tipo) {
  const t = tipoPulito(tipo);
  return Object.keys(GENERI).find((g) => GENERI[g].includes(t)) || 'file';
}

const chiave32 = (v) => {
  if (typeof v !== 'string' || v.length !== 44) return null;
  try {
    const b = daBase64(v);
    return b.length === 32 && inBase64(b) === v ? v : null;
  } catch (_) {
    return null;
  }
};
const numero = (v, massimo) => (Number.isFinite(v) && v > 0 && v <= massimo ? Math.round(v * 10) / 10 : undefined);

function voceValida(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  if (typeof v.id !== 'string' || !/^[0-9a-f]{64}$/.test(v.id)) return null;
  const k = chiave32(v.k);
  const h = chiave32(v.h);
  if (!k || !h || !Number.isSafeInteger(v.byte) || v.byte < 1 || v.byte > TETTO_BYTE) return null;
  const tipo = tipoPulito(v.tipo);
  const genere = genereDi(tipo);
  const voce = { id: v.id, k, h, byte: v.byte, pezzi: pianoFile(v.byte).pezzi, nome: nomePulito(v.nome), tipo: genere === 'file' ? 'application/octet-stream' : tipo, genere };
  if (genere === 'immagine' || genere === 'video') {
    const larga = numero(v.larga, 20000);
    const alta = numero(v.alta, 20000);
    if (larga && alta) Object.assign(voce, { larga, alta });
    if (typeof v.mini === 'string' && v.mini.length <= MAX_MINI && JPEG64.test(v.mini)) voce.mini = v.mini;  // solo JPEG
    if (genere === 'video' && typeof v.copertina === 'string' && v.copertina.length <= MAX_COPERTINA && JPEG64.test(v.copertina)) voce.copertina = v.copertina;  // [palacan-video1]
  }
  if (genere === 'audio' || genere === 'video') {
    const secondi = numero(v.secondi, 6 * 3600);
    if (secondi) voce.secondi = secondi;
  }
  if (genere === 'audio' && v.voce === true) voce.voce = true;  // registrato nell'app
  return voce;
}

/** Gli allegati di un messaggio decifrato, ricontrollati; undefined se non ce ne sono di validi. Mai un'eccezione. */
export function allegatiDelMessaggio(contenuto) {
  try {
    const a = contenuto && typeof contenuto === 'object' ? contenuto.allegati : null;
    if (!a || typeof a !== 'object' || a.v !== VERSIONE || !Array.isArray(a.voci)) return undefined;
    const voci = a.voci.slice(0, MAX_VOCI).map(voceValida).filter(Boolean);
    if (!voci.length) return undefined;
    voci.filter((v) => v.copertina).slice(MAX_COPERTINE).forEach((v) => { delete v.copertina; });
    return { v: VERSIONE, dida: typeof a.dida === 'string' ? a.dida.slice(0, MAX_DIDA) : '', voci };
  } catch (_) {
    return undefined;
  }
}

/** Il testo per le app vecchie, le anteprime e le risposte. */
export function testoAllegati(allegati) {
  const { voci, dida } = allegati;
  const nomi = voci.length === 1 ? voci[0].nome : `${voci[0].nome} +${voci.length - 1}`;
  return `${ICONE[voci[0].genere]} ${nomi}${dida ? `\n${dida}` : ''}`;
}

/** Il contenuto da cifrare con Megolm: identico a prima quando non ci sono allegati. */
export function contenutoMessaggio({ text, replyTo = null, allegati = null }) {
  return { text, ...(replyTo ? { replyTo } : {}), ...(allegati ? { allegati } : {}) };
}
