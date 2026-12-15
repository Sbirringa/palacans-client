import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// vitest.config.js — configurazione separata da vite.config.js apposta,
// cosi' i test non dipendono dal plugin viteStaticCopy (pensato per il
// build vero, copia il file .wasm nella cartella dist di un server web
// reale - inutile e fuorviante per i test, dove il file WASM viene
// caricato direttamente dal disco tramite tests/setup.js).
export default defineConfig({
  plugins: [react()],
  define: {
    global: 'window',
  },
  test: {
    environment: 'jsdom', // serve per window/localStorage, usati da olmService.js
    setupFiles: ['./tests/setup.js'],
    globals: true,
    // [palacan-vitest2] vmThreads: tutti i test in circa 40 secondi invece di 9 minuti (crypto.subtle da
    // tests/setupCrypto.js). testTimeout piu' largo: sotto carico il primo render di una pagina passava i 5 s.
    pool: 'vmThreads',
    testTimeout: 15000,
  },
})