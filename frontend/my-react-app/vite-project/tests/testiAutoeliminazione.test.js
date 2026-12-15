// tests/testiAutoeliminazione.test.js  [palacan-testi-autoelim]
//
// I testi pubblici dicono come funziona davvero l'autoeliminazione: sui dispositivi il messaggio sparisce allo scadere
// del timer (contato da quando arriva su ciascun dispositivo); il server cancella la sua copia cifrata dopo, a giri,
// senza sapere quando e' stato inviato. Prima la Privacy prometteva "fino al timer che hai scelto per la chat" e
// docs/ARCHITECTURE.md parlava di date conservate che non esistono piu'.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const LEGALI = readFileSync(join('src', 'public', 'testiLegali.js'), 'utf8');
const ARCH_PERCORSO = join('..', '..', '..', 'docs', 'ARCHITECTURE.md');

describe('testi pubblici sull\'autoeliminazione', () => {
  it.each([
    'until the timer you set for the chat',
    'fino al timer che hai scelto per la chat',
    "jusqu'au minuteur que tu as choisi",
    'hasta el temporizador que hayas elegido',
    'bis zu dem Timer, den du für den Chat gewählt hast',
  ])('la Privacy non promette piu\': "%s"', (vecchia) => {
    expect(LEGALI.includes(vecchia)).toBe(false);
  });

  it.each([
    'counted from when it reached that device',
    'contato da quando è arrivato su quel dispositivo',
    'compté à partir de son arrivée sur cet appareil',
    'contado desde que llegó a ese dispositivo',
    'gerechnet ab ihrer Ankunft auf diesem Gerät',
  ])('la Privacy spiega il timer sul dispositivo: "%s"', (nuova) => {
    expect(LEGALI.includes(nuova)).toBe(true);
  });

  it('la Privacy non da\' numeri sui giri di pulizia del server', () => {
    const frasi = LEGALI.split('\n').filter((r) => /cleanup rounds|giri di pulizia|tournées de nettoyage|rondas de limpieza|Aufräumrunden/.test(r));
    expect(frasi).toHaveLength(5);
    for (const r of frasi) expect(/\d/.test(r), r).toBe(false);
  });

  it('docs/ARCHITECTURE.md: niente piu\' "date conservate" per le chat a tempo', () => {
    expect(existsSync(ARCH_PERCORSO)).toBe(true);
    const arch = readFileSync(ARCH_PERCORSO, 'utf8');
    expect(arch.includes('the next deletion time of that chat')).toBe(false);
    expect(arch.includes("the server's own clock")).toBe(true);
    expect(arch.includes('counted from when they reached that device')).toBe(true);
  });
});
