// tests/password1NuovaPersona.test.js  [palacan-password1]
//
// Nuova persona: le regole della password provvisoria colorate come nella registrazione (stesso componente, stesse
// regole del server), occhio per vederla, pulsante attivo solo quando tutte le regole sono rispettate.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isPasswordValid } from '../src/components/PasswordRequirementsChecklist';

describe('password1 - regole in Nuova persona', () => {
  const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
  const inizio = d.indexOf('const NuovaPersonaForm = (');
  const modulo = d.slice(inizio, d.indexOf('\n};', inizio));

  it('lista colorata delle regole sulla password provvisoria, al posto del testo fisso', () => {
    expect(modulo).toContain('<PasswordRequirementsChecklist password={newEmpPass} />');
    expect(modulo).not.toContain("{t('dashboard.admin_panel.password_requirements')}");
  });

  it('occhio per vedere la password (CampoSegreto) e pulsante attivo solo con tutte le regole', () => {
    expect(modulo).toContain('<CampoSegreto');
    expect(modulo).not.toContain('conOcchio={false}');
    expect(modulo).toContain('disabled={loadingAdmin || !isPasswordValid(newEmpPass)} type="submit"');
  });

  it('le regole sono quelle del server', () => {
    expect(isPasswordValid('Corta1!')).toBe(false);
    expect(isPasswordValid('senzamaiuscole1!')).toBe(false);
    expect(isPasswordValid('Valida-Password1')).toBe(true);
  });
});
