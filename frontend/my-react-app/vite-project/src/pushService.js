// src/pushService.js  [palacan-push1]
//
// Notifiche push: una SVEGLIA senza contenuto (public/sw.js mostra sempre "Hai un nuovo messaggio"). Si attivano solo
// con un tocco dell'utente (il browser chiede il permesso) e restano legate a questo dispositivo:
//   - preferenza sul dispositivo (palacan_notifiche_v1): "1" attive, "0" spente;
//   - a ogni accesso l'iscrizione si rinnova sul server (rinnovaIscrizione), una volta per pagina;
//   - all'uscita dall'account questo browser smette di ricevere le sveglie (togliIscrizioneDispositivo).
// La chiave pubblica VAPID arriva dal server (GET /push/chiave-pubblica): niente da mettere nella build.
// Su iPhone e iPad le notifiche esistono solo con Palacans aggiunta alla schermata Home (iOS 16.4 o successivo).

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');  // [palacan-t1] come apiService
const PREFERENZA = 'palacan_notifiche_v1';

let chiaveInMemoria = null;
let rinnovataPer = null;

export function preferenzaNotifiche() {
  try {
    return localStorage.getItem(PREFERENZA) === '1';
  } catch (_) {
    return false;
  }
}

function salvaPreferenza(attive) {
  try {
    localStorage.setItem(PREFERENZA, attive ? '1' : '0');
  } catch (_) { /* senza localStorage resta solo l'iscrizione del browser */ }
}

export function suIos() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
}

export function aperturaDaHome() {
  try {
    return Boolean((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
  } catch (_) {
    return false;
  }
}

function pushSupportate() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// 'serve-home' (iPhone/iPad fuori dalla schermata Home), 'non-supportate', 'negate', 'attive', 'spente'
export function statoNotifiche() {
  if (suIos() && !aperturaDaHome()) return 'serve-home';
  if (!pushSupportate()) return 'non-supportate';
  if (Notification.permission === 'denied') return 'negate';
  return Notification.permission === 'granted' && preferenzaNotifiche() ? 'attive' : 'spente';
}

function daBase64Url(testo) {
  const pieno = (testo + '='.repeat((4 - (testo.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const grezzo = atob(pieno);
  const out = new Uint8Array(grezzo.length);
  for (let i = 0; i < grezzo.length; i += 1) out[i] = grezzo.charCodeAt(i);
  return out;
}

function stessiByte(a, b) {
  if (!a || !b) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

export async function chiavePubblica() {
  if (chiaveInMemoria) return chiaveInMemoria;
  const r = await fetch(`${API_BASE_URL}/push/chiave-pubblica`);
  if (!r.ok) throw new Error(r.status === 404 ? 'push-non-configurate' : `chiave-${r.status}`);
  const { chiave } = await r.json();
  if (!chiave) throw new Error('push-non-configurate');
  chiaveInMemoria = chiave;
  return chiave;
}

// [palacan-ios1] registra il service worker (a ogni accesso, da App): cosi' e' gia' attivo quando si toccano le notifiche
export async function registraServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration('/')) || (await navigator.serviceWorker.register('/sw.js'));
  } catch (_) {
    return null;
  }
}

// [palacan-ios1] l'iscrizione chiede un service worker ATTIVO: appena registrato e' ancora "in installazione" e
// subscribe() falliva (per questo sul server c'erano 0 iscrizioni). Si aspetta navigator.serviceWorker.ready.
async function registrazione() {
  await registraServiceWorker();
  let timer = null;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, no) => { timer = setTimeout(() => no(new Error('service-worker-non-pronto')), 15000); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// L'iscrizione del browser con la chiave del server (se la chiave e' cambiata, se ne fa una nuova).
async function iscrizioneDelBrowser(reg) {
  const chiave = daBase64Url(await chiavePubblica());
  let iscrizione = await reg.pushManager.getSubscription();
  if (iscrizione && !stessiByte(iscrizione.options && iscrizione.options.applicationServerKey, chiave)) {
    await iscrizione.unsubscribe().catch(() => {});
    iscrizione = null;
  }
  return iscrizione || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chiave });
}

async function mandaAlServer(percorso, token, corpo) {
  const r = await fetch(`${API_BASE_URL}${percorso}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(corpo || {}),
  });
  if (!r.ok) throw new Error(`push-server-${r.status}`);
}

// [palacan-notifiche2] l'identificativo casuale di questo dispositivo (lo stesso del registro dei dispositivi): il server
// manda la notifica ai dispositivi NON collegati, anche se l'utente e' collegato da un altro
function dispositivoCorrente() {
  try {
    const id = localStorage.getItem('palacan_device_id');
    return id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
  } catch (_) {
    return null;
  }
}

function soloIndirizzoEChiavi(iscrizione) {
  const j = iscrizione.toJSON();
  const dispositivo = dispositivoCorrente();  // [palacan-notifiche2]
  return {
    endpoint: j.endpoint,
    keys: { p256dh: j.keys && j.keys.p256dh, auth: j.keys && j.keys.auth },
    ...(dispositivo ? { dispositivo } : {}),
  };
}

// Da chiamare SOLO dal tocco dell'utente (Safari chiede il permesso solo cosi'). Restituisce il nuovo stato.
export async function attivaNotifiche(token) {
  const stato = statoNotifiche();
  if (stato === 'serve-home' || stato === 'non-supportate' || stato === 'negate') return stato;
  const permesso = await Notification.requestPermission();
  if (permesso !== 'granted') return permesso === 'denied' ? 'negate' : 'spente';
  const reg = await registrazione();
  const iscrizione = await iscrizioneDelBrowser(reg);
  await mandaAlServer('/push/register', token, soloIndirizzoEChiavi(iscrizione));
  salvaPreferenza(true);
  return 'attive';
}

export async function disattivaNotifiche(token) {
  salvaPreferenza(false);
  if (!pushSupportate()) return 'spente';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const iscrizione = reg && await reg.pushManager.getSubscription();
  if (iscrizione) {
    if (token) await mandaAlServer('/push/unregister', token, { endpoint: iscrizione.endpoint }).catch(() => {});
    await iscrizione.unsubscribe().catch(() => {});
  }
  return statoNotifiche();
}

// A ogni accesso (una volta per pagina e per utente): se qui le notifiche sono attive, l'iscrizione torna sul server.
export async function rinnovaIscrizione(token, utente) {
  if (!token || !preferenzaNotifiche() || statoNotifiche() !== 'attive') return false;
  if (rinnovataPer === utente) return false;
  rinnovataPer = utente;
  try {
    const reg = await registrazione();
    const iscrizione = await iscrizioneDelBrowser(reg);
    await mandaAlServer('/push/register', token, soloIndirizzoEChiavi(iscrizione));
    return true;
  } catch (e) {
    rinnovataPer = null;
    return false;
  }
}

// Uscita dall'account: il server dimentica QUESTO browser (gli altri dispositivi restano). La preferenza resta:
// al prossimo accesso su questo dispositivo l'iscrizione torna da sola.
export async function togliIscrizioneDispositivo(token) {
  rinnovataPer = null;
  if (!token || !pushSupportate()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const iscrizione = reg && await reg.pushManager.getSubscription();
  if (!iscrizione) return;
  // l'iscrizione del browser resta (Safari ne crea una nuova solo da un tocco): il server smette di usarla
  await mandaAlServer('/push/unregister', token, { endpoint: iscrizione.endpoint }).catch(() => {});
}

// [palacan-notifiche3] notifica di PROVA verso questo dispositivo: il server la manda dopo qualche secondo (il tempo di
// bloccare lo schermo). { esito: 'programmata' | 'nessuna_iscrizione', tra_secondi }
export async function provaNotifica(token) {
  if (!token || !pushSupportate()) return { esito: 'nessuna_iscrizione' };
  const reg = await navigator.serviceWorker.getRegistration('/');
  const iscrizione = reg && await reg.pushManager.getSubscription();
  if (!iscrizione) return { esito: 'nessuna_iscrizione' };
  const r = await fetch(`${API_BASE_URL}/push/prova`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ endpoint: iscrizione.endpoint }),
  });
  if (!r.ok) throw new Error(`push-prova-${r.status}`);
  return r.json();
}

// [palacan-notifiche3] numero sull'icona: si azzera quando si apre Palacans (e quando torna in primo piano)
export async function azzeraBadge() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.clearAppBadge === 'function') await navigator.clearAppBadge();
  } catch (_) { /* non supportato */ }
  try {
    if (typeof caches !== 'undefined') await caches.delete('palacan-badge');
  } catch (_) { /* niente da azzerare */ }
}

export function installaAzzeraBadge() {
  if (typeof document === 'undefined') return;
  azzeraBadge();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') azzeraBadge(); });
}

// [palacan-notifiche3] stato delle notifiche su questo dispositivo nel pannello ?debug=1 (solo parole fisse)
export async function diagnosticaNotifiche(scrivi) {
  try {
    const permesso = typeof Notification !== 'undefined' ? Notification.permission : 'assente';
    let iscrizione = 'nessuna';
    if (pushSupportate()) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) {
        const host = String(new URL(sub.endpoint).hostname || '');
        iscrizione = /push\.apple\.com$/.test(host) ? 'apple' : /googleapis\.com$/.test(host) ? 'google'
          : /mozilla\.com$/.test(host) ? 'mozilla' : /windows\.com$/.test(host) ? 'microsoft' : 'altro';
      }
    }
    scrivi(`[DIAG] notifiche: stato=${statoNotifiche()} permesso=${permesso} preferenza=${preferenzaNotifiche() ? 'si' : 'no'} `
      + `iscrizione=${iscrizione} da_home=${aperturaDaHome() ? 'si' : 'no'}`);
  } catch (e) {
    scrivi(`[DIAG] notifiche: controllo non riuscito (${String((e && e.name) || 'errore').slice(0, 40)})`);
  }
}

// solo per le prove
export function _azzeraPerProve() {
  chiaveInMemoria = null;
  rinnovataPer = null;
}
