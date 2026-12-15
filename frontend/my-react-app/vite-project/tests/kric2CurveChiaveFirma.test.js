// tests/kric2CurveChiaveFirma.test.js  [palacan-kric2]
// firmaAutore: da quali chiavi d'identita' (curve25519) si e' imparata una chiave di firma (serve a K2).
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../src/crypto/olm.js', () => ({ default: { Utility: class { ed25519_verify() {} free() {} } } }));
import { imparaDaPayloadOlm, curveDellaChiaveFirma, _azzeraFirmaAutore } from '../src/utils/firmaAutore';

beforeEach(() => {
  localStorage.clear();
  _azzeraFirmaAutore();
});

describe('curveDellaChiaveFirma', () => {
  it('le curve da cui e\' arrivata la chiave di firma, e nessun\'altra', () => {
    const msg = (curva, ed) => JSON.stringify({ x: 1, chiavi_mittente: { utente: 'alice', curve25519: curva, ed25519: ed } });
    imparaDaPayloadOlm('bob', 'alice', 'C1', msg('C1', 'E1'));
    imparaDaPayloadOlm('bob', 'alice', 'C2', msg('C2', 'E2'));
    expect(curveDellaChiaveFirma('bob', 'alice', 'E1')).toEqual(['C1']);
    expect(curveDellaChiaveFirma('bob', 'alice', 'E2')).toEqual(['C2']);
    expect(curveDellaChiaveFirma('bob', 'alice', 'E9')).toEqual([]);
    expect(curveDellaChiaveFirma('bob', 'mallory', 'E1')).toEqual([]);
  });
});
