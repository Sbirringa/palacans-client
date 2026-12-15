// tests/sessione1Blocco.test.jsx  [palacan-sessione1]
//
// Dopo 30 minuti: blocco + sessione chiusa sul server (chat e chiavi restano). Lo scorrimento fatto dall'app da sola non
// conta piu' come attivita'; allo sblocco si tiene la sessione nuova.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { useBloccoInattivita, verificaPassword, chiudiSessione } from '../src/utils/bloccoInattivita';

const MIN = 60 * 1000;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sessione1 - cosa conta come attivita\'', () => {
  it('lo scorrimento fatto dall\'app (scroll) NON rimanda il blocco', () => {
    const { result } = renderHook(() => useBloccoInattivita('mario'));
    act(() => { vi.setSystemTime(Date.now() + 20 * MIN); document.body.dispatchEvent(new Event('scroll')); });
    act(() => { vi.setSystemTime(Date.now() + 11 * MIN); vi.advanceTimersByTime(15000); });
    expect(result.current.bloccato).toBe(true);
  });

  it('un tocco o un tasto lo rimandano ancora', () => {
    const { result } = renderHook(() => useBloccoInattivita('mario'));
    act(() => { vi.setSystemTime(Date.now() + 20 * MIN); window.dispatchEvent(new Event('touchstart')); });
    act(() => { vi.setSystemTime(Date.now() + 20 * MIN); vi.advanceTimersByTime(15000); });
    expect(result.current.bloccato).toBe(false);
  });
});

describe('sessione1 - sessione sul server', () => {
  it('sblocco: la sessione nuova si tiene (nessun logout) e se ne restituiscono i dati', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ access_token: 'nuovo', refresh_token: 'rinnovo' }), { status: 200 }),
    );
    const dati = await verificaPassword({ apiUrl: 'https://api', utente: 'mario', azienda: null, password: 'x', tieniSessione: true });
    expect(dati).toMatchObject({ access_token: 'nuovo', refresh_token: 'rinnovo' });
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe('https://api/auth/login-consumer');
  });

  it('chiudiSessione: logout sul server con il token, mai un\'eccezione', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    expect(await chiudiSessione({ apiUrl: 'https://api', token: 'tok' })).toBe(true);
    expect(f.mock.calls[0][0]).toBe('https://api/auth/logout');
    expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    f.mockRejectedValueOnce(new Error('rete'));
    expect(await chiudiSessione({ apiUrl: 'https://api', token: 'tok' })).toBe(false);
    expect(await chiudiSessione({ apiUrl: 'https://api', token: null })).toBe(false);
  });

  it('App.jsx: al blocco chiude la sessione, i 401 non fanno uscire, allo sblocco salva i token nuovi', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('chiudiSessione({ apiUrl: apiService.API_URL, token: authTokenRef.current })');
    expect(app).toContain('if (schermoBloccatoRef.current) { sessioneFinitaRef.current = true; return; }');  // [palacan-sessione2]
    expect(app).toContain('tieniSessione: Boolean(currentWorkspaceId) || sessioneFinitaRef.current,');  // [palacan-sessione2]
    expect(app).toContain("await setSecureItem('token', nuova.access_token);");
    expect(app.indexOf('const schermoBloccatoRef = useRef(false);')).toBeLessThan(app.indexOf('if (schermoBloccatoRef.current) {'));  // [palacan-sessione2]
  });
});
