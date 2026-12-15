// src/utils/recapito.js
//
// Palacans - METADATI A4.4c: caselle di recapito nell'app (come Signal).
//
// Ogni utente ha una CHIAVE DI RECAPITO (32 byte casuali, in esadecimale) conservata cifrata sul dispositivo e nel
// backup delle chiavi. Il server ne conosce solo l'impronta (SHA-256, PUT /recapito/impronta). La chiave viaggia
// dentro le chiavi di stanza (cifrate con Olm): chi e' in chat con noi la impara. Dopo un invio sul canale anonimo
// l'app avvisa gli altri membri con POST /recapito/avviso SENZA accesso utente: il server sa solo che "B ha
// novita'", non chi scrive ne' in quale chat.
// Una chiave dichiarata da qualcuno si accetta solo se chi la dichiara e' il creatore della chiave di stanza
// verificato da Olm (registro dei creatori, fase 3.1): nessuno puo' spacciarsi per un altro.
// A4.4c-3: quando si blocca qualcuno la chiave CAMBIA (la vecchia smette di funzionare sul server) e non viene mai
// messa nelle chiavi di stanza destinate a una chat in cui c'e' un bloccato; nelle altre chat private la chiave di
// stanza si rinnova al prossimo messaggio, una volta, e porta con se' la chiave di recapito nuova.
// [palacan-notifiche8] La notifica non si perde piu':
//   - UNA chiave per account su tutti i dispositivi (utils/unioneRecapito.js): quando la chiave del dispositivo cambia
//     (adottata dal backup) se ne ripubblica subito l'impronta;
//   - chiave di un contatto rifiutata dal server: si dimentica E si ricorda come "scartata" (il backup non la riporta);
//   - contatto senza chiave valida: SVEGLIA DI RISERVA con l'accesso di chi scrive (POST /recapito/sveglia: il server
//     vede per un istante "A sveglia B", come gia' vede chi manda una busta dal canale di presenza, e non lo salva) e
//     RICHIESTA della chiave in busta sigillata: il contatto risponde rimandando la chiave di stanza della chat in comune,
//     con dentro la sua chiave di recapito (verificata da Olm). Dal messaggio dopo l'avviso torna anonimo.

import * as apiService from '../apiService';
import { salvaDato, leggiDato } from './cronologiaLocale';
import { leggiCreatore } from './creatoriChiavi';
import { diagnostica } from './diagnostica';  // [palacan-notifiche2] solo numeri, nel pannello ?debug=1

const PAUSA_AVVISI_MS = 3000;
const FORMA = /^[0-9a-f]{64}$/;
let utente = null;
let mia = null;
let pubblicata = false;
const note = new Map(); // utente -> sua chiave di recapito
const membri = new Map(); // stanza -> altri membri
const ultimiAvvisi = new Map(); // destinatario -> istante dell'ultimo avviso
const bloccati = new Map(); // id -> nome (da questo dispositivo, copia cifrata A4.3b)
let generazione = 0; // quante volte la chiave e' cambiata
let stanzeAggiornate = {}; // stanza -> generazione gia' distribuita
// [palacan-notifiche8]
export const PAUSA_RICHIESTE_MS = 10 * 60 * 1000; // al massimo una richiesta della chiave ogni 10 minuti per contatto
export const PAUSA_RISPOSTE_MS = 5 * 60 * 1000; // al massimo una risposta ogni 5 minuti per chi la chiede
const scartate = new Map(); // contatto -> Set di chiavi rifiutate dal server
const ultimeSveglie = new Map(); // contatto -> istante dell'ultima sveglia di riserva
const ultimeRichieste = new Map(); // contatto -> istante dell'ultima richiesta della sua chiave
const ultimeRisposte = new Map(); // contatto -> istante dell'ultima volta che gli abbiamo rimandato la nostra
let accesso = () => null; // gettone di accesso attuale (lo imposta App): serve alla sveglia e alla richiesta

function esadecimale(bytes) {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function nomeNormale(nome) {
  return String(nome || '').trim().toLowerCase();
}

export async function improntaRecapito(chiave) {
  return esadecimale(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chiave)));
}

export async function impostaUtenteRecapito(username) {
  if (!username) return null;
  if (utente !== username) {
    note.clear();
    membri.clear();
    ultimiAvvisi.clear();
    mia = null;
    pubblicata = false;
    bloccati.clear();
    generazione = 0;
    stanzeAggiornate = {};
    scartate.clear();  // [palacan-notifiche8]
    ultimeSveglie.clear();
    ultimeRichieste.clear();
    ultimeRisposte.clear();
  }
  utente = username;
  try {
    const salvata = await leggiDato(username, 'recapito_mia');
    const prima = mia;  // [palacan-notifiche8]
    mia = salvata && FORMA.test(String(salvata.chiave || '')) ? salvata.chiave : null;
    // [palacan-notifiche8] chiave adottata dal backup (un altro dispositivo dell'account): la sua impronta va ripubblicata,
    // o il server terrebbe quella vecchia e gli avvisi dei contatti verrebbero rifiutati
    if (prima && mia && mia !== prima) pubblicata = false;
    generazione = Number.isInteger(salvata?.generazione) ? salvata.generazione : 0;
    stanzeAggiornate = salvata && typeof salvata.stanze === 'object' && salvata.stanze ? { ...salvata.stanze } : {};
    if (!mia) {
      mia = esadecimale(crypto.getRandomValues(new Uint8Array(32)));
      await salvaDato(username, 'recapito_mia', { chiave: mia, generazione, stanze: stanzeAggiornate });
    }
    const copiaBloccati = await leggiDato(username, 'specchio_bloccati');
    for (const b of Array.isArray(copiaBloccati?.dati) ? copiaBloccati.dati : []) {
      if (b && b.id != null) bloccati.set(String(b.id), nomeNormale(b.username));
    }
    const rifiutate = await leggiDato(username, 'recapito_scartate');  // [palacan-notifiche8]
    if (rifiutate && typeof rifiutate === 'object') {
      for (const [nome, chiavi] of Object.entries(rifiutate)) {
        const insieme = scartate.get(nome) || new Set();
        for (const k of Array.isArray(chiavi) ? chiavi : []) if (FORMA.test(String(k))) insieme.add(String(k));
        if (insieme.size) scartate.set(nome, insieme);
      }
    }
    const contatti = await leggiDato(username, 'recapito_contatti');
    if (contatti && typeof contatti === 'object') {
      for (const [nome, chiave] of Object.entries(contatti)) {
        if (FORMA.test(String(chiave || '')) && !note.has(nome) && !eScartata(nome, chiave)) note.set(nome, chiave);  // [palacan-notifiche8]
      }
    }
    for (const [nome, chiave] of Array.from(note.entries())) if (eScartata(nome, chiave)) note.delete(nome);  // [palacan-notifiche8]
  } catch (_) {
    /* senza casella l'app funziona come prima */
  }
  return mia;
}

// Una volta per sessione, quando c'e' un accesso utente a disposizione.
export async function pubblicaImprontaSeServe(token) {
  if (!mia || pubblicata || !token || typeof apiService.setRecapitoImpronta !== 'function') return false;
  try {
    await apiService.setRecapitoImpronta(await improntaRecapito(mia), token);
    pubblicata = true;
    return true;
  } catch (_) {
    return false;
  }
}

function contieneBloccati(destinatari) {
  const nomiBloccati = new Set(Array.from(bloccati.values()).filter(Boolean));
  return (Array.isArray(destinatari) ? destinatari : []).some((d) => nomiBloccati.has(nomeNormale(d?.username || d)));
}

function salvaPropria() {
  if (utente && mia) salvaDato(utente, 'recapito_mia', { chiave: mia, generazione, stanze: stanzeAggiornate }).catch(() => {});
}

// Da mettere dentro la chiave di stanza che mandiamo: mai se tra i destinatari c'e' qualcuno che abbiamo bloccato.
export function recapitoDaCondividere(destinatari = []) {
  if (!utente || !mia || contieneBloccati(destinatari)) return null;
  return { utente: nomeNormale(utente), chiave: mia };
}

// Dopo un cambio di chiave: la chiave di stanza di questa chat va rinnovata una volta (porta la chiave nuova).
// Non nelle chat con un bloccato: li' la chiave di recapito non viaggia comunque.
export function recapitoDaRinnovare(roomId, destinatari = []) {
  const id = String(roomId || '').trim();
  if (!utente || !id || generazione === 0 || contieneBloccati(destinatari)) return false;
  if ((stanzeAggiornate[id] || 0) >= generazione) return false;
  stanzeAggiornate[id] = generazione;
  salvaPropria();
  return true;
}

// Blocco: chiave nuova (la vecchia smette di funzionare sul server) e bloccato ricordato. Mai un'eccezione.
export async function ruotaRecapito(token, bloccato = null) {
  if (!utente) return false;
  if (bloccato && bloccato.id != null) bloccati.set(String(bloccato.id), nomeNormale(bloccato.username));
  mia = esadecimale(crypto.getRandomValues(new Uint8Array(32)));
  generazione += 1;
  pubblicata = false;
  salvaPropria();
  return pubblicaImprontaSeServe(token);
}

// Sblocco: non e' piu' escluso; ricevera' la chiave con la prossima chiave di stanza di una chat in comune.
export function segnaSbloccato(id) {
  if (id != null) bloccati.delete(String(id));
}

// Chiave di recapito arrivata dentro una chiave di stanza: si accetta solo dal creatore verificato di quella chiave.
export function imparaRecapito(sessionId, dichiarato, tentativi = 1) {
  if (!utente || !dichiarato || typeof dichiarato !== 'object') return false;
  const nome = nomeNormale(dichiarato.utente);
  const chiave = String(dichiarato.chiave || '').trim().toLowerCase();
  if (!nome || !FORMA.test(chiave) || nome === nomeNormale(utente)) return false;
  const creatore = sessionId ? leggiCreatore(utente, sessionId) : null;
  if (!creatore) {
    if (tentativi > 0) setTimeout(() => imparaRecapito(sessionId, dichiarato, tentativi - 1), 50);
    return false;
  }
  if (nomeNormale(creatore.utente) !== nome) return false;
  // [palacan-notifiche8] arrivata dentro una chiave di stanza verificata da Olm: e' la chiave ATTUALE del contatto, anche se
  // una volta era stata rifiutata (un altro suo dispositivo l'ha riportata): torna valida
  if (togliScartata(nome, chiave)) salvaScartate();
  if (note.get(nome) === chiave) return true;
  note.set(nome, chiave);
  salvaDato(utente, 'recapito_contatti', Object.fromEntries(note)).catch(() => {});
  return true;
}

// Membri di una chat, dall'ultima condivisione delle chiavi (noi esclusi).
export function ricordaMembri(roomId, utenti, io) {
  const id = String(roomId || '').trim();
  if (!id || !Array.isArray(utenti)) return;
  const noi = nomeNormale(io);
  membri.set(id, Array.from(new Set(utenti.map((u) => nomeNormale(u?.username || u)).filter((n) => n && n !== noi))));
}

// Dopo un invio sul canale anonimo: avviso vuoto agli altri membri di cui conosciamo la casella.
export function avvisaStanza(roomId) {
  if (!utente || typeof apiService.sendAvvisoRecapito !== 'function') return 0;
  const adesso = Date.now();
  let mandati = 0;
  let sveglie = 0;  // [palacan-notifiche8]
  const altri = membri.get(String(roomId || '').trim()) || [];
  // [palacan-notifiche8] la sveglia di riserva solo nelle chat a due: in un gruppo direbbe al server chi ne fa parte
  const diretta = altri.length === 1;
  for (const nome of altri) {
    const chiave = note.get(nome);
    if (!chiave) {  // [palacan-notifiche8] senza chiave valida: sveglia di riserva (chat a due) e richiesta della chiave
      if (soccorso(nome, { sveglia: diretta, adesso })) sveglie += 1;
      continue;
    }
    if (adesso - (ultimiAvvisi.get(nome) || 0) < PAUSA_AVVISI_MS) continue;
    ultimiAvvisi.set(nome, adesso);
    Promise.resolve()
      .then(() => apiService.sendAvvisoRecapito(nome, chiave))
      .then((esito) => {
        if (esito === 'chiave_non_valida' && dimenticaChiaveRecapitoDi(nome, chiave)) soccorso(nome, { sveglia: diretta });  // [palacan-notifiche7] [palacan-notifiche8]
      })
      .catch(() => {});
    mandati += 1;
  }
  // [palacan-notifiche2] la notifica all'altro parte SOLO da qui: se manca la sua chiave di recapito, niente notifica
  const quanti = (membri.get(String(roomId || '').trim()) || []).length;
  const conChiave = (membri.get(String(roomId || '').trim()) || []).filter((n) => note.get(n)).length;
  diagnostica(`[DIAG] avviso di recapito: mandati ${mandati}, membri ${quanti}, con chiave di recapito ${conChiave}, sveglie di riserva ${sveglie}`);
  return mandati;
}

// ── [palacan-notifiche8] chiavi scartate, sveglia di riserva, richiesta e risposta ─────────────────────────────────

/** App imposta da dove prendere il gettone di accesso attuale (la sveglia e la richiesta lo usano). */
export function impostaAccessoRecapito(fn) {
  accesso = typeof fn === 'function' ? fn : () => null;
}

function eScartata(nome, chiave) {
  const insieme = scartate.get(nomeNormale(nome));
  return Boolean(insieme && insieme.has(String(chiave || '').trim().toLowerCase()));
}

function togliScartata(nome, chiave) {
  const insieme = scartate.get(nomeNormale(nome));
  if (!insieme || !insieme.delete(String(chiave || '').trim().toLowerCase())) return false;
  if (!insieme.size) scartate.delete(nomeNormale(nome));
  return true;
}

function salvaScartate() {
  if (!utente) return;
  const dati = {};
  for (const [nome, insieme] of scartate.entries()) dati[nome] = Array.from(insieme).slice(-5);
  salvaDato(utente, 'recapito_scartate', dati).catch(() => {});
}

/** Contatto senza una chiave valida: sveglia di riserva (con l'accesso di chi scrive, al massimo una ogni 3 secondi; solo
 *  se "sveglia", cioe' in una chat a due) e richiesta della sua chiave (al massimo una ogni 10 minuti). true se e' partita
 *  la sveglia. Mai un'eccezione. */
export function soccorso(nome, { sveglia = true, adesso = Date.now() } = {}) {
  const chi = nomeNormale(nome);
  const token = (() => { try { return accesso(); } catch (_) { return null; } })();
  if (!utente || !chi || chi === nomeNormale(utente) || !token) return false;
  if (Array.from(bloccati.values()).some((b) => nomeNormale(b) === chi)) return false;
  let partita = false;
  if (sveglia && typeof apiService.sendSvegliaRiserva === 'function' && (!ultimeSveglie.has(chi) || adesso - ultimeSveglie.get(chi) >= PAUSA_AVVISI_MS)) {
    ultimeSveglie.set(chi, adesso);
    Promise.resolve().then(() => apiService.sendSvegliaRiserva(chi, token)).catch(() => {});
    partita = true;
  }
  if (!ultimeRichieste.has(chi) || adesso - ultimeRichieste.get(chi) >= PAUSA_RICHIESTE_MS) {
    ultimeRichieste.set(chi, adesso);
    const io = utente;
    import('./busteSigillate')
      .then((m) => (typeof m.inviaRichiestaRecapito === 'function' ? m.inviaRichiestaRecapito(io, token, { destinatario: chi }) : false))
      .catch(() => false);
  }
  return partita;
}

/** Chat in comune con "nome" (dall'ultima condivisione delle chiavi): quelle in cui rimandargli la chiave di stanza. */
export function stanzeCon(nome) {
  const chi = nomeNormale(nome);
  const uscita = [];
  for (const [id, altri] of membri.entries()) if (altri.includes(chi)) uscita.push(id);
  return uscita;
}

/** Richiesta della nostra chiave arrivata da "nome": si risponde (rimandando la chiave di stanza delle chat in comune)
 *  solo se non e' un bloccato e al massimo una volta ogni 5 minuti. */
export function rispostaRecapitoConsentita(nome, adesso = Date.now()) {
  const chi = nomeNormale(nome);
  if (!utente || !mia || !chi || chi === nomeNormale(utente)) return false;
  if (Array.from(bloccati.values()).some((b) => nomeNormale(b) === chi)) return false;
  if (ultimeRisposte.has(chi) && adesso - ultimeRisposte.get(chi) < PAUSA_RISPOSTE_MS) return false;
  ultimeRisposte.set(chi, adesso);
  return true;
}

// [palacan-m6d2b] La nostra chiave di recapito vale sul server solo dopo che ne abbiamo pubblicato l'impronta: prima, le buste
// anonime mandate con quella chiave si perderebbero (il server risponde sempre "ok" e non dice se la chiave e' giusta).
export function recapitoPubblicato() {
  return Boolean(utente && mia && pubblicata);
}

// [palacan-m6d2] Chiave di recapito dentro una busta di contatto: il mittente e' gia' verificato (chiave d'identita' pubblicata),
// quindi la chiave e' sua. Serve a rispondergli senza dire al server chi risponde. Mai da (o verso) un bloccato.
export function imparaRecapitoDaContatto(nome, chiave) {
  const chi = nomeNormale(nome);
  const k = String(chiave || '').trim().toLowerCase();
  if (!utente || !chi || !FORMA.test(k) || chi === nomeNormale(utente)) return false;
  if (Array.from(bloccati.values()).some((b) => nomeNormale(b) === chi)) return false;
  if (eScartata(chi, k)) return false;  // [palacan-notifiche8] gia' rifiutata dal server: non si riprende da una busta
  if (note.get(chi) === k) return true;
  note.set(chi, k);
  salvaDato(utente, 'recapito_contatti', Object.fromEntries(note)).catch(() => {});
  return true;
}

export function dimenticaRecapito() {
  utente = null;
  mia = null;
  pubblicata = false;
  note.clear();
  membri.clear();
  ultimiAvvisi.clear();
  bloccati.clear();
  generazione = 0;
  stanzeAggiornate = {};
  scartate.clear();  // [palacan-notifiche8]
  ultimeSveglie.clear();
  ultimeRichieste.clear();
  ultimeRisposte.clear();
  accesso = () => null;
}

// [palacan-m6c] chiave di recapito conosciuta di un altro utente (imparata dalle sue chiavi di stanza), o null: serve a
// mandargli una busta sigillata senza dire al server chi la manda (utils/consegnaAnonima.js). Mai verso un bloccato.
// [palacan-notifiche7] Il server dice che la chiave di recapito di questo contatto non vale (l'ha cambiata, o non e' mai
// stata pubblicata): si dimentica, cosi' avvisi e buste smettono di sparire in silenzio. Le buste partono dal canale di
// presenza; la chiave nuova arriva con la prossima chiave di stanza del contatto.
// [palacan-notifiche8] "chiave": quella rifiutata. Si ricorda come scartata (il backup e le buste non la riportano) e si
// dimentica solo se e' ancora quella in uso (nel frattempo potrebbe essere arrivata quella nuova).
export function dimenticaChiaveRecapitoDi(nome, chiave = null) {
  const chi = nomeNormale(nome);
  const rifiutata = String(chiave || note.get(chi) || '').trim().toLowerCase();
  if (chi && FORMA.test(rifiutata)) {
    const insieme = scartate.get(chi) || new Set();
    insieme.add(rifiutata);
    scartate.set(chi, insieme);
    salvaScartate();
  }
  if (!chi || !note.has(chi) || (chiave && note.get(chi) !== rifiutata)) return false;
  note.delete(chi);
  if (utente) salvaDato(utente, 'recapito_contatti', Object.fromEntries(note)).catch(() => {});
  diagnostica('[DIAG] chiave di recapito di un contatto non valida: dimenticata');
  return true;
}

export function chiaveRecapitoDi(nome) {
  const chi = nomeNormale(nome);
  if (!utente || !chi || chi === nomeNormale(utente)) return null;
  if (Array.from(bloccati.values()).some((b) => nomeNormale(b) === chi)) return null;
  return note.get(chi) || null;
}
