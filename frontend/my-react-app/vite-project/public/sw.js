// public/sw.js
//
// Palacans - service worker delle notifiche push (metadati fase 2d).
//
// La push e' solo una "sveglia": il server invia sempre lo stesso contenuto, senza nomi,
// stanze, anteprime o indirizzi. [palacan-chiamate2] Del contenuto legge SOLO il tipo (sveglia, chiamata,
// chiamata finita: tre valori fissi), nient'altro; mostra un
// testo neutro nella lingua del dispositivo. I messaggi veri si scaricano e si decifrano
// nell'app, sul dispositivo. Tutte le notifiche usano la stessa etichetta: piu' messaggi
// si accorpano in una sola, cosi' la schermata di blocco non rivela quanti ne sono arrivati.

/* eslint-disable no-restricted-globals */

const TESTI = {
  it: 'Hai un nuovo messaggio',
  en: 'You have a new message',
  es: 'Tienes un mensaje nuevo',
  fr: 'Vous avez un nouveau message',
  de: 'Du hast eine neue Nachricht',
};

function testoNeutro() {
  const lingua = String((self.navigator && self.navigator.language) || 'en').slice(0, 2).toLowerCase();
  return TESTI[lingua] || TESTI.en;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// [palacan-chiamate2] dal contenuto si legge SOLO il tipo, uno di tre valori fissi: "sveglia" (messaggi), "chiamata"
// (chiamata in arrivo), "chiamata_finita" (chi chiamava ha riattaccato). Niente nomi, chat o testi: il testo lo sceglie
// questo file, nella lingua del dispositivo. Qualunque altra cosa vale come "sveglia".
const TESTI_CHIAMATA = {
  it: 'Chiamata in arrivo',
  en: 'Incoming call',
  es: 'Llamada entrante',
  fr: 'Appel entrant',
  de: 'Eingehender Anruf',
};
const TESTI_PERSA = {
  it: 'Chiamata persa',
  en: 'Missed call',
  es: 'Llamada perdida',
  fr: 'Appel manqué',
  de: 'Verpasster Anruf',
};

// [palacan-notifiche3] notifica di prova chiesta dalle impostazioni
const TESTI_PROVA = {
  it: 'Notifica di prova: funziona',
  en: 'Test notification: it works',
  es: 'Notificación de prueba: funciona',
  fr: 'Notification de test : ça marche',
  de: 'Testbenachrichtigung: funktioniert',
};

// [palacan-notifiche3] numero sull'icona (come le altre app): quante sveglie sono arrivate da quando si e' aperta
// Palacans l'ultima volta. Solo sul dispositivo; l'app lo azzera quando si apre (pushService.azzeraBadge).
const CACHE_BADGE = 'palacan-badge';
async function aumentaBadge() {
  try {
    const archivio = await caches.open(CACHE_BADGE);
    const prima = await archivio.match('/badge');
    const n = (prima ? Number(await prima.text()) || 0 : 0) + 1;
    await archivio.put('/badge', new Response(String(n)));
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') await self.navigator.setAppBadge(n);
  } catch (_) { /* senza numero: la notifica arriva comunque */ }
}

// [palacan-notifiche6] su iPhone la seconda riga "from Palacans" la aggiunge SEMPRE iOS alle app dalla Home (non si puo'
// togliere): con il titolo "Palacans" si leggeva "Palacans / from Palacans". Ora il titolo e' il messaggio e sotto
// un invito breve.
const TESTI_LEGGI = {
  it: 'Tocca per leggerlo',
  en: 'Tap to read it',
  es: 'Toca para leerlo',
  fr: 'Touchez pour le lire',
  de: 'Tippe zum Lesen',
};
const TESTI_RISPONDI = {
  it: 'Tocca per rispondere',
  en: 'Tap to answer',
  es: 'Toca para responder',
  fr: 'Touchez pour répondre',
  de: 'Tippe zum Annehmen',
};

function nellaLingua(testi) {
  const lingua = String((self.navigator && self.navigator.language) || 'en').slice(0, 2).toLowerCase();
  return testi[lingua] || testi.en;
}

const CHIAMATA_VALIDA_S = 60;  // [palacan-notifiche9] oltre questo, "Chiamata persa"

function tipoDellaPush(event) {
  try {
    const dati = event.data ? event.data.json() : null;
    const tipo = dati && dati.tipo;
    // [palacan-notifiche9] tutte le sveglie restano in attesa fino a 24 ore (dall'esterno devono sembrare identiche):
    // una chiamata arrivata in ritardo (telefono spento o senza rete) e' una chiamata persa, non una in arrivo.
    // L'ora di invio "t" viaggia solo dentro il contenuto cifrato.
    if (tipo === 'chiamata' && typeof dati.t === 'number' && Date.now() / 1000 - dati.t > CHIAMATA_VALIDA_S) return 'chiamata_finita';
    return tipo === 'chiamata' || tipo === 'chiamata_finita' || tipo === 'prova' ? tipo : 'sveglia';  // [palacan-notifiche3] prova
  } catch (_) {
    return 'sveglia';
  }
}

self.addEventListener('push', (event) => {
  const tipo = tipoDellaPush(event);
  const comune = { icon: '/icon-192.png', badge: '/icon-192.png', data: { url: '/' } };
  let options;
  let titolo;  // [palacan-notifiche6] il titolo e' il messaggio (iOS aggiunge da solo "from Palacans")
  if (tipo === 'chiamata') {
    // resta sullo schermo finche' la si tocca; ogni nuova sveglia della stessa chiamata suona di nuovo
    titolo = nellaLingua(TESTI_CHIAMATA);
    options = { ...comune, body: nellaLingua(TESTI_RISPONDI), tag: 'palacan-chiamata', renotify: true,
      requireInteraction: true, vibrate: [400, 200, 400, 200, 400] };
  } else if (tipo === 'chiamata_finita') {
    // prende il posto di "Chiamata in arrivo" (stessa etichetta), senza suonare
    titolo = nellaLingua(TESTI_PERSA);
    options = { ...comune, body: '', tag: 'palacan-chiamata', renotify: false, silent: true };
  } else if (tipo === 'prova') {  // [palacan-notifiche3]
    titolo = nellaLingua(TESTI_PROVA);
    options = { ...comune, body: '', tag: 'palacan-prova', renotify: true };
  } else {
    // [palacan-notifiche3] renotify: con la stessa etichetta una notifica gia' sullo schermo veniva sostituita SENZA
    // suono ne' avviso: sul telefono bloccato sembrava che non arrivasse niente. Resta una sola (non si vede quante).
    titolo = testoNeutro();
    options = { ...comune, body: nellaLingua(TESTI_LEGGI), tag: 'palacan-nuovo', renotify: true };
  }
  event.waitUntil(Promise.all([
    self.registration.showNotification(titolo, options),
    tipo === 'sveglia' ? aumentaBadge() : Promise.resolve(),  // [palacan-notifiche3] numero sull'icona
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    }),
  );
});
