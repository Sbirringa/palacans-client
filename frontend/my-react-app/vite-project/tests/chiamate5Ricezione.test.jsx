// tests/chiamate5Ricezione.test.jsx  [palacan-chiamate5]
// Nessun segnale perso, niente "rifiutata" da sola, e la chiamata raccontata giusta a chi legge.
import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useCodaEventi } from '../src/utils/codaEventi';
import { RIPETIZIONI_SICURE, RIPETI_INVITO_MS, segnoOfferta, useCallManager } from '../src/callManager.js';
import VoceChiamata from '../src/components/VoceChiamata.jsx';
import * as apiService from '../src/apiService.js';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k.split('.').pop(), i18n: { language: 'it' } }) }));
vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn() }));

beforeEach(() => {
  apiService.signalCall.mockReset().mockResolvedValue({ delivered: true });
  apiService.getIceServers.mockResolvedValue([{ urls: ['turn:ponte:3478'], username: 'u', credential: 'c' }]);
  vi.stubGlobal('RTCPeerConnection', class {
    constructor() { this.signalingState = 'stable'; this.connectionState = 'new'; }
    addTrack() {} getSenders() { return []; } getTransceivers() { return []; } close() {}
    async createOffer() { return { type: 'offer', sdp: 'o=- 1 2 IN IP4 0\r\n' }; }
    async createAnswer() { return { type: 'answer', sdp: 'r' }; }
    async setLocalDescription(d) { this.localDescription = d; }
    async setRemoteDescription() {} async addIceCandidate() {}
  });
  vi.stubGlobal('RTCSessionDescription', class { constructor(d) { Object.assign(this, d); } });
  vi.stubGlobal('RTCIceCandidate', class {});
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [], getAudioTracks: () => [], getVideoTracks: () => [] })), enumerateDevices: async () => [] } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const invito = (sessione = 7, extra = {}) => ({ signal_type: 'invite', room_id: 's', from_user_id: 'u', from_username: 'Anna', data: { sdp: { type: 'offer', sdp: `o=- ${sessione} 2 IN IP4 0\r\n` }, ...extra } });
const mandati = (tipo) => apiService.signalCall.mock.calls.filter((c) => c[2] === tipo);
function app(io = 'zeno') {
  const finite = vi.fn();
  const r = renderHook(() => {
    const [e, arriva] = useCodaEventi();
    return { arriva, cm: useCallManager({ authToken: 't', callSignalEvent: e, io: { username: io }, onCallEnded: finite, cifraSegnale: async (_s, _t, d) => ({ ciphertext: JSON.stringify(d) }) }) };
  });
  return { r, finite, cm: () => r.result.current.cm, arriva: (...e) => act(async () => { e.forEach((x) => r.result.current.arriva(x)); }) };
}

describe('[palacan-chiamate5] coda degli eventi', () => {
  it('quattro insieme arrivano tutti, in ordine, una volta sola', async () => {
    const visti = [];
    let arriva;
    const Prova = () => { const [e, a] = useCodaEventi(); arriva = a; useEffect(() => { if (e) visti.push(e.n); }, [e]); return null; };
    render(<Prova />);
    await act(async () => { [1, 2, 3, 4].forEach((n) => arriva({ n })); });
    await act(async () => { arriva({ n: 5 }); });
    expect(visti).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('[palacan-chiamate5] ricezione delle chiamate', () => {
  it('invito e candidati insieme: squilla, e lo dice a chi chiama', async () => {
    const a = app();
    await a.arriva(invito(), { signal_type: 'ice_candidate', room_id: 's', data: { candidate: 'x' } });
    expect(a.cm().callState).toBe('ringing');
    expect(mandati('ice_candidate').map((c) => c[3].ciphertext)).toEqual(['null']);
  });

  it('chi chiama ripete l\'invito finche\' l\'altro non dice che squilla', async () => {
    vi.useFakeTimers();
    const a = app();
    await act(async () => { await a.cm().startCall('s', 'u', false); });
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS); });
    expect(mandati('invite')).toHaveLength(2);
    await a.arriva({ signal_type: 'ice_candidate', room_id: 's', data: null });
    expect(a.cm().squilla).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS * 4); });
    expect(mandati('invite')).toHaveLength(2);
  });

  it('app vecchia che non lo dice: poche ripetizioni, poi basta', async () => {
    vi.useFakeTimers();
    const a = app();
    await act(async () => { await a.cm().startCall('s', 'u', false); });
    await act(async () => { await vi.advanceTimersByTimeAsync(RIPETI_INVITO_MS * 8); });
    expect(mandati('invite')).toHaveLength(1 + RIPETIZIONI_SICURE);
  });

  it('gia\' risposto: la stessa chiamata ripetuta si ignora, una nuova dalla stessa persona squilla', async () => {
    const a = app();
    await a.arriva(invito(7));
    await act(async () => { await a.cm().acceptCall(); });
    expect(a.cm().callState).toBe('connecting');
    await a.arriva(invito(7));
    expect(a.cm().callState).toBe('connecting');
    await a.arriva(invito(8));
    expect(a.cm().callState).toBe('ringing');
    expect(mandati('reject')).toHaveLength(0);
    expect(a.finite).not.toHaveBeenCalled();
  });

  it('occupato con un\'altra persona: si rifiuta come prima', async () => {
    const a = app();
    await a.arriva(invito(7));
    await a.arriva({ ...invito(9), room_id: 'altra', from_user_id: 'b', from_username: 'Bea' });
    expect(mandati('reject')).toHaveLength(1);
    expect(a.cm().incomingCall.fromUsername).toBe('Anna');
  });

  it('ci si chiama insieme: uno solo lascia la sua e risponde, e la fotocamera non si accende da sola', async () => {
    const primo = app('aldo');
    await act(async () => { await primo.cm().startCall('s', 'u', false); });
    await primo.arriva(invito(7));
    expect(primo.cm().callState).toBe('calling');
    const secondo = app('zeno');
    await act(async () => { await secondo.cm().startCall('s', 'u', false); });
    await secondo.arriva(invito(7));
    await act(async () => { await new Promise((ok) => setTimeout(ok, 20)); });
    expect(secondo.cm().callState).toBe('connecting');
    const terzo = app('zeno');
    await act(async () => { await terzo.cm().startCall('s', 'u', false); });
    await terzo.arriva(invito(7, { video: true }));
    await act(async () => { await new Promise((ok) => setTimeout(ok, 20)); });
    expect(terzo.cm().callState).toBe('ringing');
    expect(mandati('reject')).toHaveLength(0);
  });

  it('chiusa mentre si chiede il permesso: microfono spento e nessun errore', async () => {
    const ferma = vi.fn();
    let dai;
    navigator.mediaDevices.getUserMedia = vi.fn(() => new Promise((ok) => { dai = () => ok({ getTracks: () => [{ stop: ferma }] }); }));
    const a = app();
    await act(async () => { a.cm().startCall('s', 'u', false); });
    await act(async () => { await a.cm().endCall(); dai(); });
    expect(ferma).toHaveBeenCalled();
    expect(a.cm().callState).toBe('idle');
    expect(a.cm().errorCode).toBe(null);
  });

  it('il segno di un\'offerta resta uguale quando si ripete con altri candidati', () => {
    expect(segnoOfferta({ sdp: 'v=0\r\no=- 55 2 IN IP4 0\r\n' })).toBe(segnoOfferta({ sdp: 'v=0\r\no=- 55 3 IN IP4 0\r\na=candidate:1\r\n' }));
    expect(segnoOfferta(null)).toBe(null);
  });
});

describe('[palacan-chiamate5] la chiamata nella chat', () => {
  it.each([['persa', true, 'card_no_answer'], ['persa', false, 'card_missed'], ['rifiutata', true, 'card_you_declined'], ['rifiutata', false, 'card_declined']])('%s, mia=%s', (esito, mia, atteso) => {
    const richiama = vi.fn();
    const { container, getByText } = render(<VoceChiamata voce={{ video: true, esito, durata: 0 }} mia={mia} onRichiama={richiama} />);
    expect(container.textContent).toContain(atteso);
    getByText('call_back').click();
    expect(richiama).toHaveBeenCalledWith(true);
  });
});
