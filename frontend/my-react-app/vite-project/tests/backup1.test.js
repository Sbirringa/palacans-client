// tests/backup1.test.js  [palacan-backup1]
// Un caricamento del backup alla volta (prima: decine insieme, server bloccato e messaggi in ritardo), memoria del
// dispositivo nella diagnostica, controllo degli errori mai in cache per un anno.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { creaCodaBackup } from '../src/utils/codaBackup.js';
import { misuraMemoria } from '../src/utils/memoriaDispositivo.js';

function orologio() {
  let t = 1000;
  const attese = [];
  return {
    ora: () => t,
    attendi: (ms) => { attese.push(ms); t += ms; return Promise.resolve(); },
    avanza: (ms) => { t += ms; },
    attese,
  };
}

describe('backup1 - coda dei caricamenti', () => {
  it('dieci richieste insieme: un caricamento subito e UNO solo dopo, con lo stato piu\' recente', async () => {
    const o = orologio();
    const fatti = [];
    let sblocca;
    const esegui = async (n) => { fatti.push(n); if (n === 0) await new Promise((ok) => { sblocca = ok; }); };
    const coda = creaCodaBackup(esegui, { pausaMs: 5000, ora: o.ora, attendi: o.attendi });
    const promesse = [];
    for (let i = 0; i < 10; i += 1) promesse.push(coda(i));
    await Promise.resolve();
    expect(fatti).toEqual([0]);
    sblocca();
    await Promise.all(promesse);
    expect(fatti).toEqual([0, 9]);
    expect(o.attese).toEqual([5000]);
  });

  it('mai due caricamenti contemporanei', async () => {
    let attivi = 0;
    let massimo = 0;
    const coda = creaCodaBackup(async () => {
      attivi += 1; massimo = Math.max(massimo, attivi);
      await new Promise((ok) => setTimeout(ok, 5));
      attivi -= 1;
    }, { pausaMs: 0 });
    await Promise.all([coda(), coda(), coda(), coda()]);
    expect(massimo).toBe(1);
  });

  it('dopo una pausa lunga parte subito; un errore non ferma la coda', async () => {
    const o = orologio();
    const fatti = [];
    const coda = creaCodaBackup(async (n) => { fatti.push(n); if (n === 'a') throw new Error('rete'); }, { pausaMs: 5000, ora: o.ora, attendi: o.attendi });
    await coda('a');
    o.avanza(60000);
    await coda('b');
    expect(fatti).toEqual(['a', 'b']);
    expect(o.attese).toEqual([]);
  });

  it('App: tutti i caricamenti passano dalla coda', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('codaBackupRef.current = creaCodaBackup((u, t, p) => caricaBackupOraRef.current(u, t, p));');
    expect(app).toContain('caricaBackupOraRef.current = async (username, token, passphrase) => {');
  });
});

describe('backup1 - memoria del dispositivo', () => {
  it('conta lo spazio e capisce se e\' piena (solo numeri)', () => {
    const dati = { a: 'x'.repeat(1024), b: 'y' };
    const archivio = {
      get length() { return Object.keys(dati).length; },
      key: (i) => Object.keys(dati)[i],
      getItem: (k) => dati[k] ?? null,
      setItem: () => { throw new Error('QuotaExceededError'); },
      removeItem: () => {},
    };
    const m = misuraMemoria(archivio);
    expect(m.voci).toBe(2);
    expect(m.kb).toBe(2);
    expect(m.scrivibile).toBe(false);
  });
});

describe('backup1 - controllo degli errori mai vecchio', () => {
  it('nome nuovo nella pagina e niente cache di un anno', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('<script src="/errori-pagina.js?v=2"></script>');
    const nginx = readFileSync('nginx/nginx.conf', 'utf8');
    const i = nginx.indexOf('location = /errori-pagina.js {');
    expect(i).toBeGreaterThan(0);
    expect(nginx.slice(i, i + 200)).toContain('add_header Cache-Control "no-cache";');
    expect(nginx.slice(i, i + 200)).toContain('include /etc/nginx/palacan-intestazioni.conf;');
  });
});
