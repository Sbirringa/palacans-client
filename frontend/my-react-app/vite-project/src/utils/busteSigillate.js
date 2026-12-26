// src/utils/busteSigillate.js
//
// Palacans - METADATI A2.2-A2.4: scambio delle chiavi di stanza in busta sigillata.
//
// Chi manda una chiave di stanza a un altro utente la chiude nella "busta" del destinatario (A2.1):
// mittente, chiave d'identita' del mittente, identificativo e contenuto Olm stanno DENTRO. Il server vede solo
// il destinatario. Schema del sigillo: chiave X25519 usa e getta + HKDF-SHA256 (sale = pubblica usa e getta ||
// pubblica del destinatario, info "palacan-busta-v1") + AES-256-GCM (dati autenticati "palacan-busta-v1").
// Formato (base64): 0x01 | pubblica usa e getta (32) | nonce (12) | cifrato + tag (16).
//
// SICUREZZA: il nome del mittente dentro la busta lo scrive il mittente stesso. Chi riceve verifica che la
// chiave d'identita' usata sia quella PUBBLICATA per quel nome (/keys/query, che non consuma chiavi usa e
// getta): altrimenti un utente potrebbe dichiararsi qualcun altro e fargli attribuire dei messaggi (3.1).
// L'identificativo dentro la busta e' un codice casuale (quello di sempre rivela stanza e nomi): questo modulo
// lo ricorda e traduce la conferma di ricezione nell'identificativo di sempre.
// [palacan-dic33a] Verso ALTRI utenti solo in busta: senza una busta valida del destinatario non parte niente (si ritenta da
// solo). Verso i PROPRI dispositivi resta il modo di oggi, finche' ogni dispositivo non ha la sua busta (dic33b).
// [palacan-dic33b2] Una busta per OGNI DISPOSITIVO del destinatario (firmata con il device_id, server dic33b-1): con piu'
// dispositivi tutti aprono le loro. Anche verso i PROPRI altri dispositivi (richieste di chiavi e chiavi inoltrate):
// chi la apre accetta "mittente = me" solo se la chiave dichiarata e' di un proprio dispositivo attivo e firmato.
// Server vecchio o dispositivo senza la sua busta: busta per utente verso gli altri, modo di oggi verso se stessi.

import { sendToDevice, sendMessage } from '../wsClient';
import { impostaDopoReset } from '../wsClient';  // [palacan-m6c]
import * as apiService from '../apiService';
import { bustaSupportata, bustaPubblica, chiavePrivataBusta, semeBustaPq, ripubblicaBusta } from './busta';  // [palacan-cl2f] semeBustaPq [palacan-busta1] ripubblicaBusta
import Olm from '../crypto/olm.js';  // [palacan-cl2f] busta ibrida
import { valutaBusta } from './bustaFirmata';  // [palacan-cl2g]
import { valutaBustaDispositivo } from './bustaFirmata';  // [palacan-dic33b2]
import { ammessoDaChiavePrincipale } from './fiduciaContatti';  // [palacan-dic33b2]
import { deviceIdLocale } from './busta';  // [palacan-dic33b2]
import { segretoConfermato } from './segretiStanze';  // [palacan-m6a3]
import { nomeLocale } from './nomiStanze';  // [palacan-m6a3]
import { TIPI_FIRMATI, firmaSigilloQuandoPronta, valutaSigillo } from './sigilloMittente';  // [palacan-sigillo1] mittente autenticato
import { esitoDispositivo } from './garanziaDispositivi';  // [palacan-kric3] B1 mittente: dispositivo firmato dalla chiave principale

// [palacan-m6a3] buste che si aprono: chiavi di stanza e inviti ai gruppi privati (id della chat, segreto, nome)
const TIPI_SIGILLATI = new Set(['m.room_key', 'palacan.invito']);
TIPI_SIGILLATI.add('palacan.ingresso');  // [palacan-m6a5d1] invito accettato: busta a chi ha invitato
// [palacan-m6b] anche la richiesta di chiavi mancanti e le chiavi inoltrate tra membri (N5): sul canale anonimo della chat
// non passano to_device in chiaro, e cosi' il server non vede chi chiede chiavi a chi ne' per quale chat
TIPI_SIGILLATI.add('m.room_key_request');
TIPI_SIGILLATI.add('m.forwarded_room_key');
TIPI_SIGILLATI.add('palacan.contatto');  // [palacan-m6d2] richiesta di contatto e risposta (utils/richiesteContatto.js)
TIPI_SIGILLATI.add('palacan.sessione_rotta');  // [palacan-olm1] sblocco di una sessione Olm incastrata (cifrato con Olm dentro)
// [palacan-notifiche8] "mandami la tua chiave di recapito": nessun contenuto. Chi la riceve rimanda la chiave di stanza delle
// chat in comune (con dentro la sua chiave di recapito, verificata da Olm): una richiesta falsa non insegna niente a nessuno.
TIPI_SIGILLATI.add('palacan.recapito_richiesta');
TIPI_SIGILLATI.add('palacan.principale');  // [palacan-f5principale] F5a: chiave principale a un proprio dispositivo appena approvato
TIPI_SIGILLATI.add('palacan.chiave_azienda');  // [palacan-chiaveaz2] chiave dell'azienda: dall'amministratore ai dispositivi dell'azienda
TIPI_SIGILLATI.add('palacan.attivita_stato');  // [palacan-attivita1] gettone di stato di un'attivita': dal creatore all'assegnatario
const TIPI_IN_BUSTA = new Set(['m.room_key', 'm.room_key_request', 'm.forwarded_room_key']);
TIPI_IN_BUSTA.add('palacan.sessione_rotta');  // [palacan-olm1] sblocco delle sessioni incastrate: solo in busta sigillata
// [palacan-dic33b2] tipi che si accettano da un PROPRIO altro dispositivo (recupero delle chiavi tra i propri dispositivi)
const TIPI_DA_ME = new Set(['m.room_key_request', 'm.forwarded_room_key']);
TIPI_DA_ME.add('palacan.principale');  // [palacan-f5principale] solo da un PROPRIO altro dispositivo attivo e firmato
TIPI_DA_ME.add('palacan.chiave_azienda');  // [palacan-chiaveaz2] anche ai propri altri dispositivi (amministratore)
// [palacan-propri1] chiavi di stanza dei miei messaggi e richieste di contatto gestite: anche loro SOLO da un mio altro dispositivo
// attivo e firmato (mioAltroDispositivo). Gli inviti restano esclusi.
TIPI_DA_ME.add('m.room_key');
TIPI_DA_ME.add('palacan.contatto');

const ETICHETTA = new TextEncoder().encode('palacan-busta-v1');
const VERSIONE = 1;
// La busta di un destinatario si ricorda pochi secondi (giusto un giro di invii): se lui la cambia
// (browser nuovo, dati cancellati), chi gli manda chiavi deve usare subito quella nuova, o lui non potrebbe aprirle.
const DURATA_BUSTA = 15 * 1000;
const DURATA_SENZA_BUSTA = 60 * 1000;
// [palacan-m6c] busta che c'e' ma senza una firma valida della chiave principale (di solito un browser appena ripristinato
// che non l'ha ancora firmata): si ricontrolla dopo pochi secondi. Con la chat anonima una chiave di stanza senza
// busta non parte, e un minuto di attesa lasciava i messaggi illeggibili.
const DURATA_BUSTA_RIFIUTATA = 5 * 1000;
const MASSIMO_CONFERME = 2000;

const cacheBuste = new Map(); // destinatario -> { chiave | null, scade }
const rifiutate = new Set(); // [palacan-cl2g2] destinatari con una busta senza firma valida (all'ultima lettura)
const chiaviRifiutate = new Map(); // [palacan-dic33b2c] destinatario -> chiave X25519 della busta per utente rifiutata
const verificati = new Map(); // `${utente}|${chiave}` -> true
const conferme = new Map(); // codice casuale -> identificativo di sempre
const cacheDispositivi = new Map(); // [palacan-dic33b2] destinatario -> { voci (buste valide dei dispositivi) | null, scade }

// Solo per i test: dimentica le buste dei destinatari e le verifiche gia' fatte.
export function _azzeraCache() {
  cacheBuste.clear();
  cacheDispositivi.clear();  // [palacan-dic33b2]
  rifiutate.clear();  // [palacan-cl2g2]
  chiaviRifiutate.clear();  // [palacan-dic33b2c]
  verificati.clear();
}

function base64(bytes) {
  let testo = '';
  for (const b of bytes) testo += String.fromCharCode(b);
  return btoa(testo);
}

function daBase64(testo) {
  return Uint8Array.from(atob(String(testo || '')), (c) => c.charCodeAt(0));
}

async function chiaveSimmetrica(condiviso, pubblicaUsaEGetta, pubblicaDestinatario) {
  const materiale = await crypto.subtle.importKey('raw', condiviso, 'HKDF', false, ['deriveKey']);
  const sale = new Uint8Array(64);
  sale.set(pubblicaUsaEGetta, 0);
  sale.set(pubblicaDestinatario, 32);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: sale, info: ETICHETTA },
    materiale,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function sigillaV1(pubblicaDestinatarioB64, oggetto) {
  const pubblicaDestinatario = daBase64(pubblicaDestinatarioB64);
  if (pubblicaDestinatario.length !== 32) throw new Error('busta del destinatario non valida');
  const destinatario = await crypto.subtle.importKey('raw', pubblicaDestinatario, { name: 'X25519' }, false, []);
  const usaEGetta = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const pubblicaUsaEGetta = new Uint8Array(await crypto.subtle.exportKey('raw', usaEGetta.publicKey));
  const condiviso = await crypto.subtle.deriveBits({ name: 'X25519', public: destinatario }, usaEGetta.privateKey, 256);
  const chiave = await chiaveSimmetrica(condiviso, pubblicaUsaEGetta, pubblicaDestinatario);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: ETICHETTA },
    chiave,
    new TextEncoder().encode(JSON.stringify(oggetto)),
  ));
  const uscita = new Uint8Array(1 + 32 + 12 + cifrato.length);
  uscita[0] = VERSIONE;
  uscita.set(pubblicaUsaEGetta, 1);
  uscita.set(nonce, 33);
  uscita.set(cifrato, 45);
  return base64(uscita);
}

// [palacan-cl2f] Busta IBRIDA (v2): la busta X25519 di sempre (v1) chiusa DENTRO una busta ML-KEM-768 (pq_sigilla, la
// stessa delle chiavi di stanza), legata alla chiave X25519 del destinatario. Per aprirla bisogna rompere X25519 E
// ML-KEM: chi registra oggi il traffico non legge un domani ne' il mittente nascosto ne' il nome di un gruppo.
// Formato: "2:" + busta ML-KEM in base64 ("2:" non e' base64: non si confonde con la v1).
export const PREFISSO_V2 = '2:';
const contestoV2 = (pubblicaX25519) => `palacan-busta-v2|${String(pubblicaX25519 || '').trim()}`;

export async function sigilla(pubblicaDestinatarioB64, oggetto, pubblicaPq = null) {
  const v1 = await sigillaV1(pubblicaDestinatarioB64, oggetto);
  if (!pubblicaPq) return v1;
  await Olm.init();
  return PREFISSO_V2 + Olm.pq_sigilla(String(pubblicaPq).trim(), contestoV2(pubblicaDestinatarioB64), v1);
}

async function apriSigilloV1(username, testo) {
  const dati = daBase64(testo);
  if (dati[0] !== VERSIONE || dati.length < 1 + 32 + 12 + 16) throw new Error('formato della busta non riconosciuto');
  const pubblicaUsaEGetta = dati.slice(1, 33);
  const nonce = dati.slice(33, 45);
  const cifrato = dati.slice(45);
  const privata = await chiavePrivataBusta(username);
  const pubblicaMia = daBase64(await bustaPubblica(username));
  const usaEGetta = await crypto.subtle.importKey('raw', pubblicaUsaEGetta, { name: 'X25519' }, false, []);
  const condiviso = await crypto.subtle.deriveBits({ name: 'X25519', public: usaEGetta }, privata, 256);
  const chiave = await chiaveSimmetrica(condiviso, pubblicaUsaEGetta, pubblicaMia);
  const chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: ETICHETTA }, chiave, cifrato);
  return JSON.parse(new TextDecoder().decode(chiaro));
}

export async function apriSigillo(username, testo) {
  const t = String(testo || '');
  if (t.startsWith(PREFISSO_V2)) {  // [palacan-cl2f]
    await Olm.init();
    const interno = Olm.pq_apri(await semeBustaPq(username), contestoV2(await bustaPubblica(username)), t.slice(PREFISSO_V2.length));
    return apriSigilloV1(username, interno);
  }
  return apriSigilloV1(username, t);
}

// [palacan-cl2f] chiavi della busta di un utente: { chiave (X25519), pq (ML-KEM-768 o null) } oppure null
// [palacan-cl2g] "io" (chi scrive): serve a riconoscere la chiave principale gia' ricordata del destinatario
export async function chiaviBustaDi(destinatario, token, io = null) {
  let leggiEntrambe = null;
  try {
    leggiEntrambe = typeof apiService.getBustaKeys === 'function' ? apiService.getBustaKeys : null;
  } catch (_) {
    leggiEntrambe = null; // apiService finto dei test vecchi, senza getBustaKeys
  }
  if (leggiEntrambe) {
    const v = await leggiEntrambe(destinatario, token);
    if (!v || !v.chiave) return null;
    // [palacan-cl2g] busta firmata dalla chiave principale del destinatario (se ne ha una): altrimenti non si usa
    const esito = await valutaBusta({ io, utente: destinatario, chiave: v.chiave, pq: v.pq || null, firma: v.firma || null, principale: v.principale || null });
    if (esito === 'rifiutata') {
      console.warn(`⚠️ [busta] busta di ${destinatario} senza una firma valida della sua chiave principale: non si usa`);
      rifiutate.add(destinatario);  // [palacan-cl2g2]
      chiaviRifiutate.set(destinatario, v.chiave);  // [palacan-dic33b2c]
      return null;
    }
    rifiutate.delete(destinatario);  // [palacan-cl2g2]
    chiaviRifiutate.delete(destinatario);  // [palacan-dic33b2c]
    return { chiave: v.chiave, pq: v.pq || null };
  }
  const chiave = await apiService.getBustaKey(destinatario, token);
  return chiave ? { chiave, pq: null } : null;
}

async function bustaDi(destinatario, token, io = null) {  // [palacan-cl2g] io
  const voce = cacheBuste.get(destinatario);
  if (voce && voce.scade > Date.now()) return voce.chiavi;
  const chiavi = await chiaviBustaDi(destinatario, token, io);
  cacheBuste.set(destinatario, { chiavi, scade: Date.now() + (chiavi ? DURATA_BUSTA
    : (rifiutate.has(destinatario) ? DURATA_BUSTA_RIFIUTATA : DURATA_SENZA_BUSTA)) });  // [palacan-m6c]
  return chiavi;
}

// [palacan-dic33b2] Buste dei DISPOSITIVI di "destinatario" che si possono usare: [{ device_id, identity_key, chiave, pq }]
// (solo quelle con firma valida, vedi valutaBustaDispositivo), oppure null se il server non le da' (server vecchio,
// errore): allora vale la busta per utente. Si ricordano pochi secondi, come la busta per utente.
export async function busteDispositiviDi(destinatario, token, io = null) {
  let leggi = null;
  try {
    leggi = typeof apiService.getBusteDispositivi === 'function' ? apiService.getBusteDispositivi : null;
  } catch (_) {
    leggi = null; // apiService finto dei test vecchi
  }
  if (!leggi) return null;
  const ricordate = cacheDispositivi.get(destinatario);
  if (ricordate && ricordate.scade > Date.now()) return ricordate.voci;
  let voci = null;
  const elenco = await leggi(destinatario, token);
  if (elenco && Array.isArray(elenco.buste)) {
    voci = [];
    for (const voce of elenco.buste) {
      const esito = await valutaBustaDispositivo({ io, utente: destinatario, voce, principale: elenco.principale || null });
      if (esito === 'rifiutata') {
        console.warn(`⚠️ [busta] busta di un dispositivo di ${destinatario} senza firme valide: non si usa`);
        continue;
      }
      voci.push({ device_id: String(voce.device_id), identity_key: voce.identity_key || null, chiave: voce.busta_key, pq: voce.busta_pq || null });
    }
  }
  cacheDispositivi.set(destinatario, { voci, scade: Date.now() + (voci && voci.length ? DURATA_BUSTA : DURATA_BUSTA_RIFIUTATA) });
  return voci;
}

// [palacan-dic33b2] l'unica chiave d'identita' per cui e' cifrato il contenuto Olm (una per invio), o null
function chiaveOlmDi(parametri) {
  const mappa = parametri && parametri.content && parametri.content.ciphertext;
  const chiavi = mappa && typeof mappa === 'object' ? Object.keys(mappa) : [];
  return chiavi.length === 1 ? chiavi[0] : null;
}

// [palacan-dic33b2] A quali buste va questa chiave di stanza / richiesta / chiave inoltrata: [{ chiave, pq }] oppure null.
//   - le buste dei dispositivi del destinatario (mai questo dispositivo), solo quello indicato se c'e' "dispositivo", e solo
//     se la sua chiave d'identita' e' quella per cui e' cifrato il contenuto Olm;
//   - nessuna: verso un altro utente la busta per utente (dic33a), verso se stessi null (modo di oggi).
// [palacan-dic33b2d] Verso un altro utente, anche la busta per utente (valida) se non e' di NESSUN dispositivo dell'elenco:
// account appena ripristinato in un browser nuovo, che ha la stessa chiave d'identita' del vecchio ma una busta nuova e non e'
// ancora nell'elenco (o l'elenco ricordato e' di pochi secondi prima). Senza, le chiavi inoltrate (N5) andavano solo alla busta
// del browser vecchio e il nuovo non leggeva i messaggi di prima. Con piu' dispositivi normali la busta per utente e' gia'
// nell'elenco: nessuna copia in piu'.
async function bustePer(mittente, token, parametri, versoMe) {
  const voci = await busteDispositiviDi(parametri.targetUsername, token, mittente);
  if (Array.isArray(voci)) {
    const mio = versoMe ? deviceIdLocale() : null;
    const chiaveOlm = chiaveOlmDi(parametri);
    const scelte = voci.filter((v) => (!mio || v.device_id !== mio)
      && (!parametri.dispositivo || v.device_id === String(parametri.dispositivo))
      && (!chiaveOlm || !v.identity_key || v.identity_key === chiaveOlm));
    if (scelte.length) {
      if (!versoMe) {  // [palacan-dic33b2d]
        const perUtente = await bustaDi(parametri.targetUsername, token, mittente);
        if (perUtente && !voci.some((v) => v.chiave === perUtente.chiave)) scelte.push(perUtente);
      }
      return scelte;
    }
  }
  if (versoMe) return null;
  const chiavi = await bustaDi(parametri.targetUsername, token, mittente);
  return chiavi ? [chiavi] : null;
}

// [palacan-dic33b2] Richiesta a TUTTI i propri dispositivi: qualcuno (attivo, non questo) non ha ancora la sua busta (app non
// ancora aggiornata)? Allora la richiesta parte anche nel modo di oggi, o quel dispositivo non la vedrebbe.
async function propriSenzaBusta(mittente, token, coperti) {
  try {
    const mio = deviceIdLocale();
    const bundles = await apiService.getDispositiviDi(mittente, token);  // [palacan-sigillo1] nessuna chiave usa e getta consumata
    return (Array.isArray(bundles) ? bundles : []).some((b) => b && b.device_id && b.device_id !== mio && !coperti.has(b.device_id));
  } catch (_) {
    return true;
  }
}

function codiceCasuale() {
  return `k-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

// Conferma di ricezione: dal codice casuale all'identificativo di sempre (una sola volta). null se non e' nostro.
export function idOriginaleConferma(id) {
  if (!id || !conferme.has(String(id))) return null;
  const originale = conferme.get(String(id));
  conferme.delete(String(id));
  return originale;
}

// Al posto di sendToDevice per le chiavi di stanza, le richieste di chiavi e le chiavi inoltrate.
// [palacan-dic33a] Verso ALTRI utenti: SOLO in busta sigillata. La vecchia via diceva al server chi manda chiavi a chi e
// per quale chat (mittente, destinatario, stanza e un identificativo con stanza, sessione e nomi). Senza una busta valida
// del destinatario (mai pubblicata, firma della chiave principale che non regge, browser senza X25519, errore) non parte
// NIENTE e si restituisce false: chi manda ritenta da solo (la conferma non arriva e la chiave si rimanda al giro dopo;
// una busta mancante si rilegge dopo pochi secondi). Verso i PROPRI dispositivi resta il modo di oggi fino a dic33b.
// [palacan-dic33b2] Una busta per ogni dispositivo del destinatario ("dispositivo": solo quello), anche verso i propri altri
// dispositivi. Verso se stessi il modo di oggi resta SOLO per i dispositivi che non hanno ancora la loro busta.
function modoDiOggi(parametri) {
  return sendToDevice(parametri);  // [palacan-dic33b2] solo verso i PROPRI dispositivi senza busta (transizione, via in dic33b-3)
}

export async function inviaChiaveDiStanza(mittente, token, parametri) {
  const versoMe = Boolean(parametri && mittente && parametri.targetUsername === mittente);  // [palacan-dic33b2]
  try {
    if (parametri && TIPI_IN_BUSTA.has(parametri.eventType) && mittente && token  // [palacan-m6b]
        && parametri.targetUsername && (await bustaSupportata())) {
      const destinazioni = await bustePer(mittente, token, parametri, versoMe);  // [palacan-dic33b2] [palacan-cl2g]
      if (destinazioni) {
        let esito = false;
        for (const chiavi of destinazioni) {
          const codice = codiceCasuale();
          const busta = await sigilla(chiavi.chiave, {
            v: 1,
            sender: mittente,
            sender_key: parametri.senderKey || parametri.content?.sender_key || null,
            event_type: parametri.eventType,  // [palacan-m6b] m.room_key, m.room_key_request o m.forwarded_room_key
            client_msg_id: codice,
            algorithm: parametri.algorithm || null,
            content: parametri.content,
          }, chiavi.pq);  // [palacan-cl2f] busta ibrida se il destinatario ha la chiave ML-KEM
          conferme.set(codice, parametri.clientMsgId || null);
          while (conferme.size > MASSIMO_CONFERME) conferme.delete(conferme.keys().next().value);
          const inviato = sendMessage({
            _conferma: codice,  // [palacan-m6c] per la ricevuta della consegna anonima (resta sul dispositivo)
            type: 'to_device',
            event_type: 'm.sealed',
            eventType: 'm.sealed',
            target_username: parametri.targetUsername,
            targetUsername: parametri.targetUsername,
            ...(chiavi.device_id ? { dispositivo: String(chiavi.device_id) } : {}),  // [palacan-p6] per quale dispositivo
            content: { busta },
          });
          esito = esito || inviato;
        }
        // [palacan-dic33b2] richiesta a tutti i propri dispositivi: anche nel modo di oggi se qualcuno non ha la sua busta
        if (versoMe && !parametri.dispositivo
            && (await propriSenzaBusta(mittente, token, new Set(destinazioni.map((d) => d.device_id))))) {
          return modoDiOggi(parametri) || esito;
        }
        return esito;
      }
    }
  } catch (_) {
    /* [palacan-dic33a] qualunque problema: non parte niente (mai la vecchia via verso un altro utente) */
  }
  if (versoMe) return modoDiOggi(parametri);  // [palacan-dic33b2] proprio dispositivo senza la sua busta (o server vecchio)
  console.warn(`⚠️ [busta] ${parametri?.eventType || 'chiave'} verso un altro utente senza una busta valida: non parte, si ritenta`);
  return false;
}

async function mittenteVerificato(utente, chiaveIdentita, token, io = null) {  // [palacan-kric3] io: chi apre la busta
  // [palacan-kric3] B1: con la chiave principale del mittente decide la firma del suo dispositivo (cross-signing); senza (app
  // vecchia) o con l'elenco non leggibile resta la regola di prima, ma la chiave va cercata nella voce del mittente.
  if (io) {
    const esito = await esitoDispositivo(io, utente, { curve: [chiaveIdentita], token });
    if (esito === 'firmato') return true;
    // [palacan-kric3b] 'non_firmato' NON scarta la busta: un dispositivo appena nato (account ripristinato) manda le sue prime chiavi
    // qualche secondo PRIMA che la sua firma sia pubblicata, e una busta scartata e' una chiave persa per sempre (CI del
    // 13/12). Vale la regola di prima; la chiave di stanza la ricontrolla K2 prima di mostrare (con l'attesa per i nuovi).
  }
  const voce = `${utente}|${chiaveIdentita}`;
  if (verificati.has(voce)) return true;
  const risposta = await apiService.queryMatrixKeys(utente, token);
  const sua = risposta && risposta.device_keys && typeof risposta.device_keys === 'object' && risposta.device_keys[utente] !== undefined ? risposta.device_keys[utente] : risposta;  // [palacan-kric3]
  const ok = Boolean(chiaveIdentita) && JSON.stringify(sua || {}).includes(String(chiaveIdentita));
  if (ok) verificati.set(voce, true);
  return ok;
}

// [palacan-dic33b2] "chiave" e' la chiave d'identita' di un PROPRIO altro dispositivo attivo, firmato dalla chiave principale?
async function mioAltroDispositivo(username, chiave, token) {
  try {
    const mia = chiaveMittente();
    if (!chiave || !mia || String(chiave) === String(mia)) return false;
    const bundles = await apiService.getDispositiviDi(username, token);  // [palacan-sigillo1] nessuna chiave usa e getta consumata
    const lista = Array.isArray(bundles) ? bundles : [];
    const bundle = lista.find((b) => b && b.identity_key === String(chiave));
    if (!bundle) return false;
    return (await ammessoDaChiavePrincipale({ io: username, utente: username, bundle, bundles })) === true;
  } catch (_) {
    return false;
  }
}

// Apre una busta ricevuta e verifica il mittente dichiarato. Restituisce l'evento come quelli di sempre, o null.
export async function apriBustaRicevuta(username, token, data) {
  try {
    const busta = data?.content?.busta;
    if (!busta || !username) return null;
    // [palacan-busta1] una busta che non si apre non sparisce piu' in silenzio: riga in console e, se la chiave locale non
    // la apre, si ripubblica la busta di questo dispositivo (il server poteva averne una diversa da quella in archivio)
    let interno = null;
    try {
      interno = await apriSigillo(username, busta);
    } catch (erroreApertura) {
      segnalaNonAperta('non_apribile', erroreApertura);
      return null;
    }
    if (!interno || !TIPI_SIGILLATI.has(interno.event_type) || !interno.sender || !interno.sender_key) {  // [palacan-m6a3]
      segnalaNonAperta('incompleta_o_tipo_sconosciuto');
      return null;
    }
    if (interno.sender === username) {
      // [palacan-dic33b2] da un PROPRIO altro dispositivo: solo richieste e chiavi inoltrate, e solo se la chiave dichiarata e'
      // di un proprio dispositivo attivo e firmato (mai questo stesso dispositivo)
      if (!TIPI_DA_ME.has(interno.event_type) || !(await mioAltroDispositivo(username, interno.sender_key, token))) {
        console.warn('Busta "da me" scartata: la chiave non e\' di un mio altro dispositivo firmato');
        return null;
      }
    } else if (!(await mittenteVerificato(interno.sender, interno.sender_key, token, username))) {  // [palacan-kric3]
      console.warn('Busta scartata: la chiave del mittente non corrisponde a quella pubblicata');
      return null;
    }
    // [palacan-sigillo1] inviti, ingressi, contatti, richieste della chiave di recapito: contenuto in chiaro dentro la busta,
    // quindi serve la FIRMA della chiave principale del mittente. Senza (o con una firma che non regge) la busta si scarta,
    // salvo che il mittente non abbia nessuna chiave principale (account di prima: niente fiducia, niente automatismi).
    let firmata = false;
    if (interno.sender !== username && TIPI_FIRMATI.includes(interno.event_type)) {
      const esito = await valutaSigillo({ io: username, interno, token, api: apiService });
      if (esito === 'rifiutata') {
        console.warn('Busta scartata: il mittente non e\' autenticato dalla sua chiave principale');
        return null;
      }
      if (esito === 'senza_firma') {  // [palacan-f5principale] F5b: chi ha una chiave principale firma sempre (i dispositivi approvati la ricevono, F5a)
        console.warn(`Busta scartata: ${interno.event_type} senza la firma del mittente, che ha una chiave principale`);
        return null;
      }
      firmata = esito === 'firmata';
    }
    return {
      ...data,
      type: 'to_device',
      event_type: interno.event_type,  // [palacan-m6a3] m.room_key oppure palacan.invito
      eventType: interno.event_type,
      sender: interno.sender,
      sender_username: interno.sender,
      senderUsername: interno.sender,
      sender_key: interno.sender_key,
      senderKey: interno.sender_key,
      algorithm: interno.algorithm || null,
      client_msg_id: interno.client_msg_id || null,
      clientMsgId: interno.client_msg_id || null,
      room_id: null,
      roomId: null,
      content: interno.content,
      _sigillata: true,
      _firmata: firmata,  // [palacan-sigillo1] mittente autenticato dalla sua chiave principale
    };
  } catch (errore) {
    segnalaNonAperta('errore', errore);  // [palacan-busta1]
    return null;
  }
}

// [palacan-cl2g2] La busta di "destinatario" e' stata rifiutata all'ultima lettura (c'e' ma senza firma valida)?
export function bustaInAttesaDiFirma(destinatario) {
  return rifiutate.has(destinatario);
}

// [palacan-m6a3] Chiave d'identita' (curve25519) di questo account, per dichiararsi dentro la busta d'invito: chi la
// apre la confronta con quella pubblicata (come per le chiavi di stanza). La imposta l'app all'accesso.
let chiaveMittente = () => null;
export function impostaChiaveMittente(fn) {
  chiaveMittente = typeof fn === 'function' ? fn : () => null;
}

// [palacan-dic33b2] Busta (invito, ingresso, contatto) per OGNI dispositivo del destinatario con una busta valida; senza,
// la busta per utente come prima. Ogni copia ha il suo codice casuale. false se non e' partito niente.
// [palacan-dic33b2c] La busta per utente e' quella dell'ULTIMO dispositivo che l'ha pubblicata: se non e' tra quelle dei
// dispositivi (account appena ripristinato in un browser non ancora registrato, app non aggiornata) parte una copia anche
// li'. Se c'e' ma non e' ancora firmata, si restituisce false: chi chiama riprova (ogni ricevente ignora le copie ripetute)
// e la consegna non si ferma a un dispositivo vecchio che magari non si apre piu'.
async function sigillaPerOgniDispositivo(mittente, token, destinatario, interno) {
  if (interno && TIPI_FIRMATI.includes(interno.event_type)) {  // [palacan-sigillo1] firma della chiave principale
    const firma = await firmaSigilloQuandoPronta(mittente, interno, destinatario);  // [palacan-sigillo2] aspetta la chiave principale
    if (firma) interno = { ...interno, firma_mittente: firma };
  }
  const voci = await busteDispositiviDi(destinatario, token, mittente);
  const destinazioni = Array.isArray(voci) ? [...voci] : [];
  let completa = true;
  const perUtente = await bustaDi(destinatario, token, mittente);
  if (perUtente) {
    if (!destinazioni.some((d) => d.chiave === perUtente.chiave)) destinazioni.push(perUtente);
  } else if (rifiutate.has(destinatario) && !destinazioni.some((d) => d.chiave === chiaviRifiutate.get(destinatario))) {
    completa = false;
  }
  if (!destinazioni.length) return false;
  for (const chiavi of destinazioni) {
    const busta = await sigilla(chiavi.chiave, { ...interno, client_msg_id: codiceCasuale() }, chiavi.pq);
    sendMessage({
      type: 'to_device',
      event_type: 'm.sealed',
      eventType: 'm.sealed',
      target_username: destinatario,
      targetUsername: destinatario,
      ...(chiavi.device_id ? { dispositivo: String(chiavi.device_id) } : {}),  // [palacan-p6] per quale dispositivo
      content: { busta },
    });
  }
  return completa;  // [palacan-dic33b2c]
}

// [palacan-m6a3] Invito a un gruppo privato in busta sigillata: id della chat, segreto di stanza e nome DENTRO; il
// server vede solo il destinatario. Solo se il segreto e' confermato (chat privata). Mai un'eccezione.
export async function inviaInvitoSigillato(mittente, token, { destinatario, stanza } = {}) {
  try {
    const segreto = segretoConfermato(stanza);
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !segreto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {  // [palacan-dic33b2]
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.invito',
      content: { stanza: String(stanza), segreto, nome: nomeLocale(stanza) || '' },
    });
  } catch (_) {
    return false;
  }
}

// [palacan-m6a5d1] Invito accettato: busta sigillata "palacan.ingresso" a chi ci ha invitato, con il solo id della chat.
// Il server vede solo il destinatario. Chi l'aveva invitato ci aggiunge allo stato firmato del gruppo. Mai un'eccezione.
export async function inviaIngressoSigillato(mittente, token, { destinatario, stanza } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !stanza || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {  // [palacan-dic33b2]
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.ingresso',
      content: { stanza: String(stanza) },
    });
  } catch (_) {
    return false;
  }
}

// [palacan-m6d2] Richiesta di contatto (o risposta) in busta sigillata "palacan.contatto": chi la manda, l'azione e la sua chiave
// di recapito stanno DENTRO; il server vede solo il destinatario (e, con la consegna anonima, nemmeno chi la manda).
// false se il destinatario non ha (ancora) una busta firmata. Mai un'eccezione.
export async function inviaContattoSigillato(mittente, token, { destinatario, contenuto } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !contenuto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {  // [palacan-dic33b2]
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.contatto',
      content: contenuto,
    });
  } catch (_) {
    return false;
  }
}

// [palacan-notifiche8] Richiesta della chiave di recapito di "destinatario" (il server l'ha rifiutata o non la conosciamo).
// Nessun contenuto: la risposta arriva con la prossima chiave di stanza delle chat in comune. Mai un'eccezione.
export async function inviaRichiestaRecapito(mittente, token, { destinatario } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.recapito_richiesta',
      content: {},
    });
  } catch (_) {
    return false;
  }
}

// [palacan-m6a5d2a] Una busta da ripetere (invito, avviso d'ingresso) rilegge subito la chiave del destinatario: se
// all'ultimo giro non era ancora firmata, la risposta negativa resterebbe ricordata per un minuto.
export function dimenticaBustaDi(destinatario) {
  cacheBuste.delete(destinatario);
  cacheDispositivi.delete(destinatario);  // [palacan-dic33b2]
}

// [palacan-m6a5d3b] Busta di migrazione: la scrive il SERVER (backend/utils/busta_migrazione.py) quando toglie le iscrizioni delle
// chat private, per chi non ha aperto l'app nel periodo di transizione. Stesso sigillo v1 (X25519 + HKDF + AES-GCM),
// chiusa con la nostra chiave busta; dentro: l'elenco delle nostre chat private di prima (identificativo, tipo, e con
// chi per le dirette). Nessun mittente da verificare e nessun segreto: senza segreto una chat non si apre, quindi una
// busta falsa potrebbe al massimo aggiungere voci inutili. Restituisce l'elenco, o null se non e' una busta di migrazione.
const FORMA_STANZA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function apriBustaMigrazione(username, data) {
  try {
    const busta = data?.content?.busta;
    if (!busta || !username) return null;
    const interno = await apriSigillo(username, busta);
    if (!interno || interno.event_type !== 'palacan.migrazione' || interno.per !== username) return null;
    const stanze = Array.isArray(interno.content?.stanze) ? interno.content.stanze : [];
    return stanze
      .filter((s) => s && FORMA_STANZA.test(String(s.id || '')))
      .slice(0, 5000)
      .map((s) => ({
        id: String(s.id),
        tipo: s.tipo === 'direct' ? 'direct' : 'consumer',
        con: s.tipo === 'direct' && typeof s.con === 'string' && s.con.trim() ? s.con.trim().slice(0, 100) : null,
      }));
  } catch (_) {
    return null;
  }
}

// [palacan-m6c] session_reset ricevuto: la prossima busta per chi l'ha mandato rilegge la sua chiave (browser nuovo = busta
// nuova; con quella ricordata la chiave di stanza o la risposta N5 andavano perse). Mai un'eccezione al caricamento.
try {
  impostaDopoReset((chi) => dimenticaBustaDi(chi));
} catch (_) {
  /* nei test con wsClient finto */
}


// [palacan-f5principale] F5a: chiave principale a un PROPRIO dispositivo appena approvato, nella SUA busta (quella coperta dal codice
// confrontato, mai riletta dal server) e solo a lui (dispositivo). Mai un'eccezione: false se non e' partita.
export async function inviaPrincipaleSigillata(mittente, { deviceId, busta, contenuto } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !deviceId || !busta || !busta.chiave || !contenuto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    const sigillata = await sigilla(busta.chiave, {
      v: 1, sender: mittente, sender_key: senderKey, event_type: 'palacan.principale', client_msg_id: codiceCasuale(), content: contenuto,
    }, busta.pq || null);
    return Boolean(sendMessage({
      type: 'to_device', event_type: 'm.sealed', eventType: 'm.sealed', target_username: mittente, targetUsername: mittente,
      dispositivo: String(deviceId), content: { busta: sigillata },
    }));
  } catch (_) {
    return false;
  }
}

// [palacan-chiaveaz2] Chiave dell'azienda (utils/chiaveAzienda.js) a OGNI dispositivo di "destinatario", firmata con la chiave
// principale del mittente (tipo in TIPI_FIRMATI): dentro azienda, chiave e impronta; il server vede solo il destinatario.
// false se non e' partito niente. Mai un'eccezione.
export async function inviaChiaveAziendaSigillata(mittente, token, { destinatario, contenuto } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || !contenuto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.chiave_azienda',
      content: contenuto,
    });
  } catch (_) {
    return false;
  }
}

// [palacan-attivita1] Gettone di stato di un'attivita' (utils/gettoniAttivita.js) a OGNI dispositivo dell'assegnatario,
// firmato con la chiave principale del creatore (tipo in TIPI_FIRMATI): dentro id dell'attivita', stanza e gettone; il
// server vede solo il destinatario. false se non e' partito niente. Mai un'eccezione.
export async function inviaGettoneAttivitaSigillato(mittente, token, { destinatario, contenuto } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !contenuto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.attivita_stato',
      content: contenuto,
    });
  } catch (_) {
    return false;
  }
}

// [palacan-ospiti2] Ospite appena entrato con il link di un'azienda: busta "palacan.ingresso" a chi l'ha invitato, con il
// segreto nuovo della chat (dentro, sigillato). Chi la riceve lo verifica presentandolo al server prima di ammetterlo.
// Il server vede solo il destinatario. false se non e' partito niente. Mai un'eccezione.
export async function inviaIngressoOspite(mittente, token, { destinatario, stanza, segreto } = {}) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !destinatario || destinatario === mittente || !stanza || !segreto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    return await sigillaPerOgniDispositivo(mittente, token, destinatario, {
      v: 1,
      sender: mittente,
      sender_key: senderKey,
      event_type: 'palacan.ingresso',
      content: { stanza: String(stanza), segreto: String(segreto), ospite: true },
    });
  } catch (_) {
    return false;
  }
}

// [palacan-propri1] Richiesta di contatto gestita qui (accettata, rifiutata o mandata): busta "palacan.contatto" ai MIEI altri
// dispositivi, cosi' non la mostrano piu' come da gestire. Solo le buste dei dispositivi firmate (mai quella per utente, mai
// questo dispositivo); chi la apre controlla che venga da un mio altro dispositivo firmato. false se non e' partito niente.
export async function inviaContattoAiMieiDispositivi(mittente, token, contenuto) {
  try {
    const senderKey = chiaveMittente();
    if (!mittente || !token || !contenuto || !senderKey) return false;
    if (!(await bustaSupportata())) return false;
    const mio = deviceIdLocale();
    const voci = await busteDispositiviDi(mittente, token, mittente);
    const altri = (Array.isArray(voci) ? voci : []).filter((v) => v && v.device_id && v.chiave
      && String(v.device_id) !== String(mio || '') && v.identity_key !== senderKey);
    let partite = 0;
    for (const chiavi of altri) {
      const busta = await sigilla(chiavi.chiave, {
        v: 1, sender: mittente, sender_key: senderKey, event_type: 'palacan.contatto', client_msg_id: codiceCasuale(), content: contenuto,
      }, chiavi.pq || null);
      if (sendMessage({
        type: 'to_device', event_type: 'm.sealed', eventType: 'm.sealed', target_username: mittente, targetUsername: mittente,
        dispositivo: String(chiavi.device_id), content: { busta },
      })) partite += 1;
    }
    return partite > 0;
  } catch (_) {
    return false;
  }
}

// [palacan-busta1] Busta ricevuta non aperta: al massimo una riga ogni 10 minuti per motivo (mai il contenuto) e, se non si
// apre con la chiave locale, al massimo una ripubblicazione della propria busta ogni 10 minuti. Mai un'eccezione.
const AVVISO_BUSTA_MS = 10 * 60 * 1000;
const ultimiAvvisiBusta = new Map();
let ultimaRipubblicazioneBusta = 0;
let ripubblicaPropria = () => ripubblicaBusta();
function segnalaNonAperta(motivo, errore = null, ora = Date.now()) {
  try {
    if (ora - (ultimiAvvisiBusta.get(motivo) || 0) >= AVVISO_BUSTA_MS) {
      ultimiAvvisiBusta.set(motivo, ora);
      const tipo = errore && errore.name ? `: ${errore.name}` : '';
      console.warn(`⚠️ [busta1] busta ricevuta non aperta (${motivo}${tipo})`);
    }
    if (motivo === 'non_apribile' && ora - ultimaRipubblicazioneBusta >= AVVISO_BUSTA_MS) {
      ultimaRipubblicazioneBusta = ora;
      Promise.resolve().then(() => ripubblicaPropria()).catch(() => false);
    }
  } catch (_) {
    /* mai un'eccezione da un avviso */
  }
}

// Solo per i test.
export function _azzeraAvvisiBusta() {
  ultimiAvvisiBusta.clear();
  ultimaRipubblicazioneBusta = 0;
}
export function _impostaRipubblicazioneBusta(fn) {
  ripubblicaPropria = typeof fn === 'function' ? fn : () => ripubblicaBusta();
}
