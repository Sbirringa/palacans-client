import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { BrowserRouter } from 'react-router-dom';
import './App.css';
// FONT GEIST (Fontsource)
import '@fontsource/geist-sans/400.css';
import '@fontsource/geist-sans/500.css';
import '@fontsource/geist-sans/600.css';
import '@fontsource/geist-sans/700.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
// FIX (privacy): Space Grotesk/Inter/IBM Plex Mono scaricati anche loro
// in locale (Fontsource), stessi pesi richiesti prima a Google Fonts
// via <link> in index.html (vedi tailwind.config.js: font-sans=Inter,
// font-display=Space Grotesk, font-mono=IBM Plex Mono) - stesso
// aspetto grafico, zero richieste esterne a Google.
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
// TRADUZIONI (i18next) - va inizializzato prima di renderizzare l'app
import './i18n';
import './styles/ct-animations.css';
import { installaRicaricaSeRipresa } from './utils/paginaRipresa';  // [palacan-mobile1]
import { installaAzzeraBadge, diagnosticaNotifiche } from './pushService';  // [palacan-notifiche3]
import { diagnostica as scriviDiagnostica } from './utils/diagnostica';  // [palacan-notifiche3]
import { diagnosticaMemoria } from './utils/memoriaDispositivo';  // [palacan-backup1]
import { mostraRegistroOlm } from './utils/registroOlm';  // [palacan-olm1]

installaRicaricaSeRipresa();  // [palacan-mobile1] pagina ripresa dalla cache del browser: si ricarica, mai una fotografia vecchia
installaAzzeraBadge();  // [palacan-notifiche3] numero sull'icona azzerato quando si apre Palacans
diagnosticaNotifiche(scriviDiagnostica);  // [palacan-notifiche3] stato delle notifiche nel pannello ?debug=1
diagnosticaMemoria();  // [palacan-backup1] spazio usato e memoria piena (solo numeri, pannello ?debug=1)
mostraRegistroOlm();  // [palacan-olm1] le ultime righe del registro dell'account Olm nel pannello ?debug=1

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
