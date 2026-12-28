// tests/consumo1Chiavi.test.js  [palacan-consumo1]
//
// 36b: le chiavi usa e getta si consumano solo per aprire una sessione. 43: chi ha una chiave principale non riceve mai una
// chiave per la strada senza firme. 41: elenco dei dispositivi non arrivato, chiave cambiata una volta. Crittografia vera.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

vi.mock('../src/apiService.js', () => ({
  getDispositiviDi: vi.fn(), getDeviceBundles: vi.fn(), getKeyBundle: vi.fn(), claimPqKeys: vi.fn(async () => []),
}));
import * as apiService from '../src/apiService.js';
import Olm from '../src/crypto/olm.js';
import { initOlm, encryptRoomKeyForAllDevices } from '../src/olmService';
import { _consentiSenzaPqSoloTest } from '../src/utils/bustePq';
import { nuovaChiavePrincipale, firmaConPrincipale, testoAutofirma, testoFirmaDispositivo, CONTESTO_PRINCIPALE, CONTESTO_DISPOSITIVO } from '../src/utils/chiavePrincipale';
import { principaleDelContatto } from '../src/utils/fiduciaContatti';
import { cambiaChiavePerPrudenza, _azzeraSenzaElenco } from '../src/utils/elencoIgnoto';

const roomKeyContent = { algorithm: 'm.megolm.v1.aes-sha2', room_id: 'r', session_id: 's', session_key: 'k' };
let alice; let bob; let curvaBob; let principale; let materiale;
const usaEGetta = () => {
  bob.generate_one_time_keys(1);
  const [[id, chiave]] = Object.entries(JSON.parse(bob.one_time_keys()).curve25519).slice(-1);
  bob.mark_keys_as_published();
  return { one_time_key: chiave, one_time_key_id: id };
};
const conVista = (lista, altro = {}) => Object.assign(lista, { principale: null, elenco: null, disattivato: false, ...altro });
const firmato = (id = 'tel', curva = curvaBob) => {
  const f = firmaConPrincipale(materiale, CONTESTO_DISPOSITIVO, testoFirmaDispositivo('bob', id, curva));
  return { device_id: id, identity_key: curva, firma_principale: { impronta: materiale.impronta, firma_ed: f.fe, firma_pq: f.fq } };
};
const manda = (sessions) => encryptRoomKeyForAllDevices({ account: alice, username: 'alice', targetUsername: 'bob', sessions, token: 't', roomKeyContent });

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await Olm.init();
  await initOlm();
  _consentiSenzaPqSoloTest(true);
  alice = new Olm.Account(); alice.create();
  bob = new Olm.Account(); bob.create();
  curvaBob = JSON.parse(bob.identity_keys()).curve25519;
  materiale = await nuovaChiavePrincipale();
  const auto = firmaConPrincipale(materiale, CONTESTO_PRINCIPALE, testoAutofirma('bob', materiale.ed, materiale.impronta));
  principale = { ed: materiale.ed, pq: materiale.pq, impronta: materiale.impronta, firma_ed: auto.fe, firma_pq: auto.fq, versione: 1 };
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  _azzeraSenzaElenco();
  apiService.claimPqKeys.mockResolvedValue([]);
});

describe('36b - chiavi usa e getta', () => {
  it('primo invio: una chiave per aprire la sessione; gli altri nove: nessuna', async () => {
    apiService.getDispositiviDi.mockImplementation(async () => conVista([firmato()], { principale }));
    apiService.getDeviceBundles.mockImplementation(async () => conVista([{ ...firmato(), ...usaEGetta() }], { principale }));
    const sessions = {};
    for (let i = 0; i < 10; i += 1) {
      const r = await manda(sessions);
      expect(r, `invio ${i}`).toHaveLength(1);
      expect(r[0].peerIdentityKey).toBe(curvaBob);
    }
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(1);
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });

  it('dispositivo nuovo accanto a uno noto: si preleva di nuovo una volta, il non firmato resta fuori', async () => {
    const altro = new Olm.Account(); altro.create();
    const curvaAltro = JSON.parse(altro.identity_keys()).curve25519;
    apiService.getDispositiviDi.mockImplementation(async () => conVista([firmato()], { principale }));
    apiService.getDeviceBundles.mockImplementation(async () => conVista([{ ...firmato(), ...usaEGetta() }], { principale }));
    const sessions = {};
    await manda(sessions);
    apiService.getDispositiviDi.mockImplementation(async () => conVista([firmato(), { device_id: 'intruso', identity_key: curvaAltro, firma_principale: null }], { principale }));
    expect((await manda(sessions)).map((x) => x.deviceId)).toEqual(['tel']);
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(1);
    altro.generate_one_time_keys(1);
    const chiave = Object.values(JSON.parse(altro.one_time_keys()).curve25519)[0];
    apiService.getDispositiviDi.mockImplementation(async () => conVista([firmato(), firmato('pc', curvaAltro)], { principale }));
    apiService.getDeviceBundles.mockImplementation(async () => conVista([{ ...firmato('pc', curvaAltro), one_time_key: chiave }], { principale }));
    expect((await manda(sessions)).map((x) => x.deviceId)).toEqual(['tel', 'pc']);
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(2);
  });

  it('chiave usa e getta con un\'altra chiave d\'identita\': non si usa', async () => {
    apiService.getDispositiviDi.mockResolvedValue(conVista([firmato()], { principale }));
    apiService.getDeviceBundles.mockResolvedValue(conVista([{ device_id: 'tel', identity_key: 'X'.repeat(43), ...usaEGetta() }]));
    expect(await manda({})).toEqual([]);
  });

  it('elenco non disponibile: la strada di prima', async () => {
    apiService.getDispositiviDi.mockRejectedValue(Object.assign(new Error('giu'), { status: 500 }));
    apiService.getDeviceBundles.mockImplementation(async () => conVista([{ ...firmato(), ...usaEGetta() }], { principale }));
    expect(await manda({})).toHaveLength(1);
    expect(apiService.getDeviceBundles).toHaveBeenCalledTimes(1);
  });

  it('bloccato o sospeso: niente, e nessuna chiave chiesta', async () => {
    apiService.getDispositiviDi.mockResolvedValue(conVista([], { disattivato: true }));
    expect(await manda({})).toEqual([]);
    expect(apiService.getDeviceBundles).not.toHaveBeenCalled();
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });
});

describe('43 - mai la strada senza firme per chi ha una chiave principale', () => {
  it('chiave principale mai vista e zero dispositivi: niente ripiego, e da adesso si ricorda', async () => {
    expect(principaleDelContatto('alice', 'bob')).toBeNull();
    apiService.getDispositiviDi.mockResolvedValue(conVista([], { principale }));
    expect(await manda({})).toEqual([]);
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
    expect(principaleDelContatto('alice', 'bob').impronta).toBe(materiale.impronta);
    apiService.getDispositiviDi.mockResolvedValue(conVista([]));
    apiService.getDeviceBundles.mockResolvedValue(conVista([]));
    expect(await manda({})).toEqual([]);
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });

  it('anche quando risponde solo la strada di prima', async () => {
    apiService.getDispositiviDi.mockRejectedValue(new Error('giu'));
    apiService.getDeviceBundles.mockResolvedValue(conVista([], { principale }));
    expect(await manda({})).toEqual([]);
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });
});

describe('41 - elenco dei dispositivi non arrivato', () => {
  it('chiave cambiata una volta sola finche\' l\'elenco non torna, chat per chat', () => {
    expect(cambiaChiavePerPrudenza('s1', ['d1'])).toBe(false);
    expect(cambiaChiavePerPrudenza('s1', null)).toBe(true);
    expect(cambiaChiavePerPrudenza('s1', null)).toBe(false);
    expect(cambiaChiavePerPrudenza('s2', undefined)).toBe(true);
    expect(cambiaChiavePerPrudenza('s1', [])).toBe(false);
    expect(cambiaChiavePerPrudenza('s1', null)).toBe(true);
    expect(cambiaChiavePerPrudenza('', null)).toBe(false);
  });

  it('collegato in App, dopo il confronto dei dispositivi', () => {
    const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
    const i = app.indexOf('if (cambiaChiavePerPrudenza(normalizedRoom, users?.dispositivi)) {');
    expect(i).toBeGreaterThan(app.indexOf('olmService.saveRoomDevices(username, normalizedRoom, users.dispositivi);'));
    const tratto = app.slice(i, i + 420);
    expect(tratto).toContain('olmService.clearOutboundGroupSession(username, normalizedRoom);');
    expect(tratto).toContain('delete roomKeySharedWithRef.current[normalizedRoom];');
  });

  it('apiService: "disattivato" arriva anche dalla lettura senza consumo', () => {
    const s = readFileSync('src/apiService.js', 'utf8');
    expect(s).toContain('dispositivi.disattivato = Boolean(res && res.disattivato);');
    expect(s).toContain('copia.disattivato = Boolean(origine.disattivato);');
  });
});
