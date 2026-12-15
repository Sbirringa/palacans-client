// tests/dic33b2cDispositivoRipristinato.test.js  [palacan-dic33b2c]
//
// dic33b-2c: account appena ripristinato in un secondo browser (prova end-to-end "ripristino-secondo-browser").
// Il browser nuovo ha una busta NUOVA ma il suo dispositivo non e' ancora registrato sul server: per qualche secondo
// l'elenco delle buste dei dispositivi contiene solo quello vecchio. Con dic33b-2 l'invito partiva solo per il dispositivo
// vecchio e non si riprovava piu': il browser nuovo non lo vedeva mai.
//   - chi pubblica: al primo 404 SUBITO la busta per utente, poi i tentativi con il dispositivo; le firme si calcolano a
//     ogni tentativo (la chiave principale arriva durante le attese: niente busta senza firma pubblicata dopo una firmata);
//   - chi scrive: la busta per utente (l'ultimo dispositivo che l'ha pubblicata) se non e' tra quelle dei dispositivi
//     riceve una copia; se non e' ancora firmata, false e chi chiama riprova finche' non lo e'.
// Crittografia VERA: X25519 + AES-GCM (WebCrypto), ML-KEM-768 e firme ibride ed25519 + ML-DSA-65 (motore WASM).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';

vi.mock('../src/wsClient', () => ({ sendToDevice: vi.fn(() => true), sendMessage: vi.fn(() => true) }));
vi.mock('../src/utils/cronologiaLocale', () => ({ salvaDato: vi.fn(async () => true), leggiDato: vi.fn(async () => null) }));
vi.mock('../src/apiService', () => ({
  getBustaKeys: vi.fn(async () => null), getBustaKey: vi.fn(async () => null), queryMatrixKeys: vi.fn(),
  publishBustaKeys: vi.fn(async () => ({ ok: true })), getBusteDispositivi: vi.fn(async () => null),
  putFirmaBustaDispositivo: vi.fn(async () => ({ ok: true })), getDeviceBundles: vi.fn(async () => []), getDispositiviDi: vi.fn(async () => []),  // [palacan-sigillo1]
}));
import * as ws from '../src/wsClient';
import * as apiService from '../src/apiService';
import Olm from '../src/crypto/olm.js';
import { _usaArchivio as usaArchivioDispositivo } from '../src/utils/chiaveDispositivo';
import {
  assicuraChiavePrincipale, _azzeraChiavePrincipale, chiavePrincipalePerBackup, firmaConPrincipale,
  testoFirmaDispositivo, CONTESTO_DISPOSITIVO,
} from '../src/utils/chiavePrincipale';
import { improntaDi } from '../src/utils/firmaPq';
import { bustaPubblica, bustaPqPubblica, pubblicaBustaSeServe, _usaArchivio as usaArchivioBusta } from '../src/utils/busta';
import {
  inviaInvitoSigillato, inviaContattoSigillato, apriBustaRicevuta, impostaChiaveMittente, dimenticaBustaDi, _azzeraCache,
} from '../src/utils/busteSigillate';
import { firmaBustaDispositivo, firmaBusta, valutaBustaDispositivo } from '../src/utils/bustaFirmata';
import { confermaSegreto, nuovoSegretoStanza } from '../src/utils/segretiStanze';

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

function archivioBusta() {
  const m = new Map();
  return (u) => ({ leggi: async (k) => m.get(`${u}:${k}`), scrivi: async (k, v) => { m.set(`${u}:${k}`, v); } });
}
function archivioDispositivo() {
  const m = new Map();
  return () => ({ leggi: async (v) => m.get(v), prendiOCrea: async (v, n) => { if (!m.has(v)) m.set(v, n); return m.get(v); } });
}
const archivi = {};
function su(browser) {
  if (!archivi[browser]) archivi[browser] = archivioBusta();
  usaArchivioBusta(archivi[browser]);
}

async function creaPrincipale(io) {
  let pubblicata = null;
  const api = {
    getChiavePrincipale: async () => {
      if (!pubblicata) throw Object.assign(new Error('Chiave principale non trovata'), { status: 404 });
      return pubblicata;
    },
    putChiavePrincipale: async (dati) => {
      pubblicata = { ...dati, impronta: await improntaDi(dati.pq), versione: 1 };
      return pubblicata;
    },
    putFirmaDispositivo: async () => ({ ok: true }),
  };
  await assicuraChiavePrincipale({ io, token: 't', dispositivo: `D-${io}`, curva: `CURVA-${io}`, api });
  return pubblicata;
}

function firmaDelDispositivo(id, curva) {
  const m = chiavePrincipalePerBackup('ada');
  const f = firmaConPrincipale(m, CONTESTO_DISPOSITIVO, testoFirmaDispositivo('ada', id, curva));
  return { impronta: m.impronta, firma_ed: f.fe, firma_pq: f.fq };
}

// busta vera del browser "browser" di ada, come voce di /keys/ada/buste (firmata) e come busta per utente
async function bustaDi(browser) {
  su(browser);
  const chiave = await bustaPubblica('ada');
  const pq = await bustaPqPubblica('ada');
  return { chiave, pq };
}
function voce(id, b) {
  return { device_id: id, identity_key: 'CURVA_ADA', busta_key: b.chiave, busta_pq: b.pq,
    busta_firma: firmaBustaDispositivo('ada', id, b.chiave, b.pq), firma_dispositivo: firmaDelDispositivo(id, 'CURVA_ADA') };
}

async function apreIlBrowser(browser) {
  su(browser);
  const aperte = [];
  for (const [m] of ws.sendMessage.mock.calls) {
    aperte.push(await apriBustaRicevuta('ada', 't', { id: 'e', type: 'to_device', event_type: 'm.sealed', content: m.content }));
  }
  return aperte.filter(Boolean);
}

let principale = null;

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await Olm.init();
});

beforeEach(async () => {
  localStorage.clear();
  _azzeraChiavePrincipale();
  usaArchivioDispositivo(archivioDispositivo());
  for (const k of Object.keys(archivi)) delete archivi[k];
  _azzeraCache();
  vi.clearAllMocks();
  apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { bob: { curve25519: 'CHIAVE_BOB' } } });
  impostaChiaveMittente(() => 'CHIAVE_BOB');
  principale = await creaPrincipale('ada');
  confermaSegreto('g-33b2c', nuovoSegretoStanza(), 'v'.repeat(64));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('dic33b-2c - chi scrive: la busta per utente se non e\' tra quelle dei dispositivi', () => {
  it('browser nuovo non ancora registrato, busta per utente gia\' firmata: copia anche li\', il browser nuovo la apre', async () => {
    const vecchio = await bustaDi('vecchio');
    const nuovo = await bustaDi('nuovo');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma: firmaBusta('ada', nuovo.chiave, nuovo.pq), principale });
    expect(await inviaInvitoSigillato('bob', 't', { destinatario: 'ada', stanza: 'g-33b2c' })).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(2);
    expect((await apreIlBrowser('nuovo')).map((e) => e.event_type)).toEqual(['palacan.invito']);
    expect(await apreIlBrowser('vecchio')).toHaveLength(1);
  });

  it('busta per utente non ancora firmata e non tra quelle dei dispositivi: false (si riprova), poi arriva al browser nuovo', async () => {
    const vecchio = await bustaDi('vecchio');
    const nuovo = await bustaDi('nuovo');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma: null, principale });
    // prima (dic33b-2) partiva solo per il browser vecchio e si diceva "fatto": il browser nuovo non lo vedeva mai
    expect(await inviaInvitoSigillato('bob', 't', { destinatario: 'ada', stanza: 'g-33b2c' })).toBe(false);
    expect(await apreIlBrowser('nuovo')).toHaveLength(0);
    // il browser nuovo ora e' registrato e firmato: il tentativo dopo lo raggiunge
    ws.sendMessage.mockClear();
    dimenticaBustaDi('ada');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-nuovo', nuovo)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma: firmaBusta('ada', nuovo.chiave, nuovo.pq), principale });
    expect(await inviaInvitoSigillato('bob', 't', { destinatario: 'ada', stanza: 'g-33b2c' })).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect((await apreIlBrowser('nuovo')).map((e) => e.event_type)).toEqual(['palacan.invito']);
  });

  it('busta per utente gia\' tra quelle dei dispositivi (firmata o no): nessuna copia in piu\', consegna completa', async () => {
    const nuovo = await bustaDi('nuovo');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-nuovo', nuovo)], principale });
    for (const firma of [firmaBusta('ada', nuovo.chiave, nuovo.pq), null]) {
      ws.sendMessage.mockClear();
      dimenticaBustaDi('ada');
      apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma, principale });
      expect(await inviaContattoSigillato('bob', 't', { destinatario: 'ada', contenuto: { azione: 'richiesta' } })).toBe(true);
      expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    }
  });

  it('busta per utente sostituita dal server e senza firma valida: mai usata', async () => {
    const vecchio = await bustaDi('vecchio');
    const delServer = await bustaDi('server');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...delServer, firma: firmaBusta('ada', vecchio.chiave, vecchio.pq), principale });
    expect(await inviaInvitoSigillato('bob', 't', { destinatario: 'ada', stanza: 'g-33b2c' })).toBe(false);
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(await apreIlBrowser('server')).toHaveLength(0);
  });
});

describe('dic33b-2c - chi pubblica: dispositivo non ancora registrato', () => {
  async function finoAllaFine(promessa) {
    let finita = false;
    promessa.finally(() => { finita = true; });
    while (!finita) {
      await vi.advanceTimersByTimeAsync(1000);
      await new Promise((ok) => setImmediate(ok));
    }
    return promessa;
  }

  it('al primo 404 SUBITO la busta per utente, poi la busta del dispositivo appena registrato', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    localStorage.setItem('palacan_device_id', 'D-nuovo');
    su('nuovo');
    let registrato = false;
    const invia = vi.fn(async (p, t, pq, f, dispositivo) => {
      if (dispositivo && !registrato) {
        throw Object.assign(new Error('Dispositivo non trovato'), { status: 404 });
      }
      if (!dispositivo) registrato = true;  // il dispositivo si registra mentre si aspetta
      return { ok: true };
    });
    expect(await finoAllaFine(pubblicaBustaSeServe('ada', 't', invia))).toBe(true);
    expect(invia.mock.calls.map((c) => Boolean(c[4]))).toEqual([true, false, true]);
    const [chiave, , pq, firma, dispositivo] = invia.mock.calls[2];
    expect(dispositivo.deviceId).toBe('D-nuovo');
    expect(firma.impronta).toBe(principale.impronta);
    const v = { device_id: 'D-nuovo', identity_key: 'CURVA_ADA', busta_key: chiave, busta_pq: pq, busta_firma: dispositivo.firmaDispositivo,
      firma_dispositivo: firmaDelDispositivo('D-nuovo', 'CURVA_ADA') };
    expect(await valutaBustaDispositivo({ io: 'bob', utente: 'ada', voce: v, principale })).toBe('firmata');
  });

  it('la chiave principale arriva durante le attese: i tentativi dopo sono FIRMATI (mai una busta senza firma dopo)', async () => {
    _azzeraChiavePrincipale();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    localStorage.setItem('palacan_device_id', 'D-nuovo');
    su('nuovo');
    let tentativi = 0;
    let conPrincipale = false;
    const registro = [];
    const invia = vi.fn(async (p, t, pq, firma, dispositivo) => {
      registro.push({ dispositivo: Boolean(dispositivo), conPrincipale, firmata: Boolean(firma), firmaDispositivo: Boolean(dispositivo && dispositivo.firmaDispositivo) });
      if (!dispositivo) return { ok: true };
      tentativi += 1;
      if (tentativi === 2 && !conPrincipale) {
        await creaPrincipale('ada');  // il ripristino dal backup finisce mentre si aspetta la registrazione
        conPrincipale = true;
      }
      if (tentativi < 4) throw Object.assign(new Error('Dispositivo non trovato'), { status: 404 });
      return { ok: true };
    });
    await finoAllaFine(pubblicaBustaSeServe('ada', 't', invia));
    await vi.advanceTimersByTimeAsync(20000);
    const dopo = registro.filter((r) => r.conPrincipale);
    expect(dopo.length).toBeGreaterThan(0);
    expect(dopo.every((r) => r.firmata && (!r.dispositivo || r.firmaDispositivo))).toBe(true);
  });
});
