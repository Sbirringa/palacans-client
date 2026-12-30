// tests/consumo2PropriDispositivi.test.js  [palacan-consumo2]
//
// 49: un proprio dispositivo che chiede una chiave non fa consumare chiavi usa e getta, se non serve aprire una sessione.
// Crittografia vera.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

vi.mock('../src/apiService.js', () => ({
  getDispositiviDi: vi.fn(), getDeviceBundles: vi.fn(), getKeyBundle: vi.fn(), claimPqKeys: vi.fn(async () => []),
}));
import * as apiService from '../src/apiService.js';
import Olm from '../src/crypto/olm.js';
import { initOlm, encryptForwardedRoomKeyForDevice, ritiraSessioniDispositivi } from '../src/olmService';
import { _consentiSenzaPqSoloTest } from '../src/utils/bustePq';
import { conChiaveSeServe } from '../src/utils/mioDispositivoRichiedente';

let mio; let altro; let curva; let dispositivo;
const IO = 'Anna';

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await Olm.init();
  await initOlm();
  _consentiSenzaPqSoloTest(true);
  mio = new Olm.Account(); mio.create();
  altro = new Olm.Account(); altro.create();
  curva = JSON.parse(altro.identity_keys()).curve25519;
  dispositivo = { device_id: 'pc2', identity_key: curva };
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  apiService.claimPqKeys.mockResolvedValue([]);
  apiService.getDeviceBundles.mockImplementation(async () => {
    altro.generate_one_time_keys(1);
    const [[id, chiave]] = Object.entries(JSON.parse(altro.one_time_keys()).curve25519).slice(-1);
    altro.mark_keys_as_published();
    return [{ device_id: 'pc2', identity_key: curva, one_time_key: chiave, one_time_key_id: id }];
  });
});

async function risponde(sessions) {
  const pronto = await conChiaveSeServe({ username: IO, token: 't', dispositivo, sessions });
  return encryptForwardedRoomKeyForDevice({
    account: mio, username: IO, targetDeviceId: 'pc2', targetIdentityKey: curva, targetOneTimeKey: pronto.one_time_key,
    sessions, roomId: 'r', sessionId: 's', exportedSessionKey: 'k', token: 't',
  });
}

describe('[palacan-consumo2] chiavi usa e getta tra i propri dispositivi', () => {
  it('dieci richieste: una sola chiave, per aprire la sessione', async () => {
    const sessions = {};
    for (let i = 0; i < 10; i += 1) expect((await risponde(sessions)).body).toBeTruthy();
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(1);
  });

  it('sessioni ritirate: se ne preleva una nuova, una volta', async () => {
    const sessions = {};
    await risponde(sessions);
    ritiraSessioniDispositivi(IO, IO, sessions);
    await risponde(sessions);
    await risponde(sessions);
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(2);
  });

  it('il server da\' una chiave con un\'altra identita\': non si usa', async () => {
    apiService.getDeviceBundles.mockResolvedValue([{ device_id: 'pc2', identity_key: 'altra', one_time_key: 'x' }]);
    expect((await conChiaveSeServe({ username: IO, token: 't', dispositivo, sessions: {} })).one_time_key).toBeUndefined();
    await expect(risponde({})).rejects.toThrow('OTK mancante');
  });

  it('App.jsx: prima l\'elenco che non consuma, poi la firma, solo dopo la chiave', () => {
    const a = readFileSync('src/App.jsx', 'utf8');
    const f = a.slice(a.indexOf('const handleOwnDeviceKeyEvent = useCallback('));
    const punti = ['await dispositiviPerInvio(username, token)', 'await ammessoDaChiavePrincipale(', 'await conChiaveSeServe(', 'encryptForwardedRoomKeyForDevice('].map((x) => f.indexOf(x));
    expect(punti.every((x) => x > 0)).toBe(true);
    expect([...punti].sort((x, y) => x - y)).toEqual(punti);
    expect(a).not.toContain('apiService.getDeviceBundles(username, token)');
  });
});
