// tests/f5bSigilloObbligatorio.test.js  [palacan-f5principale]
// F5b: busta d'invito, contatto o ingresso SENZA firma da chi ha una chiave principale: scartata (prima "consegnata ma
// non autenticata": chiunque conoscesse la busta pubblica di Bob poteva mandargli un invito "da Alice").
import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { webcrypto } from 'node:crypto';

vi.mock('../src/wsClient', () => ({ sendToDevice: vi.fn(() => true), sendMessage: vi.fn(() => true), impostaDopoReset: vi.fn() }));
vi.mock('../src/apiService', () => ({ queryMatrixKeys: vi.fn(), getDispositiviDi: vi.fn(), getBustaKey: vi.fn(), publishBustaKey: vi.fn() }));
vi.mock('../src/utils/garanziaDispositivi', () => ({ esitoDispositivo: vi.fn(async () => 'firmato') }));
vi.mock('../src/utils/sigilloMittente', () => ({
  TIPI_FIRMATI: ['palacan.invito', 'palacan.ingresso', 'palacan.contatto', 'palacan.recapito_richiesta'],
  firmaSigilloQuandoPronta: vi.fn(async () => null),
  valutaSigillo: vi.fn(),
}));
import { valutaSigillo } from '../src/utils/sigilloMittente';
import { bustaPubblica, _usaArchivio } from '../src/utils/busta';
import { sigilla, apriBustaRicevuta, _azzeraCache } from '../src/utils/busteSigillate';

function archivioInMemoria() {
  const dati = new Map();
  return (u) => ({ leggi: async (k) => dati.get(`${u}:${k}`), scrivi: async (k, v) => { dati.set(`${u}:${k}`, v); } });
}
beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
async function invitoDaAlice() {
  const interno = { v: 1, event_type: 'palacan.invito', sender: 'alice', sender_key: 'CHIAVE_ALICE', client_msg_id: 'x', content: { stanza: '11111111-1111-1111-1111-111111111111', segreto: 's', nome: 'G' } };
  return { id: 'ev', type: 'to_device', event_type: 'm.sealed', content: { busta: await sigilla(await bustaPubblica('bob'), interno) } };
}

describe('F5b - invito senza firma', () => {
  beforeEach(() => { _usaArchivio(archivioInMemoria()); _azzeraCache(); vi.clearAllMocks(); });

  it('mittente con chiave principale e nessuna firma: scartato', async () => {
    valutaSigillo.mockResolvedValue('senza_firma');
    expect(await apriBustaRicevuta('bob', 't', await invitoDaAlice())).toBeNull();
  });
  it('firmato: consegnato e autenticato; mittente senza chiave principale (app di prima): consegnato non autenticato', async () => {
    valutaSigillo.mockResolvedValue('firmata');
    expect((await apriBustaRicevuta('bob', 't', await invitoDaAlice()))._firmata).toBe(true);
    valutaSigillo.mockResolvedValue('senza_principale');
    expect((await apriBustaRicevuta('bob', 't', await invitoDaAlice()))._firmata).toBe(false);
  });
});
