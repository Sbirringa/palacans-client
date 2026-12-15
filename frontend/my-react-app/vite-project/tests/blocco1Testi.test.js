// tests/blocco1Testi.test.js  [palacan-blocco1]
// Schermata di blocco: frase breve e professionale, in 5 lingue.
import { describe, it, expect } from 'vitest';
import { TESTI_BLOCCO } from '../src/components/testiBlocco.js';

describe('blocco1 - testi della schermata di blocco', () => {
  it('frase breve in tutte le lingue', () => {
    expect(TESTI_BLOCCO.it.text).toBe('Bloccato dopo 30 minuti di inattività. Inserisci la password per continuare.');
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      expect(TESTI_BLOCCO[lingua].text.length).toBeLessThan(90);
      expect(TESTI_BLOCCO[lingua].text).toMatch(/30/);
    }
  });
});
