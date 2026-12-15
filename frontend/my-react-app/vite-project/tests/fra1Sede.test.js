// tests/fra1Sede.test.js  [palacan-fra1]
//
// I server sono a Francoforte (come il database): la privacy lo dice in tutte e 5 le lingue e i fly.toml lo chiedono.
// Se un giorno si cambia regione, questo test ricorda di cambiare anche il testo (deve dire sempre il vero).
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const testi = readFileSync('src/public/testiLegali.js', 'utf8');

describe('fra1 - sede dei server', () => {
  it('la privacy non nomina piu\' Parigi in nessuna lingua', () => {
    expect(testi).not.toMatch(/Fly\.io (in|a|à|en) (Paris|Parigi|París)/);
    expect(testi).not.toMatch(/\b(Parigi|París)\b/);
  });

  it('in ogni lingua: server e database nella stessa citta\' (Francoforte)', () => {
    expect(testi).toContain('both in Frankfurt (Germany)');
    expect(testi).toContain('entrambi a Francoforte (Germania)');
    expect(testi).toContain('tous deux à Francfort (Allemagne)');
    expect(testi).toContain('ambos en Fráncfort (Alemania)');
    expect(testi).toContain('beide in Frankfurt (Deutschland)');
  });

  it('fly.toml del sito e del backend: regione fra', () => {
    expect(readFileSync('fly.toml', 'utf8')).toMatch(/^primary_region = 'fra'/m);
    const backend = '../../../backend/fly.toml';  // nel repository pubblico del client il backend non c'e'
    if (existsSync(backend)) expect(readFileSync(backend, 'utf8')).toMatch(/^primary_region = "fra"/m);
  });
});
