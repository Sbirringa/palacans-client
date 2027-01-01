// src/utils/registraVideo.js  [palacan-camera1]
//
// Video girato dentro l'app. I fotogrammi passano da una tela: cosi' il video e' sempre dritto (alcuni iPhone salvano di
// traverso quello preso direttamente dalla fotocamera) e al massimo 720p. Si ferma da solo alla durata massima, o prima se
// il file sta per superare il limite di invio (non tutti i telefoni rispettano la qualita' chiesta). Niente esce da qui.
import { inizioCattura } from './audioCondiviso';
import { limiteByte } from './preparaAllegati';

/** Durata massima di un video girato dall'app, in secondi. */
export const MAX_VIDEO_S = { free: 120, azienda: 300 };
const LATO_VIDEO = 1280;
const BIT_MASSIMI = 2_500_000;
// prima H.264, che si apre ovunque; VP8 dove non c'e'. 'video/mp4' senza dettagli solo dopo: su certi browser vuol dire VP9
const FORMATI = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];

export const formatoVideo = () => (globalThis.MediaRecorder ? FORMATI.find((f) => MediaRecorder.isTypeSupported?.(f)) || null : null);
export const videoPossibile = () => Boolean(formatoVideo() && globalThis.HTMLCanvasElement?.prototype.captureStream);

/** Bit al secondo: quelli di un buon 720p, meno se con la durata massima non starebbero nel limite. */
export const bitVideo = (limite, secondi) => Math.round(Math.min(BIT_MASSIMI, (limite * 8 * 0.85) / secondi));

export function misureVideo(larga, alta, lato = LATO_VIDEO) {
  const k = Math.min(1, lato / Math.max(larga, alta, 1));
  const pari = (n) => Math.max(2, Math.round((n * k) / 2) * 2);  // i codificatori vogliono numeri pari
  return { larga: pari(larga), alta: pari(alta) };
}

/** Disegna il fotogramma intero e centrato (se il telefono viene girato a meta' compaiono due bande, mai un video storto). */
function copia(c, video, tela) {
  const k = Math.min(tela.width / video.videoWidth, tela.height / video.videoHeight);
  const [l, a] = [video.videoWidth * k, video.videoHeight * k];
  if (l < tela.width - 1 || a < tela.height - 1) { c.fillStyle = '#000'; c.fillRect(0, 0, tela.width, tela.height); }
  c.drawImage(video, (tela.width - l) / 2, (tela.height - a) / 2, l, a);
}

/** La foto com'e' nella fotocamera: dritta, non a specchio, senza posizione ne' altri dati. */
export function scattaFoto(video) {
  const tela = document.createElement('canvas');
  tela.width = video.videoWidth;
  tela.height = video.videoHeight;
  copia(tela.getContext('2d'), video, tela);
  return new Promise((ok, ko) => tela.toBlob((b) => (b ? ok(new File([b], `${nomeOra()}.jpg`, { type: 'image/jpeg' })) : ko(new Error('foto_vuota'))), 'image/jpeg', 0.93));
}

const nomeOra = (d = new Date()) => `Palacans ${d.getFullYear()}-${[d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('.')}`;

/** Avvia. secondi(n) mentre gira; finito(File | null) una volta sola. Restituisce { ferma, annulla }.
 *  Se il microfono e' negato la promessa fallisce con "microfono". */
export async function registraVideo({ video, azienda = false, secondi = () => {}, finito }) {
  let voce;
  const fineCattura = inizioCattura();  // [palacan-audio1]
  try {
    voce = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (_) {
    fineCattura();
    throw new Error('microfono');
  }
  const massimo = MAX_VIDEO_S[azienda ? 'azienda' : 'free'];
  const limite = limiteByte('video/mp4', azienda);
  let flusso = null;
  let registratore;
  let attivo = true;
  const spegni = () => { attivo = false; [voce, flusso].forEach((f) => f?.getTracks().forEach((t) => t.stop())); fineCattura(); };
  try {
    const tela = document.createElement('canvas');
    const m = misureVideo(video.videoWidth, video.videoHeight);
    tela.width = m.larga;
    tela.height = m.alta;
    const c = tela.getContext('2d', { alpha: false });
    const disegna = () => {
      if (!attivo) return;
      if (video.videoWidth) copia(c, video, tela);
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(disegna);
      else requestAnimationFrame(disegna);
    };
    disegna();
    flusso = tela.captureStream(30);
    registratore = new MediaRecorder(new MediaStream([...flusso.getVideoTracks(), ...voce.getAudioTracks()]), { mimeType: formatoVideo(), videoBitsPerSecond: bitVideo(limite, massimo), audioBitsPerSecond: 64000 });
  } catch (e) {
    spegni();
    throw e;
  }
  const parti = [];
  let byte = 0;
  let inizio = performance.now();
  let durata = 0;
  let chiuso = false;
  let tieni = true;
  let orologio = null;
  const passati = () => Math.min(massimo, (performance.now() - inizio) / 1000);
  const ferma = (conserva) => {
    if (!conserva) tieni = false;
    if (chiuso) return;
    chiuso = true;
    durata = passati();
    clearInterval(orologio);
    if (registratore.state !== 'inactive') registratore.stop();
  };
  let ritmo = 0;
  registratore.ondataavailable = (e) => {
    if (!e.data?.size) return;
    parti.push(e.data);
    byte += e.data.size;
    ritmo = Math.max(ritmo, e.data.size);
    if (byte + ritmo * 3 > limite) ferma(true);  // ci sta ancora, con il margine per l'ultimo pezzo
  };
  registratore.onstart = () => { inizio = performance.now(); };
  registratore.onerror = () => ferma(true);
  registratore.onstop = () => {
    if (!chiuso) { chiuso = true; durata = passati(); clearInterval(orologio); }  // fermato dal telefono: quello girato resta
    spegni();
    const tipo = (registratore.mimeType || formatoVideo()).split(';')[0];
    if (!tieni || !byte || durata < 0.5) { finito(null); return; }
    const file = new File(parti, `${nomeOra()}.${tipo.includes('mp4') ? 'mp4' : 'webm'}`, { type: tipo });
    file.secondiGirati = Math.round(durata * 10) / 10;  // dentro il file la durata spesso manca
    finito(file);
  };
  registratore.start(1000);
  orologio = setInterval(() => {
    const n = passati();
    secondi(n);
    if (n >= massimo) ferma(true);
  }, 200);
  return { ferma: () => ferma(true), annulla: () => ferma(false) };
}

/** I WebM girati da un browser non dicono quanto durano, e la barra del lettore resta ferma in fondo. Un salto alla fine e
 *  ritorno glielo fa scoprire. Solo WebM: gli MP4 dell'iPhone non ne hanno bisogno. Si usa in onLoadedMetadata. */
export const durataVera = (tipo) => (String(tipo).includes('webm') ? (e) => {
  const v = e.currentTarget;
  if (v.duration !== Infinity) return;
  const trovata = () => {
    if (v.duration === Infinity) return;
    v.removeEventListener('durationchange', trovata);
    v.currentTime = 0;
    if (v.autoplay) v.play().catch(() => {});
  };
  v.addEventListener('durationchange', trovata);
  v.currentTime = 1e101;
} : undefined);
