// tests/ospiti10Voce.test.js  [palacan-ospiti10]
// CI bde2b7b: l'app dava il nome giusto ("[DIAG] nome chat ospite ...: esito=nome"), ma la prova non trovava la voce:
// il suo testo e' il nome ATTACCATO all'anteprima ("e2e_osp_x · guestNo messages") e "\b" dopo "guest" non c'e'.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('ospiti10 - il nome si trova anche attaccato all\'anteprima', () => {
  it('il filtro delle prove trova la voce com\'e\' davvero', () => {
    const filtro = /·\s*(guest|ospite)/i;
    expect(filtro.test('Ee2e_osp_x · guestNo messages')).toBe(true);
    expect(filtro.test('Ee2e_osp_x · guest1 new message')).toBe(true);
    expect(filtro.test('Conversation with a guest')).toBe(false);
    expect(/·\s*(guest|ospite)\b/i.test('Ee2e_osp_x · guestNo messages')).toBe(false);  // il filtro di prima
  });
  it('le due prove end-to-end usano il filtro senza \\b', () => {
    for (const f of ['e2e/ospite-messaggi.e2e.js', 'e2e/ospite-dipendente.e2e.js']) {
      const t = readFileSync(f, 'utf8');
      expect(t).not.toContain('(guest|ospite)\\b');
      expect(t).toContain('/·\\s*(guest|ospite)/i;');
    }
  });
});
