// src/utils/qualitaChiamata.js  [palacan-qualita1]
//
// Qualita' di voce e video nelle chiamate, misurata con chiamate vere su reti buone e cattive:
//   - voce: Opus piu' ricco (48 kbit/s) e ogni pacchetto porta anche una copia del precedente (RED): se uno si perde la parola
//     si sente lo stesso. Costa pochissimo (una voce in tutto pesa meno di un decimo di un video);
//   - video: parte gia' nitido invece di salire piano, fino a 720p; con poca rete scende da solo;
//   - chi non sta guardando (chiamata ridotta a barra, finestra nascosta) lo dice all'altro, che smette di mandare il video:
//     meno batteria, meno dati, meno traffico per il nostro server. Al ritorno l'immagine riparte subito.
// Ogni passo e' facoltativo: se il browser o l'app dell'altro non lo sanno fare, la chiamata va avanti come prima.
import { voceCostante } from './mediaProtetta';

export const VOCE_BIT = 48000;
export const VIDEO_MASSIMO = 1800000;
export const VIDEO_RETE_DEBOLE = 1000000;  // 480p: con pochi dati e' piu' nitido di un 720p sgranato
export const VIDEO_PARTENZA_KBIT = 1200;
const CANALE = 'vista';

/** La descrizione dell'ALTRO dice al nostro browser come mandare: voce costante e ricca, video che parte nitido. */
export function descrizioneBuona(descrizione) {
  const d = voceCostante(descrizione);
  if (!d?.sdp) return d;
  const aggiungi = (sdp, pt, nome, valore) => {
    const riga = new RegExp(`^a=fmtp:${pt} ([^\\r\\n]*)`, 'm');
    if (!riga.test(sdp)) return sdp.replace(new RegExp(`^(a=rtpmap:${pt} [^\\r\\n]*)`, 'm'), `$1\r\na=fmtp:${pt} ${nome}=${valore}`);
    return sdp.replace(riga, (_, v) => `a=fmtp:${pt} ${[...v.split(';').filter((x) => x.trim() && !x.trim().startsWith(`${nome}=`)), `${nome}=${valore}`].join(';')}`);
  };
  let { sdp } = d;
  for (const m of d.sdp.matchAll(/^a=rtpmap:(\d+) (opus|H264|VP8)\//gim)) {
    sdp = /opus/i.test(m[2]) ? aggiungi(sdp, m[1], 'maxaveragebitrate', VOCE_BIT) : aggiungi(sdp, m[1], 'x-google-start-bitrate', VIDEO_PARTENZA_KBIT);
  }
  return { type: d.type, sdp };
}

/** Voce con la copia di riserva (RED) per prima, se il browser ce l'ha. */
export function preferisciVoceSicura(pc) {
  try {
    const tutti = RTCRtpSender.getCapabilities('audio').codecs;
    const red = tutti.filter((c) => /^audio\/red$/i.test(c.mimeType));
    const opus = tutti.filter((c) => /^audio\/opus$/i.test(c.mimeType));
    if (!red.length || !opus.length) return;
    const ordine = [...red, ...opus, ...tutti.filter((c) => !red.includes(c) && !opus.includes(c))];
    for (const tr of pc.getTransceivers()) {
      if (tr.sender?.track?.kind === 'audio' || tr.receiver?.track?.kind === 'audio') tr.setCodecPreferences(ordine);
    }
  } catch (_) { /* il browser sceglie da solo */ }
}

async function regola(mittente, cambia) {
  try {
    const p = mittente.getParameters();
    if (!p.encodings || !p.encodings.length) p.encodings = [{}];
    cambia(p);
    await mittente.setParameters(p);
  } catch (_) { /* valori del browser */ }
}

/** Quanto mandare: la voce passa sempre prima del video. */
export async function limitaInvio(pc) {
  if (!pc || typeof pc.getSenders !== 'function') return;
  for (const s of pc.getSenders()) {
    if (!s.track || typeof s.getParameters !== 'function') continue;
    if (s.track.kind === 'audio') {
      await regola(s, (p) => { p.encodings[0].priority = 'high'; p.encodings[0].networkPriority = 'high'; });
    } else {
      await regola(s, (p) => {
        p.encodings[0].maxBitrate = VIDEO_MASSIMO;
        p.encodings[0].maxFramerate = 30;
        p.degradationPreference = 'maintain-framerate';
      });
    }
  }
}

/** Il canalino "sto guardando / non sto guardando". Dentro c'e' un solo carattere, cifrato dal browser come il resto. */
export function creaVista(pc) {
  let canale = null;
  let guardo = true;
  let mandato = true;  // finche' non si dice niente, l'altro manda
  const di = () => {
    if (!canale || canale.readyState !== 'open' || mandato === guardo) return;
    try { canale.send(guardo ? '1' : '0'); mandato = guardo; } catch (_) { /* si riprova al prossimo cambio */ }
  };
  const usa = (c) => {
    if (!c || c.label !== CANALE) return;
    canale = c;
    c.onopen = di;
    c.onmessage = ({ data }) => {
      if (data !== '1' && data !== '0') return;
      for (const s of pc.getSenders()) if (s.track?.kind === 'video') regola(s, (p) => { p.encodings[0].active = data === '1'; });
    };
    di();
  };
  return {
    apri: () => { try { usa(pc.createDataChannel(CANALE)); } catch (_) { /* facoltativo */ } },
    aspetta: () => { try { pc.ondatachannel = (e) => usa(e.channel); } catch (_) { /* facoltativo */ } },
    guarda: (v) => { guardo = Boolean(v); di(); },
  };
}

export const OGNI_MS = 1000;
export const PERDITA_ALTA = 0.015;
/** H264 usa il codificatore del telefono (meno batteria) ma se si perdono pacchetti l'immagine si blocca; VP8 porta con se' i
 *  pezzi di riserva. Si parte con H264 e, se la rete perde davvero, si passa a VP8 senza interrompere, fino a fine chiamata. */
export function sorvegliaVideo(pc) {
  let media = null;
  const giro = setInterval(async () => {
    try {
      const s = pc.getSenders().find((x) => x.track?.kind === 'video');
      if (!s) return;
      let perdita = null;
      (await s.getStats()).forEach((x) => { if (x.type === 'remote-inbound-rtp' && typeof x.fractionLost === 'number') perdita = x.fractionLost; });
      if (perdita === null) return;
      media = media === null ? perdita : media * 0.5 + perdita * 0.5;
      if (media < PERDITA_ALTA) return;
      clearInterval(giro);
      const vp8 = s.getParameters().codecs?.find((c) => /^video\/vp8$/i.test(c.mimeType));
      const codec = vp8 && { mimeType: vp8.mimeType, clockRate: vp8.clockRate };
      // prima la misura, poi il formato: un browser che non sa cambiarlo a chiamata aperta tiene almeno la misura
      await regola(s, (p) => { p.encodings[0].maxBitrate = VIDEO_RETE_DEBOLE; p.encodings[0].scaleResolutionDownBy = 1.5; });
      if (codec) await regola(s, (p) => { p.encodings[0].codec = codec; });
    } catch (_) { /* resta il formato di prima */ }
  }, OGNI_MS);
  return () => clearInterval(giro);
}
