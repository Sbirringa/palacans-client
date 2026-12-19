// tests/testiRegistroAttivita.test.js  [palacan-testiaz2]
//
// Dopo A3a e A3b i testi dicono il vero, in 5 lingue: il server non sa chi ha creato un'attivita' ne' a chi e' assegnata,
// e nel registro degli amministratori chi ha agito, su chi e i dettagli si aprono solo con la chiave dell'azienda.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' } }) }));
import { TESTI_LEGALI } from '../src/public/testiLegali';

const RADICE = join(process.cwd(), '..', '..', '..');
const leggi = (p) => readFileSync(join(RADICE, p), 'utf8');
const NUOVE = {
  en: [/which tasks exist, but not who created them/, /can be opened only with the company key/],
  it: [/quali attività esistono, ma non chi le ha create/, /si possono aprire solo con la chiave dell'azienda/],
  fr: [/mais pas qui les a créées/, /ne peuvent être ouverts qu'avec la clé de l'entreprise/],
  es: [/pero no quién las creó/, /solo se pueden abrir con la clave de la empresa/],
  de: [/aber nicht, wer sie erstellt hat/, /nur mit dem Schlüssel des Unternehmens öffnen/],
};
const VECCHIE = /tasks with who created them|con chi le ha create|qui les a créées et à qui|quién las creó y a quién|wer sie erstellt hat und wem/;

describe('testi dopo A3: registro sigillato e attivita senza creatore ne assegnatario', () => {
  it.each(Object.keys(NUOVE))('%s: Privacy', (l) => {
    const p = JSON.stringify(TESTI_LEGALI[l].privacy);
    for (const r of NUOVE[l]) expect(p).toMatch(r);
    expect(p).not.toMatch(VECCHIE);
  });

  it('documenti tecnici', () => {
    const arch = leggi('docs/ARCHITECTURE.md');
    expect(arch).toContain('fingerprints of two tokens');
    expect(arch).toContain('- admin log: who acted, on whom and the details are sealed');
    expect(arch).not.toMatch(/tasks with who created them/);
    expect(leggi('docs/THREAT_MODEL.md')).not.toMatch(/tasks with their creator and assignee/);
  });
});
