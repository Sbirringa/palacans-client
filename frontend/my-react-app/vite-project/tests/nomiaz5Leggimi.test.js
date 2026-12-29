// tests/nomiaz5Leggimi.test.js  [palacan-nomiaz5]
// Il README del repository pubblico dice il vero sui dipendenti: per il server sono codici, mai nomi ne' password.
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

it('README pubblico: dipendenti senza nome sul server', () => {
  const t = readFileSync('../../../strumenti/esporta_pubblico.py', 'utf8');
  expect(t).toContain('- The server never receives the names or the passwords of employees');
  expect(t).toContain('the names of employees, departments, chats and roles are encrypted');
});
