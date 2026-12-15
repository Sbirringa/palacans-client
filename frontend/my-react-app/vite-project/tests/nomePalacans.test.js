// tests/nomePalacans.test.js  [palacan-dic23]
//
// Il nome dell'app e' "Palacans" (dominio palacans.com). Si prova che:
//   - nei testi che l'utente vede (5 lingue, pagine, invito, blocco, legali, titolo della scheda, notifiche,
//     estensione) il vecchio nome "Palacan" non c'e' piu';
//   - il titolo animato della home compone PALACANS;
//   - le etichette INTERNE restano quelle di prima (cambiarle romperebbe chiavi, backup, sessioni e impostazioni
//     salvate): la lingua scelta (palacan_lang), gli eventi 'palacan:...', il modulo palacan_crypto.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const leggi = (...p) => readFileSync(join(...p), 'utf8');
// il vecchio nome come parola intera (le etichette interne sono minuscole o attaccate ad altro: non contano)
const VECCHIO = /(?<![A-Za-z0-9_./\\[-])(Palacan|PALACAN)(?![A-Za-z0-9_-]|\.[A-Za-z])/;

const VISIBILI = [
  'index.html',
  'public/sw.js',
  'estensione/manifest.json',
  'estensione/popup.html',
  'estensione/sfondo.js',
  'src/locales/en.json',
  'src/locales/it.json',
  'src/locales/fr.json',
  'src/locales/es.json',
  'src/locales/de.json',
  'src/components/testiHome.js',
  'src/components/testiInvito.js',
  'src/components/testiBlocco.js',
  'src/components/palacanBrand.jsx',
  'src/components/LandingPage.jsx',
  'src/public/PublicLayout.jsx',
  'src/public/testiLegali.js',
  'src/public/testiPagine.js',
  'src/public/testiScene.js',
];

describe('nome Palacans', () => {
  it.each(VISIBILI)('%s: niente piu\' "Palacan", c\'e\' "Palacans"', (file) => {
    const testo = leggi(file);
    const vecchio = testo.split('\n').find((r) => VECCHIO.test(r));
    expect(vecchio, file).toBeUndefined();
    expect(/Palacans|PALACANS/.test(testo), file).toBe(true);
  });

  it('il titolo della scheda e il titolo animato', () => {
    expect(leggi('index.html')).toContain('<title>Palacans | Private conversations</title>');
    const marchio = leggi('src', 'components', 'palacanBrand.jsx');
    expect(marchio).toContain("const parola = 'PALACANS';");
    expect(marchio).toContain('aria-label="PALACANS"');
  });

  it('le etichette interne non cambiano', () => {
    expect(leggi('src', 'i18n.js')).toContain('palacan_lang');
    expect(leggi('src', 'utils', 'reazioni.js')).toContain("'palacan:reazioni-cambiate'");
    expect(existsSync(join('src', 'crypto', 'pkg', 'palacan_crypto.js'))).toBe(true);
  });
});
