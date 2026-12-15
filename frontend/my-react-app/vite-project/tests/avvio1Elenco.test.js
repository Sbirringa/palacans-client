// tests/avvio1Elenco.test.js  [palacan-avvio1]
// All'apertura l'app mostra l'elenco delle chat (come WhatsApp e Signal): l'ultima chat aperta non si salva piu' sul
// dispositivo e non si riapre da sola; la chiave lasciata dalle versioni vecchie si cancella.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');

describe('[palacan-avvio1] avvio sull\'elenco delle chat', () => {
  it('la chat aperta non si salva piu\'', () => {
    expect(app).not.toMatch(/localStorage\.setItem\(getCurrentRoomKey/);
  });
  it('l\'ultima chat non si legge e non si riapre all\'avvio', () => {
    expect(app).not.toMatch(/localStorage\.getItem\(getCurrentRoomKey/);
    expect(app).not.toContain('setCurrentRoom(stillValid)');
  });
  it('la chiave delle versioni vecchie si cancella', () => {
    expect(app.match(/localStorage\.removeItem\(getCurrentRoomKey\(/g).length).toBeGreaterThanOrEqual(2);
  });
});
