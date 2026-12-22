// src/utils/sincroniaBackup.js  [palacan-sync1]
//
// L'elenco delle chat private (e nomi dei gruppi, segreti di stanza, rubrica...) vive SOLO sui dispositivi e nel backup
// cifrato: il server non sa in quali chat sei. Ogni dispositivo carica nel backup i suoi dati, UNITI a quelli degli altri
// (backupUnito.js), ma finora li RILEGGEVA solo una volta, al ripristino con la password: una chat nata su un altro
// dispositivo non arrivava mai su un dispositivo gia' collegato (visto il 9 dicembre: prova_y aveva 5 chat nel backup e
// 0 sul telefono). Qui ogni dispositivo che ha la chiave del backup lo riscarica e UNISCE i dati personali ai suoi:
// non toglie niente (a parita' vince il dispositivo), non tocca chiavi Olm o account. Il backup resta cifrato con la
// tua passphrase: il server continua a non vedere niente. Al massimo una volta al minuto (il server ne permette 10 ogni 5).
import { riassuntoRipristino } from './datiPersonali';

export const INTERVALLO_MINIMO_MS = 60 * 1000;
const LIMITE_VECCHIO_FORMATO = 1000;  // come backupUnito.js: il formato vecchio si apre solo con la passphrase
const ultima = new Map();  // utente -> quando si e' sincronizzato l'ultima volta (in questa pagina)
const normale = (u) => String(u || '').trim().toLowerCase();

export function _azzeraSincronia() {
  ultima.clear();
}

/**
 * Restituisce { esito, nuove, riassunto }. esito: 'sincronizzato' | 'presto' | 'nessuna_chiave' | 'nessun_backup' |
 * 'vecchio_formato' | 'utente' | 'errore'. "nuove" = chat private che il dispositivo non conosceva. Mai un'eccezione.
 */
export async function sincronizzaDaBackup({ username, token, chiave, olm, api, importaDati, leggiDato, adesso = Date.now() } = {}) {
  try {
    if (!username || !token) return { esito: 'errore', nuove: 0 };
    if (!chiave) return { esito: 'nessuna_chiave', nuove: 0 };
    const chi = normale(username);
    if (adesso - (ultima.get(chi) || 0) < INTERVALLO_MINIMO_MS) return { esito: 'presto', nuove: 0 };
    ultima.set(chi, adesso);

    const scaricato = await api.downloadKeyBackup(token);
    if (!scaricato) return { esito: 'nessun_backup', nuove: 0 };
    if (typeof chiave !== 'string' && Number(scaricato.kdf_iterations) >= LIMITE_VECCHIO_FORMATO) return { esito: 'vecchio_formato', nuove: 0 };
    const bundle = await olm.decryptBackupBundle(scaricato, chiave);
    if (bundle && bundle.username && normale(bundle.username) !== chi) return { esito: 'utente', nuove: 0 };

    const prima = await leggiDato(username, 'elenco_stanze').catch(() => null);
    const note = new Set(Object.keys(prima && typeof prima === 'object' ? prima : {}));
    await importaDati(username, bundle && bundle.datiPersonali);
    const dopo = await leggiDato(username, 'elenco_stanze').catch(() => null);
    const nuove = Object.keys(dopo && typeof dopo === 'object' ? dopo : {}).filter((id) => !note.has(id)).length;
    // [palacan-sync2] anche le chiavi dei gruppi nate su un altro mio dispositivo (solo quelle che mancano)
    let chiavi = 0;
    try {
      if (bundle && typeof olm.aggiungiChiaviGruppi === 'function') chiavi = Number(olm.aggiungiChiaviGruppi(username, bundle)) || 0;
    } catch (_) {
      chiavi = 0;
    }
    return {  // [palacan-chiavi1] con la chiave principale del backup, se c'e' (App la adotta se questo dispositivo non l'ha)
      esito: 'sincronizzato', nuove, chiavi, riassunto: riassuntoRipristino(bundle),
      ...(bundle && bundle.chiavePrincipale ? { principale: bundle.chiavePrincipale } : {}),
    };
  } catch (_) {
    return { esito: 'errore', nuove: 0 };
  }
}

