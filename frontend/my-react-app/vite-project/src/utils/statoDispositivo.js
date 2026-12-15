// src/utils/statoDispositivo.js  [palacan-disp2]
//
// Dispositivo revocato (scollegato da un altro dispositivo, o dal server dopo 30 giorni di abbandono): come in Signal e
// WhatsApp, l'app se ne accorge DA SOLA e si scollega, senza che l'utente debba capire che cosa e' successo.
//   - il server rifiuta tutto cio' che un dispositivo revocato manda per se' con 403 { code: "dispositivo_revocato" }
//     (apiService chiama erroreDispositivoRevocato su ogni risposta);
//   - il canale di presenza avvisa subito ({ type: "dispositivo_revocato", device_id }) quando lo si revoca;
//   - all'apertura e al ritorno in primo piano l'app chiede GET /keys/devices/stato.
// In tutti e tre i casi parte UN SOLO evento EVENTO_DISPOSITIVO_REVOCATO: App toglie dal dispositivo le chiavi e i
// dati di quell'account, prepara un identificativo nuovo e mostra l'accesso con un messaggio chiaro. Con password e
// passphrase il dispositivo torna come NUOVO (chiavi nuove, chat e chiave principale dal backup, firma automatica).
// Il ricollegamento resta manuale apposta: se fosse automatico, revocare un telefono rubato non servirebbe a niente.

export const CODICE_REVOCATO = 'dispositivo_revocato';
export const EVENTO_DISPOSITIVO_REVOCATO = 'palacan:dispositivo-revocato';
export const EVENTO_DISPOSITIVI_CAMBIATI = 'palacan:dispositivi-cambiati';
const CHIAVE_AVVISO = 'palacan_avviso_dispositivo_scollegato';
export const INTERVALLO_CONTROLLO_MS = 60 * 1000;
export const PAUSA_SEGNALE_MS = 10 * 1000;

let ultimoSegnale = -Infinity;
let ultimoControllo = 0;

function manda(nome, dettaglio) {
  try {
    window.dispatchEvent(new CustomEvent(nome, { detail: dettaglio }));
  } catch (_) {
    /* senza finestra (prove) */
  }
}

/** Il dispositivo e' stato revocato: un solo evento anche se arrivano piu' segnali insieme (risposte, canale, controllo).
 *  Dopo PAUSA_SEGNALE_MS puo' ripartire: se il primo e' arrivato durante l'accesso, quando nessuno poteva ancora uscire,
 *  il controllo dopo l'accesso lo rifa' partire. App esce una volta sola (e l'uscita ricarica la pagina). */
export function segnalaDispositivoRevocato(motivo = 'server', ora = Date.now()) {
  if (ora - ultimoSegnale < PAUSA_SEGNALE_MS) return false;
  ultimoSegnale = ora;
  manda(EVENTO_DISPOSITIVO_REVOCATO, { motivo: String(motivo) });
  return true;
}

/** Un errore (o una risposta) del server dice "dispositivo revocato"? */
export function eRevocato(errore) {
  if (!errore || Number(errore.status) !== 403) return false;
  const dettaglio = errore.data && typeof errore.data === 'object' ? errore.data.detail : null;
  return Boolean(dettaglio && typeof dettaglio === 'object' && dettaglio.code === CODICE_REVOCATO);
}

/** Da apiService, su ogni risposta di errore: se e' "dispositivo revocato" parte l'evento. Non lancia mai. */
export function erroreDispositivoRevocato(errore) {
  try {
    if (eRevocato(errore)) segnalaDispositivoRevocato('risposta');
  } catch (_) {
    /* mai bloccante */
  }
}

/** Dal canale di presenza: un dispositivo dell'account e' stato revocato. Se e' questo, ci si scollega; in ogni caso
 *  l'elenco "I miei dispositivi" si aggiorna. true se il messaggio era di questo tipo. */
export function messaggioDispositivi(dati, mioDeviceId) {
  if (!dati || dati.type !== CODICE_REVOCATO) return false;
  const quale = String(dati.device_id || '');
  if (quale && mioDeviceId && quale === String(mioDeviceId)) segnalaDispositivoRevocato('presenza');
  manda(EVENTO_DISPOSITIVI_CAMBIATI, { device_id: quale || null });
  return true;
}

/** Chiede al server se questo dispositivo e' ancora collegato (al massimo una volta al minuto, salvo "forza").
 *  'revocato' -> parte l'evento. Restituisce lo stato, o null se non si e' chiesto o il server non ha risposto. */
export async function controllaDispositivo({ token, deviceId, api, forza = false, ora = () => Date.now() }) {
  if (!token || !deviceId || !api || typeof api.getStatoDispositivo !== 'function') return null;
  const adesso = ora();
  if (!forza && adesso - ultimoControllo < INTERVALLO_CONTROLLO_MS) return null;
  ultimoControllo = adesso;
  try {
    const risposta = await api.getStatoDispositivo(deviceId, token);
    const stato = risposta && typeof risposta.stato === 'string' ? risposta.stato : null;
    if (stato === 'revocato') segnalaDispositivoRevocato('controllo');
    return stato;
  } catch (e) {
    erroreDispositivoRevocato(e);
    return null;
  }
}

/** Prima della ricarica che segue l'uscita: la pagina di accesso deve spiegare che cosa e' successo. */
export function ricordaAvvisoScollegato() {
  try {
    sessionStorage.setItem(CHIAVE_AVVISO, '1');
  } catch (_) {
    /* senza memoria di sessione: niente messaggio, l'accesso funziona lo stesso */
  }
}

/** Dopo la ricarica: c'e' da mostrare il messaggio? Una volta sola. */
export function prendiAvvisoScollegato() {
  try {
    const c = sessionStorage.getItem(CHIAVE_AVVISO) === '1';
    sessionStorage.removeItem(CHIAVE_AVVISO);
    return c;
  } catch (_) {
    return false;
  }
}

/** Solo per le prove. */
export function _azzeraStatoDispositivo() {
  ultimoSegnale = -Infinity;
  ultimoControllo = 0;
}
