// src/utils/firmaDispositiviV2.js  [palacan-g2firmav2]
//
// La chiave di firma ed25519 "ed" e' di "utente"? Oltre a quelle imparate via Olm (firmaAutore), vale una chiave che la
// CHIAVE PRINCIPALE di "utente" garantisce con la firma v2 di un suo dispositivo ATTIVO (come il cross-signing di
// Matrix). Serve per lo stato dei gruppi firmato da un dispositivo che questo non ha mai incontrato (un telefono nuovo,
// un membro che non ci ha mai scritto). La chiave principale si valuta con le regole di sempre (fiduciaContatti: autofirma,
// prima vista ricordata, niente declassamento). I dispositivi revocati non sono nell'elenco: le loro chiavi non valgono.
// Il risultato resta in memoria (10 minuti se valida, 1 minuto se no) per non chiedere l'elenco a ogni aggiornamento.
import * as apiService from '../apiService';
import { valutaPrincipale } from './fiduciaContatti';
import { dispositivoFirmatoV2 } from './chiavePrincipale';
import { valutaElenco } from './elencoFirmato';  // [palacan-t22elenco]

const t = (v) => (v == null ? '' : String(v).trim());
const VALIDA_MS = 10 * 60 * 1000;
const NON_VALIDA_MS = 60 * 1000;
const garanzie = new Map(); // "io|utente|ed" -> { esito, scade }

export async function chiaveGarantitaDaPrincipale(io, utente, ed, { api = apiService, token = null, ora = Date.now() } = {}) {
  const me = t(io).toLowerCase();
  const lui = t(utente).toLowerCase();
  const k = t(ed);
  if (!me || !lui || !k) return false;
  const chiave = `${me}|${lui}|${k}`;
  const nota = garanzie.get(chiave);
  if (nota && nota.scade > ora) return nota.esito;
  let esito = false;
  try {
    const dispositivi = await api.getDispositiviDi(lui, token);
    const { principale } = await valutaPrincipale({ io: me, utente: lui, principale: dispositivi && dispositivi.principale });
    const elenco = principale ? valutaElenco({ io: me, utente: lui, elenco: dispositivi && dispositivi.elenco, principale }) : null;  // [palacan-t22elenco] T2-2
    if (principale) esito = (Array.isArray(dispositivi) ? dispositivi : []).some((d) => (!elenco || elenco.has(String((d && d.identity_key) || '').trim()))
      && dispositivoFirmatoV2(lui, principale, d, k));
  } catch (_) {
    esito = false;
  }
  if (garanzie.size > 500) garanzie.clear();
  garanzie.set(chiave, { esito, scade: ora + (esito ? VALIDA_MS : NON_VALIDA_MS) });
  return esito;
}

// Solo per le prove.
export function _azzeraGaranzie() {
  garanzie.clear();
}
