// tests/e2e1Anteprima.test.js  [palacan-e2e1]
// Le prove end-to-end cercano il testo nella BOLLA del messaggio, mai nell'anteprima dell'elenco delle chat (antep1):
// l'anteprima ripete lo stesso testo ("You: ...") e, nascosta, faceva aspettare le prove per 30 secondi.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(p, 'utf8');

describe('e2e1 - anteprima riconoscibile e prove che la escludono', () => {
  it("le due righe dell'anteprima nell'elenco sono segnate con data-anteprima", () => {
    expect((leggi('src/pages/Dashboard.jsx').match(/<p data-anteprima="si" className=\{`mt-1 line-clamp-1 text-sm/g) || []).length).toBe(2);
  });

  it('aiuti.js: un solo modo di cercare un messaggio (visibile e fuori dall\'anteprima)', () => {
    const aiuti = leggi('e2e/aiuti.js');
    expect(aiuti).toContain("export const testoMessaggio = (page, testo) =>");
    expect(aiuti).toContain(":not([data-anteprima])");
    expect(aiuti).toContain('filter({ visible: true })');
    expect(aiuti).not.toMatch(/expect\(page\.getByText\(testo\)\.first\(\)\)/);
  });

  it('nessuna prova cerca un messaggio con getByText(testo).first()', () => {
    for (const f of ['e2e/chiavi-pq-esaurite.e2e.js', 'e2e/ripristino-secondo-browser.e2e.js']) {
      const t = leggi(f);
      expect(t).toContain('testoMessaggio');
      expect(t).not.toMatch(/page\.getByText\(testo\)\.first\(\)/);
    }
  });
});
