// src/utils/nomiAziendaliApp.js  [palacan-chiaveaz3]
//
// Blocco A, passo A1.2b: il punto unico tra l'app e la chiave dell'azienda (utils/chiaveAzienda.js). Sa chi e' l'utente
// e qual e' la sua azienda (dall'archivio cifrato del dispositivo), cosi' elenco delle chat, inviti, pannello
// dell'amministratore e registro mostrano i nomi in chiaro e mandano al server solo nomi cifrati.
// Azienda senza chiave registrata (aziende di prima, finche' un amministratore non apre l'app aggiornata): tutto come
// prima, in chiaro. Chiave registrata ma non ancora arrivata su questo dispositivo: i nomi restano vuoti e il server
// rifiuta un nome in chiaro (la chiave arriva in busta dall'amministratore).

import { getSecureItem } from '../secureStorage';
import { utenteCorrenteNomi } from './nomiStanze';
import * as apiService from '../apiService';
import { getRoles, updateRole } from '../admin/adminApiService';
import {
  assicuraChiaveAzienda, chiaveAziendaLocale, consegnaChiaveMancante, ricifraNomiAziendali, cifraNomeAziendale, ruoloDaMandare, ruoliInChiaro,
  ruoloInChiaro, stanzeInChiaro, eNomeCifrato, nomeAziendaleInChiaro,
} from './chiaveAzienda';
import { segnaCodiceMancante } from './codiceRecupero';  // [palacan-recupero1]
import { registraSigilloRegistro, apriRigaRegistro } from './chiaveAzienda';  // [palacan-registro1] registro sigillato
import { aggiornaNomi, personaVerificata, preparaNomi } from './nomiPersone';  // [palacan-nomiaz2] nomi veri delle persone

const stati = new Map(); // `${io}|${azienda}` -> ultimo stato della chiave
// [palacan-nomiaz3] chiave non ancora qui: appena arriva (App.jsx avvisa con "palacan:stanze-cambiate") si leggono subito
// i nomi, senza aspettare il giro dei 10 minuti
let inAttesaDellaChiave = null;
if (typeof window !== 'undefined') {
  window.addEventListener('palacan:stanze-cambiate', () => {
    const giro = inAttesaDellaChiave;
    inAttesaDellaChiave = null;
    if (giro) avviaChiaveAzienda(giro).catch(() => null);
  });
}

function avvisa() {
  try {
    window.dispatchEvent(new CustomEvent('palacan:stanze-cambiate'));
  } catch (_) {
    /* ambiente senza window (prove) */
  }
}

export async function aziendaCorrente() {
  try {
    const v = await getSecureItem('workspace_id');
    return v && String(v).trim() ? String(v).trim() : null;
  } catch (_) {
    return null;
  }
}

async function utente() {
  const dalleChat = utenteCorrenteNomi();
  if (dalleChat) return dalleChat;
  try {
    return (await getSecureItem('username')) || null;
  } catch (_) {
    return null;
  }
}

/** Nome di una chat aziendale da mandare al server: cifrato se la chiave c'e', altrimenti com'e'. */
export async function nomeStanzaPerIlServer(nome) {
  if (!String(nome ?? '').trim() || eNomeCifrato(nome)) return nome;
  const azienda = await aziendaCorrente();
  if (!azienda) return nome;
  try {
    return await cifraNomeAziendale(await utente(), azienda, 'stanza', nome);
  } catch (_) {
    return nome;  // azienda senza chiave: in chiaro come prima (con la chiave registrata il server lo rifiuta)
  }
}

/** Payload di un ruolo (pannello) con nome, descrizione e colore cifrati, se la chiave c'e'. */
export async function ruoloPerIlServer(payload) {
  const azienda = await aziendaCorrente();
  if (!azienda || !payload) return payload;
  try {
    return await ruoloDaMandare(await utente(), azienda, payload);
  } catch (_) {
    return payload;
  }
}

export async function stanzeDaMostrare(stanze) {
  if (!Array.isArray(stanze) || !stanze.some((s) => s && eNomeCifrato(s.name ?? s.room_name ?? s.roomName))) return stanze;
  return stanzeInChiaro(await utente(), stanze);
}

export async function ruoliDaMostrare(ruoli) {
  if (!Array.isArray(ruoli)) return ruoli;
  return ruoliInChiaro(await utente(), await aziendaCorrente(), ruoli);
}

/** Membri del pannello: il loro ruolo globale e quello locale leggibili. */
export async function membriDaMostrare(membri) {
  if (!Array.isArray(membri)) return membri;
  const io = await utente();
  const azienda = await aziendaCorrente();
  const apri = (r) => (r && typeof r === 'object' ? ruoloInChiaro(io, azienda, r) : r);
  return Promise.all(membri.map(async (m) => {
    if (!m || typeof m !== 'object') return m;
    const [globale, locale] = await Promise.all([apri(m.global_role ?? m.globalRole), apri(m.local_role ?? m.localRole)]);
    return { ...m, global_role: globale ?? null, globalRole: globale ?? null, local_role: locale ?? null, localRole: locale ?? null };
  }));
}

/** Inviti: il nome di una chat aziendale cifrato diventa leggibile (vuoto se non si apre). */
export async function invitiDaMostrare(inviti) {
  if (!Array.isArray(inviti) || !inviti.some((i) => i && eNomeCifrato(i.room_name ?? i.roomName))) return inviti;
  const io = await utente();
  const azienda = await aziendaCorrente();
  return Promise.all(inviti.map(async (i) => {
    const nome = i && (i.room_name ?? i.roomName);
    if (!eNomeCifrato(nome)) return i;
    const chiaro = (await nomeAziendaleInChiaro(io, azienda, 'stanza', nome).catch(() => null)) || '';
    return { ...i, room_name: chiaro, roomName: chiaro };
  }));
}

/** Registro: gli identificativi di reparti e ruoli diventano i loro nomi (gia' decifrati dall'app). */
export async function registroDaMostrare(vociDalServer, token) {
  const voci = await righeSigillateAperte(vociDalServer);  // [palacan-registro1] prima si aprono le righe sigillate
  if (!Array.isArray(voci) || !voci.some((v) => v && v.metadata && (v.metadata.room_id || v.metadata.role_id))) return voci;
  const nomiStanze = new Map();
  const nomiRuoli = new Map();
  try {
    for (const s of (await apiService.getRooms(token)) || []) if (s && s.id != null) nomiStanze.set(String(s.id), s.name || '');
  } catch (_) {
    /* senza elenco restano i trattini */
  }
  try {
    for (const r of (await ruoliDaMostrare(await getRoles(token))) || []) if (r && r.id != null) nomiRuoli.set(String(r.id), r.name || '');
  } catch (_) {
    /* idem */
  }
  return voci.map((v) => {
    if (!v || !v.metadata) return v;
    const dati = { ...v.metadata };
    if (dati.room_id !== undefined) {
      dati.room_name = (dati.room_id && nomiStanze.get(String(dati.room_id))) || '—';
      delete dati.room_id;
    }
    if (dati.role_id !== undefined) {
      dati.role_name = (dati.role_id && nomiRuoli.get(String(dati.role_id))) || '—';
      delete dati.role_id;
    }
    return { ...v, metadata: dati };
  });
}

/**
 * All'accesso e ogni tanto (App.jsx). Chiave controllata; se sono amministratore: consegnata a chi non l'ha e nomi di
 * prima ricifrati. Quando i nomi diventano leggibili (chiave appena pronta, nomi ricifrati) l'elenco si ricarica.
 */
export async function avviaChiaveAzienda({ io, token, azienda, amministratore = false } = {}) {
  await preparaNomi(io).catch(() => null);  // [palacan-nomiaz3] i nomi gia' noti si vedono subito
  const voce = `${io}|${azienda}`;
  // [palacan-primo1] chiave arrivata proprio ora (recupero, attivazione): l'elenco gia' a schermo ha i nomi illeggibili
  const senzaChiave = !(await chiaveAziendaLocale(io, azienda).catch(() => null));
  const stato = await assicuraChiaveAzienda({ io, token, azienda, amministratore });
  inAttesaDellaChiave = stato === 'in_attesa' ? { io, token, azienda, amministratore } : null;  // [palacan-nomiaz3]
  let ricifrati = 0;
  if (stato === 'pronta') {  // [palacan-colore3] il colore ora si puo' aprire; l'amministratore chiude quello ancora in chiaro
    window.dispatchEvent(new CustomEvent('palacan:colore-leggibile'));
    if (amministratore) { try { await apiService.chiudiColoreInChiaro(token); } catch (_) { /* al prossimo giro */ } }
  }
  if (stato === 'pronta') await aggiornaNomi({ io, azienda, token, amministratore });  // [palacan-nomiaz2]
  if (stato === 'pronta' && amministratore) {
    await controllaCodiceRecupero(token);  // [palacan-recupero1]
    await registraSigilloRegistro({ io, token, azienda });  // [palacan-registro1] da qui il registro si conserva sigillato
    await consegnaChiaveMancante({ io, token, azienda, ammesso: personaVerificata });  // [palacan-nomiaz2]
    tieniConsegne({ io, token, azienda });  // [palacan-consegna1] poi ogni 30 secondi finche' la pagina e' aperta
    const stanze = await apiService.fetchWithAuth('/rooms/', token, { method: 'GET' }).catch(() => []);
    const ruoli = await getRoles(token).catch(() => []);
    ricifrati = await ricifraNomiAziendali({
      io,
      azienda,
      stanze,
      ruoli,
      rinomina: (id, nome) => apiService.fetchWithAuth(`/rooms/${encodeURIComponent(String(id))}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ name: nome }),
      }),
      aggiornaRuolo: (id, payload) => updateRole(id, payload, token),
    });
  }
  if (ricifrati || (stato === 'pronta' && (senzaChiave || (stati.get(voce) && stati.get(voce) !== 'pronta')))) avvisa();
  stati.set(voce, stato);
  return stato;
}


// [palacan-recupero1] l'amministratore ha un codice di recupero che protegge anche la chiave? Se no, glielo si chiede.
async function controllaCodiceRecupero(token) {
  try {
    const r = await apiService.fetchWithAuth('/auth/azienda/codice-recupero', token, { method: 'GET' });
    segnaCodiceMancante(r && r.con_chiave === false);
  } catch (_) {
    segnaCodiceMancante(false);  // azienda di prima, o server non raggiungibile: si ricontrolla al prossimo giro
  }
}

// [palacan-registro1] righe del registro sigillate dal server per l'azienda: aperte con la chiave tenuta qui. Una riga che
// non si apre (chiave non ancora arrivata, riga alterata) mostra solo l'azione, senza chi e su chi.
async function righeSigillateAperte(voci) {
  if (!Array.isArray(voci) || !voci.some((v) => v && v.sigillato)) return voci;
  const io = await utente();
  const azienda = await aziendaCorrente();
  return Promise.all(voci.map(async (v) => {
    if (!v || !v.sigillato) return v;
    const aperta = await apriRigaRegistro(io, azienda, v.sigillato).catch(() => null);
    if (!aperta) return { ...v, actor_username: null, metadata: null };
    return { ...v, actor_user_id: aperta.actor_user_id ?? null, actor_username: aperta.actor_username ?? null, target_id: aperta.target_id ?? null, metadata: aperta.metadata || null };
  }));
}

// [palacan-consegna1] Un dispositivo nuovo dell'azienda (un dipendente al primo accesso) vede i nomi di reparti e ruoli
// solo quando un amministratore gli consegna la chiave. Prima la consegna partiva ogni 10 minuti: con l'app di un
// amministratore aperta, ora ogni 30 secondi. E' una sola richiesta leggera (GET /azienda/chiave/mancanti); il token
// si aggiorna a ogni giro completo di avviaChiaveAzienda; cambiato l'utente della pagina, il giro si ferma.
const CONSEGNA_OGNI_MS = 30 * 1000;
let giroConsegne = null;

function tieniConsegne({ io, token, azienda }) {
  if (giroConsegne && giroConsegne.io === io && giroConsegne.azienda === azienda) {
    giroConsegne.token = token;
    return;
  }
  fermaConsegne();
  const giro = { io, azienda, token, timer: null };
  giro.timer = setInterval(async () => {
    if ((await utente().catch(() => null)) !== io) { fermaConsegne(); return; }
    // [palacan-sonno2] ogni 30 secondi una richiesta al server: a scheda nascosta teneva il database SEMPRE acceso
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    let sconosciuti = false;  // [palacan-nomiaz2] persona creata da un altro amministratore: prima si legge il suo nome
    const ammesso = (chi) => { const si = personaVerificata(chi); if (!si) sconosciuti = true; return si; };
    await consegnaChiaveMancante({ io, token: giro.token, azienda, ammesso }).catch(() => 0);
    if (sconosciuti && (await aggiornaNomi({ io, azienda, token: giro.token }))) {
      await consegnaChiaveMancante({ io, token: giro.token, azienda, ammesso: personaVerificata }).catch(() => 0);
    }
  }, CONSEGNA_OGNI_MS);
  giroConsegne = giro;
}

export function fermaConsegne() {
  if (giroConsegne) clearInterval(giroConsegne.timer);
  giroConsegne = null;
}
