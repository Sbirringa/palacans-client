// tests/ospiti3Pannello.test.js  [palacan-ospiti3]
// Pannello Ospiti: regole ed elenco si caricano ognuno per conto suo; se le regole non arrivano, il pannello dice che non
// riesce a leggerle (mai "la licenza non prevede ospiti", che sarebbe falso).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { testiOspitiAdmin } from '../src/admin/testiOspitiAdmin.js';

describe('ospiti3 - pannello Ospiti', () => {
  const p = readFileSync('src/admin/OspitiPanel.jsx', 'utf8');
  it('regole ed elenco indipendenti', () => {
    expect(p).toContain('Promise.allSettled([apiService.getRegoleOspiti(authToken), apiService.getInvitiOspiti(authToken)])');
    expect(p).not.toContain('await Promise.all([apiService.getRegoleOspiti');
  });
  it('se non arrivano: un messaggio vero', () => {
    expect(p).toContain('{erroreRegole && !regole ? t.erroreLettura : t.nessunOspite}');
    expect(p).toContain('{erroreElenco ? t.erroreLettura : t.vuoto}');
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      expect(testiOspitiAdmin(lingua).erroreLettura, lingua).toContain('↻');
    }
  });
});
