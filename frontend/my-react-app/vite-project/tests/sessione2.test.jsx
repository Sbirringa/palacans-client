// tests/sessione2.test.jsx  [palacan-sessione2]
//
// Sessioni lunghe come Signal/WhatsApp. Account personale: il blocco dopo 30 minuti e' solo sul dispositivo (la
// sessione resta, messaggi e notifiche continuano). Account aziendale: al blocco la sessione si chiude anche sul server,
// come prima. Se la sessione finisce davvero, il rinnovo non si riprova all'infinito con lo stesso token morto.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fetchWithAuth, refreshAccessToken, onAuthExpired, onTokenRefreshed } from '../src/apiService.js';
import { setSecureItem } from '../src/secureStorage.js';
import { verificaPassword } from '../src/utils/bloccoInattivita';

function risposta(status, corpo) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => corpo,
    text: async () => JSON.stringify(corpo),
    headers: { get: () => 'application/json' },
  };
}

beforeEach(() => {
  localStorage.clear();
  onAuthExpired(null);
  onTokenRefreshed(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('sessione2 - rinnovo rifiutato: niente tentativi a raffica', () => {
  it('dopo un rifiuto del server, lo stesso refresh token non va piu\' in rete; uno nuovo si', async () => {
    await setSecureItem('refresh_token', 's2-morto');
    const avvisi = [];
    onAuthExpired((e) => avvisi.push(e));
    globalThis.fetch = vi.fn().mockImplementation(async (url) => (
      String(url).includes('/auth/refresh')
        ? risposta(401, { detail: 'Refresh token non valido' })
        : risposta(401, { detail: 'Sessione terminata' })
    ));

    await expect(fetchWithAuth('/rooms', 'tok-vecchio')).rejects.toMatchObject({ isAuthExpired: true });
    const rinnoviPrima = globalThis.fetch.mock.calls.filter(([u]) => String(u).includes('/auth/refresh')).length;
    expect(rinnoviPrima).toBe(1);
    expect(avvisi.length).toBe(1);  // l'app e' avvisata una volta (logout, o sblocco con sessione nuova)

    for (let i = 0; i < 5; i += 1) {
      await expect(fetchWithAuth('/rooms', 'tok-vecchio')).rejects.toMatchObject({ isAuthExpired: true });
    }
    const rinnoviDopo = globalThis.fetch.mock.calls.filter(([u]) => String(u).includes('/auth/refresh')).length;
    expect(rinnoviDopo).toBe(1);  // nessun altro "Refresh token non valido"
    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 401, isAuthExpired: true });

    // nuovo accesso (o sblocco): token diverso, il rinnovo torna a funzionare
    await setSecureItem('refresh_token', 's2-nuovo');
    globalThis.fetch = vi.fn().mockResolvedValue(risposta(200, { access_token: 'a2', refresh_token: 'r2' }));
    await expect(refreshAccessToken()).resolves.toBe('a2');
  });

  it('un errore di rete NON segna il token come morto', async () => {
    await setSecureItem('refresh_token', 's2-rete');
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(risposta(200, { access_token: 'a3', refresh_token: 'r3' }));
    await expect(refreshAccessToken()).rejects.toThrow();
    await expect(refreshAccessToken()).resolves.toBe('a3');
  });
});

describe('sessione2 - sblocco', () => {
  it('account personale con la sessione ancora buona: la prova si chiude, la sessione di prima resta', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ access_token: 'prova', refresh_token: 'x' }), { status: 200 }),
    );
    expect(await verificaPassword({ apiUrl: 'https://api', utente: 'mario', azienda: null, password: 'x' })).toBe(true);
    expect(f.mock.calls[1][0]).toBe('https://api/auth/logout');
    expect(f.mock.calls[1][1].headers.Authorization).toBe('Bearer prova');
  });
});

describe('sessione2 - App.jsx', () => {
  const app = readFileSync('src/App.jsx', 'utf8');

  it('al blocco la sessione si chiude sul server solo per gli account aziendali', () => {
    const effetto = app.slice(app.indexOf('if (!schermoBloccato || !authTokenRef.current) return;'));
    const personale = effetto.indexOf('if (!currentWorkspaceId) {');
    expect(personale).toBeGreaterThan(-1);
    expect(personale).toBeLessThan(effetto.indexOf('chiudiSessione({ apiUrl: apiService.API_URL, token: authTokenRef.current })'));
    expect(personale).toBeLessThan(effetto.indexOf('disconnectPresence();'));
    expect(app).toContain('}, [schermoBloccato, currentWorkspaceId]);');
  });

  it('una sessione finita durante il blocco: niente logout, allo sblocco si tiene quella nuova', () => {
    expect(app).toContain('if (schermoBloccatoRef.current) { sessioneFinitaRef.current = true; return; }');
    expect(app).toContain('tieniSessione: Boolean(currentWorkspaceId) || sessioneFinitaRef.current,');
    expect(app.indexOf('const sessioneFinitaRef = useRef(false);')).toBeLessThan(app.indexOf('sessioneFinitaRef.current = true;'));
    const sblocco = app.slice(app.indexOf('const sbloccaConPassword = useCallback('));
    expect(sblocco.indexOf('sessioneFinitaRef.current = false;')).toBeLessThan(sblocco.indexOf('sbloccaSchermo();'));
  });

  it('fuori dal blocco una sessione finita porta subito al login (come prima)', () => {
    expect(app).toContain("performLogout(false, 'Sessione scaduta. Effettua di nuovo il login.');");
  });
});
