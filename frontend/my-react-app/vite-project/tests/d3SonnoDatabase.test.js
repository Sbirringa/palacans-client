// tests/d3SonnoDatabase.test.js  [palacan-d3sonno]
// Il database (Neon) si spegne da solo dopo 5 minuti senza richieste. La sincronizzazione dal backup partiva ogni 5
// minuti ANCHE con la scheda nascosta o dimenticata aperta (unico giro dell'app senza il controllo "visibile"): il
// database non arrivava mai a 5 minuti di silenzio e restava acceso (e a pagamento) tutta la notte. Ora il giro parte
// solo con l'app davanti; al ritorno in primo piano la sincronizzazione parte subito (come prima).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.jsx', 'utf8');

describe('D3 - il database puo dormire', () => {
  it('la sincronizzazione periodica dal backup parte solo con l\'app visibile', () => {
    expect(app).toMatch(/setInterval\(\(\) => \{ if \(document\.visibilityState === 'visible'\) sincronizza\(\); \}, 5 \* 60 \* 1000\)/);
    expect(app).not.toMatch(/setInterval\(sincronizza,/);
  });

  it('al ritorno in primo piano si sincronizza subito', () => {
    expect(app).toMatch(/const suVisibile = \(\) => \{ if \(document\.visibilityState === 'visible'\) sincronizza\(\); \};/);
  });
});
