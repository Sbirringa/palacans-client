// tests/password2Conferme.test.js  [palacan-password2]
// Recupero con il codice e attivazione dell'azienda: password confermata e con le stesse regole della registrazione.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

describe('password2 - recupero con il codice', () => {
  const p = leggi('src/components/UnifiedAuthCard.jsx');
  it('conferma, requisiti e stesse regole', () => {
    expect(p).toContain('id="recover-new-password-confirm"');
    expect(p).toContain('<PasswordRequirementsChecklist password={recoverNewPassword} confirmPassword={recoverNewPasswordConfirm} />');
    expect(p).toContain("if (!isPasswordValid(recoverNewPassword)) {\n      setRecoverError(tp('nonValida'));");  // [palacan-password2b]
    expect(p).toContain("if (recoverNewPassword !== recoverNewPasswordConfirm) {\n      setRecoverError(tp('nonUguali'));");
    expect(p).not.toContain('recoverNewPassword.length < 8');
    expect(p).toContain("setRecoverNewPasswordConfirm('');");
  });
});

describe('password2 - attivazione dell\'azienda', () => {
  const p = leggi('src/components/WorkspaceActivationWizard.jsx');
  it('conferma e requisiti solo in attivazione; pulsante e Invio con le stesse regole', () => {
    expect(p).toContain('id="workspace-password-confirm"');
    expect(p).toContain('{isActivationMode && (\n              <div>\n                <label htmlFor="workspace-password-confirm"');  // [palacan-grafica1]
    expect(p).toContain('const passwordPronta = !isActivationMode || (isPasswordValid(enterprisePassword) && enterprisePassword === confermaPassword);');
    expect(p).toContain('onSubmit={invia /* [palacan-password2] */}');
    expect(p).toContain('disabled={loading || !isOlmReady || !passwordPronta /* [palacan-password2] */}');
  });
});
