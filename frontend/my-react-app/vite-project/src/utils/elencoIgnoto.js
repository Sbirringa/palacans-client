// src/utils/elencoIgnoto.js  [palacan-consumo1]
//
// Chat private: l'elenco dei dispositivi attivi dei membri puo' non arrivare (rete, troppe richieste, server che non risponde).
// Senza elenco non si vede se un dispositivo e' stato revocato, e la chiave della chat restava quella che lui aveva. Qui si
// decide se cambiarla per prudenza: si', ma UNA volta per chat finche' l'elenco non torna (mai a ogni messaggio). Quando
// torna, il confronto di sempre (deviceRemovedFromRoom) vale con l'ultimo elenco conosciuto.
const senzaElenco = new Set();

/** true = l'elenco manca e la chiave di questa chat va cambiata adesso. */
export function cambiaChiavePerPrudenza(stanza, dispositivi) {
  const s = String(stanza ?? '');
  if (!s) return false;
  if (Array.isArray(dispositivi)) {
    senzaElenco.delete(s);
    return false;
  }
  if (senzaElenco.has(s)) return false;
  senzaElenco.add(s);
  return true;
}

// Solo per le prove.
export function _azzeraSenzaElenco() {
  senzaElenco.clear();
}
