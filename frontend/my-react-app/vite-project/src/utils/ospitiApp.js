// src/utils/ospitiApp.js  [palacan-ospiti2]
//
// Ospiti delle aziende, lato app (il server: routes/ospiti.py). Fuori dal layer crypto: usa i meccanismi delle chat
// private (segreto di stanza, gettone, stato firmato del gruppo, buste sigillate).
//   DIPENDENTE  creaInvito: genera il segreto, al server va solo l'impronta; il link porta il segreto dopo il #.
//   OSPITE      usaInvito: con il gettone del link entra SENZA accesso utente (il server non sa chi e'), cambia subito il
//               segreto, ricorda la chat come gruppo privato e manda a chi l'ha invitato una busta sigillata
//               "palacan.ingresso" con il segreto nuovo.
//   DIPENDENTE  ammettiOspite (dalla busta): VERIFICA il segreto presentandolo al server (solo chi ha usato davvero il
//               link lo conosce), poi crea lo stato firmato del gruppo con l'ospite dentro: l'ospite vede chi c'e'.
//   COLLEGHI    aggiungiCollega: iscrizione sul server (azienda) + invito sigillato con il segreto; entra quando accetta.
// Chiavi: l'ospite legge quelle dei dipendenti della SUA chat presentando il gettone (intestazioniOspite), mai il suo
// accesso: cosi' il server non lega il suo account alla chat. Il dipendente legge quelle dell'ospite (account personale)
// senza accesso, come sempre.

import { codiceDi, impara, nomeDi } from './nomiPersone';  // [palacan-nomiaz3]
import * as apiService from '../apiService';
import { nuovoSegretoStanza, verificatoreDa, gettoneDa, imparaSegretoStanza, confermaSegreto, segretoConfermato } from './segretiStanze';
import { applicaElenco, segnaCon } from './elencoStanze';
import { utenteCorrenteNomi } from './nomiStanze';
import { salvaDato, leggiDato } from './cronologiaLocale';
import { inviaIngressoOspite, inviaInvitoSigillato } from './busteSigillate';
import { statoConosciuto, statoInizialeGruppo, aggiungiAStatoGruppo } from './statoGruppo';  // [palacan-rospiti1] niente nome nello stato comune
import { registraInvitoMandato } from './invitiPrivati';
import { linkOspite, leggiOspitePendente, dimenticaOspitePendente } from './linkOspite';
import { segnaChatOspite } from './chatOspiteNote';  // [palacan-ospiti4]

const VOCE = 'ospite_stanze';  // stanza -> chi ci ha invitato (solo sul dispositivo dell'OSPITE, cifrato)
const VOCE_AZIENDE = 'ospite_aziende';  // [palacan-rospiti1] stanza -> azienda che ci ha invitato (solo OSPITE, cifrato)
const FORMA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let utente = null;
let stanze = new Map();
let caricamento = null;
let aziende = new Map();  // [palacan-rospiti1]

async function pronte() {
  const io = utenteCorrenteNomi();
  if (!io) return false;
  if (io !== utente) {
    utente = io;
    stanze = new Map();
    aziende = new Map();  // [palacan-rospiti1]
    caricamento = (async () => {
      const salvate = await leggiDato(io, VOCE);
      if (salvate && typeof salvate === 'object' && !Array.isArray(salvate)) {
        for (const [id, chi] of Object.entries(salvate)) if (FORMA_ID.test(id) && typeof chi === 'string') stanze.set(id, chi);
      }
      const nomiAziende = await leggiDato(io, VOCE_AZIENDE).catch(() => null);  // [palacan-rospiti1]
      if (nomiAziende && typeof nomiAziende === 'object' && !Array.isArray(nomiAziende)) {
        for (const [id, nome] of Object.entries(nomiAziende)) if (FORMA_ID.test(id) && typeof nome === 'string' && nome.trim()) aziende.set(id, nome.trim().slice(0, 100));
      }
      if (stanze.size) avvisaElenco();  // [palacan-ospiti8] caricate le chat da ospite: l'elenco si ridisegna con il loro nome
    })().catch(() => {});
  }
  await caricamento;
  return utente === io;
}

async function ricorda(stanza, invitante, azienda = null) {  // [palacan-rospiti1] anche l'azienda (dalla pagina d'invito)
  if (!(await pronte())) return;
  stanze.set(String(stanza), String(invitante));
  await salvaDato(utente, VOCE, Object.fromEntries(stanze));
  const nome = typeof azienda === 'string' ? azienda.trim().slice(0, 100) : '';
  if (nome) {
    aziende.set(String(stanza), nome);
    await salvaDato(utente, VOCE_AZIENDE, Object.fromEntries(aziende));
  }
}

export function dimenticaOspiti() {
  utente = null;
  stanze = new Map();
  aziende = new Map();  // [palacan-rospiti1]
  caricamento = null;
}

function avvisaElenco() {
  try {
    window.dispatchEvent(new CustomEvent('palacan:stanze-cambiate'));
  } catch (_) {
    /* ambiente senza window (prove) */
  }
}

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

// [chiavi] intestazione con il gettone della chat ospite, SOLO se chi si legge e' uno dei dipendenti di una chat in cui
// questo account e' ospite. Mai verso altri: il gettone direbbe al server in quale chat si trova chi legge.
export async function intestazioniOspite(endpoint) {
  try {
    if (!(await pronte()) || !stanze.size) return {};
    const parti = String(endpoint || '').split('?')[0].split('/').map((p) => {
      try {
        return decodeURIComponent(p);
      } catch (_) {
        return p;
      }
    });
    for (const [stanza, invitante] of stanze) {
      const stato = statoConosciuto(stanza);
      const persone = new Set([invitante, ...(stato && Array.isArray(stato.membri) ? stato.membri : [])]);
      persone.delete(utente);
      if (!parti.some((p) => persone.has(p))) continue;
      const segreto = segretoConfermato(stanza);
      if (segreto) return { 'X-Palacan-Room-Token': await gettoneDa(segreto) };
    }
  } catch (_) {
    /* senza intestazione: la lettura va avanti come sempre */
  }
  return {};
}

// DIPENDENTE: nuovo invito. Restituisce la risposta del server con il link completo (il segreto solo nel link).
export async function creaInvito({ durataMinuti, token, io = utenteCorrenteNomi(), origine = window.location.origin }) {
  const segreto = nuovoSegretoStanza();
  const verificatore = await verificatoreDa(segreto);
  const r = await apiService.creaInvitoOspiteApi({ verificatore, durataMinuti }, token);
  return { ...r, link: linkOspite(origine, r.token, segreto, io, nomeDi(io) || '') };  // [palacan-nomiaz3]
}

// OSPITE: usa il link (quello in sospeso). Restituisce l'id della chat. Errore se il link non vale piu'.
export async function usaInvito({ token, io = utenteCorrenteNomi(), voce = leggiOspitePendente() } = {}) {
  if (!voce || !token || !io) throw new Error('Invito non disponibile');
  if (voce.invitante === io) throw new Error('Non puoi usare il tuo stesso invito');
  const segretoNuovo = nuovoSegretoStanza();
  const verificatoreNuovo = await verificatoreDa(segretoNuovo);
  const esito = await apiService.usaLinkOspite(voce.token, await gettoneDa(voce.segreto), verificatoreNuovo);
  dimenticaOspitePendente();
  const stanza = String(esito?.room_id || '');
  if (!FORMA_ID.test(stanza)) throw new Error('Invito non disponibile');
  await imparaSegretoStanza(stanza, segretoNuovo);
  confermaSegreto(stanza, segretoNuovo, verificatoreNuovo);
  await applicaElenco([{ id: stanza, room_kind: 'consumer', workspace_id: null, is_corporate: false }], { rientro: true });
  segnaCon(stanza, voce.invitante);  // con chi e', finche' lo stato firmato non si sa leggere
  await ricorda(stanza, voce.invitante, voce.azienda);  // prima della busta: servono le chiavi di chi ci ha invitato  [palacan-rospiti1]
  if (voce.nome) await impara(voce.invitante, voce.nome).catch(() => null);  // [palacan-nomiaz3] solo su questo dispositivo
  avvisaElenco();
  // avviso d'ingresso con il segreto nuovo: ripetuto qualche volta se non parte (WebSocket non ancora pronto)
  (async () => {
    for (let volta = 0; volta < 10; volta += 1) {
      const partito = await Promise.resolve(inviaIngressoOspite(io, token, { destinatario: voce.invitante, stanza, segreto: segretoNuovo }))
        .catch(() => false);
      if (partito) return;
      await pausa(3000);
    }
  })();
  console.log('🤝 [ospiti] entrato nella conversazione con il gettone');
  return stanza;
}

// DIPENDENTE: busta "palacan.ingresso" di un ospite. true se ammesso. Mai un'eccezione.
export async function ammettiOspite(da, contenuto, { token = null } = {}) {
  try {
    const stanza = String(contenuto?.stanza ?? '').trim();
    const segreto = typeof contenuto?.segreto === 'string' ? contenuto.segreto : '';
    const ospite = String(da ?? '').trim();
    const io = utenteCorrenteNomi();
    if (!token || !io || !ospite || ospite === io || !FORMA_ID.test(stanza) || segreto.length < 32) return false;
    const mie = await apiService.getInvitiOspiti(token);  // una chat ospite che ho creato io (o della mia azienda, se amministratore)
    if (!(Array.isArray(mie) ? mie : []).some((v) => String(v?.room_id) === stanza)) return false;
    await apiService.getSchedaStanza(stanza, await gettoneDa(segreto));  // il server accetta il segreto: e' davvero chi ha usato il link
    await imparaSegretoStanza(stanza, segreto);
    confermaSegreto(stanza, segreto, await verificatoreDa(segreto));
    await applicaElenco([{ id: stanza, room_kind: 'consumer', workspace_id: null, is_corporate: false }], { rientro: true });
    segnaCon(stanza, ospite);
    segnaChatOspite(stanza);  // [palacan-ospiti4] da qui la sincronizzazione dello stato non toglie l'ospite
    await statoInizialeGruppo({ roomId: stanza, token }).catch(() => false);
    // [palacan-rospiti1] il nome della chat NON va nello stato comune: lo vedrebbero tutti uguale (e prima non partiva nemmeno,
    // mancava la firma). Ogni lato lo calcola sul proprio dispositivo: utils/nomeChatOspite.js
    const entrato = await aggiungiAStatoGruppo({ roomId: stanza, nuovo: ospite, token }).catch(() => false);
    avvisaElenco();
    console.log(`🤝 [ospiti] ospite ammesso: ${entrato ? 'nello stato del gruppo' : 'stato non ancora scritto'}`);
    return true;
  } catch (_) {
    return false;
  }
}

// DIPENDENTE: un collega entra nella conversazione (iscrizione + invito sigillato con il segreto; entra quando accetta).
export async function aggiungiCollega({ roomId, username, token, io = utenteCorrenteNomi() }) {
  const stanza = String(roomId || '');
  const collega = codiceDi(username).toLowerCase();  // [palacan-nomiaz3] si scrive il nome, al server va il codice
  if (!segretoConfermato(stanza)) throw new Error("L'ospite non e' ancora entrato");
  await apiService.aggiungiCollegaOspiteApi(stanza, collega, token);
  await registraInvitoMandato(stanza, collega);
  const partito = await inviaInvitoSigillato(io, token, { destinatario: collega, stanza });
  return Boolean(partito);
}

// OSPITE appena entrato o registrato: se c'e' un invito in sospeso lo usa. id della chat, oppure null.
export async function riscattaOspitePendente({ token, io }) {
  if (!leggiOspitePendente()) return null;
  try {
    return await usaInvito({ token, io });
  } catch (errore) {
    if (errore && [404, 410, 422].includes(errore.status)) dimenticaOspitePendente();  // link che non vale piu': non si riprova
    console.warn('Invito ospite non usato:', errore?.message || errore);
    return null;
  }
}

export { leggiOspitePendente };

// [palacan-ospiti4] OSPITE: lo stato firmato si legge ma noi non ci siamo (la busta d'ingresso si e' persa, il dipendente
// non era collegato, o lo stato ci aveva tolti): si rimanda la busta "palacan.ingresso" con il segreto ATTUALE, al
// massimo una volta ogni tre secondi e 30 volte per pagina. Chi ci ha invitato la verifica di nuovo e ci aggiunge.
// Solo per le chat in cui questo account e' ospite. Mai un'eccezione.
const ingressiRipetutiOspite = new Map(); // stanza -> { ultimo, volte }
const PAUSA_INGRESSO_OSPITE_MS = 3000;
const MAX_INGRESSI_OSPITE = 30;

export async function ripetiIngressoOspite(roomId, token, { invia = inviaIngressoOspite, ora = Date.now() } = {}) {
  try {
    const stanza = String(roomId ?? '').trim();
    if (!token || !FORMA_ID.test(stanza) || !(await pronte()) || !stanze.has(stanza)) return false;
    const segreto = segretoConfermato(stanza);
    if (!segreto) return false;
    const voce = ingressiRipetutiOspite.get(stanza) || { ultimo: 0, volte: 0 };
    if (ora - voce.ultimo < PAUSA_INGRESSO_OSPITE_MS || voce.volte >= MAX_INGRESSI_OSPITE) return false;
    voce.ultimo = ora;
    voce.volte += 1;
    ingressiRipetutiOspite.set(stanza, voce);
    return Boolean(await Promise.resolve(invia(utente, token, { destinatario: stanze.get(stanza), stanza, segreto })).catch(() => false));
  } catch (_) {
    return false;
  }
}

// [palacan-rospiti1] OSPITE: chi ci ha invitato e l'azienda, per il nome della chat (utils/nomeChatOspite.js). Sincrono: null finche'
// l'elenco non e' caricato; al primo caricamento si chiede di ridisegnare l'elenco delle chat.
export function invitoOspiteDi(roomId) {
  const io = utenteCorrenteNomi();
  if (!io) return null;
  if (io !== utente) {
    pronte().then((ok) => { if (ok && stanze.size) avvisaElenco(); }).catch(() => {});
    return null;
  }
  const id = String(roomId ?? '').trim();
  const invitante = stanze.get(id);
  return invitante ? { invitante, azienda: aziende.get(id) || null } : null;
}
