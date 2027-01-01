// src/utils/copiaMedia.js  [palacan-limiti1]
//
// Chat personali: i file ricevuti si copiano da soli sul dispositivo (cifrati, utils/archivioFile.js), anche se nessuno li
// tocca. Cosi' restano anche quando il server, a spazio finito, toglie i piu' vecchi. Uno alla volta, in sottofondo:
//   - fino a 8 MB: subito, con qualunque rete;
//   - piu' grandi: solo con Wi-Fi o cavo. Se il browser non dice che rete e' (iPhone, Firefox): da un computer subito, da un
//     telefono dopo 20 giorni, prima dei 30 garantiti dal server;
//   - mai con il risparmio dati, e mai oltre l'80% dello spazio che il browser concede.
import { giaCopiato } from './archivioFile';
import { scaricaFile } from './invioFile';

const MB = 1024 * 1024;
export const PICCOLO_MB = 8;
export const GIORNI_ATTESA = 20;

export function daCopiareOra(voce, quando, { rete = null, telefono = false, adesso = Date.now() } = {}) {
  if (rete?.saveData) return false;
  if (voce.byte <= PICCOLO_MB * MB) return true;
  if (rete?.type && rete.type !== 'unknown') return rete.type === 'wifi' || rete.type === 'ethernet';
  if (!telefono) return true;
  const eta = adesso - new Date(quando || adesso).getTime();
  return eta >= GIORNI_ATTESA * 24 * 3600 * 1000;
}

async function cePosto(byte) {
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return !quota || usage + byte < quota * 0.8;
  } catch (_) {
    return true;
  }
}

const provati = new Set();  // in questa pagina: un file che non c'e' piu' non si richiede a ogni messaggio
let giro = 0;
/** Copia quello che manca della chat aperta. Restituisce quanti ne ha copiati. Un giro nuovo ferma quello di prima. */
export async function copiaMedia({ messaggi, roomId, token, io }) {
  const mio = (giro += 1);
  const opzioni = { rete: navigator.connection || null, telefono: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches };
  let copiati = 0;
  for (const m of [...messaggi].reverse()) {
    for (const voce of m?.eliminato ? [] : m?.allegati?.voci || []) {
      if (provati.has(voce.id) || !daCopiareOra(voce, m.created_at, opzioni)) continue;
      if (await giaCopiato(io, voce.id)) { provati.add(voce.id); continue; }
      if (!await cePosto(voce.byte)) return copiati;
      if (mio !== giro) return copiati;
      try {
        await scaricaFile({ voce, roomId, token, io, attese: [] });
        provati.add(voce.id);
        copiati += 1;
      } catch (e) {
        if (e.stato !== 404 && e.name !== 'FileNonIntegro') return copiati;  // senza rete: al prossimo giro
        provati.add(voce.id);
      }
      if (mio !== giro) return copiati;
    }
  }
  // chiede al browser di non buttare via le copie (non su Firefox: mostrerebbe una domanda)
  if (copiati && !/firefox/i.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {});
  return copiati;
}
/** Uscita dall'account. */
export function fermaCopia() { giro += 1; provati.clear(); }
