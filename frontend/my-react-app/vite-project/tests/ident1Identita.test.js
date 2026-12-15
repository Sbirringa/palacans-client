// tests/ident1Identita.test.js  [palacan-ident1]
// Dispositivo ripristinato dal backup: chiave d'identita' SUA (come un dispositivo nuovo), mai la copia dell'account di
// un altro dispositivo. Dal backup arrivano chiavi dei gruppi, dati personali e chiave principale.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { initOlm, createOlmAccount, buildBackupBundlePayload, restoreBackupBundleToLocalStorage, loadOlmAccount, getIdentityKeys } from '../src/olmService';

beforeEach(async () => {
  localStorage.clear();
  await initOlm();
});

describe('ident1 - ripristino senza copiare l\'account', () => {
  it('senzaAccount: le chiavi dei gruppi si ripristinano, l\'account no', () => {
    createOlmAccount('lia');
    const bundle = buildBackupBundlePayload('lia');
    expect(bundle.account).toBeTruthy();
    localStorage.clear();
    restoreBackupBundleToLocalStorage(bundle, { senzaAccount: true });
    expect(loadOlmAccount('lia')).toBeFalsy();
  });

  it('senza opzione si comporta come prima (account ripristinato)', () => {
    const vecchio = createOlmAccount('teo');
    const chiave = getIdentityKeys(vecchio).curve25519;
    const bundle = buildBackupBundlePayload('teo');
    localStorage.clear();
    restoreBackupBundleToLocalStorage(bundle);
    expect(getIdentityKeys(loadOlmAccount('teo')).curve25519).toBe(chiave);
  });
});

describe('ident1 - i due accessi (personale e aziendale) creano un\'identita\' nuova', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  it('ripristino senza account, poi chiavi nuove registrate per questo dispositivo', () => {
    expect((app.match(/restoreBackupBundleToLocalStorage\(bundle, \{ senzaAccount: true \}\);/g) || []).length).toBe(2);
    expect((app.match(/const nuove = await generateKeysForRegistration\(res\.user\.username\);  \/\/ \[palacan-ident1\]/g) || []).length).toBe(2);
    expect((app.match(/await apiService\.uploadIdentityKey\(nuove\.identityKey, res\.access_token, olmService\.getOrCreateDeviceId\(\)\);/g) || []).length).toBe(2);
    expect(app).not.toMatch(/restoreBackupBundleToLocalStorage\(bundle\);/);
  });
});
