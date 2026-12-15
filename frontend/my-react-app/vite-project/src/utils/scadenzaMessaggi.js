// src/utils/scadenzaMessaggi.js  [palacan-autoelim2]
//
// Messaggi a tempo SUL DISPOSITIVO. Il server cancella i messaggi di una chat con il timer a giri (tra 1 e 2 volte la
// durata, piu' un giro), senza conoscere nessuna data (blocco M). L'app li fa sparire ESATTAMENTE allo scadere:
//   - ogni messaggio scade dopo la durata scelta, contata da quando arriva su QUESTO dispositivo (lo stesso principio di
//     Signal; i messaggi che c'erano gia' quando si attiva il timer contano da quel momento);
//   - il momento d'arrivo si ricorda solo qui, cifrato nella cronologia del dispositivo ("scadenze:<chat>"); al server
//     non va nessuna data;
//   - un messaggio scaduto si ricorda come tale: se il server lo consegna ancora (prima del suo giro di pulizia) non
//     ricompare, nemmeno se poi il timer si toglie;
//   - il registro resta piccolo: si tengono solo i messaggi presenti e quelli scaduti da poco.
// [palacan-autoelim3] Una risposta a un messaggio scaduto non ne mostra piu' la citazione (testo e autore): resta solo
// "messaggio scaduto". Altrimenti il testo scaduto sopravviveva dentro la risposta.
import { leggiDato, salvaDato } from './cronologiaLocale';

const MINUTO = 60 * 1000;
const TIENI_SCADUTI_MS = 30 * 24 * 60 * MINUTO;  // un messaggio scaduto si ricorda 30 giorni (il server lo cancella prima)
const MARGINE_VISTI_MS = 2 * 60 * MINUTO;
const MAX_VOCI = 3000;
const registri = new Map();  // "utente|chat" -> { visti: {id: ms}, via: {id: ms} }

const chiave = (utente, stanza) => `${utente}|${stanza}`;
const idDi = (m) => (m && m.id != null ? String(m.id) : '');

export function _azzeraRegistri() {
  registri.clear();
}

function pulito(valore) {
  const visti = valore && typeof valore.visti === 'object' && valore.visti ? valore.visti : {};
  const via = valore && typeof valore.via === 'object' && valore.via ? valore.via : {};
  return { visti: { ...visti }, via: { ...via } };
}

async function registro(utente, stanza) {
  const k = chiave(utente, stanza);
  if (!registri.has(k)) {
    const salvato = await leggiDato(utente, `scadenze:${stanza}`).catch(() => null);
    if (!registri.has(k)) registri.set(k, pulito(salvato));
  }
  return registri.get(k);
}

// Il calcolo, puro: quali messaggi tenere, quali sono scaduti, quando scade il prossimo, e il registro aggiornato.
export function applicaScadenza(messaggi, minuti, reg, adesso) {
  const durata = Number.isInteger(minuti) && minuti > 0 ? minuti * MINUTO : null;
  const visti = {};
  const via = {};
  for (const [id, quando] of Object.entries(reg.via || {})) {
    if (Number.isFinite(quando) && adesso - quando < TIENI_SCADUTI_MS) via[id] = quando;
  }
  const tieni = [];
  const scaduti = new Set();
  let prossima = null;
  for (const m of Array.isArray(messaggi) ? messaggi : []) {
    const id = idDi(m);
    if (id && Object.prototype.hasOwnProperty.call(via, id)) {
      scaduti.add(id);
      continue;
    }
    if (!id || !durata) {
      tieni.push(m);
      continue;
    }
    const visto = Number.isFinite(reg.visti && reg.visti[id]) ? reg.visti[id] : adesso;
    if (visto + durata <= adesso) {
      scaduti.add(id);
      via[id] = adesso;
      continue;
    }
    visti[id] = visto;
    prossima = prossima === null ? visto + durata : Math.min(prossima, visto + durata);
    tieni.push(m);
  }
  // messaggi non piu' presenti (gia' cancellati o non ancora ricaricati): si tengono per poco
  for (const [id, quando] of Object.entries(reg.visti || {})) {
    if (!Object.prototype.hasOwnProperty.call(visti, id) && !Object.prototype.hasOwnProperty.call(via, id)
        && Number.isFinite(quando) && durata && adesso - quando < 2 * durata + MARGINE_VISTI_MS) {
      visti[id] = quando;
    }
  }
  const ridotto = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, MAX_VOCI));
  const viaTutti = new Set(Object.keys(via));  // [palacan-autoelim3] scaduti adesso e prima
  const { messaggi: senzaCitazioni, oscurate } = oscuraCitazioni(tieni, viaTutti);
  return { tieni: senzaCitazioni, scaduti, prossima, viaTutti, citazioni: oscurate, registro: { visti: ridotto(visti), via: ridotto(via) } };
}

// [palacan-autoelim3] Citazioni di messaggi scaduti: via testo e autore, resta { id, scaduto: true }. Gli oggetti dei
// messaggi non toccati restano gli stessi (niente ridisegni inutili).
export function oscuraCitazioni(messaggi, scaduti) {
  let oscurate = 0;
  const lista = Array.isArray(messaggi) ? messaggi : [];
  const fuori = lista.map((m) => {
    const r = m && m.replyTo;
    if (!r || typeof r !== 'object' || r.scaduto || r.id == null || !scaduti || !scaduti.has(String(r.id))) return m;
    oscurate += 1;
    return { ...m, replyTo: { id: r.id, scaduto: true } };
  });
  return { messaggi: oscurate ? fuori : messaggi, oscurate };
}

const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// I messaggi della chat "stanza" da mostrare (con il timer "minuti", oppure null), e il registro aggiornato e salvato.
// Mai un'eccezione: se qualcosa non va, si tengono tutti.
export async function filtraMessaggi(utente, stanza, messaggi, minuti, adesso = Date.now()) {
  try {
    if (!utente || !stanza) return { tieni: messaggi, scaduti: new Set(), prossima: null, viaTutti: new Set(), citazioni: 0 };
    const reg = await registro(String(utente), String(stanza));
    const esito = applicaScadenza(messaggi, minuti, reg, adesso);
    if (!uguali(esito.registro, reg)) {
      registri.set(chiave(String(utente), String(stanza)), esito.registro);
      salvaDato(String(utente), `scadenze:${stanza}`, esito.registro).catch(() => false);
    }
    return { tieni: esito.tieni, scaduti: esito.scaduti, prossima: esito.prossima, viaTutti: esito.viaTutti, citazioni: esito.citazioni };
  } catch (_) {
    return { tieni: messaggi, scaduti: new Set(), prossima: null, viaTutti: new Set(), citazioni: 0 };
  }
}

// [palacan-autoelim3] Identificativi dei messaggi gia' scaduti di una chat (registro in memoria; vuoto se non ancora letto).
export function scadutiDi(utente, stanza) {
  const reg = registri.get(chiave(String(utente), String(stanza)));
  return new Set(reg ? Object.keys(reg.via || {}) : []);
}

// Senza attese, con il registro gia' in memoria (se non c'e' ancora: tutti, lo filtra poi filtraMessaggi). Toglie i
// messaggi gia' scaduti prima di mostrarli (niente lampi di messaggi scaduti all'apertura di una chat).
export function filtraSubito(utente, stanza, messaggi, minuti, adesso = Date.now()) {
  try {
    const reg = registri.get(chiave(String(utente), String(stanza)));
    if (!reg || !Array.isArray(messaggi)) return messaggi;
    return applicaScadenza(messaggi, minuti, reg, adesso).tieni;
  } catch (_) {
    return messaggi;
  }
}
