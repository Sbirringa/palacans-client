// tests/audio1Fine.test.jsx  [palacan-audio1]  Fine chiamata: prima i lettori, poi il microfono, poi la connessione; nessun suono in mezzo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import * as A from '../src/utils/audioCondiviso';
import { usaSuoniChiamata } from '../src/utils/suoniChiamata';
import { _azzeraSuoni, suonaMessaggio } from '../src/utils/suoniMessaggi';
import { useCallManager } from '../src/callManager.js';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(async () => [{ urls: ['turn:ponte:3478'] }]), signalCall: vi.fn(async () => ({ delivered: true })) }));

let creati, motore, note, ordine;
beforeEach(() => {
  vi.useFakeTimers();
  A._azzeraAudio(); _azzeraSuoni();
  creati = 0; note = []; ordine = [];
  class Motore {
    constructor() { creati += 1; motore = this; this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    createOscillator() { const o = { frequency: {}, connect: (g) => g, start: vi.fn(), stop: vi.fn() }; note.push(o); return o; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect: vi.fn() }; }
  }
  vi.stubGlobal('AudioContext', Motore);
  Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { _t: 'auto', get type() { return this._t; }, set type(v) { this._t = v; ordine.push(`sessione ${v}`); } } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); delete navigator.audioSession; });

describe('[palacan-audio1] motore audio', () => {
  it('uno solo per squillo e messaggi, e dorme quando non suona', async () => {
    const { unmount } = renderHook(() => usaSuoniChiamata('uscita'));
    suonaMessaggio('inviato', { preferenze: { suoni: true } });
    expect(creati).toBe(1);
    expect(motore.state).toBe('running');
    unmount();
    await vi.advanceTimersByTimeAsync(2000);
    expect(motore.state).toBe('suspended');
  });
  it('chiusa a meta\' del tono: il tono si ferma subito', () => {
    const { unmount } = renderHook(() => usaSuoniChiamata('uscita'));
    expect(note[0].stop).toHaveBeenCalledTimes(1);
    unmount();
    expect(note[0].stop).toHaveBeenCalledTimes(2);
  });
  it('appena spento il microfono i nostri suoni aspettano, poi tornano; la sessione torna automatica', async () => {
    const fine = A.inizioCattura();
    const altra = A.inizioCattura();
    fine(); fine();
    expect(ordine).toEqual([]);  // un altro microfono e' ancora acceso
    altra();
    expect(suonaMessaggio('inviato', { preferenze: { suoni: true } })).toBe(false);
    await vi.advanceTimersByTimeAsync(1300);
    expect(ordine).toEqual(['sessione playback', 'sessione auto']);
    expect(suonaMessaggio('inviato', { preferenze: { suoni: true } })).toBe(true);
  });
  it('richiamata mezzo istante dopo la fine: la sessione torna subito automatica e ci resta', async () => {
    A.inizioCattura()();
    expect(navigator.audioSession.type).toBe('playback');
    A.inizioCattura();
    expect(navigator.audioSession.type).toBe('auto');
    await vi.advanceTimersByTimeAsync(4000);
    expect(navigator.audioSession.type).toBe('auto');
  });
});

it('[palacan-audio1] chiudere la chiamata: lettore, microfono, connessione, poi la sessione', async () => {
  const traccia = { kind: 'audio', stop: () => ordine.push('microfono') };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { enumerateDevices: async () => [], getUserMedia: async () => ({ getTracks: () => [traccia], getAudioTracks: () => [traccia], getVideoTracks: () => [] }) } });
  vi.stubGlobal('RTCPeerConnection', class {
    constructor() { this.signalingState = 'stable'; } addTrack() {} getSenders() { return []; } getTransceivers() { return []; }
    close() { ordine.push('connessione'); } async createOffer() { return { type: 'offer', sdp: 'x' }; } async setLocalDescription(d) { this.localDescription = d; }
  });
  const { result } = renderHook(() => useCallManager({ authToken: 't', callSignalEvent: null, onCallEnded: () => ordine.push(`registro ${suonaMessaggio('inviato', { preferenze: { suoni: true } })}`), cifraSegnale: async () => ({ ciphertext: 'x' }) }));
  await act(async () => { await result.current.startCall('s', 'u', false); });
  const lettore = { srcObject: {}, pause: () => ordine.push('lettore') };
  A.registraLettore(lettore);
  await act(async () => { await result.current.endCall(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(ordine.filter((x, i) => ordine.indexOf(x) === i)).toEqual(['registro false', 'lettore', 'microfono', 'connessione', 'sessione playback', 'sessione auto']);
  expect(lettore.srcObject).toBe(null);
});
