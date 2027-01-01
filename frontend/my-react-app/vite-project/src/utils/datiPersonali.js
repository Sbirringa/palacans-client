// src/utils/datiPersonali.js
//
// Palacans - METADATI A4.3a: dati personali del dispositivo dentro il backup cifrato delle chiavi.
//
// Nomi dei gruppi privati (A3) e segreti di stanza (A4.1) vivono cifrati nella cronologia del dispositivo, non
// nel localStorage da cui si prepara il backup delle chiavi. Qui si aggiungono al backup (cifrato con la
// passphrase, Argon2id) e si ripristinano su un dispositivo nuovo: nomi e accesso alle chat private tornano
// subito, senza aspettare che qualcuno scriva. Al ripristino, se il dispositivo ha gia' dati suoi, vincono
// quelli locali (sono piu' recenti o uguali). Dall'A4.3b qui entreranno anche rubrica, blocchi e liste.

import { salvaDato, leggiDato } from './cronologiaLocale';
import { VOCE_LASCIATE, unisciLasciate, senzaLasciate } from './stanzeLasciate';  // [palacan-rifiniture1]
import { VOCE_NOMI_DISPOSITIVI, unisciNomiDispositivi } from './nomiDispositivi';  // [palacan-disp1]
import { unisciRecapitoMio, unisciScartate } from './unioneRecapito';  // [palacan-notifiche8]
import { VOCE_STATI_GRUPPI, unisciStatiGruppi } from './unioneStatiGruppi';  // [palacan-g6stato]
import { unisciRichieste } from './unioneRichieste';  // [palacan-propri1]
import { unisciConsumo, VOCE_CONSUMO } from './consumoFile';  // [palacan-limiti1]

export const VOCI_DATI_PERSONALI = ['elenco_stanze', 'inviti_privati', 'nomi_stanze', 'segreti_stanze', 'specchio_contatti', 'specchio_bloccati', 'specchio_periodi_blocco', 'specchio_liste', 'recapito_mia', 'recapito_contatti', 'rubrica_contatti', 'richieste_contatto', 'blocchi_dispositivo', 'liste_personali', 'stanze_lasciate', 'nomi_dispositivi', 'preferenza_lingua', 'recapito_scartate'];  // [palacan-notifiche8] chiavi di recapito rifiutate dal server  // [palacan-lingua1] lingua dell'account  // [palacan-disp1] nomi dei dispositivi  // [palacan-rifiniture1] chat lasciate  // [palacan-m6e] blocchi sul dispositivo   // [palacan-m6d2] richieste di contatto  // [palacan-m6d1] rubrica sul dispositivo  // [palacan-metadati-a4.3b] anche rubrica, blocchi e liste  // [palacan-metadati-a4.4c]

// [palacan-g6stato] anche gli stati dei gruppi gia' verificati (backup cifrato e sincronizzazione tra i propri dispositivi)
VOCI_DATI_PERSONALI.push(VOCE_STATI_GRUPPI);

export async function esportaDatiPersonali(username) {
  const uscita = { v: 1 };
  if (!username) return uscita;
  for (const voce of VOCI_DATI_PERSONALI) {
    try {
      const dati = await leggiDato(username, voce);
      if (dati && typeof dati === 'object') uscita[voce] = dati;
    } catch (_) {
      /* una voce illeggibile non blocca il backup delle chiavi */
    }
  }
  return uscita;
}

// Restituisce quante voci sono state ripristinate. Mai un'eccezione: il ripristino delle chiavi e' piu' importante.
export async function importaDatiPersonali(username, dati) {
  if (!username || !dati || typeof dati !== 'object') return 0;
  let ripristinate = 0;
  for (const voce of VOCI_DATI_PERSONALI) {
    const dalBackup = dati[voce];
    if (!dalBackup || typeof dalBackup !== 'object' || Array.isArray(dalBackup)) continue;
    try {
      const locali = await leggiDato(username, voce);
      const uniti = voce === VOCE_LASCIATE  // [palacan-rifiniture1] uscite e rientri: vale il piu' recente
        ? unisciLasciate(dalBackup, locali)
        : voce === VOCE_NOMI_DISPOSITIVI  // [palacan-disp1] per ogni dispositivo il nome piu' recente
        ? unisciNomiDispositivi(dalBackup, locali)
        : voce === 'recapito_mia'  // [palacan-notifiche8] UNA chiave per account: a parita' vince quella del backup
        ? unisciRecapitoMio(dalBackup, locali)
        : voce === 'recapito_scartate'  // [palacan-notifiche8] le chiavi rifiutate non tornano dal backup
        ? unisciScartate(dalBackup, locali)
        : voce === VOCE_STATI_GRUPPI  // [palacan-g6stato] per ogni gruppo lo stato verificato piu' recente (mai un altro creatore)
        ? unisciStatiGruppi(dalBackup, locali)
        : voce === 'richieste_contatto'  // [palacan-propri1] una richiesta gestita (accettata o rifiutata) non torna da gestire
        ? unisciRichieste(dalBackup, locali)
        : voce === VOCE_CONSUMO  // [palacan-limiti1] file mandati nel mese: per ogni dispositivo il numero piu' alto
        ? unisciConsumo(dalBackup, locali)
        : { ...dalBackup, ...(locali && typeof locali === 'object' ? locali : {}) };
      await salvaDato(username, voce, uniti);
      ripristinate += 1;
    } catch (_) {
      /* si prosegue con le altre voci */
    }
  }
  // [palacan-rifiniture1] le chat lasciate (qui o su un altro dispositivo) non tornano dal backup
  try {
    const registro = await leggiDato(username, VOCE_LASCIATE);
    const elenco = await leggiDato(username, 'elenco_stanze');
    if (registro && elenco && typeof elenco === 'object') {
      const { elenco: pulito, tolte } = senzaLasciate(elenco, registro);
      if (tolte) await salvaDato(username, 'elenco_stanze', pulito);
    }
  } catch (_) {
    /* si prosegue: il ripristino delle chiavi e' piu' importante */
  }
  return ripristinate;
}

// [palacan-ripr1] Riassunto del backup appena aperto, per la diagnostica del ripristino (pannello ?debug=1 e console):
// solo QUANTI elementi ci sono, mai id di chat, nomi, segreti o chiavi. Serve a capire se una chat mancante non era
// nel backup (backup vecchio) o se c'era ma il dispositivo non riesce a usarla.
export function riassuntoRipristino(bundle) {
  const comeOggetto = (v) => {
    if (!v) return null;
    if (typeof v === 'object') return Array.isArray(v) ? null : v;
    try {
      const o = JSON.parse(v);
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
    } catch (_) {
      return null;
    }
  };
  const dati = bundle && comeOggetto(bundle.datiPersonali);
  const conta = (v) => Object.keys(comeOggetto(v) || {}).length;
  const segreti = Object.values(comeOggetto(dati && dati.segreti_stanze) || {});
  const confermati = segreti.filter((v) => v && v.confermato).length;
  return `chat=${conta(dati && dati.elenco_stanze)} segreti=${segreti.length} (confermati ${confermati}) `
    + `nomi=${conta(dati && dati.nomi_stanze)} inviti=${conta(dati && dati.inviti_privati)} `
    + `rubrica=${conta(dati && dati.rubrica_contatti)} chiavi_gruppi=${conta(bundle && bundle.inboundGroupSessions)}`;
}

// [palacan-chiaveaz2] chiave dell'azienda (utils/chiaveAzienda.js): nel backup cifrato con la passphrase, cosi' un nuovo
// dispositivo dell'amministratore la ritrova. Il server non la vede mai.
VOCI_DATI_PERSONALI.push('chiave_azienda');

// [palacan-messaggi1] segreto personale per eliminare i propri messaggi da ogni proprio dispositivo (utils/segretoElimina.js)
VOCI_DATI_PERSONALI.push('segreti_elimina');

// [palacan-limiti1] file mandati nel mese (utils/consumoFile.js)
VOCI_DATI_PERSONALI.push(VOCE_CONSUMO);

// [palacan-attivita1] gettoni delle attivita' (utils/gettoniAttivita.js): nel backup cifrato con la passphrase, cosi'
// un nuovo dispositivo puo' ancora modificare le proprie attivita'. Il server non li vede mai (solo le impronte).
VOCI_DATI_PERSONALI.push('gettoni_attivita');
