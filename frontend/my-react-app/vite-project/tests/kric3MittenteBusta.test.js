// tests/kric3MittenteBusta.test.js  [palacan-kric3]
//
// Revisione del crypto layer, R1 parte 2 (B1): busta sigillata ricevuta. Il mittente dichiarato dentro la busta si
// verificava cercando la sua chiave come TESTO in tutta la risposta del server (anche nella voce di un altro utente)
// e un dispositivo non firmato dalla chiave principale del mittente passava. Ora: dispositivo firmato -> vale; non
// firmato -> scartata; persona senza chiave principale (o elenco non leggibile) -> regola di prima, ma solo nella
// voce del mittente.
import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { webcrypto } from 'node:crypto';

vi.mock('../src/wsClient', () => ({ sendToDevice: vi.fn(() => true), sendMessage: vi.fn(() => true), impostaDopoReset: vi.fn() }));
vi.mock('../src/apiService', () => ({ queryMatrixKeys: vi.fn(), getDispositiviDi: vi.fn(), getBustaKey: vi.fn(), publishBustaKey: vi.fn() }));
vi.mock('../src/utils/garanziaDispositivi', () => ({ esitoDispositivo: vi.fn() }));
import * as apiService from '../src/apiService';
import { esitoDispositivo } from '../src/utils/garanziaDispositivi';
import { bustaPubblica, _usaArchivio } from '../src/utils/busta';
import { sigilla, apriBustaRicevuta, _azzeraCache } from '../src/utils/busteSigillate';

function archivioInMemoria() {
  const dati = new Map();
  return (u) => ({ leggi: async (k) => dati.get(`${u}:${k}`), scrivi: async (k, v) => { dati.set(`${u}:${k}`, v); } });
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

async function bustaDaAlice() {
  const interno = {
    event_type: 'm.room_key', sender: 'alice', sender_key: 'CHIAVE_ALICE', algorithm: 'm.olm.v1.curve25519-aes-sha2',
    client_msg_id: 'roomkey-x', content: { algorithm: 'm.olm.v1.curve25519-aes-sha2', sender_key: 'CHIAVE_ALICE', ciphertext: { CHIAVE_BOB: { type: 0, body: 'CORPO!OLM' } } },
  };
  return { id: 'ev-1', type: 'to_device', event_type: 'm.sealed', content: { busta: await sigilla(await bustaPubblica('bob'), interno) } };
}

describe('B1 - mittente della busta sigillata', () => {
  beforeEach(() => {
    _usaArchivio(archivioInMemoria());
    _azzeraCache();
    vi.clearAllMocks();
  });

  it('dispositivo non (ancora) firmato: la busta NON si butta (chiave persa), vale la regola di prima; K2 decide prima di mostrare  [palacan-kric3b]', async () => {
    esitoDispositivo.mockResolvedValue('non_firmato');
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'CHIAVE_ALICE' } } });
    expect((await apriBustaRicevuta('bob', 't', await bustaDaAlice())).sender).toBe('alice');
    _azzeraCache();
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'ALTRA' } } });
    expect(await apriBustaRicevuta('bob', 't', await bustaDaAlice())).toBeNull();
    expect(esitoDispositivo).toHaveBeenCalledWith('bob', 'alice', expect.objectContaining({ curve: ['CHIAVE_ALICE'] }));
  });

  it('dispositivo firmato: busta aperta', async () => {
    esitoDispositivo.mockResolvedValue('firmato');
    const evento = await apriBustaRicevuta('bob', 't', await bustaDaAlice());
    expect(evento && evento.sender).toBe('alice');
  });

  it('senza chiave principale: regola di prima, ma la chiave deve stare nella voce di Alice', async () => {
    esitoDispositivo.mockResolvedValue('senza_principale');
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { mallory: { curve25519: 'CHIAVE_ALICE' }, alice: { curve25519: 'ALTRA' } } });
    expect(await apriBustaRicevuta('bob', 't', await bustaDaAlice())).toBeNull();
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'CHIAVE_ALICE' } } });
    expect((await apriBustaRicevuta('bob', 't', await bustaDaAlice())).sender).toBe('alice');
  });

  it('elenco dei dispositivi non leggibile: regola di prima (la chiave di stanza la ricontrolla K2 prima di mostrare)', async () => {
    esitoDispositivo.mockResolvedValue('errore');
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'CHIAVE_ALICE' } } });
    expect((await apriBustaRicevuta('bob', 't', await bustaDaAlice())).sender).toBe('alice');
  });
});
