// tests/turn1Ice.test.jsx  [palacan-turn1]
// Le credenziali TURN ora scadono (Cloudflare, 24 ore): l'app non le tiene per sempre, le richiede dopo 30 minuti.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCallManager, VALIDITA_ICE_MS } from '../src/callManager.js';
import * as apiService from '../src/apiService.js';

vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn() }));

class PcFinta {
  constructor() { this.connectionState = 'new'; }
  addTrack() {}
  async createOffer() { return { type: 'offer', sdp: 'o' }; }
  async setLocalDescription() {}
  getSenders() { return []; }
  close() {}
}

beforeEach(() => {
  vi.clearAllMocks();
  global.RTCPeerConnection = PcFinta;
  const traccia = { kind: 'audio', enabled: true, stop: vi.fn() };
  global.navigator.mediaDevices = {
    getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [traccia], getAudioTracks: () => [traccia], getVideoTracks: () => [] }),
    enumerateDevices: vi.fn().mockResolvedValue([]),
  };
  apiService.getIceServers.mockResolvedValue([{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'p' }]);
  apiService.signalCall.mockResolvedValue({ delivered: true });
});
afterEach(() => vi.useRealTimers());

describe('turn1 - credenziali TURN che scadono', () => {
  it('entro VALIDITA_ICE_MS si riusano, dopo si richiedono', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const cifra = vi.fn(async () => ({ ciphertext: 'x' }));
    const { result } = renderHook(() => useCallManager({ authToken: 't', callSignalEvent: null, onCallEnded: vi.fn(), cifraSegnale: cifra }));
    await act(async () => { await result.current.startCall('r', 'u', false); });
    await act(async () => { await result.current.endCall(); });
    await act(async () => { await result.current.startCall('r', 'u', false); });
    await act(async () => { await result.current.endCall(); });
    expect(apiService.getIceServers).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + VALIDITA_ICE_MS + 1000);
    await act(async () => { await result.current.startCall('r', 'u', false); });
    expect(apiService.getIceServers).toHaveBeenCalledTimes(2);
    expect(VALIDITA_ICE_MS).toBeLessThanOrEqual(60 * 60 * 1000);
  });
});
