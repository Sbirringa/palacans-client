// tests/registrazione1Conferma.test.js  [palacan-registrazione1]
// Registrazione: con Invio si registrava anche con la password scritta una sola volta (o non valida): il pulsante era
// disattivato, ma Invio chiamava handleSubmit, che controllava solo il nome. Ora Invio e pulsante hanno le stesse regole.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('registrazione1 - Invio con le stesse regole del pulsante', () => {
  const p = readFileSync('src/components/UnifiedAuthCard.jsx', 'utf8');
  it('handleSubmit rifiuta password non valida o non confermata', () => {
    const corpo = p.slice(p.indexOf('const handleSubmit = (e) => {'), p.indexOf('const handleKeyDown = (e) => {'));
    expect(corpo).toContain('if (!isPasswordValid(loginPass) || loginPass !== registerPasswordConfirm) return;');
    expect(corpo.indexOf('loginPass !== registerPasswordConfirm')).toBeLessThan(corpo.indexOf('onRegister(e);'));
  });
});
