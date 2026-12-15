// tests/vel1ElencoChat.test.js  [palacan-vel1]
// Elenco delle chat lento all'avvio: le chat private (che il server non elenca) si cercavano una alla volta, con una
// richiesta al server ciascuna. Ora fino a 6 insieme; l'ordine e i conteggi restano quelli di prima.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { aPiuMani } from '../src/utils/aPiuMani.js';

describe('vel1 - aPiuMani', () => {
  it('fa tutto, al massimo N insieme, e tiene il posto di ognuno', async () => {
    let inCorso = 0;
    let massimo = 0;
    const fatti = [];
    await aPiuMani([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 4, async (x, i) => {
      inCorso += 1;
      massimo = Math.max(massimo, inCorso);
      await new Promise((r) => setTimeout(r, 5 + (x % 3) * 3));
      fatti[i] = x * 10;
      inCorso -= 1;
    });
    expect(massimo).toBe(4);
    expect(fatti).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130]);
  });
  it('un errore di uno non ferma gli altri', async () => {
    const fatti = [];
    await aPiuMani([1, 2, 3], 2, async (x) => { if (x === 2) throw new Error('no'); fatti.push(x); });
    expect(fatti.sort()).toEqual([1, 3]);
  });
  it('lista vuota: niente', async () => {
    await expect(aPiuMani([], 6, async () => { throw new Error('mai'); })).resolves.toBeUndefined();
  });
});

describe('vel1 - elenco delle chat', () => {
  it('le chat private si cercano insieme (non piu\' una alla volta) e il tempo va nella diagnostica', () => {
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).toContain('await aPiuMani(mancanti, 6, async (id, posto) => {');
    expect(api).not.toContain('    for (const id of mancanti) {');
    expect(api).toContain('[DIAG] elenco delle chat:');
  });
});
