// src/utils/sessioniIncastrate.js  [palacan-olm1]
//
// Sessione Olm 1:1 "incastrata" (dimostrato il 10/12 con prova_x e prova_y): il dispositivo A manda a B messaggi pre-key
// con una chiave usa e getta che B non ha piu'. B li rifiuta tutti ("unknown one-time key"), ma A continua a usare la
// stessa sessione: l'unico segnale per cambiarla (session_reset) passava solo dalla chat aperta su ENTRAMBI i lati
// nello stesso momento, quindi quasi mai. Ogni ricollegamento poi riconsegnava gli stessi messaggi illeggibili.
//
// Come in Matrix ("unwedging") e Signal (sessione rifatta da chi non riesce a leggere), qui fa tutto B:
//  1. se la chiave usa e getta era sconosciuta, sostituisce le proprie chiavi sul server (quelle che il suo account
//     non conosce piu' smettono di essere consegnate);
//  2. apre una sessione NUOVA verso il dispositivo esatto di A e gli manda, cifrato con Olm (quindi autenticato: lo
//     puo' mandare solo il vero B), il segnale "sessione rotta". Viaggia come una chiave di stanza: in busta sigillata,
//     conservato dal server finche' A non si collega (anche se A ha un'altra chat aperta o il telefono bloccato);
//  3. conferma il messaggio illeggibile, cosi' il server smette di riconsegnarlo. La chiave della chat che conteneva
//     la manda di nuovo A, appena ha ritirato la sessione rotta.
// Freni: segnale al massimo una volta ogni PAUSA_SBLOCCO_MS per dispositivo, sostituzione delle chiavi al massimo una
// volta ogni PAUSA_RIPARAZIONE_MS: una raffica di errori non consuma le chiavi di nessuno.
// Qui solo le regole (senza crittografia, provabili da sole); la crittografia sta in olmService, l'invio in App.

import { esitoChiaveSconosciuta } from './impronteOtk';  // [palacan-otk1]
import { eDoppione } from './olmMessaggiAperti';  // [palacan-doppioni1] messaggio gia' aperto qui: doppione, non sessione rotta

export const EVENTO_SESSIONE_ROTTA = 'palacan.sessione_rotta';
export const PAUSA_SBLOCCO_MS = 2 * 60 * 1000;
export const PAUSA_RIPARAZIONE_MS = 10 * 60 * 1000;
export const VALIDITA_SBLOCCO_MS = 24 * 60 * 60 * 1000;
const PREFISSO = 'palacan_olm1_';

/** Errore da cui una sessione non si riprende da sola (messaggio illeggibile per sempre su questo dispositivo). */
export function erroreDefinitivo(errore) {
  if (!errore) return false;
  const testo = String(errore?.message || errore || '');
  return (
    errore?.code === 'OTK_MISMATCH'
    || testo.includes('unknown one-time key')
    || testo.includes('BAD_MESSAGE_KEY_ID')
    || testo.includes('non è pre-key')
  );
}

/** La chiave usa e getta usata da chi scrive non esiste nel nostro account: le nostre chiavi sul server vanno rifatte. */
export function chiaveUsaEGettaSconosciuta(errore) {
  return String(errore?.message || errore || '').includes('unknown one-time key');
}

function leggiOra(voce) {
  try {
    const n = Number(localStorage.getItem(PREFISSO + voce));
    return Number.isFinite(n) ? n : 0;
  } catch (_) {
    return 0;
  }
}

function scriviOra(voce, quando) {
  try {
    localStorage.setItem(PREFISSO + voce, String(quando));
  } catch (_) {
    /* senza memoria il freno vale solo per questa pagina (sotto) */
  }
}

const inMemoria = new Map();

/** Vero (e segna l'ora) se dall'ultima volta e' passata almeno la pausa. */
export function puoiAdesso(voce, pausaMs, adesso = Date.now()) {
  const prima = Math.max(leggiOra(voce), inMemoria.get(voce) || 0);
  if (prima && adesso - prima < pausaMs) return false;
  inMemoria.set(voce, adesso);
  scriviOra(voce, adesso);
  return true;
}

/**
 * Messaggio Olm illeggibile da `mittente` (dispositivo con chiave d'identita' `chiaveMittente`).
 * ripara(): sostituisce le nostre chiavi usa e getta sul server. mandaSegnale(): true se il segnale e' partito.
 * conferma(): toglie il messaggio dal server. registra(evento, numero): registro del dispositivo (parole fisse).
 */
export async function gestisciSessioneRotta({
  errore, io, mittente, chiaveMittente, ripara, mandaSegnale, conferma, registra = () => {}, adesso = Date.now(),
}) {
  // [palacan-doppioni1] lo stesso messaggio era gia' stato aperto qui (riconsegnato dopo un ricaricamento, una conferma persa, un
  // canale che si riconnette): non e' una sessione rotta. Niente riparazione, niente segnale: si conferma e basta.
  if (eDoppione(errore)) {
    let confermato = false;
    if (typeof conferma === 'function') {
      try {
        conferma();
        confermato = true;
      } catch (_) {
        /* resta sul server */
      }
    }
    registra('doppione: messaggio gia\' aperto qui, scartato');
    return { gestito: true, riparato: false, segnale: false, confermato, doppione: true };
  }
  if (!erroreDefinitivo(errore) || !io || !mittente || !chiaveMittente || mittente === io) {
    return { gestito: false, riparato: false, segnale: false, confermato: false };
  }
  registra(chiaveUsaEGettaSconosciuta(errore)
    ? 'sessione: chiave usa e getta sconosciuta'
    : 'sessione: messaggio illeggibile');
  let giaUsataQui = false;  // [palacan-doppioni1]
  if (chiaveUsaEGettaSconosciuta(errore)) {  // [palacan-otk1] da dove veniva la chiave: pubblicata qui e persa, o mai qui?
    try {
      const { evento, numero } = esitoChiaveSconosciuta(errore);
      if (Number.isFinite(numero)) registra(evento, numero); else registra(evento);
      giaUsataQui = /gia' usata qui/.test(String(evento));  // [palacan-doppioni1]
    } catch (_) { /* solo diagnostica */ }
  }

  // [palacan-doppioni1] chiave "gia' usata qui": l'ha consumata questo dispositivo, quindi le sue chiavi sul server sono buone.
  // Sostituirle tutte non ripara niente e costa (server, database, contatti che rifanno le sessioni): resta il segnale.
  let riparato = false;
  if (chiaveUsaEGettaSconosciuta(errore) && !giaUsataQui && typeof ripara === 'function') {
    if (puoiAdesso(`riparazione|${io}`, PAUSA_RIPARAZIONE_MS, adesso)) {
      try {
        await ripara();
        riparato = true;
        registra('riparazione: chiavi usa e getta sostituite');
      } catch (_) {
        registra('riparazione: non riuscita, si riprova dopo');
      }
    }
  }

  const voceSblocco = `sblocco|${io}|${chiaveMittente}`;
  const voceRiuscito = `sblocco_ok|${io}|${chiaveMittente}`;
  let segnale = false;
  if (typeof mandaSegnale === 'function' && puoiAdesso(voceSblocco, PAUSA_SBLOCCO_MS, adesso)) {
    try {
      segnale = (await mandaSegnale()) === true;
    } catch (_) {
      segnale = false;
    }
    if (segnale) scriviOra(voceRiuscito, adesso);
    registra(segnale ? 'sblocco: segnale mandato' : 'sblocco: segnale non partito, si riprova dopo');
  }

  // Si conferma (il server smette di riconsegnarlo) solo quando chi scrive e' stato avvisato: adesso o nelle ultime 24
  // ore. Se il segnale non e' partito il messaggio resta sul server e al prossimo collegamento si riprova da qui.
  const ultimoRiuscito = leggiOra(voceRiuscito);
  const avvisato = segnale || (ultimoRiuscito > 0 && adesso - ultimoRiuscito < VALIDITA_SBLOCCO_MS);
  let confermato = false;
  if (avvisato && typeof conferma === 'function') {
    try {
      conferma();
      confermato = true;
      registra('messaggio illeggibile confermato');
    } catch (_) {
      /* resta sul server */
    }
  }
  return { gestito: true, riparato, segnale, confermato };
}

// [palacan-olm1c] Un messaggio illeggibile alla volta. Il 10/12 sono arrivati 7 messaggi rotti insieme e sono stati gestiti
// in parallelo: mentre il primo sostituiva le chiavi usa e getta, un altro ha mandato subito il segnale e l'altra parte
// ha preso una chiave del gruppo VECCHIO, poi cancellato ("cSuH": di nuovo "unknown one-time key"). In fila, il segnale
// parte sempre DOPO che la riparazione e' finita.
let fila = Promise.resolve();
export function inFila(lavoro) {
  const prossimo = fila.then(() => lavoro(), () => lavoro());
  fila = prossimo.catch(() => {});
  return prossimo;
}

/** Il segnale ricevuto riguarda davvero QUESTO dispositivo? (contenuto gia' decifrato con Olm) */
export function segnaleValidoPerMe(parsed, miaChiave) {
  return Boolean(
    parsed
    && parsed.type === EVENTO_SESSIONE_ROTTA
    && miaChiave
    && parsed.content
    && parsed.content.chiave_dispositivo === miaChiave
  );
}

/** Solo per le prove. */
export function _azzeraFreni() {
  inMemoria.clear();
}
