// src/utils/nomiPersone.js  [palacan-nomiaz2]
//
// I nomi veri delle persone di un'azienda. Il server conosce solo i codici (utils/accessoAzienda.js) e conserva ogni nome
// cifrato con la chiave dell'azienda (utils/chiaveAzienda.js), che non ha.
// - Il codice della persona e' nei dati autenticati ("persona:<codice>"): il server non puo' scambiare i nomi di due
//   persone, ne' inventare una persona (senza la chiave dell'azienda non sa cifrare un nome). Per questo la chiave
//   dell'azienda si consegna SOLO a chi ha un nome che si apre (personaVerificata).
// - I nomi aperti restano sul dispositivo, nell'archivio cifrato: si vedono subito alla riapertura.
import i18n from 'i18next';
import { eCodicePersona, nomePerAccesso, nuovoCodicePersona, personaLocale } from './accessoAzienda';
import { chiaveAziendaLocale, cifraConChiave, decifraConChiave } from './chiaveAzienda';
import * as apiService from '../apiService';
import * as cronologia from './cronologiaLocale';
import { getSecureItem } from '../secureStorage';

const VOCE_NOMI = 'nomi_persone';
const tipo = (codice) => `persona:${codice}`;
const nomi = new Map(); // codice -> nome (solo nomi aperti con la chiave dell'azienda, o il proprio)
let di = null; // di chi sono i nomi in memoria

const TESTI = {
  it: { doppio: 'In azienda c\'è già una persona con questo nome.', chiave: 'La chiave dell\'azienda non è ancora pronta su questo dispositivo: riprova tra qualche secondo.', nome: 'Il nome di questa persona non si legge su questo dispositivo.' },
  en: { doppio: 'Someone in the company already has this name.', chiave: 'The company key isn\'t ready on this device yet: try again in a few seconds.', nome: 'This person\'s name can\'t be read on this device.' },
  fr: { doppio: 'Une personne de l\'entreprise porte déjà ce nom.', chiave: 'La clé de l\'entreprise n\'est pas encore prête sur cet appareil : réessayez dans quelques secondes.', nome: 'Le nom de cette personne est illisible sur cet appareil.' },
  es: { doppio: 'Ya hay una persona con este nombre en la empresa.', chiave: 'La clave de la empresa aún no está lista en este dispositivo: inténtalo de nuevo en unos segundos.', nome: 'El nombre de esta persona no se puede leer en este dispositivo.' },
  de: { doppio: 'Im Unternehmen gibt es bereits eine Person mit diesem Namen.', chiave: 'Der Unternehmensschlüssel ist auf diesem Gerät noch nicht bereit: Versuche es in ein paar Sekunden erneut.', nome: 'Der Name dieser Person ist auf diesem Gerät nicht lesbar.' },
};

function errore(quale) {
  const lingua = String(i18n?.language || '').slice(0, 2).toLowerCase();
  const e = new Error((TESTI[lingua] || TESTI.en)[quale]);
  e.motivo = quale;
  return e;
}

const COLLEGA = { it: 'Collega', en: 'Colleague', fr: 'Collègue', es: 'Colega', de: 'Kollege' };
const OVUNQUE = /d-[0-9a-f]{32}/g;
let ultimo = null; // ultimo giro riuscito: { io, azienda, token, amministratore }
let chiesto = 0;

function sconosciuto() {
  // codice mai visto (persona appena creata): si rilegge l'elenco, al massimo ogni 20 secondi
  if (ultimo && ultimo.io === di && Date.now() - chiesto > 20000) {
    chiesto = Date.now();
    const giro = ultimo;
    setTimeout(() => aggiornaNomi(giro), 0);
  }
  return COLLEGA[String(i18n?.language || '').slice(0, 2).toLowerCase()] || COLLEGA.en;
}

/**
 * Per lo schermo: ogni codice dentro un testo diventa il nome della persona ("Collega" finche' non si conosce). Va bene
 * per un nome solo, per un elenco, per un avviso intero. I nomi degli account personali restano com'e'. MAI per i testi
 * scritti dalle persone, ne' per i valori che vanno al server o alla crittografia: li' resta il codice.
 */
export function testoConNomi(testo) {
  return typeof testo === 'string' && testo.includes('d-') ? testo.replace(OVUNQUE, (c) => nomi.get(c) || sconosciuto()) : testo;
}

/** Dal nome scritto da una persona al codice (per aggiungere un collega); se non si conosce, il testo com'e'. */
export function codiceDi(nome) {
  const pulito = nomePerAccesso(nome);
  for (const [codice, n] of nomi) if (nomePerAccesso(n) === pulito) return codice;
  return String(nome ?? '').trim();
}

/** Persone in ordine di nome (il server le ordina per codice). */
export function perNome(persone) {
  const chiave = (p) => String(testoConNomi(p?.username) || '');
  return [...persone].sort((a, b) => chiave(a).localeCompare(chiave(b)));
}

/** Nome di una persona: il codice diventa il nome (null se non si conosce ancora); tutto il resto com'e'. */
export function nomeDi(utente) {
  return eCodicePersona(utente) ? nomi.get(utente) || null : utente;
}

/** true: persona con un nome che si apre con la chiave dell'azienda (o account di prima, senza codice). */
export function personaVerificata(utente) {
  return !eCodicePersona(utente) || nomi.has(utente);
}

function avvisa() {
  try {
    window.dispatchEvent(new CustomEvent('palacan:nomi-cambiati'));
  } catch (_) {
    /* ambiente senza window (prove) */
  }
}

async function chiSono() {
  const io = await getSecureItem('username');
  const azienda = await getSecureItem('workspace_id');
  return { io: io || null, azienda: azienda || null };
}

/** Subito dopo l'apertura: i nomi gia' noti a questo dispositivo, prima di parlare con il server. */
export async function preparaNomi(utente = null) {
  const io = utente || (await getSecureItem('username').catch(() => null));
  if (io) await prepara(io);
}

async function prepara(io) {
  if (di === io) return;
  nomi.clear();
  di = io;
  const salvati = await cronologia.leggiDato(io, VOCE_NOMI).catch(() => null);
  if (di !== io) return;
  for (const [codice, nome] of Object.entries(salvati && typeof salvati === 'object' ? salvati : {})) {
    if (eCodicePersona(codice) && nome && !nomi.has(codice)) nomi.set(codice, String(nome));
  }
  const persona = await personaLocale(io);
  if (persona && di === io) nomi.set(io, persona.nome);
  if (nomi.size) avvisa();
}

const leggi = async (token) => {
  const r = await apiService.fetchWithAuth('/auth/azienda/nomi', token, { method: 'GET' });
  return Array.isArray(r?.persone) ? r.persone : [];
};

/**
 * Nomi dal server, aperti con la chiave dell'azienda. Un nome che non si apre non entra e non toglie quello gia' noto.
 * Amministratore: se il PROPRIO nome non e' ancora sul server (azienda appena attivata) lo mette. Mai un'eccezione.
 */
export async function aggiornaNomi({ io, azienda, token, amministratore = false } = {}) {
  try {
    if (!eCodicePersona(io)) return false;
    await prepara(io);
    const tenuta = await chiaveAziendaLocale(io, azienda);
    if (!tenuta) return false;
    ultimo = { io, azienda, token, amministratore };
    const persone = await leggi(token);
    let cambiato = false;
    for (const p of persone) {
      if (!p || !eCodicePersona(p.codice)) continue;
      const nome = p.nome ? await decifraConChiave(tenuta.chiave, azienda, tipo(p.codice), p.nome) : null;
      if (di !== io) return false;
      if (nome && nomi.get(p.codice) !== nome) {
        nomi.set(p.codice, nome);
        cambiato = true;
      }
      if (p.codice === io && !nome && amministratore) {
        const persona = await personaLocale(io);
        if (persona) {
          const cifrato = await cifraConChiave(tenuta.chiave, azienda, tipo(io), persona.nome);
          await apiService.fetchWithAuth(`/auth/azienda/persone/${encodeURIComponent(p.id)}/nome`, token, { method: 'PUT', body: JSON.stringify({ nome: cifrato }) });
        }
      }
    }
    if (cambiato) {
      await cronologia.salvaDato(io, VOCE_NOMI, Object.fromEntries(nomi));
      avvisa();
    }
    return cambiato;
  } catch (_) {
    return false;
  }
}

/** Dipendente nuovo: codice casuale e nome cifrato. Errore se il nome in azienda c'e' gia' o la chiave non e' pronta. */
export async function preparaPersona(nome, token) {
  const { io, azienda } = await chiSono();
  const tenuta = await chiaveAziendaLocale(io, azienda);
  if (!tenuta) throw errore('chiave');
  await aggiornaNomi({ io, azienda, token, amministratore: true });
  const pulito = nomePerAccesso(nome);
  if ([...nomi.values()].some((n) => nomePerAccesso(n) === pulito)) throw errore('doppio');
  const codice = nuovoCodicePersona();
  return { codice, nome: await cifraConChiave(tenuta.chiave, azienda, tipo(codice), pulito), chiaro: pulito };
}

/** Dopo la creazione: il nome si vede subito, senza aspettare il giro dopo. */
export async function impara(codice, nome) {
  if (!eCodicePersona(codice) || !nome) return;
  await preparaNomi();
  if (!di) return;
  nomi.set(codice, nome);
  await cronologia.salvaDato(di, VOCE_NOMI, Object.fromEntries(nomi));
  avvisa();
}

/** { codice, nome } di una persona a partire dal suo id (per reimpostarle la password). Errore se non si legge. */
export async function personaDaId(personaId, token) {
  const { io, azienda } = await chiSono();
  const tenuta = await chiaveAziendaLocale(io, azienda);
  if (!tenuta) throw errore('chiave');
  const p = (await leggi(token)).find((x) => String(x?.id) === String(personaId));
  const nome = p?.nome ? await decifraConChiave(tenuta.chiave, azienda, tipo(p.codice), p.nome) : null;
  if (!nome) throw errore('nome');
  return { codice: p.codice, nome };
}

export function _svuotaNomi() { // solo per le prove
  nomi.clear();
  di = null;
  ultimo = null;
  chiesto = 0;
}
