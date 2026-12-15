// tests/eroeTelefono.test.js  [palacan-dic29]
//
// Ingresso della home sul telefono: il suggerimento ("tocca le lettere") e "rivedi" stanno SOTTO i pulsanti, nel
// flusso della pagina, e non piu' fissati in basso sopra "See how it works". Dal tablet in su restano in basso come
// prima. Sui telefoni bassi (iPhone SE) l'ingresso e' alto almeno 780 px, cosi' niente resta tagliato.
// Barra in alto: Home per prima, poi Chi siamo.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vociNav } from '../src/components/BarraNav.jsx';
import { TESTI } from '../src/components/testiHome';

const marchio = readFileSync(join('src', 'components', 'palacanBrand.jsx'), 'utf8');

describe('ingresso della home sul telefono', () => {
  it('suggerimento e "rivedi" sotto i pulsanti solo sul telefono', () => {
    expect(marchio).toContain('className="pointer-events-auto mt-4 flex flex-wrap items-center justify-center gap-x-1 sm:hidden"');
    expect(marchio).toContain('className="pointer-events-none absolute bottom-8 left-0 right-0 m-0 hidden text-center text-[11px] sm:block"');
    expect(marchio).toContain('className="absolute bottom-6 right-6 hidden rounded-full px-3 py-2 text-[11px] outline-none focus-visible:ring-1 sm:block"');
    expect(marchio).not.toContain('absolute bottom-16');
  });

  it('nessun pezzo tagliato sui telefoni bassi', () => {
    expect(marchio).toContain("style={{ height: '100svh', minHeight: 780, background: 'transparent', touchAction: 'pan-y' }}");
  });

  it('barra: Home per prima, poi Chi siamo', () => {
    expect(vociNav(TESTI.it).slice(0, 2).map((v) => v.href)).toEqual(['/', '/chi-siamo']);
  });
});
