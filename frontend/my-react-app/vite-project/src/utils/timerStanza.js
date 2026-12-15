// src/utils/timerStanza.js  [palacan-autoelim]
//
// Timer di auto-cancellazione dei messaggi di una chat (solo chat non aziendali). Funzioni pure e verificabili, usate dal
// pannello "Auto-cancellazione" (pages/Dashboard.jsx):
//   - minutiTimer: valore valido (intero > 0) oppure null ("Mai");
//   - salvaTimerStanza: lo salva sul server (chat privata con il gettone di stanza, altrimenti come prima) e restituisce
//     il valore che il server ha davvero salvato; se il server rifiuta, l'errore si propaga (chi chiama lo mostra);
//   - timerDellaStanza: il valore da mostrare, con quello appena salvato su questo dispositivo se c'e'.
import * as apiService from '../apiService';

export function minutiTimer(valore) {
  const n = Number(valore);
  return valore !== null && valore !== undefined && valore !== '' && Number.isInteger(n) && n > 0 ? n : null;
}

const idStanza = (id) => String(id ?? '').trim();

// [palacan-autoelim2] Timer salvato da questo dispositivo in questa sessione: vale subito anche per la scadenza dei
// messaggi sul dispositivo (App.jsx), senza aspettare che l'elenco delle chat si ricarichi.
export const EVENTO_TIMER = 'palacan:timer-stanza';
const ricordati = new Map();

export function ricordaTimer(roomId, minuti) {
  const id = idStanza(roomId);
  if (!id) return;
  ricordati.set(id, minutiTimer(minuti));
  try {
    window.dispatchEvent(new CustomEvent(EVENTO_TIMER, { detail: { stanza: id } }));
  } catch (_) {
    /* ambiente senza window (prove) */
  }
}

/** Timer in vigore per la chat "room": quello appena salvato qui, altrimenti quello che dice il server. */
export function timerAttivo(room) {
  const id = idStanza(room && room.id);
  if (id && ricordati.has(id)) return ricordati.get(id);
  return minutiTimer(room ? (room.auto_delete_after_minutes ?? room.autoDeleteAfterMinutes) : null);
}

export function _azzeraTimerRicordati() {
  ricordati.clear();
}

export async function salvaTimerStanza(roomId, minuti, token, api = apiService) {
  const id = idStanza(roomId);
  if (!id) throw new Error('stanza mancante');
  const voluto = minutiTimer(minuti);
  const risposta = await api.setAutoDeleteTimer(id, voluto, token);
  const salvato = risposta && typeof risposta === 'object' && Object.prototype.hasOwnProperty.call(risposta, 'auto_delete_after_minutes')
    ? minutiTimer(risposta.auto_delete_after_minutes)
    : voluto;
  ricordaTimer(id, salvato);  // [palacan-autoelim2]
  return salvato;
}

export function timerDellaStanza(room, salvati = {}) {
  const id = idStanza(room && room.id);
  if (id && salvati && Object.prototype.hasOwnProperty.call(salvati, id)) return salvati[id];
  return minutiTimer(room ? (room.auto_delete_after_minutes ?? room.autoDeleteAfterMinutes) : null);
}
