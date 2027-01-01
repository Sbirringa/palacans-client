// src/utils/audioCondiviso.js  [palacan-audio1]
//
// Un solo motore audio per tutti i suoni dell'app, acceso solo mentre suona, e una fine ordinata per il microfono.
// Trovato il 01/01/2027: sull'iPhone, chiusa una chiamata, restava un pezzetto di 60 millesimi ripetuto all'infinito. Alla
// chiusura succedevano insieme quattro cose: il lettore della voce ancora attaccato alla connessione che si chiudeva, il
// microfono che si spegneva, due motori audio sempre accesi e il suono "inviato" del registro chiamate. Ora una alla volta:
//   staccaAudio()  i lettori della chiamata si fermano PRIMA di chiudere microfono e connessione;
//   fineCattura()  a microfono spento il telefono torna all'audio normale, e per poco i nostri suoni aspettano.
import { diagnostica } from './diagnostica';

const SILENZIO_MS = 1200;
let contesto = null;
let sonno = null;
let svegliato = false;
let zittiFino = 0;
let catture = 0;
const lettori = new Set();
const ora = () => Date.now();

/** Il motore audio, o null se non si puo' suonare adesso. */
export function prendiContesto() {
  if (ora() < zittiFino) return null;
  if (contesto) return contesto;
  // [palacan-suoni2] [palacan-notifiche9c] prima del primo tocco o tasto sulla pagina il browser non lascia partire l'audio (e scrive l'avviso
  // "AudioContext was not allowed to start"): l'audio si crea solo dopo il primo gesto, prima si resta in silenzio.
  if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  const Classe = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!Classe) return null;
  try { contesto = new Classe(); } catch (_) { contesto = null; }
  return contesto;
}

const addormenta = () => { clearTimeout(sonno); sonno = null; try { contesto?.suspend?.()?.catch?.(() => {}); } catch (_) { /* gia' chiuso */ } };

/** Da chiamare quando si suona: lo sveglia, e lo riaddormenta appena le note sono finite. */
export function tieniSveglio(c, secondi) {
  if (c.state !== 'running') c.resume?.()?.catch?.(() => {});
  clearTimeout(sonno);
  sonno = setTimeout(addormenta, secondi * 1000 + 600);
}

/** Al primo tocco: su iPhone il motore si puo' accendere da solo, dopo, solo se la prima volta l'ha acceso un gesto. */
export function installaSbloccoAudio() {
  if (installaSbloccoAudio.fatto || typeof window === 'undefined') return;
  installaSbloccoAudio.fatto = true;
  const sblocca = () => {
    if (svegliato) return;
    const c = prendiContesto();
    if (!c) return;
    Promise.resolve(c.resume?.()).then(() => { svegliato = true; tieniSveglio(c, 0); }).catch(() => {});  // rifiutato: si riprova al tocco dopo
  };
  // su iPhone vale come gesto il dito che si alza, non quello che si appoggia
  for (const gesto of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(gesto, sblocca, { capture: true, passive: true });
}

/** Un lettore (audio o video) che sta facendo sentire la chiamata. */
export const registraLettore = (el) => { if (el) lettori.add(el); };

export function staccaAudio() {
  for (const el of lettori) {
    try { el.pause?.(); } catch (_) { /* gia' tolto dalla pagina */ }
    try { el.srcObject = null; } catch (_) { /* idem */ }
  }
  lettori.clear();
  addormenta();
}

const sessione = () => (typeof navigator !== 'undefined' ? navigator.audioSession : null);
const scriviStato = (quando) => diagnostica(`[DIAG] audio: ${quando} sessione=${sessione()?.type || '-'} motore=${contesto?.state || 'spento'} microfoni=${catture} lettori=${lettori.size}`);

/** La chiamata sta finendo: per poco i nostri suoni aspettano (il registro chiamate manda un messaggio proprio adesso). */
export const zittisci = () => { zittiFino = ora() + SILENZIO_MS; };

/** Si accende il microfono. Restituisce la funzione da chiamare DOPO averlo spento (vale una volta sola). */
export function inizioCattura() {
  catture += 1;
  zittiFino = 0;
  // richiamata subito dopo una fine: con il tipo "solo ascolto" Safari rifiuterebbe il microfono
  try { const s = sessione(); if (s && s.type === 'playback') s.type = 'auto'; } catch (_) { /* non permesso */ }
  let finita = false;
  return () => {
    if (finita) return;
    finita = true;
    catture -= 1;
    if (catture > 0) return;
    zittisci();
    addormenta();
    // Safari: con il microfono l'iPhone passa in "modalita' telefonata" e a volte ci resta. Cambiare tipo e rimetterlo
    // automatico lo costringe a ripartire pulito. Gli altri browser non hanno questa voce e non fanno niente.
    const s = sessione();
    try { if (s) s.type = 'playback'; } catch (_) { /* non permesso */ }
    setTimeout(() => {
      if (catture > 0) return;
      try { if (s) s.type = 'auto'; } catch (_) { /* non permesso */ }
      scriviStato('microfono spento');
    }, 400);
    setTimeout(() => { if (catture === 0) scriviStato('dopo 3 secondi'); }, 3000);
  };
}

/** Solo per le prove. */
export function _azzeraAudio() {
  clearTimeout(sonno);
  contesto = null; sonno = null; svegliato = false; zittiFino = 0; catture = 0;
  lettori.clear();
}
