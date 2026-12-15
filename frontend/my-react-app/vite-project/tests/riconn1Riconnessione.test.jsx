// tests/riconn1Riconnessione.test.jsx  [palacan-riconn1]
//
// Cambio di rete durante una chiamata: chi ha chiamato prepara un nuovo percorso (ICE restart) e lo manda CIFRATO,
// l'altro risponde cifrato; i candidati nuovi partono dopo la nuova offerta; se la rete non torna, si chiude.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCallManager, ATTESA_RIAVVIO_MS, TEMPO_RIPRESA_MS } from '../src/callManager.js';
import { SEGNALI_CIFRATI, segnaleDaCifrare } from '../src/utils/segnaliChiamata';
import * as apiService from '../src/apiService.js';

vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn() }));

class PcFinta {
  constructor() {
    this.connectionState = 'new';
    this.signalingState = 'stable';
    this.offerte = [];
    this.remote = [];
    this.candidati = [];
    PcFinta.ultima = this;
  }
  addTrack() {}
  async createOffer(opzioni) { this.offerte.push(opzioni || null); return { type: 'offer', sdp: `o${this.offerte.length}` }; }
  async createAnswer() { return { type: 'answer', sdp: 'a' }; }
  async setLocalDescription(d) { if (d.type === 'offer') this.signalingState = 'have-local-offer'; else this.signalingState = 'stable'; }
  async setRemoteDescription(d) { this.remote.push(d); this.signalingState = d.type === 'offer' ? 'have-remote-offer' : 'stable'; }
  async addIceCandidate(c) { this.candidati.push(c); }
  getSenders() { return []; }
  close() {}
  stato(s) { this.connectionState = s; this.onconnectionstatechange?.(); }
}

const traccia = { kind: 'audio', enabled: true, stop: vi.fn() };
const cifra = vi.fn(async (stanza, tipo, dati) => ({ e2e: 'palacan-chiamata-v1', session_id: 's', ciphertext: btoa(JSON.stringify({ tipo, dati })) }));
const inviati = (tipo) => apiService.signalCall.mock.calls.filter((c) => c[2] === tipo);
const segnale = (signal_type, room_id, data = null) => ({ signal_type, room_id, from_user_id: 'u_b', from_username: 'bruno', data, _receivedAt: Math.random() });

function monta() {
  return renderHook(
    ({ callSignalEvent }) => useCallManager({ authToken: 'tok', callSignalEvent, onCallEnded: vi.fn(), cifraSegnale: cifra, io: { id: 'io', username: 'io' } }),
    { initialProps: { callSignalEvent: null } },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  global.RTCPeerConnection = PcFinta;
  global.RTCSessionDescription = function (x) { return x; };
  global.RTCIceCandidate = function (x) { return x; };
  global.navigator.mediaDevices = {
    getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [traccia], getAudioTracks: () => [traccia], getVideoTracks: () => [] }),
    enumerateDevices: vi.fn().mockResolvedValue([]),
  };
  apiService.getIceServers.mockResolvedValue([{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'p' }]);
  apiService.signalCall.mockResolvedValue({ delivered: true });
});
afterEach(() => vi.useRealTimers());

async function chiamataCollegata(m) {
  await act(async () => { await m.result.current.startCall('r1', 'u_b', false); });
  await act(async () => { m.rerender({ callSignalEvent: segnale('answer', 'r1', { sdp: { type: 'answer', sdp: 'a0' } }) }); });
  await act(async () => { PcFinta.ultima.stato('connected'); });
  return PcFinta.ultima;
}

describe('riconn1 - eccezione approvata sulla cifratura', () => {
  it('anche offer e sdp_answer si cifrano (stesse regole dell\'invito)', () => {
    expect(SEGNALI_CIFRATI).toEqual(['invite', 'answer', 'ice_candidate', 'offer', 'sdp_answer']);
    expect(segnaleDaCifrare('offer')).toBe(true);
    expect(segnaleDaCifrare('sdp_answer')).toBe(true);
    expect(segnaleDaCifrare('end')).toBe(false);
  });
});

describe('riconn1 - chi ha chiamato', () => {
  it('rete giu\' per piu\' di ATTESA_RIAVVIO_MS: nuova offerta con iceRestart, cifrata', async () => {
    vi.useFakeTimers();
    const m = monta();
    const pc = await chiamataCollegata(m);
    await act(async () => { pc.stato('disconnected'); });
    expect(m.result.current.callState).toBe('reconnecting');
    await act(async () => { vi.advanceTimersByTime(ATTESA_RIAVVIO_MS + 10); });
    await act(async () => { await Promise.resolve(); });
    expect(pc.offerte.at(-1)).toEqual({ iceRestart: true });
    expect(inviati('offer')).toHaveLength(1);
    expect(inviati('offer')[0][3]).toMatchObject({ e2e: 'palacan-chiamata-v1' });  // cifrata, mai in chiaro
    // la risposta arriva: la chiamata si ricollega senza cadere
    await act(async () => { m.rerender({ callSignalEvent: segnale('sdp_answer', 'r1', { sdp: { type: 'answer', sdp: 'a1' } }) }); });
    expect(pc.remote.at(-1)).toEqual({ type: 'answer', sdp: 'a1' });
    await act(async () => { pc.stato('connected'); });
    await act(async () => { vi.advanceTimersByTime(TEMPO_RIPRESA_MS + 10); });
    expect(m.result.current.callState).toBe('connected');
  });

  it('se torna da sola prima di ATTESA_RIAVVIO_MS non serve nessuna nuova offerta', async () => {
    vi.useFakeTimers();
    const m = monta();
    const pc = await chiamataCollegata(m);
    await act(async () => { pc.stato('disconnected'); });
    await act(async () => { pc.stato('connected'); vi.advanceTimersByTime(ATTESA_RIAVVIO_MS + 10); });
    expect(inviati('offer')).toHaveLength(0);
    expect(m.result.current.callState).toBe('connected');
  });

  it('i candidati arrivati prima della nuova risposta aspettano e poi si aggiungono', async () => {
    vi.useFakeTimers();
    const m = monta();
    const pc = await chiamataCollegata(m);
    await act(async () => { pc.stato('failed'); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(pc.signalingState).toBe('have-local-offer');
    await act(async () => { m.rerender({ callSignalEvent: segnale('ice_candidate', 'r1', { candidate: 'nuovo' }) }); });
    expect(pc.candidati).not.toContainEqual({ candidate: 'nuovo' });
    await act(async () => { m.rerender({ callSignalEvent: segnale('sdp_answer', 'r1', { sdp: { type: 'answer', sdp: 'a1' } }) }); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(pc.candidati).toContainEqual({ candidate: 'nuovo' });
  });

  it('se la rete non torna entro TEMPO_RIPRESA_MS la chiamata si chiude con "persa"', async () => {
    vi.useFakeTimers();
    const m = monta();
    const pc = await chiamataCollegata(m);
    await act(async () => { pc.stato('failed'); });
    await act(async () => { vi.advanceTimersByTime(TEMPO_RIPRESA_MS + 10); });
    expect(m.result.current.callState).toBe('idle');
    expect(m.result.current.errorCode).toBe('persa');
  });
});

describe('riconn1 - chi riceve', () => {
  it('a chiamata collegata risponde alla nuova offerta con sdp_answer cifrata', async () => {
    const m = monta();
    await act(async () => {
      m.rerender({ callSignalEvent: segnale('invite', 'r1', { sdp: { type: 'offer', sdp: 'o0' }, video: false }) });
    });
    await act(async () => { await m.result.current.acceptCall(); });
    const pc = PcFinta.ultima;
    await act(async () => { pc.stato('connected'); });
    await act(async () => { m.rerender({ callSignalEvent: segnale('offer', 'r1', { sdp: { type: 'offer', sdp: 'o1' } }) }); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(pc.remote.at(-1)).toEqual({ type: 'offer', sdp: 'o1' });
    expect(inviati('sdp_answer')).toHaveLength(1);
    expect(inviati('sdp_answer')[0][3]).toMatchObject({ e2e: 'palacan-chiamata-v1' });
  });

  it('una nuova offerta prima che la chiamata sia collegata si ignora', async () => {
    const m = monta();
    await act(async () => {
      m.rerender({ callSignalEvent: segnale('invite', 'r1', { sdp: { type: 'offer', sdp: 'o0' }, video: false }) });
    });
    await act(async () => { await m.result.current.acceptCall(); });
    await act(async () => { m.rerender({ callSignalEvent: segnale('offer', 'r1', { sdp: { type: 'offer', sdp: 'o1' } }) }); });
    expect(inviati('sdp_answer')).toHaveLength(0);
  });
});
