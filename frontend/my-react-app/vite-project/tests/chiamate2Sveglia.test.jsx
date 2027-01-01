// tests/chiamate2Sveglia.test.jsx  [palacan-chiamate2]
// Chiamata con l'app dell'altro chiusa: chi chiama continua a squillare e ripete l'invito (con le stesse chiavi e la
// chiave di recapito, per la sveglia push) finche' l'altro si collega; il service worker mostra "Chiamata in arrivo"
// leggendo solo il tipo della push.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

vi.mock('../src/apiService.js', () => ({
  signalCall: vi.fn(),
  getIceServers: vi.fn(),
}));
vi.mock('../src/utils/recapito.js', () => ({ chiaveRecapitoDi: vi.fn((nome) => (nome === 'bea' ? 'f'.repeat(64) : null)) }));

import * as apiService from '../src/apiService.js';
import { useCallManager, TEMPO_SQUILLO_MS, RIPETI_INVITO_MS, RIPETIZIONI_SICURE } from '../src/callManager.js';

const cifraFinta = async (stanza, tipo, dati) => ({ ciphertext: btoa(JSON.stringify({ stanza, tipo, dati })) });

class PcFinta {
  constructor() { this.localDescription = null; this.connectionState = 'new'; this.onicecandidate = null; }
  addTrack() {}
  async createOffer() { return { type: 'offer', sdp: 'offerta' }; }
  async createAnswer() { return { type: 'answer', sdp: 'risposta' }; }
  async setLocalDescription(d) { this.localDescription = { type: d.type, sdp: `${d.sdp}+candidati` }; }
  async setRemoteDescription() {}
  async addIceCandidate() {}
  close() { this.connectionState = 'closed'; }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  apiService.signalCall.mockReset();
  global.RTCPeerConnection = PcFinta;
  global.RTCSessionDescription = function (init) { return init; };
  global.RTCIceCandidate = function (init) { return init; };
  const traccia = { enabled: true, stop: vi.fn() };
  global.navigator.mediaDevices = { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [traccia], getAudioTracks: () => [traccia] }) };
  apiService.getIceServers.mockResolvedValue([{ urls: 'turn:turn.finto.example' }]);
});
afterEach(() => vi.useRealTimers());

const inviti = () => apiService.signalCall.mock.calls.filter((c) => c[2] === 'invite');
const fini = () => apiService.signalCall.mock.calls.filter((c) => c[2] === 'end');

async function chiama(risposte) {
  risposte.forEach((r) => apiService.signalCall.mockResolvedValueOnce(r));
  apiService.signalCall.mockResolvedValue({ delivered: true });
  const { result } = renderHook(() => useCallManager({ authToken: 'tok', callSignalEvent: null, onCallEnded: vi.fn(), cifraSegnale: cifraFinta }));
  act(() => result.current.impostaContatto('bea'));
  await act(async () => { await result.current.startCall('stanza', 'id-bea', false); });
  return result;
}

describe('chiamate2 - chi chiama quando l\'altro ha l\'app chiusa', () => {
  it('non chiude subito: squilla e ripete l\'invito con la chiave di recapito finche\' arriva', async () => {
    const result = await chiama([{ delivered: false }, { delivered: false }]);
    expect(result.current.callState).toBe('calling');
    expect(inviti()[0][5]).toEqual({ recapito: 'f'.repeat(64) });
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS); });
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS); });  // questa volta arriva
    const prima = inviti().length;
    expect(prima).toBe(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS * 3); });
    expect(inviti().length).toBeLessThanOrEqual(prima + RIPETIZIONI_SICURE);  // [palacan-chiamate5] arrivato: solo poche ripetizioni di sicurezza
    expect(result.current.callState).toBe('calling');
  });

  it('gli inviti ripetuti portano la descrizione con i candidati gia\' raccolti', async () => {
    await chiama([{ delivered: false }]);
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS); });
    const busta = inviti()[1][3];
    expect(JSON.parse(atob(busta.ciphertext)).dati.sdp.sdp).toBe('offerta+candidati');
  });

  it('mai arrivato in 45 secondi: "irraggiungibile", e il "fine" porta la chiave di recapito (toglie la notifica)', async () => {
    apiService.signalCall.mockResolvedValue({ delivered: false });
    const { result } = renderHook(() => useCallManager({ authToken: 'tok', callSignalEvent: null, onCallEnded: vi.fn(), cifraSegnale: cifraFinta }));
    act(() => result.current.impostaContatto('bea'));
    await act(async () => { await result.current.startCall('stanza', 'id-bea', false); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TEMPO_SQUILLO_MS + 10); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorMessage).toBeTruthy();
    expect(fini()[0][5]).toEqual({ recapito: 'f'.repeat(64) });
    const dopo = inviti().length;
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS * 3); });
    expect(inviti().length).toBe(dopo);  // chiusa: nessun altro invito
  });
});

describe('chiamate2 - service worker', () => {
  function caricaSw() {
    const ascolta = {};
    const mostrate = [];
    const self = {
      navigator: { language: 'it-IT' },
      addEventListener: (nome, f) => { ascolta[nome] = f; },
      registration: { showNotification: (titolo, opzioni) => { mostrate.push({ titolo, opzioni }); return Promise.resolve(); } },
      skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] }, location: { origin: 'https://app.esempio.test' },
    };
    vm.runInNewContext(readFileSync('public/sw.js', 'utf8'), { self });
    const push = (dati) => ascolta.push({ data: dati === undefined ? null : { json: () => (typeof dati === 'string' ? JSON.parse(dati) : dati) }, waitUntil() {} });
    return { push, mostrate };
  }

  it('chiamata: resta sullo schermo e suona; finita: "Chiamata persa" al suo posto; il resto: sveglia neutra', () => {
    const { push, mostrate } = caricaSw();
    push({ v: 1, tipo: 'chiamata' });
    push({ v: 1, tipo: 'chiamata_finita' });
    push({ v: 1, tipo: 'sveglia' });
    push({ tipo: 'chiamata', nome: 'Mario', chat: 'segreta' });
    push('non json');
    push();
    // [palacan-notifiche6] il testo e' nel titolo (iOS aggiunge da solo "from Palacans" sotto)
    expect(mostrate.map((m) => m.titolo)).toEqual(['Chiamata in arrivo', 'Chiamata persa', 'Hai un nuovo messaggio',
      'Chiamata in arrivo', 'Hai un nuovo messaggio', 'Hai un nuovo messaggio']);
    expect(mostrate[0].opzioni).toMatchObject({ tag: 'palacan-chiamata', requireInteraction: true, renotify: true });
    expect(mostrate[1].opzioni.tag).toBe('palacan-chiamata');
    expect(mostrate[2].opzioni.tag).toBe('palacan-nuovo');
    expect(JSON.stringify(mostrate)).not.toContain('Mario');
    expect(mostrate.every((m) => m.titolo !== 'Palacans')).toBe(true);  // [palacan-notifiche6] niente "Palacans / from Palacans"
  });

  it('[palacan-notifiche9] una chiamata arrivata in ritardo e\' una chiamata persa (l\'ora viaggia nel contenuto cifrato)', () => {
    const { push, mostrate } = caricaSw();
    const adesso = Math.floor(Date.now() / 1000);
    push({ v: 1, tipo: 'chiamata', t: adesso - 5, r: '000' });
    push({ v: 1, tipo: 'chiamata', t: adesso - 3600, r: '000' });
    push({ v: 1, tipo: 'sveglia', t: adesso - 3600, r: '000' });
    expect(mostrate.map((m) => m.titolo)).toEqual(['Chiamata in arrivo', 'Chiamata persa', 'Hai un nuovo messaggio']);
    expect(mostrate[1].opzioni).toMatchObject({ tag: 'palacan-chiamata', silent: true });
  });
});
