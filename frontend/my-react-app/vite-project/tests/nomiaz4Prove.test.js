// tests/nomiaz4Prove.test.js  [palacan-nomiaz4]
//
// Le prove end-to-end usano le rotte nuove delle aziende, e testi e documenti dicono il vero sui nomi dei dipendenti.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { TESTI_LEGALI } from '../src/public/testiLegali';
import { ricavaAccesso } from '../src/utils/accessoAzienda';
import { valoriAccesso } from '../e2e/accesso-azienda.js';

const leggi = (p) => readFileSync(p, 'utf8');

describe('[palacan-nomiaz4] prove, testi e documenti sulle aziende senza nomi', () => {
  it('il calcolo delle prove e quello dell\'app danno gli stessi valori', async () => {
    const sale = '0f'.repeat(32);
    expect(await valoriAccesso(' E2E_adm_X ', 'E2e-Prova-2026!', sale)).toEqual(await ricavaAccesso('e2e_adm_x', 'E2e-Prova-2026!', sale));
  }, 30000);

  it('nessuna prova usa le rotte di prima (con nome e password)', () => {
    for (const f of readdirSync('e2e').filter((x) => x.endsWith('.js'))) {
      expect(leggi(`e2e/${f}`), f).not.toMatch(/login-enterprise|create-employee|activate-workspace|\/auth\/change-password/);
    }
  });

  it('privacy e termini: niente nomi ne\' password dei dipendenti, e il limite del recupero, in 5 lingue', () => {
    const attesi = {
      en: ['random code', 'never receives', 'recovery code'],
      it: ['codice casuale', 'non riceve mai', 'codice di recupero'],
      fr: ['code aléatoire', 'ne reçoit jamais', 'code de récupération'],
      es: ['código aleatorio', 'nunca recibe', 'código de recuperación'],
      de: ['zufälligen Code', 'erhält nie', 'Wiederherstellungscode'],
    };
    for (const [l, [codice, mai, recupero]] of Object.entries(attesi)) {
      const azienda = TESTI_LEGALI[l].privacy.sections.find((s) => s.key === 'company').paragraphs.join(' ');
      expect(azienda, l).toContain(codice);
      expect(azienda, l).toContain(mai);
      expect(TESTI_LEGALI[l].termsCompany.sections.find((s) => s.key === 'companies').paragraphs.join(' '), l).toContain(recupero);
    }
  });

  it('documenti pubblici', () => {
    const arch = leggi('../../../docs/ARCHITECTURE.md');
    const minacce = leggi('../../../docs/THREAT_MODEL.md');
    expect(arch).toContain('**employees have no name on the server.**');
    expect(arch).not.toContain('the server knows the name of the company, its employees,');
    expect(minacce).not.toContain('The server knows employees,');
    expect(minacce).toContain('guess the name and the password together');
  });
});
