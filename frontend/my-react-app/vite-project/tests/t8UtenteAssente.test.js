// tests/t8UtenteAssente.test.js  [palacan-t8assente]
//
// Tipo 8 (affidabilita'): un utente che il server non trova piu' (account eliminato) faceva ripetere all'infinito la
// richiesta dei suoi dispositivi (404 ogni 30 secondi e a ogni messaggio). Ora:
//   - 404 = risposta definitiva: si ricorda per 10 minuti, i suoi messaggi non verificati non si mostrano (come K2),
//     niente riprove programmate;
//   - errore di rete: si ricorda solo 15 secondi (niente raffiche) e si riprova come prima;
//   - un esito buono gia' ricordato resta valido.
import { describe, it, expect, beforeEach, vi } from 'vitest';

const { creatori } = vi.hoisted(() => ({ creatori: new Map() }));
vi.mock('../src/apiService', () => ({ getDispositiviDi: vi.fn() }));
vi.mock('../src/utils/fiduciaContatti', () => ({ valutaPrincipale: vi.fn(async ({ principale }) => ({ principale: principale || null })) }));
vi.mock('../src/utils/chiavePrincipale', () => ({
  dispositivoFirmato: (u, p, d) => d.firmato === true,
  dispositivoFirmatoV2: () => false,
}));
vi.mock('../src/utils/elencoFirmato', () => ({ valutaElenco: () => null }));
vi.mock('../src/utils/creatoriChiavi', () => ({ leggiCreatore: (io, sid) => creatori.get(sid) || null }));
vi.mock('../src/utils/statoGruppo', () => ({ statoConosciuto: () => null, leggiStatoGruppo: vi.fn(async () => null) }));
vi.mock('../src/utils/segretiStanze', () => ({ segretoConfermato: () => null }));
vi.mock('../src/utils/firmaAutore', () => ({ riprovaInAttesa: vi.fn(), curveDellaChiaveFirma: () => [] }));
import * as apiService from '../src/apiService';
import { riprovaInAttesa } from '../src/utils/firmaAutore';
import { mittenteGarantito, _azzeraGaranzieMittente } from '../src/utils/garanziaMittente';
import { esitoDispositivo, _azzeraGaranzieDispositivi, ASSENTE_MS, ERRORE_MS } from '../src/utils/garanziaDispositivi';

const ORA = 5_000_000;
const non404 = () => Object.assign(new Error('User not found'), { status: 404 });

beforeEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  creatori.clear();
  _azzeraGaranzieMittente();
  _azzeraGaranzieDispositivi();
  apiService.getDispositiviDi.mockReset();
  riprovaInAttesa.mockReset();
  // primo avvio del controllo prima delle chiavi di queste prove
  mittenteGarantito({ io: 'bob', sessionId: 'X', ora: ORA - 1000 });
});

describe('T8 - utente che il server non trova piu\'', () => {
  it('404: una sola richiesta per 10 minuti, esito "assente", niente riprove all\'infinito', async () => {
    apiService.getDispositiviDi.mockRejectedValue(non404());
    expect(await esitoDispositivo('bob', 'king', { curve: ['c'], ora: ORA })).toBe('assente');
    expect(await esitoDispositivo('bob', 'king', { curve: ['c'], ora: ORA + ASSENTE_MS - 1 })).toBe('assente');
    expect(apiService.getDispositiviDi).toHaveBeenCalledTimes(1);
    expect(await esitoDispositivo('bob', 'king', { curve: ['c'], ora: ORA + ASSENTE_MS + 1 })).toBe('assente');
    expect(apiService.getDispositiviDi).toHaveBeenCalledTimes(2);
  });

  it('i messaggi non ancora verificati di un utente assente non si mostrano e non si riprogramma niente', async () => {
    vi.useFakeTimers();
    creatori.set('S1', { utente: 'king', chiave: 'curva-king', verifica: 'coerente', registrato: ORA });
    apiService.getDispositiviDi.mockRejectedValue(non404());
    expect(await mittenteGarantito({ io: 'bob', sessionId: 'S1', token: 't', ora: ORA })).toBe('rifiutata');
    vi.advanceTimersByTime(60000);
    expect(riprovaInAttesa).not.toHaveBeenCalled();
  });

  it('errore di rete: si ricorda solo per poco (niente raffiche) e poi si riprova come prima', async () => {
    apiService.getDispositiviDi.mockRejectedValue(new Error('rete'));
    expect(await esitoDispositivo('bob', 'alice', { curve: ['c'], ora: ORA })).toBe('errore');
    expect(await esitoDispositivo('bob', 'alice', { curve: ['c'], ora: ORA + 1000 })).toBe('errore');
    expect(apiService.getDispositiviDi).toHaveBeenCalledTimes(1);
    apiService.getDispositiviDi.mockResolvedValue(Object.assign([{ identity_key: 'c', firmato: true }], { principale: { ed: 'p' } }));
    expect(await esitoDispositivo('bob', 'alice', { curve: ['c'], ora: ORA + ERRORE_MS + 1 })).toBe('firmato');
  });

  it('un esito buono gia\' ricordato resta: il 404 dopo non toglie i messaggi gia\' verificati', async () => {
    creatori.set('S1', { utente: 'king', chiave: 'curva-king', verifica: 'coerente', registrato: ORA });
    apiService.getDispositiviDi.mockResolvedValue(Object.assign([{ identity_key: 'curva-king', firmato: true }], { principale: { ed: 'p' } }));
    expect(await mittenteGarantito({ io: 'bob', sessionId: 'S1', token: 't', ora: ORA })).toBe('ok');
    _azzeraGaranzieDispositivi();
    apiService.getDispositiviDi.mockRejectedValue(non404());
    expect(await mittenteGarantito({ io: 'bob', sessionId: 'S1', token: 't', ora: ORA + 1 })).toBe('ok');
  });
});
