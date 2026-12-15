// tests/dic33b2bCodiceConBusta.test.jsx  [palacan-dic33b2b]
//
// dic33b-2b: il codice di 8 cifre dell'approvazione (L4c4) copre anche la BUSTA del dispositivo nuovo. Chi approva firma
// anche la busta (dic33b-2): prima il codice copriva solo la chiave d'identita', e nell'istante dell'approvazione il server
// poteva fargli firmare una busta sua (e poi leggere chi manda chiavi a quel dispositivo e per quale chat).
//   - il dispositivo nuovo calcola il codice dalla busta che pubblica davvero (con o senza ML-KEM);
//   - chi approva lo calcola dalla busta che il server da' per quel dispositivo, e firma proprio quella (mai riletta);
//   - busta cambiata o tolta dal server: i due codici non coincidono.
// Crittografia VERA: X25519 (WebCrypto), ML-KEM-768 e firme ibride ed25519 + ML-DSA-65 (motore WASM), server finto.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('react-i18next', () => {
  const t = (key, opts) => (typeof opts === 'object' && opts?.defaultValue) || (typeof opts === 'string' ? opts : key);
  const valore = { t };
  return { useTranslation: () => valore };
});

vi.mock('../src/apiService.js', () => ({
  getMyDevices: vi.fn(),
  revokeDevice: vi.fn(),
  getChiavePrincipale: vi.fn(),
  putChiavePrincipale: vi.fn(),
  putFirmaDispositivo: vi.fn(),
  getBusteDispositivi: vi.fn(async () => null),
  putFirmaBustaDispositivo: vi.fn(async () => ({ ok: true })),
  publishBustaKeys: vi.fn(async () => ({ ok: true })),
}));

import * as apiService from '../src/apiService.js';
import * as olmService from '../src/olmService.js';
import Olm from '../src/crypto/olm.js';
import { _usaArchivio as usaArchivioDispositivo } from '../src/utils/chiaveDispositivo';
import * as cp from '../src/utils/chiavePrincipale';
import { improntaDi } from '../src/utils/firmaPq';
import { codiceApprovazione } from '../src/utils/approvazioneDispositivi';
import {
  bustaPerApprovazione, bustaDiUnMioDispositivo, bustaPubblica, bustaPqPubblica, pubblicaBustaSeServe,
  _usaArchivio as usaArchivioBusta,
} from '../src/utils/busta';
import { valutaBustaDispositivo } from '../src/utils/bustaFirmata';

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

function archivioInMemoria() {
  const m = new Map();
  return () => ({ leggi: async (v) => m.get(v), prendiOCrea: async (v, n) => { if (!m.has(v)) m.set(v, n); return m.get(v); } });
}
function archivioBusta() {
  const m = new Map();
  return (u) => ({ leggi: async (k) => m.get(`${u}:${k}`), scrivi: async (k, v) => { m.set(`${u}:${k}`, v); } });
}

// un archivio della busta per ogni "browser": ogni dispositivo ha la SUA busta
const archivi = {};
function su(dispositivo) {
  if (!archivi[dispositivo]) archivi[dispositivo] = archivioBusta();
  usaArchivioBusta(archivi[dispositivo]);
}

// server finto con le regole di L4c1 (chiave principale, firme), di L4c4 (elenco dei dispositivi) e di dic33b (buste)
function server() {
  const s = { principale: null, firme: new Map(), dispositivi: new Map(), buste: new Map() };
  const errore = (status, msg) => Object.assign(new Error(msg), { status });
  apiService.getChiavePrincipale.mockImplementation(async () => {
    if (!s.principale) throw errore(404, 'Chiave principale non trovata');
    return { ...s.principale };
  });
  apiService.putChiavePrincipale.mockImplementation(async (dati) => {
    const impronta = await improntaDi(dati.pq);
    if (s.principale && s.principale.impronta !== impronta) throw errore(409, 'gia\' presente');
    s.principale = { ...dati, impronta, versione: 1 };
    return s.principale;
  });
  apiService.putFirmaDispositivo.mockImplementation(async (deviceId, dati) => {
    if (!s.principale || dati.impronta_principale !== s.principale.impronta) throw errore(409, 'non attuale');
    s.firme.set(deviceId, { impronta: dati.impronta_principale, firma_ed: dati.firma_ed, firma_pq: dati.firma_pq });
    return { device_id: deviceId };
  });
  apiService.getMyDevices.mockImplementation(async () => [...s.dispositivi.entries()].map(([deviceId, curva], i) => ({
    id: `riga-${i}`, device_id: deviceId, identity_key: curva, display_name: deviceId, last_seen_at: null, revoked_at: null,
    firma_principale: s.firme.get(deviceId) || null,
  })));
  apiService.getBusteDispositivi.mockImplementation(async () => ({
    buste: [...s.buste.entries()].map(([deviceId, b]) => ({
      device_id: deviceId, identity_key: s.dispositivi.get(deviceId), busta_key: b.chiave, ...(b.pq ? { busta_pq: b.pq } : {}),
    })),
    principale: s.principale,
  }));
  return s;
}

function nuovoDispositivo(nome) {
  localStorage.clear();
  usaArchivioDispositivo(archivioInMemoria());
  cp._azzeraChiavePrincipale();
  su(nome);
}

const prepara = (deviceId, curva) => cp.assicuraChiavePrincipale({ io: 'bob', token: 't', dispositivo: deviceId, curva, api: apiService });

// il telefono nuovo (senza backup): la sua busta vera e il codice che mostra
async function telefonoNuovo() {
  nuovoDispositivo('tel');
  const busta = await bustaPerApprovazione('bob');
  return { busta, codice: await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', busta) };
}

// il pc con la chiave principale (dispositivo vecchio) e il suo pannello aperto
async function pcConPannello(s) {
  nuovoDispositivo('pc');
  const mio = olmService.getOrCreateDeviceId();
  s.dispositivi.set(mio, 'CURVA_PC');
  expect((await prepara(mio, 'CURVA_PC')).stato).toBe('firmato');
  const { default: Pannello } = await import('../src/components/DeviceManagementPanel.jsx');
  render(<Pannello token="t" />);
}

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await Olm.init();
  await olmService.initOlm();
});

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(archivi)) delete archivi[k];
});

describe('dic33b-2b - il codice di approvazione copre anche la busta', () => {
  it('codice v2: diverso dal v1 e da ogni altra busta o chiave ML-KEM', async () => {
    const v1 = await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL');
    const b = { chiave: 'X'.repeat(44), pq: 'P'.repeat(1579) };
    const v2 = await codiceApprovazione('Bob', 'D-tel', 'CURVA_TEL', b);
    expect(v2).toMatch(/^\d{4} \d{4}$/);
    expect(v2).not.toBe(v1);
    expect(await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', { ...b })).toBe(v2);
    expect(await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', { ...b, chiave: 'Y'.repeat(44) })).not.toBe(v2);
    expect(await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', { ...b, pq: null })).not.toBe(v2);
    expect(await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', null)).toBe(v1);
  });

  it('dispositivo nuovo: busta vera (X25519 + ML-KEM); dopo la pubblicazione quella accettata dal server', async () => {
    // [nome diverso: la ripubblicazione automatica di busta.js resta legata a 'bea', non tocca le prove su 'bob']
    nuovoDispositivo('tel');
    const busta = await bustaPerApprovazione('bea');
    expect(busta).toEqual({ chiave: await bustaPubblica('bea'), pq: await bustaPqPubblica('bea') });
    // il server rifiuta la chiave ML-KEM: si pubblica la sola X25519, e il codice deve coprire quella
    localStorage.setItem('palacan_device_id', 'D-tel');
    const invia = vi.fn(async (p, t, pq) => {
      if (pq) throw new Error('ML-KEM non accettata');
      return { ok: true };
    });
    expect(await pubblicaBustaSeServe('bea', 't', invia)).toBe(true);
    expect(await bustaPerApprovazione('bea')).toEqual({ chiave: busta.chiave, pq: null });
  });

  it('chi approva: stesso codice del telefono, e firma PROPRIO la busta confrontata (anche se il server poi la cambia)', async () => {
    const s = server();
    const tel = await telefonoNuovo();
    s.dispositivi.set('D-tel', 'CURVA_TEL');
    s.buste.set('D-tel', tel.busta);
    await pcConPannello(s);
    await waitFor(() => expect(screen.getByTestId('codice-D-tel')).toHaveTextContent(tel.codice));
    // dopo il confronto il server prova a far firmare una busta sua: non la rilegge nessuno
    su('server');
    s.buste.set('D-tel', { chiave: await bustaPubblica('bob'), pq: null });
    fireEvent.click(screen.getByRole('button', { name: /approva/ }));
    await waitFor(() => expect(apiService.putFirmaBustaDispositivo).toHaveBeenCalledTimes(1));
    const [id, { firma, busta_key: chiave, busta_pq: pq }, token] = apiService.putFirmaBustaDispositivo.mock.calls[0];
    expect([id, token, chiave, pq]).toEqual(['D-tel', 't', tel.busta.chiave, tel.busta.pq]);
    expect(apiService.putFirmaDispositivo).toHaveBeenCalledWith('D-tel', expect.any(Object), 't');
    // chi scrive al telefono accetta la sua busta: firma sulla busta e firma sul dispositivo reggono
    const voce = { device_id: 'D-tel', identity_key: 'CURVA_TEL', busta_key: chiave, busta_pq: pq, busta_firma: firma,
      firma_dispositivo: s.firme.get('D-tel') };
    expect(await valutaBustaDispositivo({ io: 'alice', utente: 'bob', voce, principale: s.principale })).toBe('firmata');
  });

  it('il server mostra al pc una busta sua (o nessuna) per il telefono: i due codici NON coincidono', async () => {
    const s = server();
    const tel = await telefonoNuovo();
    su('server');
    const finta = { chiave: await bustaPubblica('bob'), pq: await bustaPqPubblica('bob') };
    for (const busta of [finta, { ...tel.busta, pq: null }, null]) {
      expect(await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', busta)).not.toBe(tel.codice);
    }
    s.dispositivi.set('D-tel', 'CURVA_TEL');
    s.buste.set('D-tel', finta);
    await pcConPannello(s);
    const mostrato = await codiceApprovazione('bob', 'D-tel', 'CURVA_TEL', finta);
    await waitFor(() => expect(screen.getByTestId('codice-D-tel')).toHaveTextContent(mostrato));
    expect(mostrato).not.toBe(tel.codice);
  });

  it('busta di un mio dispositivo come la elenca il server; nessuna busta o errore: null', async () => {
    const s = server();
    s.dispositivi.set('D-tel', 'CURVA_TEL');
    s.buste.set('D-tel', { chiave: 'K'.repeat(44), pq: null });
    expect(await bustaDiUnMioDispositivo({ io: 'bob', token: 't', deviceId: 'D-tel', api: apiService })).toEqual({ chiave: 'K'.repeat(44), pq: null });
    expect(await bustaDiUnMioDispositivo({ io: 'bob', token: 't', deviceId: 'D-altro', api: apiService })).toBeNull();
    expect(await bustaDiUnMioDispositivo({ io: 'bob', token: 't', deviceId: 'D-tel', api: {} })).toBeNull();
    apiService.getBusteDispositivi.mockRejectedValueOnce(new Error('rete'));
    expect(await bustaDiUnMioDispositivo({ io: 'bob', token: 't', deviceId: 'D-tel', api: apiService })).toBeNull();
  });

  it('telefono nuovo: pannello e avviso mostrano il codice con la sua busta', async () => {
    const s = server();
    nuovoDispositivo('pc');
    s.dispositivi.set('D-pc', 'CURVA_PC');
    await prepara('D-pc', 'CURVA_PC');
    nuovoDispositivo('tel');
    const mio = olmService.getOrCreateDeviceId();
    s.dispositivi.set(mio, 'CURVA_TEL');
    expect((await prepara(mio, 'CURVA_TEL')).stato).toBe('da_approvare');
    const atteso = await codiceApprovazione('bob', mio, 'CURVA_TEL', await bustaPerApprovazione('bob'));
    expect(atteso).not.toBe(await codiceApprovazione('bob', mio, 'CURVA_TEL'));
    const { default: Pannello } = await import('../src/components/DeviceManagementPanel.jsx');
    const { default: Avviso } = await import('../src/components/AvvisoDispositivoDaApprovare.jsx');
    render(<><Pannello token="t" /><Avviso onApri={() => {}} /></>);
    await waitFor(() => expect(screen.getByTestId('codice-questo-dispositivo')).toHaveTextContent(atteso));
    await waitFor(() => expect(screen.getByTestId('avviso-dispositivo-da-approvare')).toHaveTextContent(atteso));
  });

  it('collegamenti nel codice', () => {
    const pannello = readFileSync('src/components/DeviceManagementPanel.jsx', 'utf8');
    expect(pannello).toContain('busta: busteViste[d.id] || null');
    expect(pannello).toContain('codiceApprovazione(io, d.device_id, d.identity_key, buste[d.id])');
    expect(pannello).toContain('await bustaPerApprovazione(stato.io)');
    const avviso = readFileSync('src/components/AvvisoDispositivoDaApprovare.jsx', 'utf8');
    expect(avviso).toContain('codiceApprovazione(stato.io, stato.dispositivo, stato.curva, busta)');
    const busta = readFileSync('src/utils/busta.js', 'utf8');
    expect(busta).not.toMatch(/firmaBustaAltroDispositivo[\s\S]{0,400}getBusteDispositivi/);
  });
});
