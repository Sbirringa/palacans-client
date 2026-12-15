// tests/kric1impImportCrypto.test.js  [palacan-kric1imp]
//
// Il 2026-12-13 kric1 chiamava segnaMembriLetti / segnaMembriNonLetti / membriNonLetti nel crypto layer senza
// importarle: i test unitari passavano, nell'app vera ReferenceError e nessun messaggio partiva (CI end-to-end rossa).
// Questa prova lo impedisce: ogni funzione dei moduli usati dalle eccezioni mirate, chiamata in App.jsx, e' importata.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const MODULI = ['controlliRicezione', 'garanziaMittente', 'garanziaDispositivi'];

function esportate(nome) {
  const p = `src/utils/${nome}.js`;
  if (!existsSync(p)) return [];
  return [...readFileSync(p, 'utf8').matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]);
}

const IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"][^'"]+['"];?/g;

function importate(app) {
  const nomi = new Set();
  for (const m of app.matchAll(IMPORT)) {
    for (const pezzo of m[1].split(',')) {
      const p = pezzo.trim();
      if (!p) continue;
      const parti = p.split(/\s+as\s+/);
      nomi.add((parti[1] || parti[0]).trim());
    }
  }
  return nomi;
}

describe('kric1imp - funzioni dei moduli di controllo usate in App.jsx: tutte importate', () => {
  it('nessuna chiamata senza import (prima: ReferenceError a runtime)', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    const corpo = app.replace(IMPORT, '');
    const presenti = importate(app);
    const mancanti = [];
    for (const modulo of MODULI) {
      for (const nome of esportate(modulo)) {
        if (!new RegExp(`(^|[^\\w$.])${nome}\\s*\\(`, 'm').test(corpo)) continue;
        if (!presenti.has(nome)) mancanti.push(`${modulo}.${nome}`);
      }
    }
    expect(mancanti).toEqual([]);
  });
});
