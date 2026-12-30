// tests/consumo2Uscita.test.js  [palacan-consumo2]
//
// 68: all'uscita l'account Olm si libera una volta sola (prima due, con "null pointer passed to rust"), e al rientro nella
// stessa scheda si riapre dal dispositivo con la stessa identita'. Crittografia vera.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import * as svc from '../src/olmService';

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await svc.initOlm();
});
beforeEach(() => localStorage.clear());

describe('[palacan-consumo2] uscita', () => {
  const entra = (nome) => { svc.saveOlmAccount(nome, svc.createOlmAccount(nome)); return svc.loadOlmAccount(nome); };

  it('come in performLogout: una sola liberazione, nessun avviso', () => {
    const avvisi = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const account = entra('anna_uscita');
    const libera = vi.spyOn(account, 'free');
    svc.freeOlmAccount(account);
    svc.invalidateOlmAccountCache('anna_uscita');
    expect(libera).toHaveBeenCalledTimes(1);
    expect(avvisi.mock.calls.flat().join(' ')).not.toContain('freeAccountSafely');
    avvisi.mockRestore();
  });

  it('rientro nella stessa scheda: account nuovo in memoria, stessa identita\'', () => {
    const account = entra('bruno_uscita');
    const prima = svc.getCurve25519Key(account);
    svc.freeOlmAccount(account);
    svc.invalidateOlmAccountCache('bruno_uscita');
    const dopo = svc.loadOlmAccount('bruno_uscita');
    expect(dopo).not.toBe(account);
    expect(svc.getCurve25519Key(dopo)).toBe(prima);
  });

  it('un account ancora vivo si libera come prima', () => {
    const account = entra('carla_uscita');
    const libera = vi.spyOn(account, 'free');
    svc.invalidateOlmAccountCache('carla_uscita');
    expect(libera).toHaveBeenCalledTimes(1);
  });
});
