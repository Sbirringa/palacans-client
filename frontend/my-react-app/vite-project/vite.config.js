import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { configurazionePubblica } from './sicurezza/configurazione.mjs'  // [palacan-l1b] build da valori pubblici
import { impronteBuild } from './sicurezza/impronte.mjs'  // [palacan-l1b] elenco delle impronte di ogni file
import { intestazioniNginx } from './sicurezza/intestazioni.mjs'  // [palacan-l1a] CSP e intestazioni per nginx, a ogni build
import { nessunPannello } from './sicurezza/nessunPannello.mjs'  // [palacan-v1b] pannello personale mai nel sito

// https://vitejs.dev/config/
// [palacan-vodozemac] Il motore crittografico (src/crypto/pkg/palacan_crypto_bg.wasm) lo include Vite da solo nel
// build, perche' il modulo lo carica con new URL(..., import.meta.url): non serve piu' copiare olm.wasm a mano.
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    configurazionePubblica(),  // [palacan-l1b] per la build valgono sicurezza/configurazione-pubblica.json, non i .env
    impronteBuild(),  // [palacan-l1b] scrive dist/palacan-impronte.json
    intestazioniNginx(),  // [palacan-l1a] scrive dist/palacan-intestazioni.conf e dist/palacan-csp.conf
    nessunPannello(),  // [palacan-v1b] la build si ferma se il pannello personale finisce nel sito
  ],
  // --- FIX DEFINITIVO PER I PERCORSI DEI FILE ---
  base: '/',
  // ✅ FIX PER COMPATIBILITÀ: Alcune librerie crittografiche cercano 'global'
  define: {
    global: 'globalThis',  // [palacan-vocevideo1] era 'window': nella pagina e' lo stesso, ma in un worker 'window' non esiste
  },
  // [palacan-liste_locali] Solo nella build di produzione ("vite build"): si tolgono dal codice i messaggi di console (log, info,
  // debug, warn, trace), che contengono identificativi di stanze e sessioni. Restano i console.error. In sviluppo,
  // nei test e nelle prove end-to-end (che girano con "npm run dev") la console resta com'e'.
  esbuild: command === 'build'
    ? { pure: ['console.log', 'console.info', 'console.debug', 'console.warn', 'console.trace'] }
    : undefined,
  build: {
    // Ottimizzazione: assicura che i file grandi non vengano spezzati male
    chunkSizeWarningLimit: 1000,
    // [palacan-bundle1] librerie in file separati: cambiano di rado, il browser le tiene in cache tra un rilascio e l'altro
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return 'librerie-react';
          if (/[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'librerie-animazioni';
          if (/[\\/]node_modules[\\/](i18next|react-i18next|i18next-[^\\/]+)[\\/]/.test(id)) return 'librerie-lingue';
          if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return 'librerie-icone';
          return undefined;
        },
      },
    },
  }
}))
