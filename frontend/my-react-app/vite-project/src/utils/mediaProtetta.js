// src/utils/mediaProtetta.js  [palacan-vocevideo1]
//
// Collega la nostra cifratura (cifraMedia.worker.js) a una chiamata. Un worker per chiamata: alla fine si spegne e le chiavi con
// lui. Le chiavi sono CryptoKey non esportabili: nemmeno il codice dell'app puo' rileggerle.
export const PROTEZIONE = Object.freeze({ forte: 'forte', base: 'base' });

/** Il browser sa far passare voce e video da un worker? (Chrome e Edge 141+, Safari 15.4+, Firefox 117+) */
export const saCifrare = () => typeof RTCRtpScriptTransform === 'function' && typeof Worker === 'function' && typeof TransformStream === 'function';

/** I soli formati video che sappiamo cifrare pezzo per pezzo (piu' quelli di servizio del browser). */
export const formatoCifrabile = (mime) => !/^video\/(vp9|av1|av1x|h265|hevc)/i.test(String(mime));

const ATTESA_MS = 3000;

/** null se il worker non parte (file non scaricato, browser che lo vieta): la chiamata si fa lo stesso, con la cifratura del
 *  browser, e l'app lo dice. Collegarlo senza aspettarlo vorrebbe dire una chiamata muta. */
export async function creaMediaProtetta() {
  let operaio;
  const partito = await new Promise((ok) => {
    const ferma = setTimeout(() => ok(false), ATTESA_MS);
    const fine = (v) => { clearTimeout(ferma); ok(v); };
    try {
      operaio = new Worker(new URL('./cifraMedia.worker.js', import.meta.url), { type: 'module' });
      operaio.onmessage = () => fine(true);
      operaio.onerror = () => fine(false);
    } catch (_) { fine(false); }
  });
  if (!partito) { operaio?.terminate(); return null; }
  const collega = (parte, verso, genere) => {
    if (!parte || parte.transform || (genere !== 'audio' && genere !== 'video')) return;
    parte.transform = new RTCRtpScriptTransform(operaio, { verso, genere });
  };
  return {
    /** Prima dell'offerta o della risposta: da qui niente parte senza passare dal worker. */
    invii: (pc) => pc.getSenders().forEach((s) => collega(s, 'invio', s.track?.kind)),
    arrivo: (ricevitore) => collega(ricevitore, 'arrivo', ricevitore?.track?.kind),
    attiva: (chiavi) => operaio.postMessage({ chiavi }),
    lasciaPassare: () => operaio.postMessage({ passa: true }),
    chiudi: () => operaio.terminate(),
  };
}

/** La voce a grandezza costante: con quella variabile, anche cifrata, dalla misura dei pacchetti si indovinano le parole.
 *  Si scrive nella descrizione dell'ALTRO, che dice al nostro browser come mandare: vale anche se la sua app e' vecchia. */
export function voceCostante(descrizione) {
  if (!descrizione?.sdp) return descrizione;
  const opus = /^a=rtpmap:(\d+) opus\/48000/im.exec(descrizione.sdp)?.[1];
  if (!opus) return descrizione;
  const riga = new RegExp(`^(a=fmtp:${opus} )([^\\r\\n]*)`, 'm');
  const regole = (v) => [...v.split(';').map((x) => x.trim()).filter((x) => x && !/^(cbr|usedtx)=/i.test(x)), 'cbr=1', 'usedtx=0'].join(';');
  const sdp = riga.test(descrizione.sdp)
    ? descrizione.sdp.replace(riga, (_, a, b) => a + regole(b))
    : descrizione.sdp.replace(new RegExp(`^(a=rtpmap:${opus} [^\\r\\n]*)`, 'm'), `$1\r\na=fmtp:${opus} cbr=1;usedtx=0`);
  return { type: descrizione.type, sdp };
}
