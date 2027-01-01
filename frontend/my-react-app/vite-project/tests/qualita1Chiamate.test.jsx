// tests/qualita1Chiamate.test.jsx  [palacan-qualita1]
// Qualita' e consumi delle chiamate: voce con riserva, video che si adatta, niente video a chi non guarda, tutto pronto
// gia' mentre squilla. Le prove con reti vere sono fatte a parte: qui si controllano le regole.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import {
  OGNI_MS, VIDEO_MASSIMO, VIDEO_RETE_DEBOLE, creaVista, descrizioneBuona, limitaInvio, preferisciVoceSicura, sorvegliaVideo,
} from '../src/utils/qualitaChiamata';
import { useCallManager } from '../src/callManager.js';
import SchermataChiamata from '../src/components/SchermataChiamata.jsx';
import * as apiService from '../src/apiService.js';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn(async () => ({ delivered: true })) }));

const mittente = (kind, extra = {}) => {
  let p = { encodings: [{}], codecs: [{ mimeType: 'video/H264', clockRate: 90000, payloadType: 1 }, { mimeType: 'video/VP8', clockRate: 90000, payloadType: 2 }] };
  return { track: { kind }, getParameters: () => structuredClone(p), setParameters: vi.fn(async (n) => { p = n; }), ...extra };
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('[palacan-qualita1] voce e video', () => {
  const sdp = ['a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:102 H264/90000', 'a=fmtp:102 packetization-mode=1', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', ''].join('\r\n');
  it('la descrizione: voce costante e ricca, video che parte nitido, il resto intatto, due volte e\' uguale', () => {
    const d = descrizioneBuona({ type: 'offer', sdp });
    expect(d.sdp).toMatch(/a=fmtp:111 minptime=10;useinbandfec=1;cbr=1;usedtx=0;maxaveragebitrate=48000\r\n/);
    expect(d.sdp).toContain('a=rtpmap:96 VP8/90000\r\na=fmtp:96 x-google-start-bitrate=1200\r\n');
    expect(d.sdp).toContain('a=fmtp:102 packetization-mode=1;x-google-start-bitrate=1200\r\n');
    expect(d.sdp).toContain('a=fmtp:97 apt=96\r\n');
    expect(descrizioneBuona(d)).toEqual(d);
    expect(descrizioneBuona({ type: 'offer', sdp: 'o' })).toEqual({ type: 'offer', sdp: 'o' });
  });
  it('RED per primo, e niente se il browser non ce l\'ha', () => {
    const codec = (m) => ({ mimeType: m });
    const tr = { sender: { track: { kind: 'audio' } }, setCodecPreferences: vi.fn() };
    vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs: ['audio/opus', 'audio/red', 'audio/G722'].map(codec) }) });
    preferisciVoceSicura({ getTransceivers: () => [tr] });
    expect(tr.setCodecPreferences.mock.calls[0][0].map((c) => c.mimeType)).toEqual(['audio/red', 'audio/opus', 'audio/G722']);
    vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs: [codec('audio/opus')] }) });
    preferisciVoceSicura({ getTransceivers: () => [tr] });
    expect(tr.setCodecPreferences).toHaveBeenCalledTimes(1);
  });
  it('tetto al video e precedenza alla voce', async () => {
    const [a, v] = [mittente('audio'), mittente('video')];
    await limitaInvio({ getSenders: () => [a, v] });
    expect(a.getParameters().encodings[0].priority).toBe('high');
    expect(v.getParameters().encodings[0].maxBitrate).toBe(VIDEO_MASSIMO);
  });
  it('rete che perde: VP8 a 480p una volta sola; rete buona: niente', async () => {
    vi.useFakeTimers();
    let persi = 0;
    const v = mittente('video', { getStats: async () => new Map([['r', { type: 'remote-inbound-rtp', fractionLost: persi }]]) });
    const ferma = sorvegliaVideo({ getSenders: () => [v] });
    await vi.advanceTimersByTimeAsync(OGNI_MS * 5);
    expect(v.setParameters).not.toHaveBeenCalled();
    persi = 0.06;
    await vi.advanceTimersByTimeAsync(OGNI_MS * 5);
    expect(v.getParameters().encodings[0]).toEqual({ maxBitrate: VIDEO_RETE_DEBOLE, scaleResolutionDownBy: 1.5, codec: { mimeType: 'video/VP8', clockRate: 90000 } });
    expect(v.setParameters).toHaveBeenCalledTimes(2);
    ferma();
  });
});

describe('[palacan-qualita1] niente video a chi non guarda', () => {
  const canale = () => ({ label: 'vista', readyState: 'open', send: vi.fn() });
  it('dice solo i cambiamenti e ferma o riprende il video', async () => {
    const c = canale();
    const v = mittente('video');
    const a = mittente('audio');
    const vista = creaVista({ createDataChannel: () => c, getSenders: () => [a, v] });
    vista.apri();
    vista.guarda(true);
    expect(c.send).not.toHaveBeenCalled();
    vista.guarda(false); vista.guarda(false); vista.guarda(true);
    expect(c.send.mock.calls.flat()).toEqual(['0', '1']);
    await act(async () => { c.onmessage({ data: '0' }); });
    expect(v.getParameters().encodings[0].active).toBe(false);
    expect(a.setParameters).not.toHaveBeenCalled();  // la voce non si ferma mai
    await act(async () => { c.onmessage({ data: 'altro' }); c.onmessage({ data: '1' }); });
    expect(v.getParameters().encodings[0].active).toBe(true);
  });
  it('app vecchia dall\'altra parte o canale non aperto: nessun errore', () => {
    const vista = creaVista({ getSenders: () => [] });
    vista.apri(); vista.aspetta(); vista.guarda(false);
  });
  it('la schermata lo dice quando si riduce a barra', () => {
    const guardaVideo = vi.fn();
    const cm = { callState: 'connected', isVideoCall: true, peerName: 'anna', connectedAt: Date.now(), guardaVideo };
    const r = render(<SchermataChiamata callManager={cm} />);
    expect(guardaVideo).toHaveBeenLastCalledWith(true);
    act(() => document.querySelector('.pa-chiamata-riduci').click());
    expect(guardaVideo).toHaveBeenLastCalledWith(false);
    act(() => document.querySelector('.pa-chiamata-barra').click());
    expect(guardaVideo).toHaveBeenLastCalledWith(true);
    r.unmount();
  });
});

describe('[palacan-qualita1] tutto pronto mentre squilla', () => {
  let creati;
  beforeEach(() => {
    creati = [];
    vi.stubGlobal('RTCPeerConnection', class { constructor(c) { this.config = c; this.close = vi.fn(); creati.push(this); } getSenders() { return []; } });
    apiService.getIceServers.mockResolvedValue([{ urls: ['turn:ponte:3478'], username: 'u', credential: 'c' }]);
  });
  const invito = { signal_type: 'invite', room_id: 's', from_user_id: 'u', from_username: 'Anna', data: { sdp: { type: 'offer', sdp: 'o' } } };
  it('un solo collegamento, solo dal ponte, chiuso se si rifiuta', async () => {
    const r = renderHook(({ e }) => useCallManager({ authToken: 't', callSignalEvent: e, io: { username: 'io' } }), { initialProps: { e: null } });
    await act(async () => { r.rerender({ e: invito }); });
    expect(creati).toHaveLength(1);
    expect(creati[0].config).toMatchObject({ iceTransportPolicy: 'relay', iceCandidatePoolSize: 1 });
    await act(async () => { await r.result.current.rejectCall(); });
    expect(creati[0].close).toHaveBeenCalled();
  });
});
