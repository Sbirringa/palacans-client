// src/utils/segretoElimina.js  [palacan-messaggi1]
//
// Il segreto che dimostra di essere l'autore di un messaggio (o di un file) senza dire al server chi si e'.
// Prima era un numero a caso per ogni messaggio, salvato solo sul dispositivo che scriveva: dal PC non si eliminava un
// messaggio scritto dal telefono, e se un invio veniva ripetuto il segreto salvato qui non era piu' quello del server.
// Ora si ricava da UN segreto personale e dall'identificativo del messaggio: lo ritrova ogni proprio dispositivo (il
// segreto personale sta nel backup cifrato, tra i dati personali) e una ripetizione da' sempre lo stesso.
import { leggiDato, salvaDato } from './cronologiaLocale';

export const VOCE_SEGRETI_ELIMINA = 'segreti_elimina';
const codifica = new TextEncoder();
const inEsa = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const FORMA = /^[0-9a-f]{64}$/;
const inCorso = new Map();

// { identificativo: segreto }. Di solito uno; due se due dispositivi l'hanno creato prima di sincronizzarsi.
async function personali(io) {
  const dato = await leggiDato(io, VOCE_SEGRETI_ELIMINA);
  return Object.entries(dato && typeof dato === 'object' ? dato : {}).filter(([, v]) => FORMA.test(String(v))).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);
}

async function primo(io) {
  if (!inCorso.has(io)) {
    const lavoro = (async () => {
      const [gia] = await personali(io);
      if (gia) return gia;
      const nuovo = inEsa(crypto.getRandomValues(new Uint8Array(32)));
      await salvaDato(io, VOCE_SEGRETI_ELIMINA, { [inEsa(crypto.getRandomValues(new Uint8Array(8)))]: nuovo });
      const [salvato] = await personali(io);
      return salvato === nuovo ? nuovo : null;  // senza archivio non si promette un segreto che poi non si ritrova
    })();
    inCorso.set(io, lavoro);
    lavoro.catch(() => null).finally(() => inCorso.delete(io));
  }
  return inCorso.get(io);
}

async function ricava(personale, cosa) {
  const chiave = await crypto.subtle.importKey('raw', codifica.encode(personale), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return inEsa(new Uint8Array(await crypto.subtle.sign('HMAC', chiave, codifica.encode(`palacans-elimina-v1|${cosa}`))));
}

/** Il segreto per qualcosa che si sta mandando; null se il dispositivo non puo' ricordarlo. */
export async function segretoPer(io, cosa) {
  try {
    const personale = io && cosa ? await primo(String(io)) : null;
    return personale ? await ricava(personale, cosa) : null;
  } catch (_) {
    return null;
  }
}

/** I segreti da provare per eliminare (di solito uno solo). */
export async function segretiPossibili(io, cosa) {
  try {
    return io && cosa ? await Promise.all((await personali(String(io))).map((p) => ricava(p, cosa))) : [];
  } catch (_) {
    return [];
  }
}

export async function improntaSegreto(segreto) {
  return inEsa(new Uint8Array(await crypto.subtle.digest('SHA-256', codifica.encode(segreto))));
}
