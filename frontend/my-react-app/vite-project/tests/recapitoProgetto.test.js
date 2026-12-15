// tests/recapitoProgetto.test.js  [palacan-dic28]
//
// Un solo recapito per tutto (privacy, richieste sui dati, sicurezza): info@palacans.com, una casella del progetto.
// Mai un indirizzo personale: nessun gmail/outlook/... nei testi legali, in security.txt e nei file che il sito pubblica.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TITOLARE } from '../src/public/testiLegali';

const RECAPITO = 'info@palacans.com';
const PERSONALI = /@(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|libero|virgilio|tiscali|alice|tim|proton)\./i;

function file(cartella) {
  const tutti = [];
  for (const nome of readdirSync(cartella)) {
    const p = join(cartella, nome);
    if (statSync(p).isDirectory()) tutti.push(...file(p));
    else if (/\.(jsx?|mjs|json|txt|html|md)$/.test(nome)) tutti.push(p);
  }
  return tutti;
}

describe('recapito del progetto', () => {
  it('la Privacy usa info@palacans.com', () => {
    expect(TITOLARE.email).toBe(RECAPITO);
  });

  it('security.txt: prima l\'email del progetto, poi le segnalazioni private su GitHub', () => {
    const righe = readFileSync(join('public', '.well-known', 'security.txt'), 'utf8').split(/\r?\n/).filter((r) => r.startsWith('Contact:'));
    expect(righe[0]).toBe(`Contact: mailto:${RECAPITO}`);
    expect(righe[1]).toMatch(/^Contact: https:\/\/github\.com\/Sbirringa\/palacans-client\/security\/advisories\/new$/);
  });

  it('nessuna email personale nel sito e nei testi', () => {
    const trovati = [...file('src'), ...file('public')].filter((f) => PERSONALI.test(readFileSync(f, 'utf8')));
    expect(trovati).toEqual([]);
  });
});
