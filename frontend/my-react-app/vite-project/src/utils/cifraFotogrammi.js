// src/utils/cifraFotogrammi.js  [palacan-vocevideo1]
//
// Cifratura NOSTRA di ogni pezzo di voce e di ogni fotogramma video, sopra quella del browser (DTLS-SRTP). Gira nel worker
// (cifraMedia.worker.js); qui ci sono solo i conti, provati da soli nei test. La chiave viene da chiaveChiamata.js.
//
//   [ inizio in chiaro ][ AES-256-GCM del resto + sigillo 16 ][ contatore 4 ][ tipo 1 ]
//
//   - Una chiave per verso e per traccia (voce, video): contatori uguali non si incontrano mai. Nonce = base segreta XOR
//     contatore; il contatore cresce sempre e a 2^32 ci si ferma (sono anni di chiamata).
//   - "Inizio in chiaro": i pochi byte che il browser deve leggere per spedire e ricomporre (1 per la voce, 3 o 10 per VP8,
//     l'intestazione per H264). Restano comunque dentro la cifratura del browser. Sono autenticati, tranne i parametri H264
//     (SPS/PPS), che il browser puo' ripetere o riscrivere lungo la strada.
//   - Ripetizioni: un pezzo gia' visto, o piu' vecchio degli ultimi FINESTRA, si scarta.
//   - Non si apre = si scarta. Mai un ripiego: con la chiave attiva un pezzo non cifrato da noi non passa.
export const TIPO = Object.freeze({ voce: 0x11, vp8: 0x12, h264: 0x13 });
export const SIGILLO = 16;
const CODA = 5;
export const MASSIMO = 0xffffffff;
export const FINESTRA = 2048;

const inizioNal = (b, i) => (b[i] === 0 && b[i + 1] === 0 && (b[i + 2] === 1 ? 3 : b[i + 2] === 0 && b[i + 3] === 1 ? 4 : 0)) || 0;

/** H264 (Annex B) dal primo byte: un VP8 mostrato non comincia mai cosi'. */
export const eH264 = (b) => b.length > 4 && inizioNal(b, 0) > 0;

/** Dove comincia la prima fetta d'immagine (tipi 1 e 5): posizione della sua intestazione, o -1. */
export function primaFetta(b) {
  for (let i = 0; i + 3 < b.length; i += 1) {
    const n = inizioNal(b, i);
    if (!n) continue;
    const t = b[i + n] & 0x1f;
    if (t === 1 || t === 5) return i + n;
    i += n - 1;
  }
  return -1;
}

/** In un fotogramma H264 due zeri seguiti da 0..3 hanno un significato: si separano con un 3, come fa il codec. */
export function proteggi(b) {
  const fuori = new Uint8Array(b.length + Math.ceil(b.length / 2) + 1);
  let n = 0;
  let zeri = 0;
  for (const x of b) {
    if (zeri >= 2 && x <= 3) { fuori[n] = 3; n += 1; zeri = 0; }
    fuori[n] = x; n += 1;
    zeri = x === 0 ? zeri + 1 : 0;
  }
  return fuori.slice(0, n);
}
export function togliProtezione(b) {
  const fuori = new Uint8Array(b.length);
  let n = 0;
  let zeri = 0;
  for (const x of b) {
    if (zeri >= 2 && x === 3) { zeri = 0; continue; }
    fuori[n] = x; n += 1;
    zeri = x === 0 ? zeri + 1 : 0;
  }
  return fuori.slice(0, n);
}

const nonce = (base, contatore) => {
  const iv = Uint8Array.from(base);
  for (let i = 0; i < 4; i += 1) iv[11 - i] ^= (contatore >>> (8 * i)) & 0xff;
  return iv;
};
const unisci = (...parti) => {
  const tutto = new Uint8Array(parti.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parti) { tutto.set(p, i); i += p.length; }
  return tutto;
};

// { tipo, chiari, legati }: quanti byte restano in chiaro e quali si autenticano. null = non sappiamo trattarlo.
function inizio(b, genere, tipo) {
  if (genere === 'audio') return { tipo: TIPO.voce, chiari: 1, legati: b.subarray(0, 1) };
  if (tipo === TIPO.h264) {
    const f = primaFetta(b);
    // intestazione della fetta e i 3 byte che il browser legge per sapere a quali parametri si riferisce
    return f < 0 || b.length < f + 5 ? null : { tipo, chiari: f + 4, legati: b.subarray(f, f + 4) };
  }
  const chiari = (b[0] & 1) === 0 ? 10 : 3;  // VP8: intero (chiave) o differenza
  return b.length <= chiari ? null : { tipo, chiari, legati: b.subarray(0, chiari) };
}

/** chi manda: cifra(byte) -> byte cifrati, o null se il pezzo non si puo' trattare (e allora non parte). */
export function creaCifra({ chiave, base, genere, da = 0 }) {
  let contatore = da;
  return async (b) => {
    if (b.length < 2 || contatore > MASSIMO) return null;
    const p = inizio(b, genere, genere === 'video' && eH264(b) ? TIPO.h264 : TIPO.vp8);
    if (!p) return null;
    const c = contatore;
    contatore += 1;
    const numero = Uint8Array.of(c >>> 24, (c >>> 16) & 0xff, (c >>> 8) & 0xff, c & 0xff);
    const cifrato = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce(base, c), additionalData: unisci(Uint8Array.of(p.tipo), p.legati) }, chiave, b.subarray(p.chiari),
    ));
    const resto = unisci(cifrato, numero);
    // il byte del tipo (>= 0x11) chiude sempre il pezzo: un fotogramma H264 non puo' finire con uno zero
    return p.tipo === TIPO.h264
      ? unisci(b.subarray(0, p.chiari - 3), proteggi(unisci(b.subarray(p.chiari - 3, p.chiari), resto)), Uint8Array.of(p.tipo))
      : unisci(b.subarray(0, p.chiari), resto, Uint8Array.of(p.tipo));
  };
}

/** chi riceve: apre(byte) -> byte in chiaro, o null (falso, ripetuto, non nostro). */
export function creaApre({ chiave, base, genere }) {
  let massimo = -1;
  const visti = new Set();
  return async (b) => {
    const tipo = b[b.length - 1];
    if (genere === 'audio' ? tipo !== TIPO.voce : tipo !== TIPO.vp8 && tipo !== TIPO.h264) return null;
    let testa;
    let corpo;
    let legati;
    if (tipo === TIPO.h264) {
      const f = primaFetta(b);
      if (f < 0) return null;
      const fetta = togliProtezione(b.subarray(f + 1, b.length - 1));
      if (fetta.length < 3 + SIGILLO + 4) return null;
      testa = unisci(b.subarray(0, f + 1), fetta.subarray(0, 3));
      legati = testa.subarray(f);
      corpo = fetta.subarray(3);
    } else {
      const p = inizio(b, genere, tipo);
      if (!p || b.length < p.chiari + SIGILLO + CODA) return null;
      testa = b.subarray(0, p.chiari);
      legati = p.legati;
      corpo = b.subarray(p.chiari, b.length - 1);
    }
    const n = corpo.length - 4;
    const c = ((corpo[n] << 24) | (corpo[n + 1] << 16) | (corpo[n + 2] << 8) | corpo[n + 3]) >>> 0;
    if (c <= massimo - FINESTRA || visti.has(c)) return null;
    let chiaro;
    try {
      chiaro = new Uint8Array(await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: nonce(base, c), additionalData: unisci(Uint8Array.of(tipo), legati) }, chiave, corpo.subarray(0, n),
      ));
    } catch (_) {
      return null;
    }
    if (visti.has(c)) return null;
    visti.add(c);  // solo dopo averlo aperto: un pezzo falso non puo' bruciare il numero di uno vero
    if (c > massimo) massimo = c;
    if (visti.size > 2 * FINESTRA) for (const v of visti) if (v <= massimo - FINESTRA) visti.delete(v);
    return unisci(testa, chiaro);
  };
}
