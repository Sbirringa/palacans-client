// src/utils/chiaviSigillate.js  [palacan-reparti1]  (ECCEZIONE MIRATA al CRYPTO LAYER, approvata)
//
// Le chiavi Megolm delle chat aziendali, salvate con la chiave in due meta' (utils/sigilloStanze.js): il pickle usa la chiave
// del dispositivo PIU' la meta' del server. Forma: "s1.<stanza>.<pickle>". Gli account personali restano com'erano.
// Regola piu' importante: una chiave "s1." che non si apre e' CHIUSA, non rovinata. Non si toglie mai dall'archivio, e chi
// riscrive l'archivio la rimette dentro com'era: senza internet un dipendente avrebbe perso le sue chiavi per sempre.
// La meta' che manca e' anche nel backup: su un browser nuovo le chiavi si aprono solo se il server da' ancora la sua.
import { leggiCreatore } from './creatoriChiavi';
import { metaDellaStanza } from './sigilloStanze';

const FORMA = /^s1\.([0-9a-f-]{36})\.([\s\S]+)$/;
const stanze = new Map(); // chiave di stanza -> chat, appena ricevuta (il registro dei creatori la scrive subito dopo)
const idStanza = (r) => String(r ?? '').trim().toLowerCase();

export const eChiusa = (testo) => typeof testo === 'string' && FORMA.test(testo);

export function ricordaStanzaChiave(sessionId, stanza) {
  if (sessionId && stanza) stanze.set(String(sessionId), idStanza(stanza));
}

const stanzaDi = (io, sessionId) => stanze.get(String(sessionId)) || idStanza(leggiCreatore(io, sessionId)?.stanza);

/** Da un oggetto Olm al testo da salvare. Senza meta' (account personale, o non ancora arrivata) come prima: si richiude appena arriva. */
export function daSalvareStanza(pickler, io, stanza, oggetto) {
  const id = idStanza(stanza);
  const meta = metaDellaStanza(io, id);
  return meta ? `s1.${id}.${oggetto.pickle(pickler.conMeta(meta).locale())}` : oggetto.pickle(pickler.locale());
}

export const daSalvareSessione = (pickler, io, sessionId, sessione) => daSalvareStanza(pickler, io, stanzaDi(io, sessionId), sessione);

/** Dal testo salvato all'oggetto. migrato: true = va riscritto (era aperto e adesso si puo' chiudere). */
export function apriSalvata(pickler, io, Classe, testo, { stanza = null, sessionId = null } = {}) {
  const f = FORMA.exec(testo);
  if (!f) {
    const esito = pickler.daPickle(Classe, testo);
    return { ...esito, migrato: esito.migrato || Boolean(metaDellaStanza(io, stanza || stanzaDi(io, sessionId))) };
  }
  const meta = metaDellaStanza(io, f[1]);
  if (!meta) throw Object.assign(new Error('chat chiusa: serve internet'), { codice: 'STANZA_CHIUSA' });
  return pickler.conMeta(meta).daPickle(Classe, f[2]);
}

/** L'archivio da scrivere, piu' le chiavi chiuse che c'erano e che in memoria non ci sono. */
export function conLeChiuse(daScrivere, archivioDiPrima) {
  if (!archivioDiPrima || !archivioDiPrima.includes('"s1.')) return daScrivere;
  let prima;
  try { prima = JSON.parse(archivioDiPrima) || {}; } catch (_) { return daScrivere; }
  for (const [id, testo] of Object.entries(prima)) if (eChiusa(testo) && !(id in daScrivere)) daScrivere[id] = testo;
  return daScrivere;
}

/** Per il backup: stessa forma, con la chiave di sempre al posto di quella del dispositivo. Una chiusa adesso si salta: nel backup
 *  del server resta la sua copia di prima (utils/backupUnito.js somma, non toglie). Al ritorno, chiusa o aperta, si tiene. */
export function perIlBackup(pickler, io) {
  return {
    perBackup: (Classe, testo) => {
      const f = FORMA.exec(testo);
      if (!f) return pickler.perBackup(Classe, testo);
      const meta = metaDellaStanza(io, f[1]);
      if (!meta) throw new Error('chat chiusa');
      return `s1.${f[1]}.${pickler.conMeta(meta).perBackup(Classe, f[2])}`;
    },
    daBackupOppureCosi: (Classe, testo) => {
      const f = FORMA.exec(testo);
      if (!f) return pickler.daBackupOppureCosi(Classe, testo);
      const meta = metaDellaStanza(io, f[1]);
      return meta ? `s1.${f[1]}.${pickler.conMeta(meta).daBackupOppureCosi(Classe, f[2])}` : testo; // si apre quando arriva la meta'
    },
  };
}

// --- la chiave iniziale della sessione con cui si scrive ---------------------------------------------------------------------
// Prima era salvata IN CHIARO (session_key): chi leggeva i file del browser apriva i propri messaggi inviati, account personali
// compresi. Ora si salva la sessione stessa, com'e' appena nata, chiusa come le altre chiavi.

export const inizialeDaSalvare = (pickler, io, stanza, sessione) => ({ pickle: daSalvareStanza(pickler, io, stanza, sessione) });

export function apriIniziale(pickler, io, Classe, voce) {
  if (!voce || !voce.pickle) return voce || null; // di prima: vale finche' quella sessione non cambia (al massimo 24 ore)
  let sessione = null;
  try {
    sessione = apriSalvata(pickler, io, Classe, voce.pickle, { stanza: voce.room_id }).oggetto;
    return { ...voce, session_key: sessione.session_key() };
  } catch (_) {
    return { ...voce, session_key: null };
  } finally {
    try { sessione?.free(); } catch (_) { /* gia' libera */ }
  }
}

/** Via le chiavi iniziali che non servono piu': quelle della stessa chat (la sessione e' cambiata) e quelle in chiaro di oltre un giorno fa. */
export function senzaVecchie(mappa, stanza = null, ora = Date.now()) {
  const resto = {};
  for (const [id, v] of Object.entries(mappa || {})) {
    if (stanza && idStanza(v?.room_id) === idStanza(stanza)) continue;
    if (v && !v.pickle && !(ora - Number(v.created_at) < 24 * 60 * 60 * 1000)) continue;
    resto[id] = v;
  }
  return resto;
}

/** All'avvio: toglie quelle in chiaro anche dalle chat in cui non si scrive piu'. */
export function pulisciIniziali(username) {
  const chiave = `palacan_initial_room_key_snapshot_${username}`;
  try {
    const testo = localStorage.getItem(chiave);
    if (!testo) return;
    const dopo = JSON.stringify(senzaVecchie(JSON.parse(testo)));
    if (dopo !== testo) localStorage.setItem(chiave, dopo);
  } catch (_) { /* illeggibile: lo riscrive la prossima sessione */ }
}

/** Tolto dal reparto: via dal dispositivo le sue chiavi, ormai illeggibili. Le altre chat non si toccano. Restituisce gli id tolti. */
export function togliChiaviStanza(username, stanza) {
  const id = idStanza(stanza);
  const tolte = [];
  const chiave = `megolm_inbound_${username}`;
  try {
    const mappa = JSON.parse(localStorage.getItem(chiave) || '{}');
    for (const [sid, testo] of Object.entries(mappa)) {
      const f = FORMA.exec(testo);
      if ((f ? f[1] : stanzaDi(username, sid)) === id) { delete mappa[sid]; tolte.push(sid); }
    }
    if (tolte.length) localStorage.setItem(chiave, JSON.stringify(mappa));
    const iniziali = `palacan_initial_room_key_snapshot_${username}`;
    const voci = localStorage.getItem(iniziali);
    if (voci) localStorage.setItem(iniziali, JSON.stringify(senzaVecchie(JSON.parse(voci), id)));
    localStorage.removeItem(`megolm_outbound_${username}_${id}`);
  } catch (_) { /* restano chiuse: illeggibili comunque */ }
  return tolte;
}
