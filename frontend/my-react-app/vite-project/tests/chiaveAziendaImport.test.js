// tests/chiaveAziendaImport.test.js  [palacan-chiaveaz3c]
//
// La chiave dell'azienda non deve entrare nel caricamento di apiService (giro di import) e non deve leggere niente dei
// moduli che usa mentre si carica: cosi' i test che sostituiscono busta, buste o cronologia con versioni ridotte non si
// rompono. Visto il 16/12: 3 file di test e 2 test fallivano per questo.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/utils/busta', () => ({}));
vi.mock('../src/utils/busteSigillate', () => ({}));
vi.mock('../src/utils/cronologiaLocale', () => ({}));

describe('chiave dell\'azienda: caricamento senza effetti (A1.2b-bis)', () => {
  it('si carica anche con busta, buste e cronologia sostituite da moduli vuoti', async () => {
    const C = await import('../src/utils/chiaveAzienda');
    expect(C.eNomeCifrato('pn1:' + 'a'.repeat(16) + ':' + 'A'.repeat(40))).toBe(true);
  });

  it('apiService non importa i nomi aziendali al caricamento', () => {
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).not.toMatch(/^import [^\n]*nomiAziendaliApp/m);
    expect(api).toContain("const nomiAziendali = () => import('./utils/nomiAziendaliApp');");
    const chiave = readFileSync('src/utils/chiaveAzienda.js', 'utf8');
    expect(chiave).not.toMatch(/^import \{[^}]*\} from '\.\/(busta|busteSigillate|cronologiaLocale)';/m);
  });
});
