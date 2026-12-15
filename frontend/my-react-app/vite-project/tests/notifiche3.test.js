// tests/notifiche3.test.js  [palacan-notifiche3]
// Service worker: ogni messaggio avvisa davvero (prima una notifica gia' presente veniva sostituita in silenzio),
// numero sull'icona come le altre app, notifica di prova. App: prova dalle impostazioni, numero azzerato all'apertura.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function caricaSw() {
  const ascolta = {};
  const mostrate = [];
  const badge = [];
  const memoria = new Map();
  const self = {
    navigator: { language: 'it-IT', setAppBadge: async (n) => { badge.push(n); } },
    registration: { showNotification: async (titolo, opzioni) => { mostrate.push({ titolo, opzioni }); } },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (nome, f) => { ascolta[nome] = f; },
    location: { origin: 'https://app.esempio.test' },
  };
  const caches = {
    open: async () => ({
      match: async (k) => (memoria.has(k) ? { text: async () => memoria.get(k) } : undefined),
      put: async (k, r) => { memoria.set(k, await r.text()); },
    }),
  };
  class Response { constructor(t) { this.t = t; } async text() { return this.t; } }
  vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, Response, Promise });
  const push = async (dati) => {
    let attesa = null;
    ascolta.push({ data: { json: () => dati }, waitUntil: (p) => { attesa = p; } });
    await attesa;
  };
  return { push, mostrate, badge };
}

describe('notifiche3 - service worker', () => {
  it('ogni messaggio avvisa (renotify) e aumenta il numero sull\'icona', async () => {
    const sw = caricaSw();
    await sw.push({ v: 1, tipo: 'sveglia' });
    await sw.push({ v: 1, tipo: 'sveglia' });
    expect(sw.mostrate).toHaveLength(2);
    expect(sw.mostrate[0].opzioni.renotify).toBe(true);
    expect(sw.mostrate[0].titolo).toBe('Hai un nuovo messaggio');  // [palacan-notifiche6] nel titolo
    expect(sw.mostrate[0].opzioni.body).toBe('Tocca per leggerlo');
    expect(sw.badge).toEqual([1, 2]);
  });
  it('notifica di prova con il suo testo, senza numero', async () => {
    const sw = caricaSw();
    await sw.push({ v: 1, tipo: 'prova' });
    expect(sw.mostrate[0].titolo).toBe('Notifica di prova: funziona');  // [palacan-notifiche6]
    expect(sw.badge).toEqual([]);
  });
  it('le chiamate restano come prima', async () => {
    const sw = caricaSw();
    await sw.push({ v: 1, tipo: 'chiamata' });
    expect(sw.mostrate[0].titolo).toBe('Chiamata in arrivo');  // [palacan-notifiche6]
    expect(sw.mostrate[0].opzioni.body).toBe('Tocca per rispondere');
    expect(sw.badge).toEqual([]);
  });
});

describe('notifiche3 - app', () => {
  it('impostazioni: bottone di prova solo con le notifiche attive', () => {
    const s = readFileSync('src/components/ImpostazioniNotifiche.jsx', 'utf8');
    expect(s).toContain("{t('dashboard.account_menu.notifications_test')}");
    expect(s).toContain('const r = await provaNotifica(authToken);');
  });
  it('numero azzerato all\'apertura e stato delle notifiche in diagnostica', () => {
    const m = readFileSync('src/main.jsx', 'utf8');
    expect(m).toContain('installaAzzeraBadge();');
    expect(m).toContain('diagnosticaNotifiche(scriviDiagnostica);');
  });
  it('testi in 5 lingue', () => {
    for (const l of ['it', 'en', 'fr', 'es', 'de']) {
      const a = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')).dashboard.account_menu;
      expect(a.notifications_test && a.notifications_test_sent && a.notifications_test_missing).toBeTruthy();
      expect(a.notifications_test_sent).toContain('{{secondi}}');
    }
  });
});
