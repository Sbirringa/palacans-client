// tests/diag4ChatRifiutata.test.js  [palacan-diag4]
// L'iPhone ha una chat privata rifiutata (403) a ogni elenco: la diagnostica dice QUALE (ultime 4 cifre), per
// confrontarla con le chat del server. Da togliere prima del lancio insieme alle altre righe [DIAG].
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-diag4] chat privata rifiutata', () => {
  it('la riga di diagnostica dice solo le ultime 4 cifre della chat e il codice', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/apiService.js'), 'utf8');
    expect(testo).toContain('[DIAG] chat privata rifiutata: ...${String(id).slice(-4)} codice=${codice}');
  });
});
