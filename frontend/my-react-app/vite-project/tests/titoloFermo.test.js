// tests/titoloFermo.test.js  [palacan-dic20]
//
// Il nome PALACANS dell'ingresso resta fermo dopo la composizione: il puntatore non muove piu' la camera
// (prima, fuori dalla zona del nome, il nome si scomponeva). Il passaggio sopra le lettere le accende ancora,
// e sul telefono le accende un tocco. Il suggerimento sotto l'ingresso dice questo, in 5 lingue.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TESTI } from '../src/components/testiHome';

const sorgente = readFileSync(join('src', 'components', 'palacanBrand.jsx'), 'utf8');
const LINGUE = ['en', 'it', 'fr', 'es', 'de'];

describe('titolo PALACANS fermo', () => {
  it('il puntatore non cambia mai la camera dopo l\'ingresso', () => {
    const inizio = sorgente.indexOf('const onMove = (e) => {');
    const fine = sorgente.indexOf('const onLeave', inizio);
    expect(inizio).toBeGreaterThan(0);
    const gestori = sorgente.slice(inizio, fine);
    expect(gestori).not.toMatch(/yawT\s*=/);
    expect(gestori).not.toMatch(/pitchT\s*=/);
    // la posizione del puntatore serve ancora ad accendere le lettere
    expect(gestori).toContain('st.mx = e.clientX - r.left;');
    expect(sorgente).toContain("sezione.addEventListener('pointerdown', onDown);");
  });

  it.each(LINGUE)('%s: il suggerimento parla delle lettere, non del punto di vista', (l) => {
    const h = TESTI[l].hero.hint;
    expect(h, l).toBeTruthy();
    for (const vecchio of ['point of view', 'punto di vista', 'point de vue', 'punto de vista', 'Blickwinkel']) expect(h, l).not.toContain(vecchio);
  });
});
