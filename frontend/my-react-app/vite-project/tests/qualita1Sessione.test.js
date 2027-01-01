// tests/qualita1Sessione.test.js  [palacan-qualita1]
// Sessione finita: dopo il rifiuto del server le richieste periodiche si fermano; con un accesso nuovo ripartono.
import { expect, it, vi } from 'vitest';
import * as api from '../src/apiService.js';
import { setSecureItem } from '../src/secureStorage';

it('dopo il rifiuto non si chiede piu\' niente, e con un accesso nuovo si riparte', async () => {
  const risposta = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
  const rete = vi.fn(async () => risposta(401, { detail: 'no' }));
  vi.stubGlobal('fetch', rete);
  await setSecureItem('refresh_token', 'vecchio');
  const avviso = vi.fn();
  api.onAuthExpired(avviso);
  await expect(api.fetchWithAuth('/a', 'morto')).rejects.toMatchObject({ isAuthExpired: true });
  expect(rete).toHaveBeenCalledTimes(2);  // la richiesta e un solo tentativo di rinnovo
  expect(avviso).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 5; i += 1) await expect(api.fetchWithAuth('/a', 'morto')).rejects.toMatchObject({ status: 401, isAuthExpired: true });
  expect(rete).toHaveBeenCalledTimes(2);
  rete.mockImplementation(async () => risposta(200, { ok: 1 }));
  await setSecureItem('refresh_token', 'nuovo');
  await expect(api.fetchWithAuth('/a', 'vivo')).resolves.toEqual({ ok: 1 });
  vi.unstubAllGlobals();
});
