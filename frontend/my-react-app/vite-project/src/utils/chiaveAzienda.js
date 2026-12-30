// src/utils/chiaveAzienda.js  [palacan-chiaveaz2]
//
// Blocco A, passo A1.2: CHIAVE DELL'AZIENDA. Nomi di reparti e chat aziendali, nome/descrizione/colore dei ruoli
// viaggiano e restano sul server cifrati: il server non sa come l'azienda e' organizzata.
//
// - La chiave (32 byte casuali) nasce sul dispositivo del PRIMO amministratore. Il server conserva solo la sua impronta
//   (SHA-256): si imposta una volta, vince la prima (backend/routes/chiave_azienda.py).
// - Arriva agli altri dispositivi dell'amministratore con il backup cifrato (dati personali, voce "chiave_azienda") e ai
//   dipendenti e agli altri amministratori in BUSTA SIGILLATA, una per dispositivo, con il mittente autenticato dalla sua
//   chiave principale (tipo "palacan.chiave_azienda", firmato).
// - Chi la riceve la accetta solo se: busta firmata (o da un proprio altro dispositivo), azienda uguale alla propria,
//   impronta della chiave = impronta dichiarata = impronta registrata sul server. Una volta tenuta, una chiave DIVERSA per
//   la stessa azienda si rifiuta sempre (chiave fissata alla prima: un server che cambiasse impronta non la fa adottare).
// - L'amministratore non cifra mai con una chiave che non e' quella registrata: se il server mostra un'impronta diversa
//   dalla sua, si ferma e lo segnala.
// - Cifratura dei nomi: AES-256-GCM con chiave ricavata via HKDF-SHA256 (info "palacans-nome-v1"), nonce casuale di 12
//   byte, dati autenticati "palacans-nome-v1|<azienda>|<tipo>" (un nome di un'altra azienda o di un altro campo non si
//   apre). Formato: pn1:<primi 16 caratteri dell'impronta>:<base64 di nonce || cifrato || tag>.
// LIMITE DICHIARATO (fino al passo A4, stato dell'azienda firmato dall'amministratore): il nome non e' legato al singolo
// reparto o ruolo, quindi il server potrebbe scambiare tra loro due nomi della stessa azienda (non leggerli); e l'elenco
// dei dipendenti a cui consegnare la chiave viene dal server.

import * as apiService from '../apiService';
// [palacan-chiaveaz3c] moduli letti solo quando servono (mai al caricamento): niente giro di import con apiService, e i
// test che sostituiscono questi moduli con una versione ridotta continuano a funzionare
import * as cronologia from './cronologiaLocale';
import * as moduloBusta from './busta';
import * as moduloBuste from './busteSigillate';
import { chiaveRecuperata, dimenticaRecuperata } from './codiceRecupero';  // [palacan-recupero1]

export const VOCE_CHIAVE_AZIENDA = 'chiave_azienda';
export const PREFISSO = 'pn1';
export const TIPI_NOME = Object.freeze(['stanza', 'ruolo.nome', 'ruolo.descrizione', 'ruolo.colore']);
export const LIMITI_IN_CHIARO = Object.freeze({ stanza: 100, 'ruolo.nome': 100, 'ruolo.descrizione': 500, 'ruolo.colore': 20 });
export const PAUSA_CONSEGNA_MS = 30 * 60 * 1000;
// [palacan-consegna1] un dispositivo appena comparso puo' non avere ancora le sue chiavi pubblicate (la busta non lo
// raggiunge): nei suoi primi 10 minuti si riprova ogni minuto, poi ogni 30 minuti come prima.
export const PAUSA_CONSEGNA_NUOVO_MS = 60 * 1000;
export const NUOVO_PER_MS = 10 * 60 * 1000;

// [palacan-nomiaz2] nome di una persona: il suo codice e' nel tipo, quindi nei dati autenticati (utils/nomiPersone.js)
export const TIPO_COLORE = 'azienda.colore';  // [palacan-colore3] il colore scelto dall'azienda
const tipoAmmesso = (tipo) => TIPI_NOME.includes(tipo) || tipo === TIPO_COLORE || /^persona:d-[0-9a-f]{32}$/.test(String(tipo));
const ETICHETTA_IMPRONTA = 'palacans-chiave-azienda-v1';
const ETICHETTA_NOME = 'palacans-nome-v1';
const FORMATO = /^pn1:([0-9a-f]{16}):([A-Za-z0-9+/]{20,}={0,2})$/;
const testo = (v) => (v == null ? '' : String(v).trim());
const codifica = new TextEncoder();
const decodifica = new TextDecoder();

let archivio = { leggiDato: (...a) => cronologia.leggiDato(...a), salvaDato: (...a) => cronologia.salvaDato(...a) };
let api = null;
let invia = (...a) => moduloBuste.inviaChiaveAziendaSigillata(...a);
let dispositivo = () => moduloBusta.deviceIdLocale();
const chiaviDerivate = new Map(); // impronta -> CryptoKey AES-GCM
const consegnate = new Map(); // `${utente}|${device_id}` -> quando (consegna gia' partita da questa pagina)
const viste = new Map(); // [palacan-consegna1] `${utente}|${device_id}` -> quando e' comparso tra quelli senza chiave

/** Solo per le prove: archivio, chiamate al server, invio delle buste e identificativo del dispositivo finti. */
export function _usaDipendenzeChiave({ archivio: a, api: b, invia: c, dispositivo: d } = {}) {
  if (a) archivio = a;
  if (b !== undefined) api = b;
  if (c) invia = c;
  if (d) dispositivo = d;
  chiaviDerivate.clear();
  consegnate.clear();
  viste.clear();  // [palacan-consegna1]
}

function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function daBase64(v) {
  const s = atob(String(v));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

function esadecimale(buffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function chiaveValida(chiaveB64) {
  try {
    return daBase64(chiaveB64).length === 32;
  } catch (_) {
    return false;
  }
}

/** Chiave nuova: 32 byte casuali, in base64. */
export function generaChiave() {
  return base64(crypto.getRandomValues(new Uint8Array(32)));
}

/** Impronta (SHA-256, esadecimale) della chiave: e' l'unica cosa che conosce il server. */
export async function improntaDi(chiaveB64) {
  const grezza = daBase64(chiaveB64);
  const dati = new Uint8Array(ETICHETTA_IMPRONTA.length + 1 + grezza.length);
  dati.set(codifica.encode(`${ETICHETTA_IMPRONTA}|`), 0);
  dati.set(grezza, ETICHETTA_IMPRONTA.length + 1);
  return esadecimale(await crypto.subtle.digest('SHA-256', dati));
}

async function chiaveNomi(chiaveB64, impronta) {
  if (chiaviDerivate.has(impronta)) return chiaviDerivate.get(impronta);
  const base = await crypto.subtle.importKey('raw', daBase64(chiaveB64), 'HKDF', false, ['deriveKey']);
  const derivata = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: codifica.encode(ETICHETTA_NOME) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  chiaviDerivate.set(impronta, derivata);
  return derivata;
}

const datiAutenticati = (azienda, tipo) => codifica.encode(`${ETICHETTA_NOME}|${testo(azienda)}|${tipo}`);

export function eNomeCifrato(valore) {
  return FORMATO.test(String(valore ?? ''));
}

/** Cifra un nome con la chiave data. tipo: uno di TIPI_NOME. */
export async function cifraConChiave(chiaveB64, azienda, tipo, chiaro) {
  if (!tipoAmmesso(tipo) || !testo(azienda)) throw new Error('nome_non_cifrabile');  // [palacan-nomiaz2]
  const impronta = await improntaDi(chiaveB64);
  const chiave = await chiaveNomi(chiaveB64, impronta);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: datiAutenticati(azienda, tipo) },
    chiave,
    codifica.encode(String(chiaro)),
  ));
  const tutto = new Uint8Array(nonce.length + cifrato.length);
  tutto.set(nonce, 0);
  tutto.set(cifrato, nonce.length);
  return `${PREFISSO}:${impronta.slice(0, 16)}:${base64(tutto)}`;
}

/** Apre un nome cifrato con la chiave data; null se non e' suo (altra chiave, altra azienda, altro tipo, alterato). */
export async function decifraConChiave(chiaveB64, azienda, tipo, valore) {
  try {
    const forma = FORMATO.exec(String(valore ?? ''));
    if (!forma) return null;
    const impronta = await improntaDi(chiaveB64);
    if (forma[1] !== impronta.slice(0, 16)) return null;
    const tutto = daBase64(forma[2]);
    const chiave = await chiaveNomi(chiaveB64, impronta);
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: tutto.slice(0, 12), additionalData: datiAutenticati(azienda, tipo) },
      chiave,
      tutto.slice(12),
    );
    return decodifica.decode(chiaro);
  } catch (_) {
    return null;
  }
}

// ── archivio del dispositivo (e backup: voce "chiave_azienda" dei dati personali) ─────────────────────────────────
async function tutteLeChiavi(io) {
  const v = await archivio.leggiDato(io, VOCE_CHIAVE_AZIENDA).catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

/** { chiave, impronta } della propria azienda su questo dispositivo, o null. */
export async function chiaveAziendaLocale(io, azienda) {
  if (!io || !testo(azienda)) return null;
  const voce = (await tutteLeChiavi(io))[testo(azienda)];
  return voce && chiaveValida(voce.chiave) && /^[0-9a-f]{64}$/.test(String(voce.impronta || '')) ? voce : null;
}

async function conservaChiave(io, azienda, chiave, impronta) {
  const tutte = await tutteLeChiavi(io);
  tutte[testo(azienda)] = { chiave, impronta };
  return archivio.salvaDato(io, VOCE_CHIAVE_AZIENDA, tutte);
}

// ── chiamate al server ───────────────────────────────────────────────────────────────────────────────────────────
const server = () => api || {
  impronta: (token) => apiService.fetchWithAuth('/azienda/chiave', token, { method: 'GET' }),
  registra: (impronta, token) => apiService.fetchWithAuth('/azienda/chiave', token, { method: 'PUT', body: JSON.stringify({ impronta }) }),
  conferma: (deviceId, impronta, token) => apiService.fetchWithAuth('/azienda/chiave/dispositivo', token, {
    method: 'PUT', body: JSON.stringify({ device_id: deviceId, impronta }),
  }),
  mancanti: (token) => apiService.fetchWithAuth('/azienda/chiave/mancanti', token, { method: 'GET' }),
};

async function improntaDelServer(token) {
  const r = await server().impronta(token);
  const v = r && r.impronta ? String(r.impronta).toLowerCase() : null;
  return v && /^[0-9a-f]{64}$/.test(v) ? v : null;
}

// [palacan-recupero1] chiave riavuta con il codice di recupero (la copia era cifrata: il server non l'ha potuta scegliere).
// Si adotta solo se e' quella registrata per l'azienda; altrimenti non si usa.
async function adottaRecuperata(io, azienda, registrata) {
  const chiave = await chiaveRecuperata(io, testo(azienda));
  if (!chiave || !chiaveValida(chiave) || (await improntaDi(chiave)) !== registrata) return null;
  if (await conservaChiave(io, azienda, chiave, registrata)) dimenticaRecuperata();
  return { chiave, impronta: registrata };
}

async function confermaQuestoDispositivo(token, impronta) {
  const id = dispositivo();
  if (!id) return false;
  try {
    await server().conferma(id, impronta, token);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Busta "palacan.chiave_azienda" ricevuta (gia' aperta e col mittente verificato da busteSigillate).
 * Esito: 'adottata' | 'gia_nota' | 'rifiutata'. Mai un'eccezione.
 */
export async function riceviChiaveAzienda(io, evento, { azienda, token } = {}) {
  try {
    const dentro = evento && evento.content;
    const daMe = evento && evento.sender === io;
    if (!io || !dentro || !testo(azienda)) return 'rifiutata';
    if (!daMe && evento._firmata !== true) {
      console.warn('Chiave dell\'azienda scartata: mittente non autenticato dalla sua chiave principale');
      return 'rifiutata';
    }
    if (testo(dentro.azienda) !== testo(azienda) || !chiaveValida(dentro.chiave)) return 'rifiutata';
    const impronta = await improntaDi(dentro.chiave);
    if (impronta !== String(dentro.impronta || '').toLowerCase()) return 'rifiutata';
    const registrata = await improntaDelServer(token).catch(() => null);
    if (registrata !== impronta) {
      console.warn('Chiave dell\'azienda scartata: non e\' quella registrata per l\'azienda');
      return 'rifiutata';
    }
    const tenuta = await chiaveAziendaLocale(io, azienda);
    if (tenuta && tenuta.impronta !== impronta) {
      console.warn('Chiave dell\'azienda scartata: diversa da quella gia\' tenuta su questo dispositivo');
      return 'rifiutata';
    }
    if (!tenuta) await conservaChiave(io, azienda, dentro.chiave, impronta);
    await confermaQuestoDispositivo(token, impronta);
    return tenuta ? 'gia_nota' : 'adottata';
  } catch (_) {
    return 'rifiutata';
  }
}

/**
 * All'accesso e di tanto in tanto. Stato: 'pronta' (chiave tenuta = registrata) | 'in_attesa' (registrata, non ancora
 * arrivata qui) | 'diversa' (il server mostra un'impronta diversa da quella tenuta: non si cifra niente) | 'nessuna'
 * (azienda senza chiave e io non amministratore) | 'errore'. Solo un amministratore genera e registra la chiave.
 */
export async function assicuraChiaveAzienda({ io, token, azienda, amministratore = false } = {}) {
  try {
    if (!io || !token || !testo(azienda)) return 'errore';
    let tenuta = await chiaveAziendaLocale(io, azienda);
    let registrata = await improntaDelServer(token);
    if (!registrata) {
      if (!amministratore) return 'nessuna';
      const chiave = tenuta ? tenuta.chiave : generaChiave();
      const impronta = tenuta ? tenuta.impronta : await improntaDi(chiave);
      try {
        await server().registra(impronta, token);
      } catch (_) {
        /* 409: un altro amministratore e' arrivato prima; si rilegge sotto */
      }
      registrata = await improntaDelServer(token);
      if (registrata === impronta && !tenuta) {
        await conservaChiave(io, azienda, chiave, impronta);
        tenuta = { chiave, impronta };
      }
    }
    if (!registrata) return 'errore';
    if (!tenuta) tenuta = await adottaRecuperata(io, azienda, registrata);  // [palacan-recupero1]
    if (!tenuta) return 'in_attesa';
    if (tenuta.impronta !== registrata) {
      console.warn('Chiave dell\'azienda: il server mostra un\'impronta diversa da quella di questo dispositivo. Niente cifratura.');
      return 'diversa';
    }
    await confermaQuestoDispositivo(token, registrata);
    return 'pronta';
  } catch (_) {
    return 'errore';
  }
}

/**
 * Amministratore con la chiave pronta: la consegna ai dispositivi dell'azienda che non l'hanno ancora (uno per
 * dispositivo, in busta sigillata firmata). Ogni dispositivo al massimo una volta ogni PAUSA_CONSEGNA_MS da questa
 * pagina. Restituisce quanti utenti hanno ricevuto almeno una busta. Mai un'eccezione.
 */
// [palacan-nomiaz2] ammesso(utente): la chiave va solo a chi ha un nome cifrato con la chiave stessa. L'elenco lo da' il
// server: prima poteva aggiungere una persona inventata e farsi consegnare la chiave.
export async function consegnaChiaveMancante({ io, token, azienda, adesso = Date.now(), ammesso = () => true } = {}) {
  try {
    const tenuta = await chiaveAziendaLocale(io, azienda);
    if (!tenuta) return 0;
    const elenco = await server().mancanti(token);
    const perUtente = new Map();
    for (const voce of Array.isArray(elenco) ? elenco : []) {
      const utente = testo(voce && voce.username);
      const id = testo(voce && voce.device_id);
      if (!utente || !id || (utente !== io && !ammesso(utente))) continue;  // [palacan-nomiaz2]
      const chiaveVoce = `${utente}|${id}`;
      if (viste.size > 5000) viste.clear();  // [palacan-consegna1]
      if (!viste.has(chiaveVoce)) viste.set(chiaveVoce, adesso);
      const pausa = adesso - viste.get(chiaveVoce) < NUOVO_PER_MS ? PAUSA_CONSEGNA_NUOVO_MS : PAUSA_CONSEGNA_MS;
      if (consegnate.has(chiaveVoce) && adesso - consegnate.get(chiaveVoce) < pausa) continue;
      if (!perUtente.has(utente)) perUtente.set(utente, []);
      perUtente.get(utente).push(chiaveVoce);
    }
    let raggiunti = 0;
    for (const [utente, voci] of perUtente) {
      const partita = await invia(io, token, {
        destinatario: utente,
        contenuto: { azienda: testo(azienda), chiave: tenuta.chiave, impronta: tenuta.impronta },
      }).catch(() => false);
      if (partita) {
        raggiunti += 1;
        for (const v of voci) consegnate.set(v, adesso);
      }
    }
    return raggiunti;
  } catch (_) {
    return 0;
  }
}

/** Nome da mandare al server: cifrato con la chiave dell'azienda. Senza chiave pronta: Error('chiave_azienda_mancante'). */
export async function cifraNomeAziendale(io, azienda, tipo, chiaro) {
  const tenuta = await chiaveAziendaLocale(io, azienda);
  if (!tenuta) throw new Error('chiave_azienda_mancante');
  const pulito = String(chiaro ?? '').trim().slice(0, LIMITI_IN_CHIARO[tipo] || 100);
  return cifraConChiave(tenuta.chiave, azienda, tipo, pulito);
}

/** Nome da mostrare: in chiaro se cifrato e apribile; il testo com'e' se non cifrato (aziende di prima); null se non si apre. */
export async function nomeAziendaleInChiaro(io, azienda, tipo, valore) {
  if (!eNomeCifrato(valore)) return valore == null ? valore : String(valore);
  const tenuta = await chiaveAziendaLocale(io, azienda);
  return tenuta ? decifraConChiave(tenuta.chiave, azienda, tipo, valore) : null;
}

/** Elenco delle chat: i nomi cifrati delle chat aziendali diventano leggibili (vuoti se non si aprono). */
export async function stanzeInChiaro(io, stanze) {
  if (!Array.isArray(stanze)) return stanze;
  return Promise.all(stanze.map(async (s) => {
    const azienda = s && (s.workspace_id ?? s.workspaceId);
    const nome = s && (s.name ?? s.room_name ?? s.roomName);
    if (!azienda || !eNomeCifrato(nome)) return s;
    const chiaro = (await nomeAziendaleInChiaro(io, azienda, 'stanza', nome).catch(() => null)) || '';
    return { ...s, name: chiaro, room_name: chiaro, roomName: chiaro, nome_illeggibile: !chiaro };
  }));
}

/** Ruoli: nome, descrizione e colore leggibili (i ruoli di sistema non sono mai cifrati). */
export async function ruoliInChiaro(io, azienda, ruoli) {
  if (!Array.isArray(ruoli)) return ruoli;
  return Promise.all(ruoli.map((r) => ruoloInChiaro(io, azienda, r)));
}

export async function ruoloInChiaro(io, azienda, r) {
  if (!r || typeof r !== 'object') return r;
  const az = testo(r.workspace_id ?? r.workspaceId ?? azienda);
  if (!az) return r;
  const [nome, descrizione, colore] = await Promise.all([
    nomeAziendaleInChiaro(io, az, 'ruolo.nome', r.name),
    nomeAziendaleInChiaro(io, az, 'ruolo.descrizione', r.description),
    nomeAziendaleInChiaro(io, az, 'ruolo.colore', r.color),
  ]);
  return { ...r, name: nome || '', description: descrizione ?? null, color: colore || null, nome_illeggibile: eNomeCifrato(r.name) && !nome };
}

/** Payload di un ruolo (pannello) con nome, descrizione e colore cifrati. */
export async function ruoloDaMandare(io, azienda, payload) {
  const fuori = { ...payload };
  if (payload.name != null) fuori.name = await cifraNomeAziendale(io, azienda, 'ruolo.nome', payload.name);
  if (payload.description) fuori.description = await cifraNomeAziendale(io, azienda, 'ruolo.descrizione', payload.description);
  if (payload.color) fuori.color = await cifraNomeAziendale(io, azienda, 'ruolo.colore', payload.color);
  return fuori;
}

/**
 * Amministratore, chiave pronta: i nomi ancora in chiaro sul server (aziende di prima) si ricifrano. "rinomina(id, nome)"
 * e "aggiornaRuolo(id, payload)" mandano al server; "stanze" e "ruoli" sono gli elenchi COME LI DA' IL SERVER.
 * Restituisce quanti nomi ha ricifrato. Mai un'eccezione.
 */
export async function ricifraNomiAziendali({ io, azienda, stanze = [], ruoli = [], rinomina, aggiornaRuolo } = {}) {
  let fatti = 0;
  try {
    if (!(await chiaveAziendaLocale(io, azienda))) return 0;
    for (const s of Array.isArray(stanze) ? stanze : []) {
      const az = testo(s && (s.workspace_id ?? s.workspaceId));
      const nome = s && (s.name ?? s.room_name ?? s.roomName);
      const tipo = s && (s.room_kind ?? s.roomKind);
      if (az !== testo(azienda) || tipo === 'direct' || !testo(nome) || eNomeCifrato(nome)) continue;
      try {
        await rinomina(s.id ?? s.room_id ?? s.roomId, await cifraNomeAziendale(io, azienda, 'stanza', nome));
        fatti += 1;
      } catch (_) {
        /* si riprova al prossimo accesso */
      }
    }
    for (const r of Array.isArray(ruoli) ? ruoli : []) {
      if (!r || r.is_system || testo(r.workspace_id ?? r.workspaceId) !== testo(azienda)) continue;
      const daFare = {};
      if (testo(r.name) && !eNomeCifrato(r.name)) daFare.name = r.name;
      if (testo(r.description) && !eNomeCifrato(r.description)) daFare.description = r.description;
      if (testo(r.color) && !eNomeCifrato(r.color)) daFare.color = r.color;
      if (!Object.keys(daFare).length) continue;
      try {
        await aggiornaRuolo(r.id, await ruoloDaMandare(io, azienda, daFare));
        fatti += 1;
      } catch (_) {
        /* si riprova al prossimo accesso */
      }
    }
  } catch (_) {
    /* mai un'eccezione */
  }
  return fatti;
}

// [palacan-registro1] Blocco A, passo A3a: chiave di SIGILLO DEL REGISTRO, ricavata dalla chiave dell'azienda.
// Privata X25519 = HKDF-SHA256(chiave dell'azienda, info "palacans-sigillo-registro-v1"); la pubblica va al server,
// che sigilla con lei chi ha fatto ogni azione amministrativa, su chi e i dettagli (backend/utils/registro_sigillato.py).
// Solo i dispositivi dell'azienda possono aprire; il registro lo riceve solo l'amministratore.
const ETICHETTA_SIGILLO = 'palacans-sigillo-registro-v1';
const ETICHETTA_REGISTRO = 'palacans-registro-v1';
const PREFISSO_PKCS8_X25519 = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20];
const chiaviSigillo = new Map(); // impronta -> { privata, pubblica }

function daBase64Url(v) {
  const s = String(v).replace(/-/g, '+').replace(/_/g, '/');
  return daBase64(s + '='.repeat((4 - (s.length % 4)) % 4));
}

/** { privata: CryptoKey X25519, pubblica: base64 } ricavate dalla chiave dell'azienda. */
export async function sigilloDaChiave(chiaveB64) {
  const impronta = await improntaDi(chiaveB64);
  if (chiaviSigillo.has(impronta)) return chiaviSigillo.get(impronta);
  const base = await crypto.subtle.importKey('raw', daBase64(chiaveB64), 'HKDF', false, ['deriveBits']);
  const grezza = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: codifica.encode(ETICHETTA_SIGILLO) }, base, 256,
  ));
  const pkcs8 = new Uint8Array(PREFISSO_PKCS8_X25519.length + 32);
  pkcs8.set(PREFISSO_PKCS8_X25519, 0);
  pkcs8.set(grezza, PREFISSO_PKCS8_X25519.length);
  const estraibile = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'X25519' }, true, ['deriveBits']);
  const jwk = await crypto.subtle.exportKey('jwk', estraibile);
  const privata = await crypto.subtle.importKey('jwk', jwk, { name: 'X25519' }, false, ['deriveBits']);
  const risultato = { privata, pubblica: base64(daBase64Url(jwk.x)) };
  chiaviSigillo.set(impronta, risultato);
  return risultato;
}

/** Apre una riga del registro sigillata dal server; null se non e' per questa chiave o e' alterata. */
export async function apriConSigillo(chiaveB64, sigillato) {
  try {
    const grezzo = daBase64(sigillato);
    if (grezzo[0] !== 1 || grezzo.length < 1 + 32 + 12 + 16) return null;
    const effimera = grezzo.slice(1, 33);
    const nonce = grezzo.slice(33, 45);
    const cifrato = grezzo.slice(45);
    const { privata, pubblica } = await sigilloDaChiave(chiaveB64);
    const suaPubblica = await crypto.subtle.importKey('raw', effimera, { name: 'X25519' }, false, []);
    const condiviso = await crypto.subtle.deriveBits({ name: 'X25519', public: suaPubblica }, privata, 256);
    const sale = new Uint8Array(64);
    sale.set(effimera, 0);
    sale.set(daBase64(pubblica), 32);
    const base = await crypto.subtle.importKey('raw', condiviso, 'HKDF', false, ['deriveKey']);
    const aes = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: sale, info: codifica.encode(ETICHETTA_REGISTRO) },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
    );
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: codifica.encode(ETICHETTA_REGISTRO) }, aes, cifrato,
    );
    return JSON.parse(decodifica.decode(chiaro));
  } catch (_) {
    return null;
  }
}

/** Riga del registro sigillata per la mia azienda: aperta con la chiave tenuta su questo dispositivo. */
export async function apriRigaRegistro(io, azienda, sigillato) {
  const tenuta = await chiaveAziendaLocale(io, azienda);
  return tenuta ? apriConSigillo(tenuta.chiave, sigillato) : null;
}

/** Amministratore con la chiave pronta: registra sul server la chiave pubblica di sigillo (una volta; vince la prima). */
export async function registraSigilloRegistro({ io, token, azienda } = {}) {
  try {
    const tenuta = await chiaveAziendaLocale(io, azienda);
    if (!tenuta) return 'nessuna';
    const { pubblica } = await sigilloDaChiave(tenuta.chiave);
    const attuale = await server().impronta(token).catch(() => null);
    if (attuale && attuale.sigillo === pubblica) return 'pronto';
    if (attuale && attuale.sigillo && attuale.sigillo !== pubblica) {
      console.warn('Sigillo del registro: il server ne mostra uno diverso da quello ricavato dalla chiave dell\'azienda');
      return 'diverso';
    }
    await apiService.fetchWithAuth('/azienda/chiave/sigillo', token, { method: 'PUT', body: JSON.stringify({ pubblica }) });
    return 'pronto';
  } catch (_) {
    return 'errore';
  }
}
