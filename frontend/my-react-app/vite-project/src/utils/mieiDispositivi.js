// src/utils/mieiDispositivi.js  [palacan-propri1]
//
// I MIEI altri dispositivi a cui si puo' mandare (e da cui si puo' accettare) la chiave di stanza dei miei messaggi:
// attivi sul server, firmati dalla mia chiave principale (ammessoDaChiavePrincipale, come per le chiavi inoltrate) e
// mai questo stesso dispositivo. L'elenco viene da /keys/.../dispositivi (getDispositiviDi), che NON consuma chiavi usa
// e getta. Si ricorda 30 secondi; chi controlla una chiave sconosciuta rilegge una volta (dispositivo appena aggiunto).

import * as apiService from '../apiService';
import { ammessoDaChiavePrincipale } from './fiduciaContatti';

const DURATA_MS = 30 * 1000;
const ricordati = new Map();

/** Map device_id -> chiave d'identita' dei miei ALTRI dispositivi firmati. Mai un'eccezione (nel dubbio: vuota). */
export async function mieiAltriDispositiviFirmati(io, token, { mio = null, miaChiave = null, ora = Date.now() } = {}) {
  const risultato = new Map();
  if (!io || !token) return risultato;
  let bundles;
  const voce = ricordati.get(io);
  if (voce && voce.scade > ora) {
    bundles = voce.bundles;
  } else {
    try {
      bundles = await apiService.getDispositiviDi(io, token);
    } catch (_) {
      return risultato;
    }
    ricordati.set(io, { bundles, scade: ora + DURATA_MS });
  }
  const lista = Array.isArray(bundles) ? bundles : [];
  for (const b of lista) {
    if (!b || !b.device_id || !b.identity_key) continue;
    if (mio && String(b.device_id) === String(mio)) continue;
    if (miaChiave && String(b.identity_key) === String(miaChiave)) continue;
    try {
      if ((await ammessoDaChiavePrincipale({ io, utente: io, bundle: b, bundles })) === true) {
        risultato.set(String(b.device_id), String(b.identity_key));
      }
    } catch (_) {
      /* verifica non riuscita: escluso */
    }
  }
  return risultato;
}

/** true solo se "chiave" e' quella di un mio ALTRO dispositivo firmato. */
export async function eMioAltroDispositivo(io, token, chiave, opzioni = {}) {
  if (!io || !chiave) return false;
  const cercata = String(chiave);
  if ([...(await mieiAltriDispositiviFirmati(io, token, opzioni)).values()].includes(cercata)) return true;
  ricordati.delete(io);  // forse un dispositivo appena aggiunto: si rilegge una volta
  return [...(await mieiAltriDispositiviFirmati(io, token, opzioni)).values()].includes(cercata);
}

// Solo per i test.
export function _azzeraMieiDispositivi() {
  ricordati.clear();
}
