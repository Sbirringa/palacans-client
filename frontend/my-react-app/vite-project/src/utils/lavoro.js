// src/utils/lavoro.js  [palacan-lavoro1]
//
// Lavoro dei reparti (attivita' e registro), cifrato end-to-end. Il server tiene solo righe illeggibili in fila
// (backend/routes/lavoro.py): non sa chi le scrive, quando, ne' cosa dicono.
//
// CHIAVE DI LAVORO. Le attivita' di prima erano chiuse con la chiave Megolm del momento: chi entrava dopo nel reparto non le
// poteva leggere. Ora ogni reparto ha una chiave casuale (AES-GCM 256) che viaggia chiusa dentro la chat del reparto, con la
// stessa cifratura dei messaggi: la apre solo chi e' membro. Quando i membri cambiano il server cambia "versione" e:
//   - la prima app che se ne accorge aggiunge una chiave NUOVA e rimanda il mazzo: chi e' entrato legge anche il passato, chi
//     e' uscito non apre niente di nuovo;
//   - con la chiave di prima non si scrive piu' niente.
// Chi non riesce ad aprire nessun mazzo (telefono nuovo) ne manda uno suo con "chiedo": chi ha le altre chiavi le rimanda.
//
// REGISTRO. Ogni riga e' firmata da chi la scrive con la chiave del suo dispositivo (ed25519), e la firma copre reparto,
// attivita', numero di riga, ora e contenuto: avere la chiave di lavoro non basta per scrivere "fatta da" un altro, e una
// riga non si sposta altrove. Firma falsa = riga ignorata. Chiave di firma mai vista (di solito un collega che non c'e'
// piu') = riga mostrata con l'autore "non confermato".
//
// Chiavi e righe aperte stanno SOLO in memoria: chi viene tolto dal reparto non conserva niente sul dispositivo.
// LIMITI ONESTI: l'ora e' quella del dispositivo di chi scrive; il server potrebbe nascondere una riga, non cambiarla.

import { decryptGroupMessage, safeParseOlmPayload } from '../olmService';
import { getRoomUsers, leggiLavoro, scriviChiaviLavoro, scriviLavoro, eliminaLavoro } from '../apiService';
import { leggiCreatore, trovaChiaveDellaStanza } from './creatoriChiavi';
import { chiaveFirmaConosciuta, firmaTesto, firmaValida, verificaAttestato } from './firmaAutore';
import { conservaGettoniAttivita, gettoneAttivita, improntaGettone, nuovoGettone } from './gettoniAttivita';

export const TIPO_MAZZO = 'lavoro_chiavi';
const PREFISSO = 'palacan-lavoro-v1';
const SCAGLIONE = 512;  // le righe si allungano a multipli: la lunghezza non racconta cosa dicono
export const ATTESE = [2500, 6000, 15000];  // la chiave della chat puo' arrivare un attimo dopo il mazzo
const codifica = new TextEncoder();
const decodifica = new TextDecoder();

let ponte = null;        // { chiudi(stanza, contenuto) -> testo cifrato, sessioni() } da App.jsx
let di = null;           // di chi e' quello che c'e' in memoria
const reparti = new Map();  // stanza -> stato
const code = new Map();     // stanza -> ultima operazione (una alla volta)
const chiaviPronte = new Map();  // chiave base64 -> CryptoKey

export const impostaPonteLavoro = (p) => { ponte = p; };
export const ponteLavoroPronto = () => Boolean(ponte);
export function azzeraLavoro() { reparti.clear(); code.clear(); chiaviPronte.clear(); di = null; }

const esa = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const base64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 1) s += String.fromCharCode(b[i]); return btoa(s); };
const daBase64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const daFirmare = (m) => `${PREFISSO}|${m}`;
const legame = (stanza, gruppo, id) => codifica.encode(`${PREFISSO}|${stanza}|${gruppo}|${id}`);

function chiaveAes(k) {
  if (!chiaviPronte.has(k)) chiaviPronte.set(k, crypto.subtle.importKey('raw', daBase64(k), 'AES-GCM', false, ['encrypt', 'decrypt']));
  return chiaviPronte.get(k);
}

export async function chiudiRiga({ chiave, stanza, gruppo, id, contenuto }) {
  const testo = JSON.stringify(contenuto);
  const byte = codifica.encode(testo);
  const pieno = new Uint8Array(Math.ceil(byte.length / SCAGLIONE) * SCAGLIONE).fill(32);  // spazi in fondo: il JSON non cambia
  pieno.set(byte);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: legame(stanza, gruppo, id) }, await chiaveAes(chiave.k), pieno));
  const tutto = new Uint8Array(12 + c.length);
  tutto.set(iv); tutto.set(c, 12);
  return `l1.${chiave.i}.${base64(tutto)}`;
}

/** Il contenuto della riga, 'manca' (chiave non ancora arrivata) o null (rovinata o spostata da un'altra parte). */
export async function apriRiga({ chiavi, stanza, riga }) {
  const [v, i, resto] = String(riga.corpo).split('.');
  if (v !== 'l1' || !resto) return null;
  const k = chiavi.get(i);
  if (!k) return 'manca';
  try {
    const b = daBase64(resto);
    const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: legame(stanza, riga.gruppo, riga.id) }, await chiaveAes(k), b.subarray(12));
    return JSON.parse(decodifica.decode(p));
  } catch (_) {
    return null;
  }
}

/** Da riga aperta a fatto del registro, oppure null se la firma non torna. */
export function leggiFatto({ stanza, riga, contenuto }) {
  const { m, k, f } = contenuto || {};
  if (typeof m !== 'string' || !firmaValida(k, daFirmare(m), f)) return null;
  let c;
  try { c = JSON.parse(m); } catch (_) { return null; }
  if (!c || c.s !== stanza || c.g !== riga.gruppo || c.i !== riga.id || typeof c.u !== 'string' || !c.u || typeof c.t !== 'string' || !Number.isFinite(c.q)) return null;
  return { id: riga.id, seq: riga.seq, gruppo: riga.gruppo, da: c.u, quando: c.q, t: c.t, d: c.d && typeof c.d === 'object' ? c.d : {}, k };
}

/** Un mazzo si accetta solo se viene dalla chiave di chat di una persona nota, per questo reparto. */
function apriMazzo({ io, stanza, busta, membri, versione }) {
  const sessioni = ponte.sessioni();
  const sid = trovaChiaveDellaStanza(io, stanza, busta.corpo, sessioni, (s, t) => decryptGroupMessage(s, t));
  if (!sid) return null;
  const c = safeParseOlmPayload(decryptGroupMessage(sessioni[sid], busta.corpo).plaintext);
  if (!c || c.tipo !== TIPO_MAZZO || c.v !== 1 || c.stanza !== stanza || c.versione !== busta.versione || !Array.isArray(c.chiavi)) return null;
  const attestato = verificaAttestato(io, sid, c.attestato);
  if (attestato === 'falsa') return null;
  const autore = leggiCreatore(io, sid)?.utente || (attestato === 'valida' ? c.attestato.u : null);
  if (!autore) return null;
  if (busta.versione === versione && autore !== io && !membri.some((p) => p.username === autore)) return null;  // un mazzo "di adesso" da chi non c'e' piu'
  const chiavi = c.chiavi.filter((x) => x && /^[0-9a-f]{16}$/.test(x.i) && typeof x.k === 'string' && x.k.length === 44);
  return chiavi.length ? { ordine: busta.ordine, versione: busta.versione, chiavi, chiedo: c.chiedo === true, mio: autore === io } : null;
}

/**
 * Cosa fare con i mazzi letti. 'usa' = si legge e si scrive; 'attendi' = forse la chiave sta arrivando; altrimenti si manda
 * un mazzo con queste chiavi (l'ultima e' quella con cui si scrive).
 */
export function decidiMazzo({ mazzi, chiusi, versione, mie, haAspettato }) {
  const adesso = mazzi.filter((m) => m.versione === versione);
  const tutte = [...mie].map(([i, k]) => ({ i, k }));
  if (!adesso.length) {
    if (chiusi.length && !haAspettato) return { fai: 'attendi' };
    return { fai: 'manda', nuova: true, chiavi: tutte, chiedo: chiusi.length > 0 && !tutte.length };
  }
  const attiva = adesso[adesso.length - 1].chiavi.at(-1);
  const ultimaRichiesta = adesso.filter((m) => m.chiedo && !m.mio).at(-1)?.ordine ?? 0;
  const coperte = new Set(adesso.filter((m) => m.ordine > ultimaRichiesta).flatMap((m) => m.chiavi.map((c) => c.i)));
  if (tutte.some((c) => !coperte.has(c.i))) return { fai: 'manda', nuova: false, attiva, chiavi: [...tutte.filter((c) => c.i !== attiva.i), attiva] };
  return { fai: 'usa', attiva };
}

const inFila = (stanza, fn) => {
  const p = (code.get(stanza) || Promise.resolve()).then(fn, fn);
  code.set(stanza, p.catch(() => {}));
  return p;
};
const vuoto = () => ({ seq: 0, righe: [], chiuse: [], fatti: [], mazzi: [], buste: [], ordine: 0, mie: new Map(), membri: [], versione: 0, versioneMembri: -1, responsabile: false, attiva: null, pronto: false, tentativi: 0 });

async function scarica(s, stanza, token) {
  for (let giro = 0; giro < 400; giro += 1) {
    const r = await leggiLavoro(stanza, { dopo: s.seq, chiaviDopo: s.ordine }, token);
    s.versione = r.versione;
    s.responsabile = r.responsabile === true;
    for (const b of r.chiavi || []) { s.buste.push(b); s.ordine = Math.max(s.ordine, b.ordine); }
    if (Array.isArray(r.gruppi)) {  // attivita' eliminate del tutto da qualcun altro
      const vivi = new Set(r.gruppi);
      s.fatti = s.fatti.filter((f) => vivi.has(f.gruppo));
      s.chiuse = s.chiuse.filter((f) => vivi.has(f.gruppo));
    }
    for (const riga of r.righe || []) { s.chiuse.push(riga); s.seq = Math.max(s.seq, riga.seq); }
    if (!r.altre) return;
  }
}

async function preparaChiavi(s, { io, stanza, token, haAspettato, scrive = false }) {
  for (let giro = 0; giro < 3; giro += 1) {
    if (s.versioneMembri !== s.versione) {
      s.membri = await getRoomUsers(stanza, token);
      s.versioneMembri = s.versione;
    }
    const chiusi = [];
    for (const b of s.buste) {
      const m = apriMazzo({ io, stanza, busta: b, membri: s.membri, versione: s.versione });
      if (m) { s.mazzi.push(m); m.chiavi.forEach((c) => { if (!s.mie.has(c.i)) s.mie.set(c.i, c.k); }); } else chiusi.push(b);
    }
    s.buste = chiusi;
    s.mazzi.sort((a, b) => a.ordine - b.ordine);
    if (!scrive && !s.mazzi.length && !chiusi.length) return true;  // reparto senza niente: la chiave nasce con la prima attivita'
    const cosa = decidiMazzo({ mazzi: s.mazzi, chiusi, versione: s.versione, mie: s.mie, haAspettato });
    if (cosa.fai === 'attendi') { s.attiva = null; return false; }
    s.attiva = cosa.attiva || null;
    if (cosa.fai === 'usa') return true;
    const chiavi = cosa.nuova ? [...cosa.chiavi, { i: esa(8), k: base64(crypto.getRandomValues(new Uint8Array(32))) }] : cosa.chiavi;
    try {
      const corpo = await ponte.chiudi(stanza, { tipo: TIPO_MAZZO, v: 1, stanza, versione: s.versione, chiavi, ...(cosa.chiedo ? { chiedo: true } : {}) });
      await scriviChiaviLavoro(stanza, { versione: s.versione, corpo }, token);
    } catch (e) {
      if (e?.status !== 409 && s.attiva) return true;  // rimandare il mazzo agli altri puo' aspettare: qui si lavora
      if (e?.status !== 409) throw e;
    }
    await scarica(s, stanza, token);  // si rilegge: magari un collega ha fatto lo stesso un attimo prima
  }
  return Boolean(s.attiva);
}

async function apriTutte(s, stanza) {
  const ancora = [];
  for (const riga of s.chiuse) {
    const c = await apriRiga({ chiavi: s.mie, stanza, riga });
    if (c === 'manca') { ancora.push(riga); continue; }
    const f = c && leggiFatto({ stanza, riga, contenuto: c });
    if (f) s.fatti.push(f);
    else console.warn(`[lavoro] riga ${riga.seq} scartata: rovinata o con una firma che non torna`);
  }
  s.chiuse = ancora;
  s.fatti.sort((a, b) => a.seq - b.seq);
}

const vista = (s, io) => {
  const note = new Map();
  const sicuro = (f) => {
    const voce = `${f.da}|${f.k}`;
    if (!note.has(voce)) note.set(voce, chiaveFirmaConosciuta(io, f.da, f.k));
    return note.get(voce);
  };
  return { fatti: s.fatti.map((f) => ({ ...f, sicuro: sicuro(f) })), membri: s.membri, responsabile: s.responsabile, illeggibili: s.chiuse.length, pronto: s.pronto };
};

/** Legge le novita' di un reparto. Restituisce { fatti, membri, responsabile, illeggibili, pronto }. */
export function aggiornaReparto({ io, stanza: grezza, token }) {
  const stanza = String(grezza).trim();
  if (di !== io) { azzeraLavoro(); di = io; }
  return inFila(stanza, async () => {
    if (!ponte) throw new Error('lavoro_non_pronto');
    const s = reparti.get(stanza) || vuoto();
    reparti.set(stanza, s);
    try {
      await scarica(s, stanza, token);
      const pronto = await preparaChiavi(s, { io, stanza, token, haAspettato: s.tentativi >= ATTESE.length });
      s.pronto = pronto;
      s.tentativi = pronto ? 0 : s.tentativi + 1;
      await apriTutte(s, stanza);
    } catch (e) {
      if (e?.status === 404 || e?.status === 403) reparti.delete(stanza);  // non e' piu' del reparto: in memoria non resta niente
      throw e;
    }
    return vista(s, io);
  });
}

/** Scrive una riga del registro. gruppo null = attivita' nuova. Restituisce { gruppo, ...vista }. */
export function scriviFatto({ io, stanza: grezza, token, gruppo: quale = null, t, d = {} }) {
  const stanza = String(grezza).trim();
  return inFila(stanza, async () => {
    const s = reparti.get(stanza);
    if (!s) throw new Error('lavoro_non_pronto');
    await scarica(s, stanza, token);  // mai con la chiave di prima se intanto e' uscito qualcuno
    if (!(await preparaChiavi(s, { io, stanza, token, haAspettato: true, scrive: true }))) throw new Error('lavoro_non_pronto');
    s.pronto = true;
    const gruppo = quale || esa(16);
    const id = crypto.randomUUID();
    const m = JSON.stringify({ s: stanza, g: gruppo, i: id, u: io, q: Date.now(), t, d });
    const firma = firmaTesto(daFirmare(m));
    if (!firma || firma.u !== io) throw new Error('firma_non_pronta');
    const riga = { id, gruppo, corpo: await chiudiRiga({ chiave: s.attiva, stanza, gruppo, id, contenuto: { m, k: firma.k, f: firma.f } }) };
    if (!quale) {
      const segreto = nuovoGettone();
      await conservaGettoniAttivita(io, gruppo, { modifica: segreto });  // serve solo per eliminarla del tutto
      riga.elimina = await improntaGettone(segreto);
    }
    try {
      await scriviLavoro(stanza, riga, token);
    } catch (e) {
      if (e?.status) throw e;
      await scriviLavoro(stanza, riga, token);  // rete caduta a meta': la stessa riga non si scrive due volte
    }
    await scarica(s, stanza, token);
    await apriTutte(s, stanza);
    return { gruppo, ...vista(s, io) };
  });
}

export function eliminaDelTutto({ io, stanza: grezza, token, gruppo }) {
  const stanza = String(grezza).trim();
  return inFila(stanza, async () => {
    await eliminaLavoro(stanza, gruppo, token, await gettoneAttivita({ id: gruppo }, 'modifica', io));
    const s = reparti.get(stanza);
    if (!s) return null;
    s.fatti = s.fatti.filter((f) => f.gruppo !== gruppo);
    return vista(s, io);
  });
}
/** Chi ha creato l'attivita' la puo' eliminare da qui? (il segreto e' su questo dispositivo o nel suo backup) */
export const possoEliminare = async (io, gruppo) => Boolean(await gettoneAttivita({ id: gruppo }, 'modifica', io));
