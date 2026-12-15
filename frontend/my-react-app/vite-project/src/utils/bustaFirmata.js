// src/utils/bustaFirmata.js  [palacan-cl2g]
//
// CL2g: la busta di ogni persona (chiave X25519 + chiave ML-KEM-768, A2.1 e CL2f) e' FIRMATA dalla sua chiave
// principale (ed25519 + ML-DSA-65, L4c). Prima il server la consegnava senza nessuna prova: poteva sostituirla con una
// sua e leggere chi manda una chiave di stanza a chi e i nomi dei gruppi negli inviti.
//   - chi pubblica: se questo dispositivo possiede la chiave principale, firma "palacan-busta-v1|utente|x25519|ml-kem"
//     (contesto "busta"); un dispositivo approvato senza la chiave principale pubblica come prima, senza firma;
//   - chi scrive: se conosce gia' la chiave principale del destinatario (ricordata da L4c3) o il server la consegna
//     valida, la busta vale SOLO con una firma ibrida che regge (ed25519 E ML-DSA-65). Altrimenti niente busta: la
//     chiave di stanza parte nel modo di sempre (Olm verso i soli dispositivi firmati) e l'invito senza nome.
//   - una chiave principale gia' ricordata vale anche se il server smette di consegnarla (niente declassamento) e una
//     chiave principale DIVERSA da quella ricordata non basta: il cambio lo gestisce L4c3, con il suo avviso.
//   - destinatario senza chiave principale (mai vista): come prima (fiducia al primo uso, come L4c3).
import Olm from '../crypto/olm.js';
import { chiavePrincipalePerBackup, firmaConPrincipale, verificaChiavePrincipale } from './chiavePrincipale';
import { dispositivoFirmato, improntaPrincipale } from './chiavePrincipale';  // [palacan-dic33b2]
import { principaleDelContatto } from './fiduciaContatti';
import { ammessoDallElencoRicordato } from './elencoFirmato';  // [palacan-t22elenco] T2-3

export const CONTESTO_BUSTA = 'busta';
const t = (v) => (v == null ? '' : String(v).trim());

/** Testo firmato dalla chiave principale per la busta di "utente". */
export function testoFirmaBusta(utente, chiave, pq) {
  return `palacan-busta-v1|${t(utente).toLowerCase()}|${t(chiave)}|${t(pq)}`;
}

/** { impronta, firma_ed, firma_pq } se questo dispositivo ha la chiave principale di "io", altrimenti null. */
export function firmaBusta(io, chiave, pq) {
  try {
    const materiale = chiavePrincipalePerBackup(io);
    if (!materiale) return null;
    const { fe, fq } = firmaConPrincipale(materiale, CONTESTO_BUSTA, testoFirmaBusta(io, chiave, pq));
    return { impronta: materiale.impronta, firma_ed: fe, firma_pq: fq };
  } catch (_) {
    return null;
  }
}

function firmaRegge(principale, utente, chiave, pq, firma) {
  if (!principale || !firma || t(firma.impronta) !== t(principale.impronta)) return false;
  try {
    return Olm.pqfirma_verifica_ibrida(CONTESTO_BUSTA, t(principale.ed), t(principale.pq),
      testoFirmaBusta(utente, chiave, pq), t(firma.firma_ed), t(firma.firma_pq)) === true;
  } catch (_) {
    return false;
  }
}

/**
 * La busta di "utente" arrivata dal server si puo' usare? 'firmata' (firma valida della sua chiave principale),
 * 'senza_principale' (nessuna chiave principale ne' ricordata ne' consegnata: regole di prima) o 'rifiutata'.
 */
export async function valutaBusta({ io, utente, chiave, pq = null, firma = null, principale = null }) {
  const ricordata = io ? principaleDelContatto(io, utente) : null;
  let consegnata = null;
  if (principale) {
    try {
      consegnata = (await verificaChiavePrincipale(utente, principale)) ? principale : null;
    } catch (_) {
      consegnata = null;
    }
  }
  if (ricordata) {
    if (consegnata && t(consegnata.impronta) !== t(ricordata.impronta)) return 'rifiutata';
    return firmaRegge(ricordata, utente, chiave, pq, firma) ? 'firmata' : 'rifiutata';
  }
  if (consegnata) return firmaRegge(consegnata, utente, chiave, pq, firma) ? 'firmata' : 'rifiutata';
  if (principale) return 'rifiutata';  // consegnata ma con autofirma rotta
  return 'senza_principale';
}

// ── [palacan-dic33b2] busta di OGNI DISPOSITIVO (server dic33b-1: GET /keys/{utente}/buste) ──────────────────────────
// Il testo firmato contiene anche il device_id: la busta di un dispositivo non si puo' spacciare per quella di un altro.
// Chi scrive accetta la busta di un dispositivo SOLO se reggono, con la stessa chiave principale, sia la firma sulla busta
// sia la firma sul dispositivo (device_id + chiave d'identita', L4c). Il server non puo' aggiungere un dispositivo suo
// ne' cambiare la busta di uno vero.

/** Testo firmato dalla chiave principale per la busta del dispositivo "deviceId" di "utente". */
export function testoFirmaBustaDispositivo(utente, deviceId, chiave, pq) {
  return `palacans-busta-dispositivo-v1|${t(utente).toLowerCase()}|${t(deviceId)}|${t(chiave)}|${t(pq)}`;
}

/** { impronta, firma_ed, firma_pq } se questo dispositivo ha la chiave principale di "io", altrimenti null. */
export function firmaBustaDispositivo(io, deviceId, chiave, pq) {
  try {
    if (!t(deviceId) || !t(chiave)) return null;
    const materiale = chiavePrincipalePerBackup(io);
    if (!materiale) return null;
    const { fe, fq } = firmaConPrincipale(materiale, CONTESTO_BUSTA, testoFirmaBustaDispositivo(io, deviceId, chiave, pq));
    return { impronta: materiale.impronta, firma_ed: fe, firma_pq: fq };
  } catch (_) {
    return null;
  }
}

function firmaReggeTesto(principale, testo, firma) {
  if (!principale || !firma || t(firma.impronta) !== t(principale.impronta)) return false;
  try {
    return Olm.pqfirma_verifica_ibrida(CONTESTO_BUSTA, t(principale.ed), t(principale.pq), testo,
      t(firma.firma_ed), t(firma.firma_pq)) === true;
  } catch (_) {
    return false;
  }
}

/**
 * La busta di un dispositivo di "utente" (voce di /keys/{utente}/buste: device_id, identity_key, busta_key, busta_pq,
 * busta_firma, firma_dispositivo) si puo' usare? 'firmata', 'senza_principale' (nessuna chiave principale ne' ricordata
 * ne' consegnata: regole di prima) o 'rifiutata'. Verso SE STESSI: se questo dispositivo ha la chiave principale, quella
 * consegnata deve essere proprio la sua.
 */
export async function valutaBustaDispositivo({ io, utente, voce, principale = null }) {
  if (!voce || !t(voce.device_id) || !t(voce.busta_key) || !t(voce.identity_key)) return 'rifiutata';
  const ricordata = io ? principaleDelContatto(io, utente) : null;
  let consegnata = null;
  if (principale) {
    try {
      consegnata = (await verificaChiavePrincipale(utente, principale)) ? principale : null;
    } catch (_) {
      consegnata = null;
    }
  }
  let usata = null;
  if (ricordata) {
    if (consegnata && t(consegnata.impronta) !== t(ricordata.impronta)) return 'rifiutata';
    usata = ricordata;
  } else if (consegnata) {
    usata = consegnata;
  } else if (principale) {
    return 'rifiutata';  // consegnata ma con autofirma rotta
  } else {
    return 'senza_principale';
  }
  const mia = io && t(io).toLowerCase() === t(utente).toLowerCase() ? improntaPrincipale(t(io)) : null;
  if (mia && t(usata.impronta) !== t(mia)) return 'rifiutata';
  const bustaOk = firmaReggeTesto(usata, testoFirmaBustaDispositivo(utente, voce.device_id, voce.busta_key, voce.busta_pq || null),
    voce.busta_firma || null);
  const dispositivoOk = dispositivoFirmato(utente, usata,
    { device_id: voce.device_id, identity_key: voce.identity_key, firma_principale: voce.firma_dispositivo || null });
  // [palacan-t22elenco] T2-3 la busta di un dispositivo fuori dall'elenco firmato gia' visto (es. revocato) non si usa
  const nellElenco = ammessoDallElencoRicordato(io, utente, usata, voce.identity_key);
  return bustaOk && dispositivoOk && nellElenco ? 'firmata' : 'rifiutata';
}
