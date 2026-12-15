// tests/king1.test.js  [palacan-king1]
//
// Account eliminato nella lista delle chat ("king"): prima i suoi dispositivi si chiedevano 2-3 volte a ogni apertura,
// sempre 404. Ora una richiesta sola per le domande contemporanee, e il 404 si ricorda per 10 minuti.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getDispositiviDi, _azzeraDispositiviDi, ASSENTE_DISPOSITIVI_MS } from '../src/apiService';

const risposta = (stato, corpo) => ({ ok: stato >= 200 && stato < 300, status: stato, json: async () => corpo });

beforeEach(() => {
  _azzeraDispositiviDi();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('getDispositiviDi', () => {
  it('domande contemporanee per la stessa persona: una sola richiesta, risultati separati', async () => {
    const f = vi.fn(async () => risposta(200, { dispositivi: [{ device_id: 'a' }], principale: { ed: 'x' }, elenco: null }));
    vi.stubGlobal('fetch', f);
    const [uno, due] = await Promise.all([getDispositiviDi('anna', 't'), getDispositiviDi('Anna', 't')]);
    expect(f).toHaveBeenCalledTimes(1);
    expect([...uno]).toEqual([{ device_id: 'a' }]);
    expect(uno.principale).toEqual({ ed: 'x' });
    expect(uno).not.toBe(due);
    uno.push('cambiato da chi chiama');
    expect(due).toHaveLength(1);
  });

  it('a richiesta finita la successiva va di nuovo al server (niente risposte vecchie per chi esiste)', async () => {
    const f = vi.fn(async () => risposta(200, { dispositivi: [] }));
    vi.stubGlobal('fetch', f);
    await getDispositiviDi('anna', 't');
    await getDispositiviDi('anna', 't');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('account eliminato (404): lo stesso errore di prima, poi niente richieste per 10 minuti, poi si richiede', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T00:00:00Z'));
    const f = vi.fn(async () => risposta(404, { detail: 'Utente non trovato' }));
    vi.stubGlobal('fetch', f);
    await expect(getDispositiviDi('king', 't')).rejects.toMatchObject({ status: 404 });
    await expect(getDispositiviDi('king', 't')).rejects.toMatchObject({ status: 404 });
    await expect(getDispositiviDi('KING', null)).rejects.toMatchObject({ status: 404 });
    expect(f).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(Date.parse('2026-12-15T00:00:00Z') + ASSENTE_DISPOSITIVI_MS + 1));
    await expect(getDispositiviDi('king', 't')).rejects.toMatchObject({ status: 404 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('un errore diverso dal 404 non si ricorda', async () => {
    const f = vi.fn(async () => risposta(500, { detail: 'errore' }));
    vi.stubGlobal('fetch', f);
    await expect(getDispositiviDi('anna', 't')).rejects.toMatchObject({ status: 500 });
    await expect(getDispositiviDi('anna', 't')).rejects.toMatchObject({ status: 500 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('collegamento: la funzione vera e\' questa', () => {
    expect(readFileSync('src/apiService.js', 'utf8')).toContain('dispositiviAssenti.set(chi, Date.now() + ASSENTE_DISPOSITIVI_MS);');
  });
});
