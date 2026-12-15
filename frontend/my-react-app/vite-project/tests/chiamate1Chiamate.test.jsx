// tests/chiamate1Chiamate.test.jsx  [palacan-chiamate1]
//
// Chiamate affidabili: tempo massimo di squillo, "connesso" solo quando la voce passa, interruzioni brevi della rete,
// niente STUN di Google, segnali solo della chiamata in corso, piu' dispositivi, registro senza doppioni,
// schermata nuova nei colori del marchio e testi nelle 5 lingue.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  useCallManager, soloTurn, TEMPO_SQUILLO_MS, TEMPO_SQUILLO_ARRIVO_MS, TEMPO_RIPRESA_MS, TEMPO_COLLEGAMENTO_MS,
} from '../src/callManager.js';
import * as apiService from '../src/apiService.js';
import SchermataChiamata, { durata, iniziale } from '../src/components/SchermataChiamata.jsx';
import i18n from '../src/i18n';

vi.mock('../src/apiService.js', () => ({
  getIceServers: vi.fn(),
  signalCall: vi.fn(),
}));

class PcFinta {
  constructor(config) {
    this.config = config;
    this.connectionState = 'new';
    this.candidatiAggiunti = [];
    PcFinta.ultima = this;
  }
  addTrack() {}
  async createOffer() { return { type: 'offer', sdp: 'o' }; }
  async createAnswer() { return { type: 'answer', sdp: 'a' }; }
  async setLocalDescription() {}
  async setRemoteDescription() {}
  async addIceCandidate(c) { this.candidatiAggiunti.push(c); }
  getSenders() { return []; }
  close() { this.connectionState = 'closed'; }
  stato(s) { this.connectionState = s; this.onconnectionstatechange?.(); }
}

const traccia = (kind) => ({ kind, enabled: true, stop: vi.fn() });
function flussoFinto() {
  const audio = traccia('audio');
  const video = traccia('video');
  return { getTracks: () => [audio, video], getAudioTracks: () => [audio], getVideoTracks: () => [video] };
}
const cifra = vi.fn(async (stanza, tipo, dati) => ({ e2e: 'palacan-chiamata-v1', session_id: 's', ciphertext: btoa(JSON.stringify({ tipo, dati })) }));
const inviati = (tipo) => apiService.signalCall.mock.calls.filter((c) => c[2] === tipo);
const invito = (stanza = 'stanza_a', extra = {}) => ({
  signal_type: 'invite', room_id: stanza, from_user_id: 'u_chiama', from_username: 'Anna',
  data: { sdp: { type: 'offer', sdp: 'o' }, video: false }, _receivedAt: Math.random(), ...extra,
});
const segnale = (signal_type, room_id, data = null) => ({ signal_type, room_id, from_user_id: 'u_chiama', data, _receivedAt: Math.random() });

function monta(opzioni = {}) {
  const onCallEnded = vi.fn();
  const r = renderHook(
    ({ callSignalEvent }) => useCallManager({ authToken: 'tok', callSignalEvent, onCallEnded, cifraSegnale: cifra, io: { id: 'io_1', username: 'io' }, ...opzioni }),
    { initialProps: { callSignalEvent: null } },
  );
  return { ...r, onCallEnded };
}

beforeEach(() => {
  vi.clearAllMocks();
  global.RTCPeerConnection = PcFinta;
  global.RTCSessionDescription = function (x) { return x; };
  global.RTCIceCandidate = function (x) { return x; };
  global.MediaStream = function (tracce) { return { getTracks: () => tracce, getAudioTracks: () => tracce.filter((t) => t.kind === 'audio'), getVideoTracks: () => tracce.filter((t) => t.kind === 'video') }; };
  global.navigator.mediaDevices = {
    getUserMedia: vi.fn().mockImplementation(async () => flussoFinto()),
    enumerateDevices: vi.fn().mockResolvedValue([{ kind: 'videoinput' }, { kind: 'videoinput' }]),
  };
  apiService.getIceServers.mockResolvedValue([{ urls: 'stun:stun.relay.metered.ca:80' }, { urls: 'turn:global.relay.metered.ca:80', username: 'x', credential: 'y' }]);
  apiService.signalCall.mockResolvedValue({ delivered: true });
});
afterEach(() => { vi.useRealTimers(); });

describe('chiamate1 - server TURN, mai STUN di Google', () => {
  it('soloTurn accetta solo elenchi con almeno un server TURN', () => {
    expect(soloTurn([{ urls: 'stun:x' }])).toBeNull();
    expect(soloTurn([])).toBeNull();
    expect(soloTurn(null)).toBeNull();
    expect(soloTurn([{ urls: ['stun:x', 'turns:y:443'] }])).toHaveLength(1);
  });

  it('senza server TURN la chiamata non parte e lo dice (errore "rete"), senza contattare Google', async () => {
    apiService.getIceServers.mockResolvedValue([{ urls: 'stun:stun.relay.metered.ca:80' }]);
    const { result } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorCode).toBe('rete');
    expect(inviati('invite')).toHaveLength(0);
    expect(readFileSync('src/callManager.js', 'utf8')).not.toContain('stun.l.google.com');
  });

  it('se il recupero fallisce non si ricorda il fallimento: la chiamata dopo riprova', async () => {
    apiService.getIceServers.mockRejectedValueOnce(new Error('rete giu'));
    const { result } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    expect(result.current.errorCode).toBe('rete');
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    expect(result.current.callState).toBe('calling');
    expect(PcFinta.ultima.config.iceTransportPolicy).toBe('relay');
  });
});

describe('chiamate1 - squillo con tempo massimo', () => {
  it('chi chiama: dopo TEMPO_SQUILLO_MS senza risposta -> fine, "nessuna risposta", una sola voce "persa"', async () => {
    vi.useFakeTimers();
    const { result, onCallEnded } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    expect(result.current.callState).toBe('calling');
    await act(async () => { vi.advanceTimersByTime(TEMPO_SQUILLO_MS + 10); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorCode).toBe('nessuna_risposta');
    expect(inviati('end')).toEqual([['stanza_a', 'u_b', 'end', null, 'tok']]);
    expect(onCallEnded).toHaveBeenCalledTimes(1);
    expect(onCallEnded.mock.calls[0][0].outcome).toBe('missed');
  });

  it('chi riceve: se il "fine" non arriva smette di squillare da solo, senza scrivere nel registro (lo fa chi chiama)', async () => {
    vi.useFakeTimers();
    const { result, rerender, onCallEnded } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    expect(result.current.callState).toBe('ringing');
    await act(async () => { vi.advanceTimersByTime(TEMPO_SQUILLO_ARRIVO_MS + 10); });
    expect(result.current.callState).toBe('idle');
    expect(onCallEnded).not.toHaveBeenCalled();
  });

  it('chi riceve: "fine" di chi chiama mentre squilla -> smette, nessuna voce doppia nel registro', async () => {
    const { result, rerender, onCallEnded } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { rerender({ callSignalEvent: segnale('end', 'stanza_a') }); });
    expect(result.current.callState).toBe('idle');
    expect(onCallEnded).not.toHaveBeenCalled();
  });
});

describe('chiamate1 - "connesso" solo quando la voce passa', () => {
  it('rispondere porta a "connecting"; "connected" arriva dalla connessione vera, con l\'ora di inizio', async () => {
    const { result, rerender } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { await result.current.acceptCall(); });
    expect(result.current.callState).toBe('connecting');
    expect(result.current.connectedAt).toBeNull();
    await act(async () => { PcFinta.ultima.stato('connected'); });
    expect(result.current.callState).toBe('connected');
    expect(typeof result.current.connectedAt).toBe('number');
  });

  it('se dopo la risposta la voce non passa entro TEMPO_COLLEGAMENTO_MS: chiusa con un errore chiaro', async () => {
    vi.useFakeTimers();
    const { result, rerender } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { await result.current.acceptCall(); });
    await act(async () => { vi.advanceTimersByTime(TEMPO_COLLEGAMENTO_MS + 10); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorCode).toBe('connessione');
  });
});

describe('chiamate1 - interruzioni brevi della rete', () => {
  async function collegata() {
    const m = monta();
    await act(async () => { await m.result.current.startCall('stanza_a', 'u_b', false); });
    await act(async () => { m.rerender({ callSignalEvent: segnale('answer', 'stanza_a', { sdp: { type: 'answer', sdp: 'a' } }) }); });
    await act(async () => { PcFinta.ultima.stato('connected'); });
    return m;
  }

  it('"disconnected" per un attimo: "reconnecting", poi torna "connected" senza chiudere', async () => {
    vi.useFakeTimers();
    const { result, onCallEnded } = await collegata();
    expect(result.current.callState).toBe('connected');
    await act(async () => { PcFinta.ultima.stato('disconnected'); });
    expect(result.current.callState).toBe('reconnecting');
    await act(async () => { vi.advanceTimersByTime(TEMPO_RIPRESA_MS - 1000); PcFinta.ultima.stato('connected'); });
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(result.current.callState).toBe('connected');
    expect(onCallEnded).not.toHaveBeenCalled();
  });

  it('se la rete non torna entro TEMPO_RIPRESA_MS: chiusa, errore "persa", l\'altra parte avvisata', async () => {
    vi.useFakeTimers();
    const { result, onCallEnded } = await collegata();
    await act(async () => { PcFinta.ultima.stato('disconnected'); });
    await act(async () => { vi.advanceTimersByTime(TEMPO_RIPRESA_MS + 10); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorCode).toBe('persa');
    expect(inviati('end').length).toBeGreaterThanOrEqual(1);
    expect(onCallEnded).toHaveBeenCalledTimes(1);
    expect(onCallEnded.mock.calls[0][0].outcome).toBe('answered');
  });
});

describe('chiamate1 - segnali solo della chiamata in corso', () => {
  it('un "fine" o un "rifiuto" di un\'altra chat non chiudono la chiamata attiva', async () => {
    const { result, rerender } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    await act(async () => { rerender({ callSignalEvent: segnale('end', 'stanza_vecchia') }); });
    await act(async () => { rerender({ callSignalEvent: segnale('reject', 'stanza_vecchia') }); });
    expect(result.current.callState).toBe('calling');
  });

  it('rifiuto vero: chi chiama avvisa gli altri dispositivi del contatto ("fine") e mostra "rifiutata"', async () => {
    const { result, rerender, onCallEnded } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    await act(async () => { rerender({ callSignalEvent: segnale('reject', 'stanza_a') }); });
    expect(result.current.callState).toBe('idle');
    expect(result.current.errorCode).toBe('rifiutata');
    expect(inviati('end')).toEqual([['stanza_a', 'u_b', 'end', null, 'tok']]);
    expect(onCallEnded).not.toHaveBeenCalled();  // il rifiuto lo registra chi rifiuta
  });

  it('i candidati ICE arrivati prima dell\'invito non si perdono', async () => {
    const { result, rerender } = monta();
    await act(async () => { rerender({ callSignalEvent: segnale('ice_candidate', 'stanza_a', { candidate: 'c1' }) }); });
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { await result.current.acceptCall(); });
    expect(PcFinta.ultima.candidatiAggiunti).toEqual([{ candidate: 'c1' }]);
  });

  it('occupato in un\'altra chiamata: un nuovo invito viene rifiutato in automatico', async () => {
    const { result, rerender } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', false); });
    await act(async () => { rerender({ callSignalEvent: invito('stanza_z') }); });
    expect(result.current.callState).toBe('calling');
    expect(inviati('reject').map((c) => c[0])).toEqual(['stanza_z']);
  });
});

describe('chiamate1 - piu\' dispositivi', () => {
  it('rispondere qui avvisa i miei altri dispositivi ("fine" a me stesso con il segno del dispositivo)', async () => {
    const { result, rerender } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { await result.current.acceptCall(); await Promise.resolve(); });
    const aMe = inviati('end').filter((c) => c[1] === 'io_1');
    expect(aMe).toHaveLength(1);
    expect(Object.keys(aMe[0][3])).toEqual(['altrove']);
    // il mio stesso avviso, rimandato a me dal server, non chiude la chiamata appena presa
    await act(async () => { rerender({ callSignalEvent: segnale('end', 'stanza_a', aMe[0][3]) }); });
    expect(result.current.callState).toBe('connecting');
  });

  it('un altro mio dispositivo ha risposto: qui si smette di squillare, senza voce nel registro', async () => {
    const { result, rerender, onCallEnded } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { rerender({ callSignalEvent: segnale('end', 'stanza_a', { altrove: 'altro_segno' }) }); });
    expect(result.current.callState).toBe('idle');
    expect(onCallEnded).not.toHaveBeenCalled();
    expect(inviati('reject')).toHaveLength(0);
  });

  it('rifiutare qui avvisa anche gli altri miei dispositivi', async () => {
    const { result, rerender, onCallEnded } = monta();
    await act(async () => { rerender({ callSignalEvent: invito() }); });
    await act(async () => { await result.current.rejectCall(); });
    expect(inviati('reject')).toHaveLength(1);
    expect(inviati('end').filter((c) => c[1] === 'io_1')).toHaveLength(1);
    expect(onCallEnded).toHaveBeenCalledTimes(1);
    expect(onCallEnded.mock.calls[0][0].outcome).toBe('rejected');
  });
});

describe('chiamate1 - comandi', () => {
  it('microfono e videocamera: stato esposto e azzerato a fine chiamata', async () => {
    const { result } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', true); });
    await act(async () => { result.current.toggleMute(); result.current.toggleCamera(); });
    expect(result.current.muted).toBe(true);
    expect(result.current.cameraOff).toBe(true);
    expect(result.current.canSwitchCamera).toBe(true);
    await act(async () => { await result.current.endCall(); });
    expect(result.current.muted).toBe(false);
    expect(result.current.cameraOff).toBe(false);
  });

  it('video 720p con fotocamera anteriore, audio con cancellazione dell\'eco', async () => {
    const { result } = monta();
    await act(async () => { await result.current.startCall('stanza_a', 'u_b', true); });
    const vincoli = navigator.mediaDevices.getUserMedia.mock.calls[0][0];
    expect(vincoli.video).toMatchObject({ facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } });
    expect(vincoli.audio).toMatchObject({ echoCancellation: true, noiseSuppression: true });
  });

  it('il nome del contatto passato prima di chiamare compare nella chiamata', async () => {
    const { result } = monta();
    await act(async () => { result.current.impostaContatto('Bruno'); await result.current.startCall('stanza_a', 'u_b', false); });
    expect(result.current.peerName).toBe('Bruno');
  });
});

describe('chiamate1 - schermata', () => {
  beforeEach(async () => { await i18n.changeLanguage('it'); });

  const finto = (extra) => ({
    callState: 'idle', incomingCall: null, remoteStream: null, localStream: null, isVideoCall: false, errorMessage: null,
    muted: false, cameraOff: false, facingMode: 'user', canSwitchCamera: false, connectedAt: null, peerName: 'Bruno',
    acceptCall: vi.fn(), rejectCall: vi.fn(), endCall: vi.fn(), toggleMute: vi.fn(), toggleCamera: vi.fn(), switchCamera: vi.fn(),
    ...extra,
  });

  it('durata e iniziale', () => {
    expect(durata(0)).toBe('00:00');
    expect(durata(83_000)).toBe('01:23');
    expect(durata(3_725_000)).toBe('1:02:05');
    expect(iniziale(' anna')).toBe('A');
    expect(iniziale('')).toBe('?');
  });

  it('a riposo non mostra niente', () => {
    const { container } = render(<SchermataChiamata callManager={finto()} />);
    expect(container.innerHTML).toBe('');
    expect(document.querySelector('.pa-chiamata')).toBeNull();
  });

  it('in arrivo: nome, tipo, Rifiuta e Rispondi tradotti', () => {
    const cm = finto({ callState: 'ringing', incomingCall: { roomId: 'r', fromUsername: 'Anna', isVideo: true } });
    render(<SchermataChiamata callManager={cm} />);
    expect(screen.getByText('Anna')).toBeTruthy();
    expect(screen.getByText('Videochiamata in arrivo…', { selector: 'p' })).toBeTruthy();
    screen.getByRole('button', { name: 'Rifiuta' }).click();
    screen.getByRole('button', { name: 'Rispondi' }).click();
    expect(cm.rejectCall).toHaveBeenCalled();
    expect(cm.acceptCall).toHaveBeenCalled();
  });

  it('videochiamata in corso: comandi microfono, videocamera, cambia fotocamera, chiudi', () => {
    const cm = finto({ callState: 'connected', isVideoCall: true, canSwitchCamera: true, connectedAt: Date.now() - 5000 });
    render(<SchermataChiamata callManager={cm} />);
    for (const nome of ['Disattiva microfono', 'Spegni videocamera', 'Cambia fotocamera', 'Chiudi chiamata']) {
      expect(screen.getByRole('button', { name: nome }), nome).toBeTruthy();
    }
    expect(screen.getByText(/^00:0[4-6]$/)).toBeTruthy();
  });

  it('si riduce a una barra in alto e si riapre', () => {
    const cm = finto({ callState: 'calling' });
    render(<SchermataChiamata callManager={cm} />);
    act(() => { screen.getByRole('button', { name: 'Riduci' }).click(); });
    expect(document.querySelector('.pa-chiamata-barra')).toBeTruthy();
    act(() => { document.querySelector('.pa-chiamata-barra').click(); });
    expect(document.querySelector('.pa-chiamata')).toBeTruthy();
  });

  it('errore tradotto visibile quando la chiamata e\' chiusa', () => {
    render(<SchermataChiamata callManager={finto({ errorMessage: 'Nessuna risposta.' })} />);
    expect(screen.getByRole('alert').textContent).toBe('Nessuna risposta.');
  });
});

describe('chiamate1 - codice e testi', () => {
  const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
  it('Dashboard: la schermata nuova, niente testi italiani fissi, gruppi spiegati', () => {
    expect(dash).toContain('const CallOverlay = ({ callManager }) => <SchermataChiamata callManager={callManager} />;');
    expect(dash).not.toContain("showToast('Impossibile avviare la chiamata: utente non trovato'");
    expect(dash).not.toContain('aria-label="Rifiuta"');
    expect(dash).toContain("t('dashboard.call_screen.group_unavailable')");
    expect(dash).toContain('callManager?.impostaContatto?.(callTargetUser.username);');
  });

  it('App passa chi sono (serve ad avvisare gli altri miei dispositivi)', () => {
    expect(readFileSync('src/App.jsx', 'utf8')).toContain('io: { id: currentUserId, username: currentUsername },  // [palacan-chiamate1]');
  });

  it('tutti i testi nuovi esistono nelle 5 lingue', () => {
    const chiavi = ['reject', 'mute', 'unmute', 'camera_on', 'camera_off', 'switch_camera', 'speaker_on', 'speaker_off',
      'connecting', 'reconnecting', 'encrypted', 'tap_audio', 'minimize', 'back_to_call', 'contact', 'group_unavailable',
      'not_ready', 'err_rete', 'err_cifratura', 'err_permessi_audio', 'err_permessi_video', 'err_irraggiungibile',
      'err_nessuna_risposta', 'err_rifiutata', 'err_connessione', 'err_persa'];
    for (const lingua of ['it', 'en', 'fr', 'es', 'de']) {
      const d = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8').replace(/^﻿/, ''));
      for (const k of chiavi) expect(typeof d.dashboard.call_screen[k], `${lingua}: ${k}`).toBe('string');
    }
  });
});
