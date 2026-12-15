// src/utils/elencoFirmato.js  [palacan-t22elenco]
//
// T2-2 / T2-3 (server malevolo): l'ELENCO DEI DISPOSITIVI di una persona, firmato dalla sua chiave principale (ed25519 +
// ML-DSA-65) con un numero di versione che solo sale. Prima la revoca di un dispositivo la diceva solo il server: la
// firma della chiave principale su un telefono revocato restava valida per sempre, e un server malevolo poteva
// rimostrarlo come attivo ai contatti, che gli avrebbero mandato di nuovo le chiavi delle chat.
//   - chi possiede la chiave principale pubblica l'elenco firmato dei propri dispositivi attivi a ogni cambio
//     (chiavePrincipale.pubblicaElencoDispositivi);
//   - chi scrive o riceve ammette SOLO i dispositivi dell'elenco, ricorda la versione piu' alta vista e rifiuta un elenco
//     piu' vecchio (niente ritorno indietro). Un elenco ricordato vale anche se il server smette di consegnarlo;
//   - persona senza elenco (app vecchia, nessun dispositivo con la chiave principale ancora aggiornato): regole di prima.
//   - chiave principale cambiata: l'elenco ricordato con quella vecchia non vale piu' (il cambio lo segnala L4c3).
import { testoElenco, verificaFirmaElenco } from './chiavePrincipale';

const t = (v) => (v == null ? '' : String(v).trim());
const tl = (v) => t(v).toLowerCase();
const archivio = (io) => `palacan_elenchi_contatti_${tl(io)}`;
export const MAX_VOCI_ELENCO = 100;

function leggi(io) {
  try {
    const o = JSON.parse(localStorage.getItem(archivio(io)) || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (_) {
    return {};
  }
}

function scrivi(io, tutti) {
  try {
    localStorage.setItem(archivio(io), JSON.stringify(tutti));
  } catch (_) { /* archivio pieno: si ricontrolla la prossima volta */ }
}

function curveDi(elenco) {
  return (Array.isArray(elenco && elenco.dispositivi) ? elenco.dispositivi : []).map((v) => t(v && v.identity_key)).filter(Boolean);
}

function firmaRegge(utente, principale, elenco) {
  try {
    return verificaFirmaElenco(utente, principale, elenco);
  } catch (_) {
    return false;
  }
}

/**
 * Chiavi d'identita' (curve25519) dei dispositivi ammessi per "utente" secondo il suo elenco firmato, come Set; null se
 * la persona non ha (ancora) un elenco: valgono le regole di prima. "principale" e' la sua chiave principale GIA'
 * valutata (fiduciaContatti.valutaPrincipale).
 */
export function valutaElenco({ io, utente, elenco, principale }) {
  const me = tl(io);
  const peer = tl(utente);
  if (!me || !peer || !principale || !t(principale.impronta)) return null;
  const tutti = leggi(me);
  let ricordato = tutti[peer] || null;
  if (ricordato && t(ricordato.impronta) !== t(principale.impronta)) {
    delete tutti[peer];
    scrivi(me, tutti);
    ricordato = null;
  }
  if (elenco && firmaRegge(peer, principale, elenco)) {
    const versione = Number(elenco.versione);
    const curve = curveDi(elenco);
    if (ricordato && Number(ricordato.versione) > versione) {
      console.warn(`⚠️ [T2-2] elenco dei dispositivi di ${peer} piu' vecchio di quello gia' visto: si tiene quello ricordato`);
      return new Set(ricordato.curve || []);
    }
    if (!ricordato || versione > Number(ricordato.versione)) {
      tutti[peer] = { impronta: t(principale.impronta), versione, curve };
      scrivi(me, tutti);
    }
    return new Set(curve);
  }
  if (elenco) console.warn(`⚠️ [T2-2] elenco dei dispositivi di ${peer} con firma non valida: ignorato`);
  return ricordato ? new Set(ricordato.curve || []) : null;
}

/** Il dispositivo con questa chiave d'identita' e' nell'elenco GIA' ricordato di "utente"? true se non c'e' un elenco. */
export function ammessoDallElencoRicordato(io, utente, principale, curva) {
  const ricordato = leggi(io)[tl(utente)];
  if (!ricordato || !principale || t(ricordato.impronta) !== t(principale.impronta)) return true;
  return (ricordato.curve || []).includes(t(curva));
}

// Solo per le prove.
export function _azzeraElenchi(io) {
  try { localStorage.removeItem(archivio(io)); } catch (_) { /* niente */ }
}
