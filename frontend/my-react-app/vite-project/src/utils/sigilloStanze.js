// src/utils/sigilloStanze.js  [palacan-reparti1]
//
// Chat delle aziende chiuse con una chiave in due meta'. Serve a togliere una persona da un reparto SUBITO, anche con il suo
// telefono spento: nessuno puo' cancellare a distanza un telefono spento, ma si puo' distruggere la meta' che sta sul server
// (backend/utils/meta_chiavi.py), e quello che resta sul dispositivo e nel backup non si apre piu'.
//   - una meta' e' la chiave del dispositivo (utils/chiaveDispositivo.js): non arriva mai al server;
//   - l'altra la da' il server a chi e' membro ORA. Qui sta SOLO in memoria: mai in localStorage, IndexedDB o nel backup.
// Con le due meta' si chiudono le chiavi Megolm (utils/chiaviSigillate.js), i messaggi, le modifiche, le reazioni, l'ultima
// riga dell'elenco, i testi inviati e le bozze di ogni chat aziendale. I file sono gia' cifrati e la loro chiave sta nel
// messaggio. Account personali: niente cambia.
//
// "Chiusa" non vuol dire "rovinata": senza internet la meta' non c'e', e quello che non si apre NON si cancella mai.
// LIMITE ONESTO: non vale contro un'app modificata apposta o contro chi ha gia' copiato i testi quando poteva leggerli.

const ELENCO = 'palacan_stanze_sigillate_';
const FORMA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRUPPO = '__s1';
export const EVENTO_APERTE = 'palacan:stanze-aperte';
export const EVENTO_CHIUSE = 'palacan:stanze-chiuse';
/** Senza contatto con il server per tanto tempo le meta' si dimenticano: una persona tolta mentre era senza rete non continua a leggere. */
export const SENZA_SERVER_MS = 5 * 60 * 1000;

const codifica = new TextEncoder();
const decodifica = new TextDecoder();
const nome = (u) => String(u || '').trim().toLowerCase();
const idStanza = (r) => String(r ?? '').trim().toLowerCase();

let ws = null; // la sua azienda
let io = null; // l'account aziendale aperto (null = account personale o nessuno)
let mete = new Map(); // stanza -> { meta, chiave (AES-GCM non esportabile), storico, nome, fino_a }
let ultimoContatto = 0;

const avvisa = (evento, detail) => { try { window.dispatchEvent(new CustomEvent(evento, { detail })); } catch (_) { /* prove */ } };
const base64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 1) s += String.fromCharCode(b[i]); return btoa(s); };
const daBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

export function attivaSigillo(username, workspaceId = null) {
  if (workspaceId) ws = String(workspaceId);
  if (nome(username) === io) return;
  io = nome(username) || null;
  mete = new Map();
}

export function spegniSigillo() {
  io = null;
  mete = new Map();
}

export const sigilloAttivo = (username) => Boolean(io) && (username === undefined || nome(username) === io);

/** La meta' del server di una chat, o null se non c'e' (senza internet, tolta dal reparto, account personale). */
export function metaDellaStanza(username, stanza) {
  return sigilloAttivo(username) ? (mete.get(idStanza(stanza))?.meta || null) : null;
}

export const stanzaAperta = (stanza) => !io || mete.has(idStanza(stanza));
export const tutteChiuse = () => Boolean(io) && mete.size === 0;
export const eStorico = (stanza) => Boolean(io && mete.get(idStanza(stanza))?.storico);

/** Le chat da cui si e' stati tolti tenendo lo storico, come le darebbe l'elenco del server: sola lettura. */
export function stanzeStoriche() {
  if (!io) return [];
  return [...mete].filter(([, m]) => m.storico).map(([id, m]) => ({
    id, room_id: id, name: m.nome || '', workspace_id: ws, is_corporate: true, is_private: true, room_kind: 'department',
    chiusa: true, storico: true, unread_count: 0, ultimo_numero: m.fino_a || 0,
  }));
}

const note = () => { try { return new Set(JSON.parse(localStorage.getItem(ELENCO + io) || '[]')); } catch (_) { return new Set(); } };

/**
 * Chiede le meta' al server. chiedi() -> { stanze: [{ room_id, meta, storico, nome, fino_a }] } (apiService.getMetaChiavi).
 * Restituisce { nuove, distrutte }: distrutte = chat che questo dispositivo aveva e di cui il server non ha piu' la meta'.
 * Se la richiesta non riesce lancia l'errore e non cambia niente.
 */
export async function caricaMeta(chiedi) {
  const per = io;
  if (!per) return { nuove: [], distrutte: [] };
  const risposta = await chiedi();
  if (!risposta || !Array.isArray(risposta.stanze)) throw new Error('risposta non valida');
  const prossime = new Map();
  for (const s of risposta.stanze) {
    const id = idStanza(s?.room_id);
    const byte = daBase64(String(s?.meta || ''));
    if (!FORMA_ID.test(id) || byte.length !== 32) throw new Error('meta non valida');
    const prima = mete.get(id);
    let chiave = prima && prima.meta === s.meta ? prima.chiave : null;
    if (!chiave) {
      const base = await crypto.subtle.importKey('raw', byte, 'HKDF', false, ['deriveKey']);
      chiave = await crypto.subtle.deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: codifica.encode(`palacans-sigillo-v1|${id}`) },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
      );
    }
    prossime.set(id, { meta: s.meta, chiave, storico: Boolean(s.storico), nome: s.nome || null, fino_a: Number(s.fino_a) || 0 });
  }
  if (io !== per) return { nuove: [], distrutte: [] }; // nel frattempo si e' usciti
  const nuove = [...prossime.keys()].filter((id) => mete.get(id)?.meta !== prossime.get(id).meta || mete.get(id)?.storico !== prossime.get(id).storico);
  const distrutte = [...new Set([...note(), ...mete.keys()])].filter((id) => !prossime.has(id));
  mete = prossime;
  ultimoContatto = Date.now();
  try { localStorage.setItem(ELENCO + io, JSON.stringify([...new Set([...prossime.keys(), ...distrutte])])); } catch (_) { /* archivio pieno */ }
  if (nuove.length) avvisa(EVENTO_APERTE, { stanze: nuove });
  return { nuove, distrutte };
}

/** Pulita dal dispositivo (utils/pulisciStanza.js): non si ricorda piu'. */
export function stanzaPulita(stanza) {
  const resto = note();
  resto.delete(idStanza(stanza));
  try { localStorage.setItem(ELENCO + io, JSON.stringify([...resto])); } catch (_) { /* si riprova la prossima volta */ }
}

/** Tolto dal reparto adesso: la meta' si dimentica subito, senza aspettare il server. */
export function dimenticaMeta(stanza) {
  return mete.delete(idStanza(stanza));
}

/** Via tutte le meta' dalla memoria: le chat restano sul dispositivo, chiuse, e si riaprono con caricaMeta. */
export function chiudiTutte() {
  if (!io || mete.size === 0) return false;
  mete = new Map();
  avvisa(EVENTO_CHIUSE);
  return true;
}

export const segnaContatto = (ora = Date.now()) => { ultimoContatto = ora; };
export const troppoSenzaServer = (ora = Date.now()) => Boolean(io) && mete.size > 0 && ora - ultimoContatto > SENZA_SERVER_MS;

/** Chiude un valore (JSON) con la meta' di quella chat. Errore STANZA_CHIUSA se non c'e'. */
export async function sigilla(stanza, valore) {
  const id = idStanza(stanza);
  const m = mete.get(id);
  if (!m) throw Object.assign(new Error('chat chiusa: serve internet'), { codice: 'STANZA_CHIUSA' });
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dati = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: codifica.encode(id) }, m.chiave, codifica.encode(JSON.stringify(valore))));
  const tutto = new Uint8Array(12 + dati.length);
  tutto.set(iv);
  tutto.set(dati, 12);
  return { [GRUPPO]: id, dati: base64(tutto) };
}

export const eSigillato = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v) && typeof v[GRUPPO] === 'string' && typeof v.dati === 'string');

export async function apriSigillo(stanza, chiuso) {
  const id = idStanza(stanza);
  if (!eSigillato(chiuso) || chiuso[GRUPPO] !== id) throw new Error('sigillo di un\'altra chat');
  const m = mete.get(id);
  if (!m) throw Object.assign(new Error('chat chiusa: serve internet'), { codice: 'STANZA_CHIUSA' });
  const tutto = daBase64(chiuso.dati);
  const chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: tutto.slice(0, 12), additionalData: codifica.encode(id) }, m.chiave, tutto.slice(12));
  return JSON.parse(decodifica.decode(chiaro));
}

// --- archivi con dentro piu' chat (ultima riga dell'elenco, testi inviati, bozze): un pacchetto chiuso per ogni chat -----------

/** { chiave: valore } -> { __s1: { stanza: pacchetto chiuso } }. "chiusi" = i pacchetti che non si sono potuti aprire: restano. */
export async function sigillaMappa(username, mappa, stanzaDi, chiusi = {}) {
  if (!sigilloAttivo(username)) return mappa;
  const perStanza = new Map();
  for (const [k, v] of Object.entries(mappa || {})) {
    const id = idStanza(stanzaDi(k, v));
    if (!FORMA_ID.test(id)) continue; // non si sa di che chat e': in un'azienda non si scrive in chiaro
    if (!perStanza.has(id)) perStanza.set(id, {});
    perStanza.get(id)[k] = v;
  }
  const fuori = { ...chiusi };
  for (const [id, parte] of perStanza) if (mete.has(id)) fuori[id] = await sigilla(id, parte);
  return { [GRUPPO]: fuori };
}

/** Il contrario: { mappa, chiusi }. Un archivio di prima (in chiaro sotto la chiave del dispositivo) si legge com'e'. */
export async function apriMappa(salvata) {
  const gruppi = salvata && typeof salvata === 'object' ? salvata[GRUPPO] : null;
  if (!gruppi || typeof gruppi !== 'object') return { mappa: salvata && typeof salvata === 'object' && !Array.isArray(salvata) ? salvata : {}, chiusi: {} };
  const mappa = {};
  const chiusi = {};
  for (const [id, pacchetto] of Object.entries(gruppi)) {
    try { Object.assign(mappa, await apriSigillo(id, pacchetto)); } catch (_) { chiusi[id] = pacchetto; }
  }
  return { mappa, chiusi };
}
