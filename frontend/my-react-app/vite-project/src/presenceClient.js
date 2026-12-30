/**
 * presenceClient.js
 *
 * Canale WebSocket di PRESENZA: UNA sola connessione per tutta la sessione
 * utente (login → logout), indipendente da quale/quante stanze sono aperte.
 * Punta al nuovo endpoint backend /ws/presence/{token} (vedi main.py +
 * ws_manager.ConnectionManager.connect_presence/disconnect_presence).
 *
 * Deliberatamente NON gestisce to_device/room_encrypted/message: il server,
 * su questo canale, accetta in ingresso solo messaggi { type: 'ping' } di
 * heartbeat e risponde { type: 'pong' }. Tutta la logica Olm/Megolm resta
 * sull'unico socket di stanza esistente (wsClient.js) — questo file non
 * importa né tocca nulla legato a olmService.
 *
 * Stesso pattern di riconnessione di wsClient.js (backoff esponenziale con
 * jitter + heartbeat con timeout), riusando la sua getWsBaseUrl() esportata
 * per costruire l'URL ws:///wss:// da API_URL, così la logica non è
 * duplicata in due file (se cambia come viene gestito API_URL, va
 * aggiornata in un solo posto). A differenza di wsClient.js, qui non esiste
 * nessuna coda messaggi per stanza: l'unico messaggio che il client invia è
 * il ping.
 */

import { getWsBaseUrl } from './wsClient';
import { messaggioDispositivi } from './utils/statoDispositivo';  // [palacan-disp2]

const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30000;
const HEARTBEAT_INTERVAL_MS = 15000;
const HEARTBEAT_TIMEOUT_MS = 10000;

let ws = null;
let reconnectAttempt = 0;
let reconnectTimeout = null;
let heartbeatInterval = null;
let heartbeatTimeout = null;
let currentToken = null;
let currentCallbacks = {};
let manuallyClosed = true;
// [palacan-notifiche2] il server ha rifiutato l'accesso (codice 1008: sessione scaduta, chiusa o revocata). Prima si
// riprovava all'infinito ogni pochi secondi con lo stesso accesso non valido (decine di righe al minuto nei log del
// server). Ora: due nuovi tentativi lenti (1 e 5 minuti), poi basta finche' l'app non richiama connectPresence
// (nuovo accesso o ritorno in primo piano).
const CHIUSURA_RIFIUTATO = 1008;
const ATTESE_DOPO_RIFIUTO_MS = [60000, 300000];
let rifiuti = 0;

// [palacan-uscita2] il server ha chiuso l'accesso (blocco dal pannello, sospensione) o l'ha rifiutato: App controlla subito
// se la sessione vale ancora. Prima l'ordine "force_reauth" non lo ascoltava nessuno e la persona bloccata usciva solo alla
// prima richiesta fatta per altri motivi, anche mezzo minuto dopo.
const segnalaAccessoRifiutato = () => {
  try { window.dispatchEvent(new CustomEvent('palacan:accesso-rifiutato')); } catch (_) { /* mai bloccante */ }
};

// [palacan-notifiche2] identificativo casuale di questo dispositivo (lo stesso del registro dei dispositivi): il server
// sa quali dispositivi sono collegati e manda la notifica push agli altri. Solo se esiste gia', mai creato qui.
// [palacan-notifiche5] il server deve sapere se l'app e' davanti all'utente: con lo schermo spento o in un'altra app la
// notifica deve partire anche se il collegamento risulta ancora aperto (iPhone lo sospende senza chiuderlo).
function inPrimoPiano() {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

export function segnalaVisibilita(visibile = inPrimoPiano()) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify({ type: 'visibilita', visibile: Boolean(visibile) }));
    return true;
  } catch (_) {
    return false;
  }
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  // registrato prima dei gestori dell'app: parte PRIMA che l'app chiuda il canale andando in sottofondo
  document.addEventListener('visibilitychange', () => { segnalaVisibilita(); });
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { segnalaVisibilita(false); });
}

function dispositivoCorrente() {
  try {
    const id = localStorage.getItem('palacan_device_id');
    return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
  } catch (_) {
    return null;
  }
}

const clearHeartbeatTimers = () => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  if (heartbeatTimeout) {
    clearTimeout(heartbeatTimeout);
    heartbeatTimeout = null;
  }
};

const startHeartbeat = () => {
  clearHeartbeatTimers();

  heartbeatInterval = setInterval(() => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    try {
      ws.send(JSON.stringify({ type: 'ping' }));
    } catch (e) {
      console.error('❌ Presence ping fallito:', e);
    }

    // Se non arriva un pong entro il timeout, forziamo la riconnessione:
    // il socket potrebbe essere "morto" senza che onclose sia ancora
    // scattato (es. cambio di rete, sleep del dispositivo).
    heartbeatTimeout = setTimeout(() => {
      console.warn('⚠️ Presence heartbeat timeout, forzo riconnessione');
      try {
        ws?.close();
      } catch (_) {}
    }, HEARTBEAT_TIMEOUT_MS);
  }, HEARTBEAT_INTERVAL_MS);
};

const scheduleReconnect = () => {
  if (manuallyClosed || !currentToken) return;

  const delay = Math.min(
    RECONNECT_BASE_DELAY_MS * 2 ** reconnectAttempt,
    RECONNECT_MAX_DELAY_MS
  );
  const jitter = Math.random() * 0.3 * delay;

  reconnectAttempt += 1;

  reconnectTimeout = setTimeout(() => {
    openSocket(currentToken, currentCallbacks);
  }, delay + jitter);
};

function openSocket(token, callbacks) {
  currentToken = token;
  currentCallbacks = callbacks || {};

  const base = getWsBaseUrl();
  const url = `${base}/ws/presence`;

  try {
    ws = new WebSocket(url);
  } catch (e) {
    console.error('❌ Presence WS creation failed:', e);
    scheduleReconnect();
    return;
  }

  const sock = ws;  // [palacan-l2] QUESTA connessione: i gestori di una connessione vecchia non toccano quella nuova
  sock.onopen = () => {
    if (ws !== sock) {  // [palacan-l2] nel frattempo se n'e' aperta un'altra (rientro in primo piano): questa non serve
      try { sock.close(); } catch (_) { /* gia' chiusa */ }
      return;
    }
    // [palacan-notifiche2] i tentativi si azzerano solo quando il server risponde (accesso accettato), non all'apertura:
    // un server che accetta e poi chiude subito faceva riprovare ogni secondo

    // Fix sicurezza: il token non viaggia piu' nell'URL - va mandato
    // come primo messaggio, il server lo aspetta prima di autenticare.
    try {
      const dispositivo = dispositivoCorrente();  // [palacan-notifiche2]
      sock.send(JSON.stringify(dispositivo ? { type: 'auth', token, dispositivo } : { type: 'auth', token }));
      sock.send(JSON.stringify({ type: 'visibilita', visibile: inPrimoPiano() }));  // [palacan-notifiche5] [palacan-l2] sock
    } catch (e) {
      console.error('❌ Presence auth send fallito:', e);
    }

    startHeartbeat();
    console.log('🟢 Presence channel connesso');
    currentCallbacks.onOpen?.();
  };

  ws.onmessage = (event) => {
    let data;
    try {
      data = JSON.parse(event.data);
    } catch (_) {
      return;
    }

    reconnectAttempt = 0;  // [palacan-notifiche2] il server risponde: accesso accettato
    rifiuti = 0;

    // Il pong resetta solo il timeout dell'heartbeat, non viene mai
    // propagato al chiamante: non è un evento contatto.
    if (data?.type === 'pong') {
      if (heartbeatTimeout) {
        clearTimeout(heartbeatTimeout);
        heartbeatTimeout = null;
      }
      return;
    }

    // [palacan-disp2] un dispositivo dell'account e' stato revocato: se e' questo ci si scollega, altrimenti si aggiorna
    // l'elenco "I miei dispositivi". Non va ai gestori dell'app (non e' un messaggio di chat).
    try {
      if (messaggioDispositivi(data, dispositivoCorrente())) return;
    } catch (_) {
      /* mai bloccante */
    }

    if (data?.type === 'force_reauth') {  // [palacan-uscita2]
      segnalaAccessoRifiutato();
      return;
    }

    // [palacan-m6c] conferma di consegna (ack): con la chat privata anonima arriva qui; va anche al gestore della chat
    if (data?.type === 'ack' && gestoreConferme) {
      try {
        gestoreConferme(data);
      } catch (_) {
        /* mai bloccante */
      }
    }
    currentCallbacks.onMessage?.(data);
  };

  ws.onerror = (e) => {
    console.error('❌ Presence WS error:', e);
  };

  sock.onclose = (evento) => {
    // [palacan-l2] la chiusura (anche in ritardo) di una connessione VECCHIA non azzera quella nuova e non ne apre
    // un'altra: prima "Presence auth send fallito ... reading 'send'" e una terza connessione per niente
    if (ws !== sock) return;
    clearHeartbeatTimers();
    ws = null;

    // [palacan-notifiche2] accesso rifiutato dal server: niente raffica di tentativi con lo stesso accesso
    if (!manuallyClosed && evento && evento.code === CHIUSURA_RIFIUTATO) {
      segnalaAccessoRifiutato();  // [palacan-uscita2]
      const attesa = ATTESE_DOPO_RIFIUTO_MS[rifiuti];
      rifiuti += 1;
      if (attesa === undefined || !currentToken) {
        console.warn('⚠️ Presence: accesso rifiutato dal server, nessun altro tentativo fino al prossimo accesso');
        return;
      }
      console.warn(`⚠️ Presence: accesso rifiutato dal server, nuovo tentativo tra ${Math.round(attesa / 1000)} s`);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      reconnectTimeout = setTimeout(() => {
        reconnectTimeout = null;
        if (!manuallyClosed && currentToken) openSocket(currentToken, currentCallbacks);
      }, attesa);
      return;
    }

    if (!manuallyClosed) {
      console.warn('⚠️ Presence channel disconnesso, riprogrammo riconnessione');
      scheduleReconnect();
    }
  };
}

/**
 * Apre il canale di presenza per la sessione corrente. Se una connessione
 * era già aperta (es. cambio account senza refresh pagina), la chiude
 * prima di aprirne una nuova.
 *
 * callbacks:
 *   onOpen: () => void
 *   onMessage: (data: object) => void   // mai chiamata per { type: 'pong' }
 */
export function connectPresence(token, callbacks = {}) {
  if (!token) return;

  if (ws) {
    disconnectPresence();
  }

  manuallyClosed = false;
  reconnectAttempt = 0;
  rifiuti = 0;  // [palacan-notifiche2] nuovo accesso o ritorno in primo piano: si riprova da capo

  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  openSocket(token, callbacks);
}

/**
 * Chiude il canale di presenza in modo esplicito e disattiva la
 * riconnessione automatica finché non si richiama connectPresence().
 */
/**
 * Restituisce true se il canale di presenza e' attualmente connesso e
 * pronto (WebSocket.OPEN). Serve a chi vuole forzare una riconnessione
 * SOLO se davvero necessaria, evitando di buttare giu' e ricostruire una
 * connessione gia' sana (causa di una tempesta di riconnessioni se
 * chiamato troppo spesso, es. da un listener visibilitychange che scatta
 * piu' volte del previsto su alcuni browser mobili).
 */
export function isPresenceConnected() {
  return ws !== null && ws.readyState === WebSocket.OPEN;
}

export function disconnectPresence() {
  manuallyClosed = true;
  currentToken = null;
  currentCallbacks = {};

  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  clearHeartbeatTimers();

  if (ws) {
    try {
      ws.close();
    } catch (_) {}
    ws = null;
  }
}

/**
 * [palacan-m6a5d2a] Manda un messaggio sul canale di presenza (oggi: la conferma di una busta aperta senza nessuna chat
 * aperta). true se e' partito; false se il canale non e' aperto (il server riconsegnera' la busta).
 */
export function inviaSuPresenza(messaggio) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !messaggio || typeof messaggio !== 'object') return false;
  try {
    ws.send(JSON.stringify(messaggio));
    return true;
  } catch (_) {
    return false;
  }
}

// [palacan-m6c] chi riceve le conferme arrivate dalla presenza (wsClient: il gestore della chat aperta)
// var senza valore iniziale: wsClient puo' impostarlo prima che questo modulo finisca di caricarsi (import circolare)
var gestoreConferme;  // eslint-disable-line no-var
export function impostaGestoreConferme(fn) {
  gestoreConferme = typeof fn === 'function' ? fn : null;
}
