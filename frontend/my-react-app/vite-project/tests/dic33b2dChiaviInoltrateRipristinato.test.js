// tests/dic33b2dChiaviInoltrateRipristinato.test.js  [palacan-dic33b2d]
//
// dic33b-2d: account ripristinato in un browser nuovo (prova end-to-end "recupero"). Il browser nuovo ha la STESSA chiave
// d'identita' del vecchio (account ripristinato) ma una busta nuova, e per qualche secondo non e' ancora nell'elenco delle buste
// dei dispositivi (o chi scrive ricorda l'elenco di pochi secondi prima, con il solo browser vecchio). Le chiavi inoltrate (N5)
// e le chiavi di stanza cifrate per quella chiave d'identita' andavano solo alla busta del browser vecchio: il nuovo non leggeva
// i messaggi di prima.
//   - verso un altro utente si aggiunge la busta per utente (valida) se non e' di nessun dispositivo dell'elenco;
//   - con piu' dispositivi normali (busta per utente gia' nell'elenco) nessuna copia in piu';
//   - busta per utente senza firma valida: mai usata.
// Crittografia VERA: X25519 + AES-GCM (WebCrypto), ML-KEM-768 e firme ibride ed25519 + ML-DSA-65 (motore WASM).
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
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
import { bustaPubblica, bustaPqPubblica, _usaArchivio as usaArchivioBusta } from '../src/utils/busta';
import { inviaChiaveDiStanza, apriBustaRicevuta, impostaChiaveMittente, _azzeraCache } from '../src/utils/busteSigillate';
import { firmaBustaDispositivo, firmaBusta } from '../src/utils/bustaFirmata';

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
});


// chiavi inoltrate da bob ad ada (N5): cifrate con Olm per la chiave d'identita' di ada, nessun dispositivo indicato
const inoltro = () => ({
  eventType: 'm.forwarded_room_key', targetUsername: 'ada', roomId: 'stanza-33b2d', clientMsgId: 'chiaviinoltrate-stanza-33b2d-ada',
  algorithm: 'm.olm.v1.curve25519-aes-sha2', senderKey: 'CHIAVE_BOB',
  content: { algorithm: 'm.olm.v1.curve25519-aes-sha2', sender_key: 'CHIAVE_BOB', ciphertext: { CURVA_ADA: { type: 0, body: 'OLM-INOLTRO' } } },
});

describe('dic33b-2d - chiavi verso un account appena ripristinato in un browser nuovo', () => {
  it('elenco con il solo browser vecchio (stessa chiave d\'identita\'): anche la busta per utente, il browser nuovo la apre', async () => {
    const vecchio = await bustaDi('vecchio');
    const nuovo = await bustaDi('nuovo');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma: firmaBusta('ada', nuovo.chiave, nuovo.pq), principale });
    expect(await inviaChiaveDiStanza('bob', 't', inoltro())).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(2);
    const aperte = await apreIlBrowser('nuovo');
    expect(aperte).toHaveLength(1);
    expect(aperte[0]).toMatchObject({ event_type: 'm.forwarded_room_key', sender: 'bob' });
    expect(aperte[0].content.ciphertext.CURVA_ADA.body).toBe('OLM-INOLTRO');
  });

  it('busta per utente gia\' di un dispositivo dell\'elenco (piu\' dispositivi normali): nessuna copia in piu\'', async () => {
    const pc = await bustaDi('pc');
    const tel = await bustaDi('tel');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-pc', pc), { ...voce('D-tel', tel), identity_key: 'CURVA_TEL', firma_dispositivo: firmaDelDispositivo('D-tel', 'CURVA_TEL') }], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...tel, firma: firmaBusta('ada', tel.chiave, tel.pq), principale });
    expect(await inviaChiaveDiStanza('bob', 't', { ...inoltro(), dispositivo: 'D-pc' })).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(await apreIlBrowser('pc')).toHaveLength(1);
    expect(await apreIlBrowser('tel')).toHaveLength(0);
  });

  it('busta per utente senza firma valida (o sostituita dal server): mai usata, parte solo quella del dispositivo', async () => {
    const vecchio = await bustaDi('vecchio');
    const delServer = await bustaDi('server');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...delServer, firma: null, principale });
    expect(await inviaChiaveDiStanza('bob', 't', inoltro())).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(await apreIlBrowser('server')).toHaveLength(0);
  });

  it('verso i propri dispositivi: mai la busta per utente', async () => {
    const vecchio = await bustaDi('vecchio');
    const nuovo = await bustaDi('nuovo');
    localStorage.setItem('palacan_device_id', 'D-altro');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [voce('D-vecchio', vecchio)], principale });
    apiService.getBustaKeys.mockResolvedValue({ ...nuovo, firma: firmaBusta('ada', nuovo.chiave, nuovo.pq), principale });
    await inviaChiaveDiStanza('ada', 't', { ...inoltro(), dispositivo: 'D-vecchio', senderKey: 'CURVA_ALTRA' });
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(apiService.getBustaKeys).not.toHaveBeenCalled();
  });
});
