// tests/propri1OlmPropri.test.js  [palacan-propri1]
//
// encryptRoomKeyForAllDevices verso me stesso: senza l'elenco dei miei altri dispositivi firmati non parte niente, e non si
// chiede al server nessuna chiave usa e getta (ne' il ripiego sul bundle singolo).
import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/apiService.js', () => ({ getDeviceBundles: vi.fn(async () => []), getKeyBundle: vi.fn() }));
import * as apiService from '../src/apiService.js';
import { encryptRoomKeyForAllDevices } from '../src/olmService';

const roomKeyContent = { algorithm: 'm.megolm.v1.aes-sha2', room_id: 'r', session_id: 's', session_key: 'k' };

describe('propri1 - olmService verso i miei dispositivi', () => {
  it('senza elenco firmato, elenco vuoto o non valido: niente, nessuna chiave chiesta al server', async () => {
    for (const dispositiviPropri of [undefined, null, new Map(), [['tel', 'CURVA_TEL']], { tel: 'CURVA_TEL' }]) {
      const r = await encryptRoomKeyForAllDevices({
        account: {}, username: 'alice', targetUsername: 'alice', sessions: {}, token: 't', roomKeyContent, dispositiviPropri,
      });
      expect(r).toEqual([]);
    }
    expect(apiService.getDeviceBundles).not.toHaveBeenCalled();
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });
});
