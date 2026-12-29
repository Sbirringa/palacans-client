// src/utils/elencoStanze.js  [palacan-m6a1]
//
// Blocco M, fase M6a1: l'elenco delle chat PRIVATE e le preferenze di ciascuna (preferita, notifiche silenziate, letto
// fino a) vivono sul dispositivo, cifrati nella cronologia locale (cronologiaLocale) e nel backup delle chiavi
// (datiPersonali, voce "elenco_stanze"). Il server non deve sapere quali chat private segui, quali hai tra i preferiti
// o silenziato: preferiti e silenziate delle chat private non gli vengono piu' mandati.
// Le chat aziendali restano come prima (appartenenza ai reparti dichiarata: la gestisce l'amministratore).
// [palacan-a2] Blocco A, passo A2: anche delle chat AZIENDALI preferita, silenziata e letto fino a vivono qui (voce
// "aziendale", separata dalle private: le funzioni delle chat private non la vedono). Alla prima volta si importano
// dal server; poi il server non le riceve piu'. L'appartenenza ai reparti resta dichiarata (passo A4).
// In questo passo il server da' ancora l'elenco: il dispositivo lo ricorda (per il taglio M6a5, quando il server non
// sapra' piu' chi e' in quale chat privata) e alla prima volta importa le preferenze che il server aveva.

import { salvaDato, leggiDato } from './cronologiaLocale';
import { utenteCorrenteNomi } from './nomiStanze';
import { dimenticaAnteprima } from './anteprimeChat';  // [palacan-antep1]
import { VOCE_LASCIATE, eLasciata, limita } from './stanzeLasciate';  // [palacan-rifiniture1] chat lasciate

export const VOCE_ELENCO = 'elenco_stanze';
const MAX_STANZE = 5000;

let utente = null;
let stanze = new Map(); // id -> { privata, tipo, preferita, silenziata, ultimo, letto }
let caricamento = null;
let attesa = null;
let lasciate = {};  // [palacan-rifiniture1] chat lasciate: id -> { lasciata, rientrata }

const idDi = (stanza) => String((stanza && (stanza.id ?? stanza.room_id ?? stanza.roomId)) ?? '').trim();
const numero = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// Chat privata = nessuna azienda (stessa regola di invioAnonimo.stanzaPrivata).
export function stanzaPrivata(stanza) {
  return Boolean(stanza) && !stanza.workspace_id && !stanza.workspaceId && !stanza.is_corporate && !stanza.isCorporate;
}

function salva() {
  if (!utente) return;
  const perChi = utente;
  clearTimeout(attesa);
  attesa = setTimeout(() => { salvaDato(perChi, VOCE_ELENCO, Object.fromEntries(stanze)); }, 300);
}

// Carica l'elenco dell'utente attuale (una volta per utente). Senza utente: niente elenco, si lavora come prima.
async function pronto() {
  const io = utenteCorrenteNomi();
  if (!io) return false;
  if (io !== utente) {
    utente = io;
    stanze = new Map();
    lasciate = {};
    caricamento = (async () => {
      const salvato = await leggiDato(io, VOCE_ELENCO);
      if (salvato && typeof salvato === 'object' && !Array.isArray(salvato)) {
        for (const [id, voce] of Object.entries(salvato)) {
          if (id && voce && typeof voce === 'object' && !stanze.has(id)) stanze.set(id, { ...voce });
        }
      }
      // [palacan-rifiniture1] le chat lasciate (anche su un altro dispositivo) escono dall'elenco
      const registro = await leggiDato(io, VOCE_LASCIATE).catch(() => null);
      lasciate = registro && typeof registro === 'object' && !Array.isArray(registro) ? { ...registro } : {};
      let tolte = 0;
      for (const id of Array.from(stanze.keys())) {
        if (eLasciata(lasciate[id])) { stanze.delete(id); tolte += 1; }
      }
      if (tolte) salva();
    })().catch(() => {});
  }
  await caricamento;
  return utente === io;
}

// Elenco ricevuto dal server: ogni chat privata si ricorda; le sue preferenze vengono dal dispositivo.
// Alla prima volta che il dispositivo vede una chat privata, importa preferito / silenziata dal server.
// [palacan-rifiniture1] rientro: true solo quando si entra davvero (invito accettato): una chat lasciata torna a valere.
// Altrimenti (elenco del server, busta di migrazione) una chat lasciata non ricompare.
export async function applicaElenco(elenco, { rientro = false } = {}) {
  if (!Array.isArray(elenco) || !(await pronto())) return elenco;
  let cambiato = false;
  const tolte = new Set();
  const uscita = elenco.map((stanza) => {
    const id = idDi(stanza);
    if (!id) return stanza;
    if (!stanzaPrivata(stanza)) {  // [palacan-a2] chat aziendale: preferenze e letto fino a sul dispositivo
      const primaAz = stanze.get(id);
      // [palacan-ospiti7] chat ospite nascosta solo perche' all'avvio il suo segreto non era ancora caricato: la voce PRIVATA del
      // dispositivo non diventa aziendale (prima veniva sovrascritta e salvata: dopo un ricaricamento la chat spariva)
      if (primaAz && primaAz.privata && stanza.nascosta) return stanza;
      // [palacan-ospiti11] chat ospite ancora senza segreto (l'ospite non e' entrato): non si mostra e non si registra. Salvata come
      // aziendale, all'ingresso dell'ospite non diventava piu' privata: lui non era tra i membri e non riceveva nessuna chiave
      if (stanza.nascosta && !primaAz) return stanza;
      const ultimoAz = numero(stanza.ultimo_numero ?? stanza.ultimoNumero);
      const voceAz = primaAz && primaAz.aziendale ? { ...primaAz } : {
        aziendale: true,
        preferita: Boolean(stanza.is_favorite ?? stanza.isFavorite),
        silenziata: Boolean(stanza.notifications_muted ?? stanza.notificationsMuted),
        letto: lettoIniziale(ultimoAz, stanza.unread_count ?? stanza.unreadCount),
      };
      if (ultimoAz !== null) voceAz.ultimo = ultimoAz;
      if (!primaAz || JSON.stringify(primaAz) !== JSON.stringify(voceAz)) {
        stanze.set(id, voceAz);
        cambiato = true;
      }
      return {
        ...stanza,
        is_favorite: Boolean(voceAz.preferita), isFavorite: Boolean(voceAz.preferita),
        notifications_muted: Boolean(voceAz.silenziata), notificationsMuted: Boolean(voceAz.silenziata),
      };
    }
    if (eLasciata(lasciate[id])) {
      if (!rientro) { tolte.add(stanza); return stanza; }
      segnaRientro(id);
    }
    const prima = stanze.get(id);
    // [palacan-ospiti11] voce rimasta aziendale da prima: si ripara solo quando a dirlo e' QUESTO dispositivo (ospite ammesso con
    // il segreto verificato, o segreto gia' qui: formaOspite), mai per il solo elenco del server
    const daRiparare = Boolean(prima && prima.aziendale && !prima.privata && (rientro || stanza.ospite === true));
    const { aziendale: _aziendale, ...tenute } = daRiparare ? prima : {};
    const voce = daRiparare ? { ...tenute, privata: true } : prima ? { ...prima } : {
      privata: true,
      preferita: Boolean(stanza.is_favorite ?? stanza.isFavorite),
      silenziata: Boolean(stanza.notifications_muted ?? stanza.notificationsMuted),
      letto: null,
    };
    voce.tipo = stanza.room_kind ?? stanza.roomKind ?? voce.tipo ?? null;
    const ultimo = numero(stanza.ultimo_numero ?? stanza.ultimoNumero);
    if (ultimo !== null) voce.ultimo = ultimo;
    if (!prima || JSON.stringify(prima) !== JSON.stringify(voce)) {
      stanze.set(id, voce);
      cambiato = true;
    }
    return {
      ...stanza,
      is_favorite: Boolean(voce.preferita), isFavorite: Boolean(voce.preferita),
      notifications_muted: Boolean(voce.silenziata), notificationsMuted: Boolean(voce.silenziata),
    };
  });
  if (stanze.size > MAX_STANZE) {
    for (const vecchia of Array.from(stanze.keys()).slice(0, stanze.size - MAX_STANZE)) stanze.delete(vecchia);
  }
  if (cambiato) salva();
  return tolte.size ? uscita.filter((s) => !tolte.has(s)) : uscita;
}

// true se la stanza e' una chat privata gia' nota a questo dispositivo (allora le preferenze restano qui).
export async function privataNota(roomId) {
  if (!(await pronto())) return false;
  const voce = stanze.get(String(roomId ?? '').trim());
  return Boolean(voce && voce.privata);
}

// [palacan-a2] true se la stanza e' una chat aziendale gia' nota a questo dispositivo (preferenze e letto restano qui).
export async function aziendaleNota(roomId) {
  if (!(await pronto())) return false;
  const voce = stanze.get(String(roomId ?? '').trim());
  return Boolean(voce && voce.aziendale);
}

// [palacan-a2] La prima volta: letto fino a = ultimo numero meno i non letti che il server conosceva (i contatori non
// saltano). Senza non letti: letto fino all'ultimo numero.
function lettoIniziale(ultimo, nonLetti) {
  if (ultimo === null) return null;
  const n = numero(nonLetti);
  return n === null ? ultimo : Math.max(0, ultimo - n);
}

// Preferita / silenziata: solo sul dispositivo. Restituisce true se l'ha salvata qui (chat privata nota).
export async function impostaPreferenza(roomId, nome, valore) {
  const id = String(roomId ?? '').trim();
  if (!['preferita', 'silenziata'].includes(nome) || !((await privataNota(id)) || (await aziendaleNota(id)))) return false;  // [palacan-a2] anche aziendali
  stanze.set(id, { ...stanze.get(id), [nome]: Boolean(valore) });
  salva();
  return true;
}

// Letto fino all'ultimo numero d'ordine conosciuto (sul dispositivo).
// [palacan-m6a5b] "fino": ultimo numero d'ordine appena chiesto al server con il gettone (piu' recente dell'elenco).
export async function segnaLetta(roomId, fino = null) {
  const id = String(roomId ?? '').trim();
  if (!((await privataNota(id)) || (await aziendaleNota(id)))) return false;  // [palacan-a2] anche aziendali
  const voce = stanze.get(id);
  const n = numero(fino);
  const ultimo = n !== null ? Math.max(n, numero(voce.ultimo) ?? n) : voce.ultimo;
  stanze.set(id, { ...voce, ...(ultimo !== null && ultimo !== undefined ? { ultimo } : {}), letto: ultimo ?? voce.letto ?? null });
  salva();
  return true;
}

export function voceElenco(roomId) {
  const voce = stanze.get(String(roomId ?? '').trim());
  return voce ? { ...voce } : null;
}

// Uscita dalla chat: la chat esce dall'elenco del dispositivo.
export async function dimenticaStanza(roomId) {
  const id = String(roomId ?? '').trim();
  if (!id || !(await pronto())) return false;
  segnaUscita(id);  // [palacan-rifiniture1] il segno resta anche nel backup: la chat non ricompare
  dimenticaAnteprima(id);  // [palacan-antep1] via anche l'anteprima dell'ultimo messaggio
  if (!stanze.has(id)) return false;
  stanze.delete(id);
  salva();
  return true;
}

// [palacan-rifiniture1] registro delle chat lasciate (cifrato sul dispositivo e nel backup, voce stanze_lasciate)
function salvaLasciate() {
  if (!utente) return;
  lasciate = limita(lasciate);
  salvaDato(utente, VOCE_LASCIATE, { ...lasciate });
}
function segnaUscita(id) {
  const prima = lasciate[id] || {};
  lasciate[id] = { ...prima, lasciata: Math.max(Date.now(), (Number(prima.rientrata) || 0) + 1) };  // sempre dopo l'ultimo rientro
  salvaLasciate();
}
function segnaRientro(id) {
  const prima = lasciate[id] || {};
  lasciate[id] = { ...prima, rientrata: Math.max(Date.now(), (Number(prima.lasciata) || 0) + 1) };  // sempre dopo l'ultima uscita
  salvaLasciate();
}

// [palacan-rifiniture1] invito accettato o ingresso con password in una chat lasciata prima: torna a valere
export async function rientraStanza(roomId) {
  const id = String(roomId ?? '').trim();
  if (!id || !(await pronto()) || !eLasciata(lasciate[id])) return false;
  segnaRientro(id);
  return true;
}

export function chatLasciata(roomId) {
  return eLasciata(lasciate[String(roomId ?? '').trim()]);
}

// All'uscita dall'account (la cronologia del dispositivo la cancella gia' performLogout).
export function dimenticaElenco() {
  clearTimeout(attesa);
  stanze = new Map();
  lasciate = {};  // [palacan-rifiniture1]
  utente = null;
  caricamento = null;
}

// [palacan-m6a5b] Le chat private note a questo dispositivo (l'elenco quando il server non le conosce).
export async function stanzePrivateNote() {
  if (!(await pronto())) return [];
  return Array.from(stanze.entries()).filter(([, v]) => v && v.privata).map(([id]) => id);
}

// [palacan-m6a5b] "Nascondi per me" in una chat privata: solo sul dispositivo. true se l'ha salvato qui.
const MAX_NASCOSTI = 1000;
export async function nascondiMessaggio(roomId, messageId) {
  const id = String(roomId ?? '').trim();
  const mid = String(messageId ?? '').trim();
  if (!mid || !(await privataNota(id))) return false;
  const voce = stanze.get(id);
  const nascosti = (Array.isArray(voce.nascosti) ? voce.nascosti : []).filter((x) => x !== mid);
  nascosti.push(mid);
  stanze.set(id, { ...voce, nascosti: nascosti.slice(-MAX_NASCOSTI) });
  salva();
  return true;
}

export function nascostiDi(roomId) {
  const voce = stanze.get(String(roomId ?? '').trim());
  return new Set(voce && Array.isArray(voce.nascosti) ? voce.nascosti.map(String) : []);
}

// Solo per le prove: scrive subito invece di aspettare.
export async function _salvaSubito() {
  clearTimeout(attesa);
  if (utente) await salvaDato(utente, VOCE_ELENCO, Object.fromEntries(stanze));
  if (utente) await salvaDato(utente, VOCE_LASCIATE, { ...lasciate });  // [palacan-rifiniture1]
}

// [palacan-m6a5d2a] Chat private senza iscrizioni sul server (gruppi nati da M6a5d2a, o in cui si e' entrati con la
// sola busta): gli inviti vanno solo in busta sigillata.
export async function segnaSenzaIscrizioni(roomId) {
  const id = String(roomId ?? '').trim();
  if (!(await privataNota(id))) return false;
  const voce = stanze.get(id);
  if (!voce.senza_iscrizioni) {
    stanze.set(id, { ...voce, senza_iscrizioni: true });
    salva();
  }
  return true;
}

export async function senzaIscrizioni(roomId) {
  if (!(await pronto())) return false;
  const voce = stanze.get(String(roomId ?? '').trim());
  return Boolean(voce && voce.privata && voce.senza_iscrizioni);
}

// [palacan-m6a5d2a] Il dispositivo ci ha visti nello stato firmato del gruppo: se poi non ci siamo piu', e' un'uscita o
// una rimozione (la chat esce dall'elenco). Appena accettato un invito, invece, si aspetta chi ci aggiunge.
export function segnaNelloStato(roomId) {
  const id = String(roomId ?? '').trim();
  const voce = stanze.get(id);
  if (!voce || voce.visto_nello_stato) return;
  stanze.set(id, { ...voce, visto_nello_stato: true });
  salva();
}

export function vistoNelloStato(roomId) {
  const voce = stanze.get(String(roomId ?? '').trim());
  return Boolean(voce && voce.visto_nello_stato);
}

// [palacan-m6a5d2b1] Chat diretta: con chi e' (dalla busta d'invito verificata, o da chi l'ha creata). Serve finche' lo
// stato firmato non si sa verificare: la chiave di firma dell'altro arriva con la sua prima chiave di stanza.
export function segnaCon(roomId, nome) {
  const id = String(roomId ?? '').trim();
  const chi = String(nome ?? '').trim();
  const voce = stanze.get(id);
  if (!voce || !voce.privata || !chi || voce.con === chi) return false;
  stanze.set(id, { ...voce, con: chi });
  salva();
  return true;
}

export function conChi(roomId) {
  const voce = stanze.get(String(roomId ?? '').trim());
  return voce && typeof voce.con === 'string' && voce.con ? voce.con : null;
}
