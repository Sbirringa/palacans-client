// tests/dic33aNienteViaVecchia.test.js  [palacan-dic33a]
//
// Chiavi di stanza, richieste di chiavi e chiavi inoltrate verso un ALTRO utente partono SOLO in busta sigillata.
// Prima, senza busta valida del destinatario, partivano per la vecchia via: il server salvava mittente, destinatario,
// stanza e un identificativo con stanza, sessione e nomi (chi manda chiavi a chi, e per quale chat).
// Ora non parte niente, si restituisce false e si ritenta: appena la busta c'e', parte sigillata.
// Verso i PROPRI dispositivi resta il modo di oggi fino a dic33b (busta per ogni dispositivo).
// Crittografia VERA (WebCrypto X25519 + AES-GCM), come in busteSigillate.test.js.
import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

vi.mock('../src/wsClient', () => ({ sendToDevice: vi.fn(() => true), sendMessage: vi.fn(() => true) }));
vi.mock('../src/apiService', () => ({ getBustaKey: vi.fn(), queryMatrixKeys: vi.fn(), publishBustaKey: vi.fn() }));
import * as ws from '../src/wsClient';
import * as apiService from '../src/apiService';
import { bustaPubblica, _usaArchivio } from '../src/utils/busta';
import { inviaChiaveDiStanza, apriBustaRicevuta, _azzeraCache } from '../src/utils/busteSigillate';

function archivioInMemoria() {
  const dati = new Map();
  return (u) => ({ leggi: async (k) => dati.get(`${u}:${k}`), scrivi: async (k, v) => { dati.set(`${u}:${k}`, v); } });
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

const STANZA = 'stanza-dic33a';
const CORPO_OLM = 'CORPO!OLM';
const chiave = (bersaglio, tipo = 'm.room_key') => ({
  eventType: tipo, targetUsername: bersaglio, roomId: STANZA,
  clientMsgId: `roomkey-${STANZA}-sess-${bersaglio}-D1`, algorithm: 'm.olm.v1.curve25519-aes-sha2', senderKey: 'CHIAVE_ALICE',
  content: { algorithm: 'm.olm.v1.curve25519-aes-sha2', sender_key: 'CHIAVE_ALICE', ciphertext: { CHIAVE_BOB: { type: 0, body: CORPO_OLM } } },
});
const TIPI = ['m.room_key', 'm.room_key_request', 'm.forwarded_room_key'];

describe('dic33a - verso un altro utente: solo busta sigillata, mai la vecchia via', () => {
  beforeEach(() => { _usaArchivio(archivioInMemoria()); _azzeraCache(); vi.clearAllMocks(); });
  afterEach(() => { vi.useRealTimers(); });

  it.each(TIPI)('%s senza busta del destinatario: non parte niente e restituisce false', async (tipo) => {
    apiService.getBustaKey.mockResolvedValue(null);
    expect(await inviaChiaveDiStanza('alice', 't', chiave('bob', tipo))).toBe(false);
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    expect(ws.sendMessage).not.toHaveBeenCalled();
  });

  it('errore nel leggere la busta (rete, server): non parte niente', async () => {
    apiService.getBustaKey.mockRejectedValue(new Error('rete'));
    expect(await inviaChiaveDiStanza('alice', 't', chiave('bob'))).toBe(false);
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    expect(ws.sendMessage).not.toHaveBeenCalled();
  });

  it('senza utente o senza token: non parte niente (prima: la vecchia via)', async () => {
    apiService.getBustaKey.mockResolvedValue(await bustaPubblica('bob'));
    expect(await inviaChiaveDiStanza(null, 't', chiave('bob'))).toBe(false);
    expect(await inviaChiaveDiStanza('alice', null, chiave('bob'))).toBe(false);
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    expect(ws.sendMessage).not.toHaveBeenCalled();
  });

  it('si ritenta: appena la busta c\'e\' (dopo il minuto in cui la mancanza e\' ricordata), parte sigillata', async () => {
    apiService.getBustaKey.mockResolvedValue(null);
    expect(await inviaChiaveDiStanza('alice', 't', chiave('bob'))).toBe(false);
    apiService.getBustaKey.mockResolvedValue(await bustaPubblica('bob'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 61 * 1000);
    await inviaChiaveDiStanza('alice', 't', chiave('bob'));
    vi.useRealTimers();
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    const inviato = ws.sendMessage.mock.calls[0][0];
    expect(inviato.event_type).toBe('m.sealed');
    // fuori dalla busta solo il destinatario: niente mittente, stanza, sessione, chiave del mittente, corpo Olm
    for (const segreto of ['alice', STANZA, 'sess-', 'CHIAVE_ALICE', CORPO_OLM, 'roomkey']) {
      expect(JSON.stringify(inviato)).not.toContain(segreto);
    }
    // e chi la riceve la apre davvero e verifica il mittente
    apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'CHIAVE_ALICE' } } });
    const evento = await apriBustaRicevuta('bob', 't', { id: 'e1', type: 'to_device', event_type: 'm.sealed', content: inviato.content });
    expect(evento.sender).toBe('alice');
    expect(evento.content.ciphertext.CHIAVE_BOB.body).toBe(CORPO_OLM);
  });

  it('verso i propri dispositivi senza la loro busta: il modo di oggi, mai la busta per utente [dic33b2]', async () => {
    await inviaChiaveDiStanza('alice', 't', chiave('alice', 'm.forwarded_room_key'));
    expect(ws.sendToDevice).toHaveBeenCalledTimes(1);
    expect(ws.sendToDevice.mock.calls[0][0].targetUsername).toBe('alice');
    expect(apiService.getBustaKey).not.toHaveBeenCalled();
    expect(ws.sendMessage).not.toHaveBeenCalled();
  });

  it('nel codice la vecchia via resta solo verso i propri dispositivi', () => {
    const testo = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(testo.split('sendToDevice(').length - 1).toBe(1);
    // [palacan-dic33b2] l'unica vecchia via: verso i PROPRI dispositivi che non hanno ancora la loro busta
    expect(testo).toContain('return sendToDevice(parametri);  // [palacan-dic33b2] solo verso i PROPRI dispositivi senza busta');
    expect(testo).toContain('if (versoMe) return modoDiOggi(parametri);');
    expect(testo.split('modoDiOggi(parametri)').length - 1).toBe(3);
    expect(testo).not.toContain('/* qualunque problema: il modo di oggi */');
  });
});
