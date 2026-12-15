// tests/push1Notifiche.test.jsx  [palacan-push1]
// Notifiche push: interruttore nel menu, guida "Aggiungi a Home" su iPhone, iscrizione con la chiave del server,
// rinnovo a ogni accesso, uscita che toglie solo questo browser; manifest, icone e nginx senza cache per sw.js.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as push from '../src/pushService';
import ImpostazioniNotifiche from '../src/components/ImpostazioniNotifiche';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k }) }));

const leggi = (p) => readFileSync(p, 'utf8');
const CHIAVE = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/prova';

let chiamate;
let iscrizione;
let pushManager;
const uaOriginale = navigator.userAgent;

function prepara({ permesso = 'default', ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140', standalone = false } = {}) {
  chiamate = [];
  iscrizione = {
    endpoint: ENDPOINT,
    options: { applicationServerKey: null },
    toJSON: () => ({ endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: 'p256', auth: 'aut' } }),
    unsubscribe: vi.fn(async () => true),
  };
  pushManager = { getSubscription: vi.fn(async () => null), subscribe: vi.fn(async () => iscrizione) };
  const reg = { pushManager };
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { getRegistration: vi.fn(async () => reg), register: vi.fn(async () => reg), ready: Promise.resolve(reg) }, configurable: true,  // [palacan-ios1] ready
  });
  window.PushManager = function PushManager() {};
  window.Notification = { permission: permesso, requestPermission: vi.fn(async () => { window.Notification.permission = 'granted'; return 'granted'; }) };
  window.matchMedia = vi.fn(() => ({ matches: standalone }));
  global.fetch = vi.fn(async (url, opzioni = {}) => {
    chiamate.push({ url, metodo: opzioni.method || 'GET', corpo: opzioni.body ? JSON.parse(opzioni.body) : null, auth: opzioni.headers?.Authorization });
    if (String(url).endsWith('/push/chiave-pubblica')) return { ok: true, status: 200, json: async () => ({ chiave: CHIAVE }) };
    return { ok: true, status: 204, json: async () => ({}) };
  });
}

beforeEach(() => {
  localStorage.clear();
  push._azzeraPerProve();
  prepara();
});

afterEach(() => {
  Object.defineProperty(navigator, 'userAgent', { value: uaOriginale, configurable: true });
  delete window.PushManager;
  delete window.Notification;
});

describe('push1 - stato delle notifiche', () => {
  it('iPhone fuori dalla schermata Home: serve-home', () => {
    prepara({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' });
    expect(push.statoNotifiche()).toBe('serve-home');
  });
  it('iPhone aperto dalla Home: si possono attivare', () => {
    prepara({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1', standalone: true });
    expect(push.statoNotifiche()).toBe('spente');
  });
  it('permesso negato dal browser: negate', () => {
    prepara({ permesso: 'denied' });
    expect(push.statoNotifiche()).toBe('negate');
  });
  it('browser senza push: non-supportate', () => {
    delete window.PushManager;
    expect(push.statoNotifiche()).toBe('non-supportate');
  });
});

describe('push1 - attivare, rinnovare, uscire', () => {
  it('attiva: permesso, chiave dal server, iscrizione con solo indirizzo e chiavi', async () => {
    expect(await push.attivaNotifiche('tok')).toBe('attive');
    expect(window.Notification.requestPermission).toHaveBeenCalledTimes(1);
    const opzioni = pushManager.subscribe.mock.calls[0][0];
    expect(opzioni.userVisibleOnly).toBe(true);
    expect(opzioni.applicationServerKey).toBeInstanceOf(Uint8Array);
    expect(opzioni.applicationServerKey.length).toBe(65);
    const reg = chiamate.find((c) => c.url.endsWith('/push/register'));
    expect(reg.corpo).toEqual({ endpoint: ENDPOINT, keys: { p256dh: 'p256', auth: 'aut' } });
    expect(reg.auth).toBe('Bearer tok');
    expect(push.statoNotifiche()).toBe('attive');
  });

  it('disattiva: il server toglie questo browser, il browser si disiscrive', async () => {
    await push.attivaNotifiche('tok');
    pushManager.getSubscription.mockResolvedValue(iscrizione);
    expect(await push.disattivaNotifiche('tok')).toBe('spente');
    expect(chiamate.find((c) => c.url.endsWith('/push/unregister')).corpo).toEqual({ endpoint: ENDPOINT });
    expect(iscrizione.unsubscribe).toHaveBeenCalled();
  });

  it('rinnovo a ogni accesso: una volta per pagina e per utente, solo se attive', async () => {
    expect(await push.rinnovaIscrizione('tok', 'ada')).toBe(false);  // mai attivate
    await push.attivaNotifiche('tok');
    push._azzeraPerProve();
    chiamate.length = 0;
    expect(await push.rinnovaIscrizione('tok', 'ada')).toBe(true);
    expect(await push.rinnovaIscrizione('tok2', 'ada')).toBe(false);  // token rinnovato: niente richieste in piu'
    expect(chiamate.filter((c) => c.url.endsWith('/push/register'))).toHaveLength(1);
  });

  it('uscita: il server dimentica questo browser, l\'iscrizione del browser resta (Safari ne crea una solo da un tocco)', async () => {
    await push.attivaNotifiche('tok');
    pushManager.getSubscription.mockResolvedValue(iscrizione);
    await push.togliIscrizioneDispositivo('tok');
    expect(chiamate.find((c) => c.url.endsWith('/push/unregister')).corpo).toEqual({ endpoint: ENDPOINT });
    expect(iscrizione.unsubscribe).not.toHaveBeenCalled();
    expect(push.preferenzaNotifiche()).toBe(true);
  });

  it('push non configurate sul server: errore chiaro, nessuna iscrizione', async () => {
    global.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }));
    await expect(push.attivaNotifiche('tok')).rejects.toThrow('push-non-configurate');
    expect(push.preferenzaNotifiche()).toBe(false);
  });
});

describe('push1 - interruttore nel menu', () => {
  it('su iPhone fuori dalla Home: interruttore spento e guida in tre passi', () => {
    prepara({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' });
    const { container } = render(<ImpostazioniNotifiche authToken="tok" />);
    expect(screen.getByRole('switch').disabled).toBe(true);
    expect(container.querySelector('[data-guida-home="si"] ol').children).toHaveLength(3);
  });
  it('un tocco attiva le notifiche', async () => {
    render(<ImpostazioniNotifiche authToken="tok" />);
    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
  });
});

describe('push1 - app installabile e collegamenti', () => {
  it('manifest con icone vere, collegato dalla pagina', () => {
    const m = JSON.parse(leggi('public/manifest.webmanifest'));
    expect(m.display).toBe('standalone');
    expect(m.name).toBe('Palacans');
    for (const icona of m.icons) expect(existsSync(`public${icona.src}`), icona.src).toBe(true);
    expect(leggi('index.html')).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(leggi('public/sw.js')).toContain("icon: '/icon-192.png'");
  });
  it('nginx: sw.js e manifest mai in cache, con le intestazioni di sicurezza', () => {
    const conf = leggi('nginx/nginx.conf');
    for (const nome of ['= /sw.js', '= /manifest.webmanifest']) {
      const blocco = conf.match(new RegExp(`location ${nome.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} \\{([^}]*)\\}`));
      expect(blocco, nome).toBeTruthy();
      expect(blocco[1]).toContain('Cache-Control "no-cache"');
      expect(blocco[1]).toContain('include /etc/nginx/palacan-intestazioni.conf;');
    }
  });
  it('App: rinnovo a ogni accesso e uscita che toglie questo browser prima della revoca della sessione', () => {
    const app = leggi('src/App.jsx');
    expect(app).toContain('rinnovaIscrizione(authToken, currentUsername)');
    const uscita = app.indexOf('await togliIscrizioneDispositivo(authTokenRef.current)');
    expect(uscita).toBeGreaterThan(0);
    expect(uscita).toBeLessThan(app.indexOf('await apiService.logout(tokenToRevoke);'));
  });
  it('Dashboard: interruttore solo per gli account personali, con il token', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain("{userRole === 'consumer' ? <ImpostazioniNotifiche authToken={authToken} /> : null}");
    expect(d).toMatch(/function AccountMenu\(\{ username, userId, userRole, authToken,/);
  });
});
