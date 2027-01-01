// src/utils/allegatiCifrati.js  [palacan-allegati1]
//
// Cifratura dei file (69): foto, video, audio e documenti, per Free e aziende. Solo Web Crypto, niente rete e niente
// interfaccia. Il server riceve pezzi illeggibili; la chiave viaggia dentro il messaggio cifrato della chat.
//
//   - Chiave AES-256-GCM casuale per OGNI file, mai riusata.
//   - Il file si divide in pezzi da 4 MB (il server rifiuta richieste oltre 10 MB): in memoria ne sta uno alla volta e,
//     se cade la rete, si riprende da quello mancante.
//   - Ogni pezzo ha un nonce casuale scritto in testa. Non un contatore: se il file sul disco cambia tra due tentativi, lo
//     stesso contatore cifrerebbe due contenuti diversi con lo stesso nonce, e AES-GCM non lo perdona.
//   - Posizione del pezzo, numero dei pezzi e grandezza sono dati autenticati: un pezzo spostato, ripetuto, tolto o preso
//     da un altro file non si apre.
//   - Radice: SHA-256 delle impronte di tutti i pezzi cifrati. Sta nel messaggio: tutti ricevono lo stesso identico file
//     (AES-GCM da solo permetterebbe, a chi conosce due chiavi, un file che si apre in due modi diversi).
//   - Grandezza arrotondata (Padme': al massimo il 12% in piu', minimo 64 KB): quella vera sta solo nel messaggio.

export const VERSIONE = 1;
export const PEZZO_CIFRATO = 4 * 1024 * 1024;
const NONCE = 12;
const SIGILLO = 16;
export const PEZZO = PEZZO_CIFRATO - NONCE - SIGILLO;
const MINIMO = 64 * 1024;
const ETICHETTA = 'palacans-file-v1';
const testo = new TextEncoder();

export class FileNonIntegro extends Error {
  constructor(motivo) {
    super(`file non integro: ${motivo}`);
    this.name = 'FileNonIntegro';
  }
}

const intero = (n) => Number.isSafeInteger(n) && n > 0;

/** Grandezza arrotondata (Padme'). Conti senza operatori sui bit: valgono anche oltre i 2 GB. */
export function grandezzaArrotondata(byte) {
  if (!intero(byte)) throw new Error('grandezza non valida');
  if (byte <= MINIMO) return MINIMO;
  const e = Math.floor(Math.log2(byte));
  const passo = 2 ** (e - (Math.floor(Math.log2(e)) + 1));
  return Math.ceil(byte / passo) * passo;
}

/** { totale, pezzi }: byte in chiaro dopo l'arrotondamento e numero dei pezzi. */
export function pianoFile(byte) {
  const totale = grandezzaArrotondata(byte);
  return { totale, pezzi: Math.ceil(totale / PEZZO) };
}

export const inBase64 = (byte) => {
  let s = '';
  for (const b of byte) s += String.fromCharCode(b);
  return btoa(s);
};
export const daBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

export const nuovaChiave = () => crypto.getRandomValues(new Uint8Array(32));

/** Codice del file sul server: 256 bit casuali, non dice niente e non si indovina. */
export const nuovoCodice = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

const importa = (chiave, uso) => {
  if (!(chiave instanceof Uint8Array) || chiave.length !== 32) throw new Error('chiave del file non valida');
  return crypto.subtle.importKey('raw', chiave, 'AES-GCM', false, [uso]);
};
const autenticati = (indice, piano) => testo.encode(`${ETICHETTA}|${indice}|${piano.pezzi}|${piano.totale}`);
const impronta = async (byte) => new Uint8Array(await crypto.subtle.digest('SHA-256', byte));

async function radiceDi(impronte) {
  const tutte = new Uint8Array(impronte.length * 32);
  impronte.forEach((h, i) => tutte.set(h, i * 32));
  return inBase64(await impronta(tutte));
}

/** Prepara un file (Blob) da inviare. cifra(i) restituisce il pezzo i pronto per il server e ne ricorda l'impronta: se
 *  si ripete lo stesso pezzo vale l'ultima versione, quella che il server ha davvero. radice() quando ci sono tutti. */
export async function preparaFile(blob, chiave = nuovaChiave()) {
  const byte = blob?.size;
  const piano = pianoFile(byte);
  const k = await importa(chiave, 'encrypt');
  const impronte = new Array(piano.pezzi).fill(null);
  return {
    chiave,
    ...piano,
    async cifra(indice) {
      if (!Number.isInteger(indice) || indice < 0 || indice >= piano.pezzi) throw new Error('pezzo inesistente');
      const da = indice * PEZZO;
      const chiaro = new Uint8Array(Math.min(PEZZO, piano.totale - da));
      if (da < byte) chiaro.set(new Uint8Array(await blob.slice(da, Math.min(da + PEZZO, byte)).arrayBuffer()));
      const nonce = crypto.getRandomValues(new Uint8Array(NONCE));
      const cifrato = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: autenticati(indice, piano) }, k, chiaro));
      const pezzo = new Uint8Array(NONCE + cifrato.length);
      pezzo.set(nonce, 0);
      pezzo.set(cifrato, NONCE);
      impronte[indice] = await impronta(pezzo);
      return pezzo;
    },
    async radice() {
      if (impronte.some((h) => !h)) throw new Error('mancano dei pezzi');
      return radiceDi(impronte);
    },
  };
}

/** Riapre un file. "prendi(i)" scarica il pezzo i (Uint8Array). Restituisce un Blob solo se TUTTO torna: mai un file a
 *  meta'. "avanza(fatti, pezzi)" dopo ogni pezzo. */
export async function apriFile({ chiave, byte, radice, tipo = 'application/octet-stream', prendi, avanza = null }) {
  const piano = pianoFile(byte);
  const k = await importa(chiave, 'decrypt');
  const parti = [];
  const impronte = [];
  for (let i = 0; i < piano.pezzi; i += 1) {
    const pezzo = await prendi(i);
    const atteso = NONCE + Math.min(PEZZO, piano.totale - i * PEZZO) + SIGILLO;
    if (!(pezzo instanceof Uint8Array) || pezzo.length !== atteso) throw new FileNonIntegro('grandezza di un pezzo');
    impronte.push(await impronta(pezzo));
    let chiaro;
    try {
      chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: pezzo.subarray(0, NONCE), additionalData: autenticati(i, piano) }, k, pezzo.subarray(NONCE));
    } catch (_) {
      throw new FileNonIntegro('un pezzo non si apre');
    }
    const utili = byte - i * PEZZO;
    if (utili > 0) parti.push(new Uint8Array(chiaro, 0, Math.min(utili, chiaro.byteLength)));
    if (avanza) avanza(i + 1, piano.pezzi);
  }
  if ((await radiceDi(impronte)) !== radice) throw new FileNonIntegro('non e\' il file del messaggio');
  return new Blob(parti, { type: tipo });
}
