// src/utils/registraVoce.js  [palacan-allegati1]
//
// Messaggio vocale: al massimo 60 secondi, poi si ferma e parte da solo. Senza riascolto (deciso il 31/12/2026).
// Annullare non manda niente. Sotto un secondo non parte: e' un tocco per errore.
import { MAX_AUDIO_S } from './allegatiMessaggio';
import { inizioCattura } from './audioCondiviso';

const FORMATI = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const MINIMO_S = 1;

export const vocaleDisponibile = () => Boolean(globalThis.MediaRecorder && navigator.mediaDevices?.getUserMedia);

/** Avvia la registrazione. secondi(n) ogni decimo; finito({ blob, secondi } | null) una volta sola: null = niente da
 *  mandare. Restituisce { invia, annulla }. Se il microfono e' negato la promessa fallisce. */
export async function registraVoce({ secondi = () => {}, finito }) {
  const fineCattura = inizioCattura();  // [palacan-audio1]
  const flusso = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch((e) => { fineCattura(); throw e; });
  const spegni = () => { flusso.getTracks().forEach((t) => t.stop()); fineCattura(); };  // la spia del microfono non resta mai accesa
  let registratore;
  try {
    const mimeType = FORMATI.find((f) => MediaRecorder.isTypeSupported?.(f));
    registratore = new MediaRecorder(flusso, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
  } catch (e) {
    spegni();
    throw e;
  }
  const parti = [];
  const inizio = performance.now();
  let durata = 0;
  let manda = true;
  let chiuso = false;
  let orologio = null;
  const passati = () => Math.min(MAX_AUDIO_S, (performance.now() - inizio) / 1000);
  const ferma = (mandare) => {
    if (chiuso) return;
    chiuso = true;
    manda = mandare;
    durata = passati();
    clearInterval(orologio);
    if (registratore.state !== 'inactive') registratore.stop();
    else registratore.onstop();
  };
  registratore.ondataavailable = (e) => { if (e.data?.size) parti.push(e.data); };
  registratore.onerror = () => ferma(false);
  registratore.onstop = () => {
    if (!chiuso) { chiuso = true; clearInterval(orologio); manda = false; }  // fermato dal sistema (es. una chiamata): non si manda a meta'
    spegni();
    const blob = new Blob(parti, { type: (registratore.mimeType || 'audio/webm').split(';')[0] });
    finito(manda && durata >= MINIMO_S && blob.size ? { blob, secondi: Math.round(durata * 10) / 10 } : null);
  };
  flusso.getAudioTracks?.().forEach((t) => t.addEventListener?.('ended', () => ferma(false)));
  registratore.start(1000);
  orologio = setInterval(() => {
    const n = passati();
    secondi(n);
    if (n >= MAX_AUDIO_S) ferma(true);
  }, 100);
  return { invia: () => ferma(true), annulla: () => ferma(false) };
}
