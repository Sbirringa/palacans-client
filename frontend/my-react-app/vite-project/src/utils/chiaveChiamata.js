// src/utils/chiaveChiamata.js  [palacan-vocevideo1]  (ECCEZIONE MIRATA per le chiamate, approvata il 01/01/2027)
//
// La chiave di voce e video di UNA chiamata. Non dipende dal browser e resiste a un futuro computer quantistico.
//   invito    chi chiama crea una coppia ML-KEM-768 usa e getta e 32 byte casuali: manda la pubblica e i casuali
//   risposta  chi risponde chiude altri 32 byte casuali con quella pubblica
//   chiave    HKDF-SHA-256 dei due segreti insieme, legata alla chat e alle due persone
// Invito e risposta viaggiano nei segnali cifrati della chat (segnaliChiamata.js): li' si verifica chi li ha scritti, quindi
// nessuno puo' mettersi in mezzo. Perche' due segreti:
//   - se un giorno qualcuno ruba le chiavi della chat, le chiamate passate e registrate restano chiuse: il seme ML-KEM era solo
//     in memoria e non esiste piu';
//   - se un giorno si rompe ML-KEM, resta il segreto protetto dalla chat; sotto c'e' sempre anche la cifratura del browser.
import Olm from '../crypto/olm.js';

export const VERSIONE = 1;
const ETICHETTA = 'palacans-voce-video-v1';
const codifica = new TextEncoder();
const testo = (v) => String(v ?? '').trim().toLowerCase();
const base64 = (b) => btoa(String.fromCharCode(...b));
const daBase64 = (t) => {
  const b = Uint8Array.from(atob(String(t)), (c) => c.charCodeAt(0));
  if (b.length !== 32) throw new Error('segreto della chiamata non valido');
  return b;
};
const casuali = () => crypto.getRandomValues(new Uint8Array(32));
// ogni pezzo con la sua lunghezza: due chat o nomi diversi non possono dare lo stesso testo
const contesto = (stanza, chiama, risponde) => [ETICHETTA, testo(stanza), testo(chiama), testo(risponde)].map((t) => `${t.length}:${t}`).join('|');

/** Chi chiama. "invito" va nel segnale; "seme" e "mio" restano in memoria fino alla risposta. */
export function nuovoInvito(io) {
  const seme = Olm.pq_nuovo_seme();
  const mio = casuali();
  return { seme, mio, invito: { v: VERSIONE, pk: Olm.pq_chiave_pubblica(seme), c: base64(mio), da: testo(io) } };
}

async function derivate(suoDiChiChiama, diChiRisponde, dove, sonoChiChiama) {
  const insieme = new Uint8Array(64);
  insieme.set(suoDiChiChiama);
  insieme.set(diChiRisponde, 32);
  const radice = await crypto.subtle.importKey('raw', insieme, 'HKDF', false, ['deriveKey', 'deriveBits']);
  insieme.fill(0);
  const una = async (verso, genere) => {
    const info = codifica.encode(`${dove}|${verso}|${genere}`);
    const hkdf = (i) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: i });
    return {
      chiave: await crypto.subtle.deriveKey(hkdf(info), radice, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
      base: new Uint8Array(await crypto.subtle.deriveBits(hkdf(codifica.encode(`${dove}|${verso}|${genere}|nonce`)), radice, 96)),
    };
  };
  const verso = async (v) => ({ audio: await una(v, 'audio'), video: await una(v, 'video') });
  const [andata, ritorno] = [await verso('chiama'), await verso('risponde')];
  return sonoChiChiama ? { invio: andata, arrivo: ritorno } : { invio: ritorno, arrivo: andata };
}

export const invitoValido = (i) => Boolean(i && i.v === VERSIONE && typeof i.pk === 'string' && typeof i.c === 'string');

/** Chi risponde: { risposta, chiavi }. */
export async function rispondi({ invito, stanza, io }) {
  if (!invitoValido(invito)) throw new Error('invito senza chiave');
  const dove = contesto(stanza, invito.da, io);
  const mio = casuali();
  const risposta = { v: VERSIONE, kem: Olm.pq_sigilla(invito.pk, dove, base64(mio)), a: testo(io) };
  const chiavi = await derivate(daBase64(invito.c), mio, dove, false);
  mio.fill(0);
  return { risposta, chiavi };
}

/** Chi ha chiamato, quando arriva la risposta. Errore se la risposta non e' per questo invito. */
export async function concludi({ nostro, risposta, stanza }) {
  if (!risposta || risposta.v !== VERSIONE || typeof risposta.kem !== 'string') throw new Error('risposta senza chiave');
  const dove = contesto(stanza, nostro.invito.da, risposta.a);
  const suo = daBase64(Olm.pq_apri(nostro.seme, dove, risposta.kem));
  const chiavi = await derivate(nostro.mio, suo, dove, true);
  nostro.seme = null;
  nostro.mio.fill(0);
  suo.fill(0);
  return chiavi;
}
