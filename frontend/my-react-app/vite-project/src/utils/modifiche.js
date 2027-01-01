// src/utils/modifiche.js  [palacan-messaggi1]
//
// Messaggi modificati. Una modifica e' un piccolo evento cifrato { tipo: 'modifica', bersaglio, nuovo } che viaggia come
// una reazione: il server non sa che e' una modifica, ne' di quale messaggio. Vale solo se:
//   - chi la manda e' lo stesso autore del messaggio (lo dice la chiave, non il server);
//   - e' arrivata entro 24 ore dal messaggio (ore dentro i messaggi cifrati, non quelle del server).
// Tra piu' modifiche vince l'ultima. Le modifiche stanno a parte e si applicano quando si mostra: l'originale non si
// tocca, cosi' una modifica che arriva prima del suo messaggio non si perde.
import { testoAllegati } from './allegatiMessaggio';

export const ORE_MODIFICA = 24;
export const MAX_TESTO = 20000;
const LIMITE_MS = ORE_MODIFICA * 3600 * 1000;
const TOLLERANZA_MS = 5 * 60 * 1000;  // orologi dei dispositivi non perfetti
const stanze = new Map();  // stanza -> Map(bersaglio -> Map(autore -> { nuovo, ordine }))

const avvisa = () => { try { window.dispatchEvent(new CustomEvent('palacan:modifiche-cambiate')); } catch (_) { /* senza finestra */ } };

function imposta(stanza, bersaglio, autore, nuovo, ordine) {
  if (typeof nuovo !== 'string' || nuovo.length > MAX_TESTO || !Number.isFinite(ordine)) return false;
  if (!stanze.has(stanza)) stanze.set(stanza, new Map());
  const s = stanze.get(stanza);
  if (!s.has(bersaglio)) s.set(bersaglio, new Map());
  const gia = s.get(bersaglio).get(autore);
  if (gia && gia.ordine >= ordine) return false;
  s.get(bersaglio).set(autore, { nuovo, ordine });
  return true;
}

export function applicaModifica({ roomId, bersaglio, autore, nuovo, ordine }) {
  if (!roomId || !bersaglio || !autore) return false;
  const cambiata = imposta(String(roomId), String(bersaglio), String(autore), nuovo, ordine);
  if (cambiata) avvisa();
  return cambiata;
}

const istante = (m) => new Date(m?.created_at || NaN).getTime();

/** Si puo' ancora modificare? Solo un mio messaggio vero, entro le 24 ore. */
export function modificabile(msg, adesso = Date.now()) {
  const nato = istante(msg);
  return Boolean(msg && msg.type === 'self' && !msg.failed && !msg.undecryptable && !msg.eliminato && Number.isFinite(nato) && adesso - nato < LIMITE_MS
    && !(msg.allegati && msg.allegati.voci.some((v) => v.voce)) && !/^(📞|📹)/u.test(String(msg.text || '')));
}

/** I messaggi come si mostrano: con l'ultima modifica valida. Quelli non modificati restano gli stessi oggetti. */
export function conModifiche(roomId, messaggi) {
  const s = stanze.get(String(roomId));
  if (!s || !s.size || !Array.isArray(messaggi)) return messaggi;
  let cambiati = false;
  const fuori = messaggi.map((m) => {
    if (!m || m.undecryptable || m.eliminato) return m;
    let trovata = null;
    for (const id of [m.id, m.client_msg_id]) {
      const v = id ? s.get(String(id))?.get(String(m.sender)) : null;
      if (v && (!trovata || v.ordine > trovata.ordine)) trovata = v;
    }
    if (!trovata) return m;
    const ritardo = trovata.ordine - istante(m);
    if (!(ritardo > -TOLLERANZA_MS && ritardo < LIMITE_MS + TOLLERANZA_MS)) return m;
    cambiati = true;
    if (m.allegati) {
      const allegati = { ...m.allegati, dida: trovata.nuovo };
      return { ...m, allegati, text: testoAllegati(allegati), modificato: true };  // il testo serve all'anteprima nell'elenco: mai la didascalia di prima
    }
    return trovata.nuovo.trim() ? { ...m, text: trovata.nuovo, modificato: true } : m;  // un messaggio non diventa vuoto: per quello si elimina
  });
  return cambiati ? fuori : messaggi;
}

export function esportaModifiche(roomId) {
  return Object.fromEntries([...(stanze.get(String(roomId)) || [])].map(([b, perAutore]) => [b, Object.fromEntries(perAutore)]));
}

export function importaModifiche(roomId, dati) {
  let cambiate = 0;
  for (const [b, perAutore] of Object.entries(dati && typeof dati === 'object' ? dati : {})) {
    for (const [autore, v] of Object.entries(perAutore && typeof perAutore === 'object' ? perAutore : {})) if (v && imposta(String(roomId), b, autore, v.nuovo, v.ordine)) cambiate += 1;
  }
  if (cambiate) avvisa();
  return cambiate;
}

/** Messaggi scaduti o eliminati: via anche le loro modifiche (contengono il testo). */
export function togliModificheDi(roomId, bersagli = []) {
  const s = stanze.get(String(roomId));
  const tolte = s ? bersagli.filter((b) => b != null && s.delete(String(b))).length : 0;
  if (tolte) avvisa();
  return tolte;
}

export const dimenticaModifiche = () => stanze.clear();
