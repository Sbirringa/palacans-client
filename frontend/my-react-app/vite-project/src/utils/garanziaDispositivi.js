// src/utils/garanziaDispositivi.js  [palacan-kric2]
//
// Una chiave di un dispositivo di "utente" (curve25519 d'identita' o ed25519 di firma) e' garantita dalla sua CHIAVE
// PRINCIPALE? Come il cross-signing di Matrix: un dispositivo che la chiave principale non ha firmato non parla a nome
// della persona. La chiave principale si valuta con le regole di sempre (fiduciaContatti: autofirma, prima vista
// ricordata, niente declassamento). Chi non ha ancora una chiave principale (app vecchia) segue le regole di prima.
// Esiti: 'firmato' | 'senza_principale' | 'non_firmato' | 'errore' (elenco non leggibile: si riprova) | 'nessuna_chiave'.
import * as apiService from '../apiService';
import { valutaPrincipale } from './fiduciaContatti';
import { dispositivoFirmato, dispositivoFirmatoV2 } from './chiavePrincipale';
import { curveDellaChiaveFirma } from './firmaAutore';
import { valutaElenco } from './elencoFirmato';  // [palacan-t22elenco]

const t = (v) => (v == null ? '' : String(v).trim());
const DURATA_MS = 60 * 1000;
// [palacan-t8assente] risposte negative ricordate: 404 (utente che il server non trova piu', es. account eliminato) per 10 minuti,
// errore di rete per 15 secondi (niente raffiche di richieste uguali; le riprove restano quelle di sempre)
export const ASSENTE_MS = 10 * 60 * 1000;
export const ERRORE_MS = 15 * 1000;
const elenchi = new Map(); // "io|utente" -> { lista, principale, scade }

async function dispositiviGarantiti(me, lui, api, token, ora) {
  const k = `${me}|${lui}`;
  const nota = elenchi.get(k);
  if (nota && nota.scade > ora) {
    if (nota.errore) throw nota.errore;  // [palacan-t8assente]
    return nota;
  }
  let lista;
  try {
    lista = await api.getDispositiviDi(lui, token);  // solo i dispositivi ATTIVI, senza consumare chiavi monouso
  } catch (e) {  // [palacan-t8assente]
    const assente = Boolean(e && e.status === 404);
    const errore = Object.assign(new Error(assente ? 'utente_assente' : 'elenco_non_leggibile'), { assente });
    if (elenchi.size > 300) elenchi.clear();
    elenchi.set(k, { errore, scade: ora + (assente ? ASSENTE_MS : ERRORE_MS) });
    throw errore;
  }
  const { principale } = await valutaPrincipale({ io: me, utente: lui, principale: lista && lista.principale });
  const elenco = principale ? valutaElenco({ io: me, utente: lui, elenco: lista && lista.elenco, principale }) : null;  // [palacan-t22elenco] T2-2
  const voce = { lista: Array.isArray(lista) ? lista : [], principale: principale || null, elenco, scade: ora + DURATA_MS };
  if (elenchi.size > 300) elenchi.clear();
  elenchi.set(k, voce);
  return voce;
}

export async function esitoDispositivo(io, utente, { curve = [], eds = [], api = apiService, token = null, ora = Date.now() } = {}) {
  const me = t(io).toLowerCase();
  const lui = t(utente).toLowerCase();
  const cs = curve.map(t).filter(Boolean);
  const es = eds.map(t).filter(Boolean);
  if (!me || !lui || (!cs.length && !es.length)) return 'nessuna_chiave';
  try {
    const { lista, principale, elenco } = await dispositiviGarantiti(me, lui, api, token, ora);  // [palacan-t22elenco] elenco
    if (!principale) return 'senza_principale';
    const ok = lista.some((d) => d && (!elenco || elenco.has(t(d.identity_key))) && ((cs.includes(t(d.identity_key)) && dispositivoFirmato(lui, principale, d))  // [palacan-t22elenco]
      || es.some((e) => dispositivoFirmatoV2(lui, principale, d, e))));
    return ok ? 'firmato' : 'non_firmato';
  } catch (e) {
    return e && e.assente ? 'assente' : 'errore';  // [palacan-t8assente] 404: l'utente non c'e' piu'
  }
}

/** Chiave di firma imparata via Olm: vale ancora solo se viene da un dispositivo garantito (o se la persona non ha una
 * chiave principale). Per se stessi decide gia' firmaAutore (solo la chiave di questo dispositivo). */
export async function chiaveOlmAncoraGarantita(io, utente, ed, { api = apiService, token = null, ora = Date.now() } = {}) {
  if (t(io).toLowerCase() === t(utente).toLowerCase()) return true;
  const esito = await esitoDispositivo(io, utente, { curve: curveDellaChiaveFirma(io, utente, ed), eds: [ed], api, token, ora });
  return esito === 'firmato' || esito === 'senza_principale';
}

// Solo per le prove.
export function _azzeraGaranzieDispositivi() {
  elenchi.clear();
}


// [palacan-kric2b] Elenco da rileggere subito (un dispositivo non ancora firmato potrebbe esserlo tra un attimo).
export function dimenticaElencoDispositivi(io, utente) {
  elenchi.delete(`${t(io).toLowerCase()}|${t(utente).toLowerCase()}`);
}
