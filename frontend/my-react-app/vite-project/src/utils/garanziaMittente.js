// src/utils/garanziaMittente.js  [palacan-kric2]
//
// Prima di MOSTRARE un messaggio di gruppo (revisione del crypto layer, R1):
//   K2  la chiave di stanza viene da un dispositivo che la chiave principale dell'autore ha firmato (o, per una chiave
//       attribuita dall'attestato, la sua chiave di firma e' garantita). Prima un dispositivo nuovo qualsiasi (anche
//       creato dal server) parlava subito a nome della persona.
//   K3  nei gruppi privati l'autore della chiave e' tra i membri dello stato firmato. Prima chiunque riuscisse a
//       mandarci una chiave per quella stanza poteva farci vedere messaggi nel gruppo.
// Si controlla al momento di mostrare (non quando la chiave arriva): se l'elenco dei dispositivi non si legge il
// messaggio aspetta e si riprova, invece di perdere la chiave o accettarla alla cieca. Un esito buono si ricorda per
// sessione; le chiavi arrivate prima di questo controllo restano come prima (la cronologia non si riesamina).
import { leggiCreatore } from './creatoriChiavi';
import { statoConosciuto, leggiStatoGruppo } from './statoGruppo';
import { segretoConfermato } from './segretiStanze';
import { riprovaInAttesa, curveDellaChiaveFirma } from './firmaAutore';
import { esitoDispositivo, dimenticaElencoDispositivi } from './garanziaDispositivi';  // [palacan-kric2b]

const t = (v) => (v == null ? '' : String(v).trim());
const archivio = (io) => `palacan_garanzie_sessioni_${t(io).toLowerCase()}`;
export const RIPROVA_MS = 30000;
// [palacan-kric2b] Dispositivo appena nato (account ripristinato, telefono nuovo): manda la sua prima chiave pochi secondi PRIMA
// che la sua firma della chiave principale sia pubblicata. Per 10 minuti dall'arrivo della chiave un dispositivo non
// ancora firmato non si rifiuta: il messaggio aspetta e si ricontrolla (elenco riletto). Mai mostrato senza firma.
export const ATTESA_DISPOSITIVO_NUOVO_MS = 10 * 60 * 1000;
export const RIPROVA_NUOVO_MS = 10000;
const riproveProgrammate = new Set();
function programmaRiprova(utente, ms) {
  if (riproveProgrammate.has(utente)) return;
  riproveProgrammate.add(utente);
  setTimeout(() => { riproveProgrammate.delete(utente); riprovaInAttesa(utente); }, ms);
}
const avvisati = new Set();
function avvisaUnaVolta(chiave, testo) {
  if (avvisati.has(chiave)) return;
  if (avvisati.size > 1000) avvisati.clear();
  avvisati.add(chiave);
  console.warn(testo);
}

function leggi(io) {
  try {
    const o = JSON.parse(localStorage.getItem(archivio(io)) || 'null');
    if (o && typeof o === 'object' && o.ok && typeof o.ok === 'object') return o;
  } catch (_) { /* archivio rovinato: si riparte */ }
  return { inizio: 0, ok: {} };
}

function scrivi(io, dati) {
  try {
    const sid = Object.keys(dati.ok);
    if (sid.length > 5000) for (const s of sid.slice(0, sid.length - 5000)) delete dati.ok[s];
    localStorage.setItem(archivio(io), JSON.stringify(dati));
  } catch (_) { /* archivio pieno: si ricontrolla la prossima volta */ }
}

export async function mittenteGarantito({ io, sessionId, stanza = null, attestato = null, token = null, api, ora = Date.now() }) {
  const me = t(io);
  const sid = t(sessionId);
  if (!me || !sid) return 'ok';
  const voce = leggiCreatore(me, sid);
  if (!voce) return 'ok';
  const dati = leggi(me);
  if (!dati.inizio) { dati.inizio = ora; scrivi(me, dati); }
  if (dati.ok[sid]) return 'ok';
  if (!(Number(voce.registrato) >= dati.inizio)) return 'ok';  // chiave arrivata prima di questo controllo: come prima
  const ricordaOk = () => { dati.ok[sid] = 1; scrivi(me, dati); return 'ok'; };
  const lui = t(voce.utente);
  if (!lui || lui === me || voce.verifica === 'propria') return ricordaOk();

  const qui = t(stanza);  // K3
  if (qui && segretoConfermato(qui)) {
    let stato = statoConosciuto(qui);
    if (!stato || !Array.isArray(stato.membri) || !stato.membri.includes(lui)) {
      try { stato = (await leggiStatoGruppo(qui, me)) || stato; } catch (_) { /* resta quello che si sa */ }
    }
    if (stato && Array.isArray(stato.membri) && !stato.membri.includes(lui)) {
      avvisaUnaVolta(`k3|${sid}`, `⚠️ [K3] chiave di ${lui} in un gruppo privato di cui non e' membro (${sid.slice(0, 8)}...): messaggi non mostrati`);
      return 'rifiutata';
    }
  }

  const ed = attestato && t(attestato.u) === lui ? t(attestato.k) : '';  // K2
  const curve = [t(voce.chiave), ...(ed ? curveDellaChiaveFirma(me, lui, ed) : [])].filter(Boolean);
  const esito = await esitoDispositivo(me, lui, { curve, eds: ed ? [ed] : [], api, token, ora });
  if (esito === 'firmato' || esito === 'senza_principale' || esito === 'nessuna_chiave') return ricordaOk();
  if (esito === 'errore') {
    programmaRiprova(lui, RIPROVA_MS);  // [palacan-kric2b]
    return 'in_attesa';
  }
  if (esito === 'assente') {  // [palacan-t8assente] il server non trova piu' l'utente (account eliminato): niente riprove all'infinito
    avvisaUnaVolta(`assente|${sid}`, `⚠️ [T8] chiave di ${lui}: il server non trova piu' questo utente (${sid.slice(0, 8)}...): messaggi non verificati non mostrati`);
    return 'rifiutata';
  }
  if (ora - Number(voce.registrato) < ATTESA_DISPOSITIVO_NUOVO_MS) {  // [palacan-kric2b] dispositivo appena nato: si aspetta la sua firma
    dimenticaElencoDispositivi(me, lui);
    programmaRiprova(lui, RIPROVA_NUOVO_MS);
    return 'in_attesa';
  }
  avvisaUnaVolta(`k2|${sid}`, `⚠️ [K2] chiave di ${lui} da un dispositivo che la sua chiave principale non ha firmato (${sid.slice(0, 8)}...): messaggi non mostrati`);
  return 'rifiutata';
}

// Solo per le prove.
export function _azzeraGaranzieMittente() {
  avvisati.clear();
  riproveProgrammate.clear();  // [palacan-kric2b]
}
