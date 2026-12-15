// tests/schermoStretto.test.js  [palacan-dic26]
//
// Sui telefoni stretti (320-360 px) la home non deve essere piu' larga dello schermo, in nessuna lingua. Prima, in
// tedesco e in francese, il pulsante "Die Nummern stimmen ueberein" della scheda di verifica non andava a capo e
// allargava tutta la sezione (17 px oltre lo schermo a 360 px).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const home = readFileSync(join('src', 'components', 'LandingPage.jsx'), 'utf8');
const esperienza = readFileSync(join('src', 'components', 'HomeExperience.jsx'), 'utf8');

describe('home su schermi stretti', () => {
  it('i pulsanti grandi vanno a capo sul telefono, non sul computer', () => {
    expect(esperienza).toContain('inline-flex items-center justify-center text-center sm:whitespace-nowrap rounded-full px-5 py-3 text-[14px] sm:px-7');  // [palacan-dic29] piu' piccoli sul telefono
    expect(esperienza).not.toContain('inline-flex items-center justify-center whitespace-nowrap rounded-full px-7');
  });

  it('la sezione della verifica non si allarga oltre lo schermo', () => {
    expect(home).toContain('mx-auto grid max-w-5xl grid-cols-1 items-center gap-12 px-6');
    expect(home).toContain('className="flex min-w-0 flex-col gap-7 rounded-[28px] p-6 sm:p-8"');
  });
});
