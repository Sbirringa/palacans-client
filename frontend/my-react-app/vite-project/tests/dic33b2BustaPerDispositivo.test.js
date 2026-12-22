// tests/dic33b2BustaPerDispositivo.test.js  [palacan-dic33b2]
//
// dic33b-2 (app): una busta per OGNI DISPOSITIVO. Prima la busta era una per utente (vinceva l'ultimo dispositivo che la
// pubblicava): con piu' dispositivi solo uno apriva le buste, e tra i propri dispositivi le chiavi passavano per la
// vecchia via (mittente, destinatario e stanza visibili al server).
//   - chi scrive chiude una busta per ciascun dispositivo del destinatario, firmata con il device_id;
//   - la usa SOLO se reggono la firma sulla busta e la firma sul dispositivo, con la stessa chiave principale;
//   - verso i propri altri dispositivi: in busta; chi la apre accetta "mittente = me" solo da un proprio dispositivo
//     attivo e firmato (mai da se stesso, mai per inviti; chiavi di stanza solo dai propri dispositivi firmati, [palacan-propri1]);
//   - server vecchio o dispositivo senza la sua busta: busta per utente verso gli altri, modo di oggi verso se stessi;
//   - un dispositivo approvato senza chiave principale (L4c4): la sua busta la firma chi lo approva.
// Crittografia VERA: X25519 + AES-GCM (WebCrypto), ML-KEM-768 e firme ibride ed25519 + ML-DSA-65 (motore WASM).
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

vi.mock('../src/wsClient', () => ({ sendToDevice: vi.fn(() => true), sendMessage: vi.fn(() => true) }));
vi.mock('../src/utils/cronologiaLocale', () => ({ salvaDato: vi.fn(async () => true), leggiDato: vi.fn(async () => null) }));
vi.mock('../src/apiService', () => ({
  getBustaKeys: vi.fn(async () => null), getBustaKey: vi.fn(async () => null), queryMatrixKeys: vi.fn(),
  publishBustaKeys: vi.fn(async () => ({ ok: true })), getBusteDispositivi: vi.fn(async () => null),
  putFirmaBustaDispositivo: vi.fn(async () => ({ ok: true })), getDeviceBundles: vi.fn(async () => []),
  getDispositiviDi: vi.fn(async () => []),  // [palacan-sigillo1]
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
import {
  bustaPubblica, bustaPqPubblica, pubblicaBustaSeServe, firmaBustaAltroDispositivo, _usaArchivio as usaArchivioBusta,
} from '../src/utils/busta';
import {
  inviaChiaveDiStanza, inviaInvitoSigillato, apriBustaRicevuta, busteDispositiviDi, impostaChiaveMittente, _azzeraCache,
} from '../src/utils/busteSigillate';
import { firmaBustaDispositivo, valutaBustaDispositivo, testoFirmaBustaDispositivo, firmaBusta } from '../src/utils/bustaFirmata';
import { confermaSegreto, nuovoSegretoStanza } from '../src/utils/segretiStanze';

// crittografia vera (ML-DSA-65, ML-KEM-768) su PC lenti o con molti test in parallelo: margine sui tempi
vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const CURVA = { 'bob-pc': 'CURVA_BOB_PC', 'bob-tel': 'CURVA_BOB_TEL', 'bob-vecchio': 'CURVA_BOB_VECCHIO' };

function archivioBusta() {
  const m = new Map();
  return (u) => ({ leggi: async (k) => m.get(`${u}:${k}`), scrivi: async (k, v) => { m.set(`${u}:${k}`, v); } });
}
function archivioDispositivo() {
  const m = new Map();
  return () => ({ leggi: async (v) => m.get(v), prendiOCrea: async (v, n) => { if (!m.has(v)) m.set(v, n); return m.get(v); } });
}

// un archivio della busta per ogni "browser": cosi' ogni dispositivo ha la SUA coppia X25519 e il SUO seme ML-KEM
const archivi = {};
function su(dispositivo) {
  if (!archivi[dispositivo]) archivi[dispositivo] = archivioBusta();
  usaArchivioBusta(archivi[dispositivo]);
}

async function creaPrincipale(io, dispositivo = `D-${io}`) {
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
  const esito = await assicuraChiavePrincipale({ io, token: 't', dispositivo, curva: `CURVA-${io}`, api });
  expect(esito.stato).toBe('firmato');
  return pubblicata;
}

// firma del dispositivo (device_id + chiave d'identita') con la chiave principale di bob, come la consegna il server
function firmaDelDispositivo(id) {
  const m = chiavePrincipalePerBackup('bob');
  const f = firmaConPrincipale(m, CONTESTO_DISPOSITIVO, testoFirmaDispositivo('bob', id, CURVA[id]));
  return { impronta: m.impronta, firma_ed: f.fe, firma_pq: f.fq };
}

// voce di GET /keys/bob/buste per il dispositivo "id": busta VERA di quel dispositivo, firmata
async function voceDi(id, { pq = true } = {}) {
  su(id);
  const chiave = await bustaPubblica('bob');
  const bustaPq = pq ? await bustaPqPubblica('bob') : null;
  return {
    device_id: id, identity_key: CURVA[id], busta_key: chiave, ...(bustaPq ? { busta_pq: bustaPq } : {}),
    busta_firma: firmaBustaDispositivo('bob', id, chiave, bustaPq), firma_dispositivo: firmaDelDispositivo(id),
  };
}

function chiaveDiStanza(dispositivo, curva, extra = {}) {
  return {
    eventType: 'm.room_key', targetUsername: 'bob', roomId: 'stanza-33b2', clientMsgId: `roomkey-stanza-33b2-s-bob-${dispositivo}`,
    dispositivo, algorithm: 'm.olm.v1.curve25519-aes-sha2', senderKey: 'CHIAVE_ALICE',
    content: { algorithm: 'm.olm.v1.curve25519-aes-sha2', sender_key: 'CHIAVE_ALICE', ciphertext: { [curva]: { type: 0, body: `OLM-${dispositivo}` } } },
    ...extra,
  };
}

// apre ogni busta inviata con la busta del dispositivo "id": l'elenco degli eventi aperti (null = non si apre)
async function apreConDispositivo(id, chi = 'bob') {
  su(id);
  const aperte = [];
  for (const [m] of ws.sendMessage.mock.calls) {
    aperte.push(await apriBustaRicevuta(chi, 't', { id: 'e', type: 'to_device', event_type: 'm.sealed', content: m.content }));
  }
  return aperte;
}

let principale = null;

// con i timer finti: fa scorrere le attese (1, 2, 4, 8 secondi) finche' la promessa non finisce
async function finoAllaFine(promessa) {
  let finita = false;
  promessa.finally(() => { finita = true; });
  // a ogni giro anche un po' di tempo VERO (setImmediate non e' finto): la crittografia puo' essere lenta
  while (!finita) {
    await vi.advanceTimersByTimeAsync(1000);
    await new Promise((ok) => setImmediate(ok));
  }
  return promessa;
}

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
  apiService.getBustaKeys.mockResolvedValue(null);
  apiService.getBusteDispositivi.mockResolvedValue(null);
  apiService.getDispositiviDi.mockResolvedValue([]);
  apiService.queryMatrixKeys.mockResolvedValue({ device_keys: { alice: { curve25519: 'CHIAVE_ALICE' } } });
  impostaChiaveMittente(() => null);
  principale = await creaPrincipale('bob');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('dic33b-2 - firma della busta di un dispositivo', () => {
  it('regge solo con il SUO device_id, la SUA busta e un dispositivo firmato dalla stessa chiave principale', async () => {
    const pc = await voceDi('bob-pc');
    const tel = await voceDi('bob-tel');
    const base = { io: 'alice', utente: 'bob', principale };
    expect(await valutaBustaDispositivo({ ...base, voce: pc })).toBe('firmata');
    expect(await valutaBustaDispositivo({ ...base, voce: tel })).toBe('firmata');
    // la busta del pc spacciata per quella del telefono (o il contrario): il device_id e' nel testo firmato
    expect(await valutaBustaDispositivo({ ...base, voce: { ...tel, busta_key: pc.busta_key, busta_pq: pc.busta_pq, busta_firma: pc.busta_firma } })).toBe('rifiutata');
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, device_id: 'bob-tel' } })).toBe('rifiutata');
    // busta del server al posto di quella vera, ML-KEM tolta, firma tolta
    su('server');
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, busta_key: await bustaPubblica('bob') } })).toBe('rifiutata');
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, busta_pq: undefined } })).toBe('rifiutata');
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, busta_firma: null } })).toBe('rifiutata');
    // dispositivo non firmato dalla chiave principale (o firmato per un'altra chiave d'identita')
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, firma_dispositivo: null } })).toBe('rifiutata');
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, identity_key: 'CURVA_DEL_SERVER' } })).toBe('rifiutata');
    // la firma della busta PER UTENTE (testo senza device_id) non vale come firma della busta di un dispositivo
    expect(await valutaBustaDispositivo({ ...base, voce: { ...pc, busta_firma: firmaBusta('bob', pc.busta_key, pc.busta_pq) } })).toBe('rifiutata');
    expect(testoFirmaBustaDispositivo('Bob', 'bob-pc', 'X', null)).toBe('palacans-busta-dispositivo-v1|bob|bob-pc|X|');
  });

  it('senza chiave principale ne\' ricordata ne\' consegnata: regole di prima; consegnata rotta: rifiutata', async () => {
    const pc = await voceDi('bob-pc');
    expect(await valutaBustaDispositivo({ io: 'alice', utente: 'bob', voce: { ...pc, busta_firma: null }, principale: null })).toBe('senza_principale');
    expect(await valutaBustaDispositivo({ io: 'alice', utente: 'bob', voce: pc, principale: { ...principale, firma_ed: principale.firma_pq } })).toBe('rifiutata');
  });

  it('elenco del server: si tengono solo le buste valide', async () => {
    const pc = await voceDi('bob-pc');
    const tel = await voceDi('bob-tel');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [pc, { ...tel, busta_firma: null }], principale });
    const voci = await busteDispositiviDi('bob', 't', 'alice');
    expect(voci.map((v) => v.device_id)).toEqual(['bob-pc']);
    expect(voci[0]).toEqual({ device_id: 'bob-pc', identity_key: 'CURVA_BOB_PC', chiave: pc.busta_key, pq: pc.busta_pq });
  });
});

describe('dic33b-2 - chi scrive: una busta per ogni dispositivo', () => {
  it('chiave di stanza per il telefono: la apre SOLO il telefono, e fuori dalla busta solo il destinatario', async () => {
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel', { pq: false })], principale });
    expect(await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL'))).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    const inviato = ws.sendMessage.mock.calls[0][0];
    expect(inviato.event_type).toBe('m.sealed');
    expect(inviato.dispositivo).toBe('bob-tel');  // [palacan-p6b] fuori dalla busta: il destinatario e il SUO dispositivo (il server li conosce gia'), nient'altro
    for (const segreto of ['alice', 'stanza-33b2', 'CHIAVE_ALICE', 'OLM-', 'roomkey']) expect(JSON.stringify(inviato)).not.toContain(segreto);
    const [daTel] = await apreConDispositivo('bob-tel');
    expect(daTel).toMatchObject({ sender: 'alice', event_type: 'm.room_key', _sigillata: true });
    expect(daTel.content.ciphertext.CURVA_BOB_TEL.body).toBe('OLM-bob-tel');
    expect((await apreConDispositivo('bob-pc'))[0]).toBeNull();
  });

  it('busta ibrida (ML-KEM) per il dispositivo che la pubblica; ogni dispositivo la sua', async () => {
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel')], principale });
    await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-pc', 'CURVA_BOB_PC'));
    await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL'));
    expect(ws.sendMessage).toHaveBeenCalledTimes(2);
    for (const [m] of ws.sendMessage.mock.calls) expect(m.content.busta.startsWith('2:')).toBe(true);
    expect((await apreConDispositivo('bob-pc')).map((e) => e && e.content.ciphertext.CURVA_BOB_PC?.body)).toEqual(['OLM-bob-pc', null]);
    expect((await apreConDispositivo('bob-tel')).map((e) => e && e.content.ciphertext.CURVA_BOB_TEL?.body)).toEqual([null, 'OLM-bob-tel']);
  });

  it('il server cambia la chiave d\'identita\' del dispositivo: la busta non si usa (contenuto Olm per un\'altra chiave)', async () => {
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-tel')], principale });
    expect(await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-tel', 'CURVA_ALTRA'))).toBe(false);
    expect(ws.sendMessage).not.toHaveBeenCalled();
    expect(ws.sendToDevice).not.toHaveBeenCalled();
  });

  it('busta di un dispositivo sostituita dal server: non si usa; senza busta per utente non parte niente [dic33a]', async () => {
    const tel = await voceDi('bob-tel');
    su('server');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [{ ...tel, busta_key: await bustaPubblica('bob'), busta_pq: undefined }], principale });
    expect(await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL'))).toBe(false);
    expect(ws.sendMessage).not.toHaveBeenCalled();
    expect(ws.sendToDevice).not.toHaveBeenCalled();
  });

  it('dispositivo senza la sua busta (app non ancora aggiornata) o server vecchio: busta per utente come prima', async () => {
    su('bob-vecchio');
    const vecchia = { chiave: await bustaPubblica('bob'), pq: await bustaPqPubblica('bob') };
    apiService.getBustaKeys.mockResolvedValue({ ...vecchia, firma: firmaBusta('bob', vecchia.chiave, vecchia.pq), principale });
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc')], principale });
    await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-vecchio', 'CURVA_BOB_VECCHIO'));
    _azzeraCache();
    apiService.getBusteDispositivi.mockResolvedValue(null);  // server vecchio
    await inviaChiaveDiStanza('alice', 't', chiaveDiStanza('bob-pc', 'CURVA_BOB_PC'));
    expect(ws.sendMessage).toHaveBeenCalledTimes(2);
    expect((await apreConDispositivo('bob-vecchio')).every((e) => e && e.sender === 'alice')).toBe(true);
  });

  it('invito a un gruppo privato: una busta per ogni dispositivo, ognuno apre la sua', async () => {
    impostaChiaveMittente(() => 'CHIAVE_ALICE');
    confermaSegreto('g-33b2', nuovoSegretoStanza(), 'v'.repeat(64));
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel')], principale });
    expect(await inviaInvitoSigillato('alice', 't', { destinatario: 'bob', stanza: 'g-33b2' })).toBe(true);
    expect(ws.sendMessage).toHaveBeenCalledTimes(2);
    const codici = new Set();
    for (const id of ['bob-pc', 'bob-tel']) {
      const aperte = (await apreConDispositivo(id)).filter(Boolean);
      expect(aperte).toHaveLength(1);
      expect(aperte[0]).toMatchObject({ event_type: 'palacan.invito', sender: 'alice' });
      expect(aperte[0].content.stanza).toBe('g-33b2');
      codici.add(aperte[0].client_msg_id);
    }
    expect(codici.size).toBe(2);
  });
});

describe('dic33b-2 - verso i propri altri dispositivi', () => {
  function bundles() {
    const lista = ['bob-pc', 'bob-tel'].map((id) => ({ device_id: id, identity_key: CURVA[id], firma_principale: firmaDelDispositivo(id) }));
    lista.principale = principale;
    return lista;
  }
  const inoltro = (dispositivo, extra = {}) => ({
    eventType: 'm.forwarded_room_key', targetUsername: 'bob', roomId: 'stanza-33b2', dispositivo,
    clientMsgId: `forwardedkey-stanza-33b2-s-${dispositivo}`, algorithm: 'm.olm.v1.curve25519-aes-sha2', senderKey: 'CURVA_BOB_PC',
    content: { algorithm: 'm.olm.v1.curve25519-aes-sha2', sender_key: 'CURVA_BOB_PC', ciphertext: { [CURVA[dispositivo]]: { type: 0, body: 'OLM-INOLTRO' } } },
    ...extra,
  });

  it('chiave inoltrata dal pc al telefono: in busta, la apre il telefono, che verifica il mio dispositivo firmato', async () => {
    localStorage.setItem('palacan_device_id', 'bob-pc');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel')], principale });
    apiService.getDispositiviDi.mockResolvedValue(bundles());
    expect(await inviaChiaveDiStanza('bob', 't', inoltro('bob-tel'))).toBe(true);
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    for (const segreto of ['stanza-33b2', 'CURVA_BOB', 'OLM-', 'forwardedkey']) expect(JSON.stringify(ws.sendMessage.mock.calls[0][0])).not.toContain(segreto);
    impostaChiaveMittente(() => 'CURVA_BOB_TEL');  // il telefono
    const [aperta] = await apreConDispositivo('bob-tel');
    expect(aperta).toMatchObject({ sender: 'bob', event_type: 'm.forwarded_room_key', sender_key: 'CURVA_BOB_PC', _sigillata: true });
  });

  it('richiesta a tutti i miei altri dispositivi: una busta a ciascuno, mai a questo', async () => {
    localStorage.setItem('palacan_device_id', 'bob-pc');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel')], principale });
    apiService.getDispositiviDi.mockResolvedValue(bundles());
    await inviaChiaveDiStanza('bob', 't', {
      eventType: 'm.room_key_request', targetUsername: 'bob', roomId: 'stanza-33b2', senderKey: 'CURVA_BOB_PC',
      content: { room_id: 'stanza-33b2', session_id: 's', requesting_device_id: 'bob-pc' },
    });
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(ws.sendToDevice).not.toHaveBeenCalled();
    impostaChiaveMittente(() => 'CURVA_BOB_TEL');
    expect((await apreConDispositivo('bob-tel'))[0]).toMatchObject({ event_type: 'm.room_key_request', sender: 'bob' });
    expect(apiService.getDeviceBundles).not.toHaveBeenCalled();  // [palacan-sigillo1] nessuna chiave usa e getta consumata
  });

  it('transizione: un mio dispositivo senza la sua busta riceve la richiesta anche nel modo di oggi', async () => {
    localStorage.setItem('palacan_device_id', 'bob-pc');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc'), await voceDi('bob-tel')], principale });
    const lista = bundles();
    lista.push({ device_id: 'bob-vecchio', identity_key: CURVA['bob-vecchio'] });
    apiService.getDispositiviDi.mockResolvedValue(lista);
    await inviaChiaveDiStanza('bob', 't', { eventType: 'm.room_key_request', targetUsername: 'bob', senderKey: 'CURVA_BOB_PC', content: { requesting_device_id: 'bob-pc' } });
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect(ws.sendToDevice).toHaveBeenCalledTimes(1);
  });

  it('server vecchio o dispositivo senza busta: verso se stessi il modo di oggi (mai la busta per utente)', async () => {
    localStorage.setItem('palacan_device_id', 'bob-pc');
    await inviaChiaveDiStanza('bob', 't', inoltro('bob-tel'));
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-pc')], principale });
    _azzeraCache();
    await inviaChiaveDiStanza('bob', 't', inoltro('bob-tel'));
    expect(ws.sendToDevice).toHaveBeenCalledTimes(2);
    expect(ws.sendMessage).not.toHaveBeenCalled();
    expect(apiService.getBustaKeys).not.toHaveBeenCalled();
  });

  it('busta "da me" falsa: chiave di un dispositivo che non e\' mio, non firmato, o la mia stessa: scartata', async () => {
    apiService.getDispositiviDi.mockResolvedValue(bundles());
    impostaChiaveMittente(() => 'CURVA_BOB_TEL');
    su('bob-tel');
    const destinatario = { chiave: await bustaPubblica('bob'), pq: null };
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-tel')], principale });
    for (const senderKey of ['CURVA_DEL_SERVER', 'CURVA_BOB_TEL']) {
      ws.sendMessage.mockClear();
      _azzeraCache();
      localStorage.setItem('palacan_device_id', 'bob-x');
      await inviaChiaveDiStanza('bob', 't', inoltro('bob-tel', { senderKey, content: { ...inoltro('bob-tel').content, sender_key: senderKey } }));
      expect((await apreConDispositivo('bob-tel'))[0]).toBeNull();
    }
    // dispositivo mio ma NON firmato dalla chiave principale
    const nonFirmati = bundles().map((b) => (b.device_id === 'bob-pc' ? { ...b, firma_principale: null } : b));
    nonFirmati.principale = principale;
    apiService.getDispositiviDi.mockResolvedValue(nonFirmati);
    ws.sendMessage.mockClear();
    _azzeraCache();
    await inviaChiaveDiStanza('bob', 't', inoltro('bob-tel'));
    expect((await apreConDispositivo('bob-tel'))[0]).toBeNull();
    expect(destinatario.chiave).toBeTruthy();
  });

  it('"da me": chiavi di stanza solo da un MIO altro dispositivo firmato [palacan-propri1]; inviti mai', async () => {
    apiService.getDispositiviDi.mockResolvedValue(bundles());
    impostaChiaveMittente(() => 'CURVA_BOB_TEL');
    localStorage.setItem('palacan_device_id', 'bob-pc');
    apiService.getBusteDispositivi.mockResolvedValue({ buste: [await voceDi('bob-tel')], principale });
    await inviaChiaveDiStanza('bob', 't', { ...chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL'), senderKey: 'CURVA_BOB_PC',
      content: { ...chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL').content, sender_key: 'CURVA_BOB_PC' } });
    expect(ws.sendMessage).toHaveBeenCalledTimes(1);
    expect((await apreConDispositivo('bob-tel'))[0]).toMatchObject({ sender: 'bob', event_type: 'm.room_key', _sigillata: true });
    // lo stesso dal mio pc NON firmato dalla chiave principale: scartata
    const nonFirmati = bundles().map((b) => (b.device_id === 'bob-pc' ? { ...b, firma_principale: null } : b));
    nonFirmati.principale = principale;
    apiService.getDispositiviDi.mockResolvedValue(nonFirmati);
    ws.sendMessage.mockClear();
    _azzeraCache();
    await inviaChiaveDiStanza('bob', 't', { ...chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL'), senderKey: 'CURVA_BOB_PC',
      content: { ...chiaveDiStanza('bob-tel', 'CURVA_BOB_TEL').content, sender_key: 'CURVA_BOB_PC' } });
    expect((await apreConDispositivo('bob-tel'))[0]).toBeNull();
    // inviti: mai dai propri dispositivi
    const sorgente = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(sorgente).not.toMatch(/TIPI_DA_ME\.add\('palacan\.(invito|ingresso)'\)/);
    expect(sorgente).not.toMatch(/TIPI_DA_ME = new Set\(\[[^\]]*palacan\.(invito|ingresso)/);
  });
});

describe('dic33b-2 - pubblicazione e approvazione', () => {
  it('pubblica la busta con il device_id e la firma che lo contiene', async () => {
    localStorage.setItem('palacan_device_id', 'bob-pc');
    su('bob-pc');
    expect(await pubblicaBustaSeServe('bob', 't')).toBe(true);
    const [chiave, pq, token, firma, dispositivo] = apiService.publishBustaKeys.mock.calls[0];
    expect(token).toBe('t');
    expect(firma.impronta).toBe(principale.impronta);
    expect(dispositivo.deviceId).toBe('bob-pc');
    const voce = { device_id: 'bob-pc', identity_key: CURVA['bob-pc'], busta_key: chiave, busta_pq: pq,
      busta_firma: dispositivo.firmaDispositivo, firma_dispositivo: firmaDelDispositivo('bob-pc') };
    expect(await valutaBustaDispositivo({ io: 'alice', utente: 'bob', voce, principale })).toBe('firmata');
  });

  it('dispositivo non ancora registrato (404): si riprova, poi la sola busta per utente, e si ritenta la volta dopo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    localStorage.setItem('palacan_device_id', 'bob-pc');
    su('bob-pc');
    const invia = vi.fn(async (p, t, pq, f, dispositivo) => {
      if (dispositivo) throw Object.assign(new Error('Dispositivo non trovato'), { status: 404 });
      return { ok: true };
    });
    expect(await finoAllaFine(pubblicaBustaSeServe('bob', 't', invia))).toBe(true);
    // [palacan-dic33b2c] al primo 404 SUBITO la busta per utente, poi i tentativi con il dispositivo (1 + 1 + 4 attese)
    expect(invia.mock.calls[1]).toHaveLength(4);
    expect(invia.mock.calls.filter((c) => c[4])).toHaveLength(6);
    expect(invia.mock.calls.filter((c) => !c[4])).toHaveLength(1);
    expect(await finoAllaFine(pubblicaBustaSeServe('bob', 't', vi.fn(async () => ({ ok: true }))))).toBe(true);  // non era completa: si ripubblica
 
  }, 30000);

  it('approvazione (L4c4): chi approva firma la busta del dispositivo nuovo, e la firma regge', async () => {
    const tel = await voceDi('bob-tel');
    // [palacan-dic33b2b] si firma la busta coperta dal codice confrontato (passata da chi approva), mai una riletta
    const busta = { chiave: tel.busta_key, pq: tel.busta_pq };
    expect(await firmaBustaAltroDispositivo({ io: 'bob', token: 't', deviceId: 'bob-tel', busta, api: apiService })).toBe(true);
    expect(apiService.getBusteDispositivi).not.toHaveBeenCalled();
    const [id, { firma, busta_key: chiave, busta_pq: pq }, token] = apiService.putFirmaBustaDispositivo.mock.calls[0];
    expect([id, token, chiave, pq]).toEqual(['bob-tel', 't', tel.busta_key, tel.busta_pq]);
    expect(await valutaBustaDispositivo({ io: 'alice', utente: 'bob', voce: { ...tel, busta_firma: firma }, principale })).toBe('firmata');
    // senza busta confrontata, o chi approva senza chiave principale: niente firma, nessun errore
    expect(await firmaBustaAltroDispositivo({ io: 'bob', token: 't', deviceId: 'bob-pc', api: apiService })).toBe(false);
    _azzeraChiavePrincipale();
    expect(await firmaBustaAltroDispositivo({ io: 'bob', token: 't', deviceId: 'bob-tel', busta, api: apiService })).toBe(false);
    expect(await firmaBustaAltroDispositivo({ io: 'bob', token: 't', deviceId: 'bob-tel', busta, api: {} })).toBe(false);
  });
});

describe('dic33b-2 - collegamenti nel codice', () => {
  it('App: busta del dispositivo giusto, richieste e chiavi inoltrate in busta, conferma delle buste "da me"', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).not.toMatch(/^\s*sendToDevice,$/m);
    expect(app).not.toMatch(/[^.\w]sendToDevice\(\{/);
    expect(app).toContain("dispositivo: encrypted.deviceId || null,  // [palacan-dic33b2]");
    expect(app).toContain('inviaChiaveDiStanza(requestUsername, requestToken, {  // [palacan-dic33b2]');
    expect(app).toContain('dispositivo: requestingDeviceId,');
    expect(app).toContain('// [palacan-dic33b2] busta aperta e gestita: conferma');
    const pannello = readFileSync('src/components/DeviceManagementPanel.jsx', 'utf8');
    expect(pannello).toContain('firmaBustaAltroDispositivo({ io, token, deviceId: d.device_id, busta: busteViste[d.id] || null, api: apiService })');
    const api = readFileSync('src/apiService.js', 'utf8');
    for (const f of ['export const getBusteDispositivi', 'export const putFirmaBustaDispositivo', '/buste`', '/firma`']) expect(api).toContain(f);
  });
});
