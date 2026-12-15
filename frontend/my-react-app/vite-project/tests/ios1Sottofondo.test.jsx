// tests/ios1Sottofondo.test.jsx  [palacan-ios1]
// iPhone (e telefoni in genere): con l'app in sottofondo il canale di presenza si chiude, cosi' il server sa che non
// sei collegato e manda la notifica push (prima il canale restava "aperto" a meta' e la notifica non partiva mai).
// Mai durante una chiamata. Il ripristino dal backup non fa piu' aspettare il login per ricondividere le chiavi.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderHook, act } from '@testing-library/react';

vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn() }));
import * as apiService from '../src/apiService.js';
import { useCallManager, chiamataAttiva } from '../src/callManager.js';

const leggi = (p) => readFileSync(p, 'utf8');

beforeEach(() => {
  global.RTCPeerConnection = class {
    constructor() { this.connectionState = 'new'; }
    addTrack() {} async createOffer() { return { type: 'offer', sdp: 'x' }; } async setLocalDescription() {}
    async setRemoteDescription() {} async addIceCandidate() {} close() {}
  };
  global.RTCSessionDescription = function (i) { return i; };
  global.RTCIceCandidate = function (i) { return i; };
  const t = { enabled: true, stop: vi.fn() };
  global.navigator.mediaDevices = { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [t], getAudioTracks: () => [t] }) };
  apiService.getIceServers.mockResolvedValue([{ urls: 'turn:turn.finto.example' }]);
  apiService.signalCall.mockResolvedValue({ delivered: true });
});

describe('ios1 - chiamata in corso: il canale di presenza non si chiude', () => {
  it('chiamataAttiva() segue lo stato della chiamata', async () => {
    const cifra = async () => ({ ciphertext: 'x' });
    const { result } = renderHook(() => useCallManager({ authToken: 't', callSignalEvent: null, onCallEnded: vi.fn(), cifraSegnale: cifra }));
    expect(chiamataAttiva()).toBe(false);
    await act(async () => { await result.current.startCall('stanza', 'u', false); });
    expect(chiamataAttiva()).toBe(true);
    await act(async () => { await result.current.endCall(); });
    expect(chiamataAttiva()).toBe(false);
  });
});

describe('ios1 - App', () => {
  const app = leggi('src/App.jsx');
  it('in sottofondo il canale di presenza si chiude (telefono subito, computer dopo 30 s), mai in chiamata', () => {
    expect(app).toContain("if (document.visibilityState !== 'visible') {");
    expect(app).toContain('programmaUscitaPresenza();');
    expect(app).toContain("window.matchMedia('(pointer: coarse)').matches");
    expect(app).toContain('if (chiamataAttiva()) return;');
    expect(app).toContain("window.addEventListener('pagehide', esciSubitoPresenza);");
    expect(app).toContain("window.removeEventListener('pagehide', esciSubitoPresenza);");
  });
  it('ripristino: chiavi delle chat ricondivise in sottofondo (due accessi), con i tempi nella diagnostica', () => {
    expect((app.match(/\(async \(\) => \{  \/\/ \[palacan-ios1\] in sottofondo/g) || []).length).toBe(2);
    expect((app.match(/ripristino: backup decifrato in/g) || []).length).toBe(2);
    expect((app.match(/ripristino: chiavi di questo dispositivo pronte in/g) || []).length).toBe(2);
  });
});

describe('ios1 - notifiche: il service worker deve essere ATTIVO prima dell\'iscrizione', () => {
  it('appena registrato si aspetta che sia pronto, poi ci si iscrive', async () => {
    const push = await import('../src/pushService.js');
    push._azzeraPerProve();
    localStorage.clear();
    const ordine = [];
    let pronto;
    const reg = { pushManager: { getSubscription: vi.fn(async () => null), subscribe: vi.fn(async () => { ordine.push('iscrizione'); return { endpoint: 'https://fcm.googleapis.com/fcm/send/x', toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p', auth: 'a' } }) }; }) } };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        getRegistration: vi.fn(async () => undefined),
        register: vi.fn(async () => { ordine.push('registrato'); return reg; }),
        ready: new Promise((ok) => { pronto = () => { ordine.push('attivo'); ok(reg); }; }),
      },
      configurable: true,
    });
    window.PushManager = function PushManager() {};
    window.Notification = { permission: 'default', requestPermission: vi.fn(async () => { window.Notification.permission = 'granted'; return 'granted'; }) };
    window.matchMedia = vi.fn(() => ({ matches: false }));
    global.fetch = vi.fn(async (url) => (String(url).endsWith('/push/chiave-pubblica')
      ? { ok: true, status: 200, json: async () => ({ chiave: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' }) }
      : { ok: true, status: 204, json: async () => ({}) }));
    const attiva = push.attivaNotifiche('tok');
    await new Promise((r) => setTimeout(r, 20));
    expect(ordine).toEqual(['registrato']);  // non ancora attivo: niente iscrizione (prima falliva qui)
    pronto();
    expect(await attiva).toBe('attive');
    expect(ordine).toEqual(['registrato', 'attivo', 'iscrizione']);
  });

  it('il service worker si registra a ogni accesso (non solo dall\'interruttore)', () => {
    expect(leggi('src/App.jsx')).toContain('registraServiceWorker().then(() => rinnovaIscrizione(authToken, currentUsername))');
  });
});

describe('ios1 - app nella schermata Home', () => {
  it('su iPhone il contenuto parte sotto la barra di stato (prima finiva sotto ora e batteria)', () => {
    const html = leggi('index.html');
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black">');
    expect(html).not.toContain('content="black-translucent"');
  });
});

describe('ios1 - chiamate piu\' rapide', () => {
  it('chi chiama: microfono e collegamento insieme, cifratura preparata subito', async () => {
    const prepara = vi.fn(async () => {});
    const { result } = renderHook(() => useCallManager({ authToken: 't', callSignalEvent: null, onCallEnded: vi.fn(), cifraSegnale: async () => ({ ciphertext: 'x' }), preparaCifratura: prepara }));
    await act(async () => { await result.current.startCall('stanza-p', 'u', false); });
    expect(prepara).toHaveBeenCalledWith('stanza-p');
    const cm = leggi('src/callManager.js');
    expect((cm.match(/Promise\.allSettled\(\[prendiMicrofonoEVideo\(/g) || []).length).toBe(2);
  });
  it('chi riceve: mentre squilla si preparano gia\' server TURN e cifratura della risposta', async () => {
    const prepara = vi.fn(async () => {});
    let evento = null;
    const { result, rerender } = renderHook(({ e }) => useCallManager({ authToken: 't', callSignalEvent: e, onCallEnded: vi.fn(), cifraSegnale: async () => ({ ciphertext: 'x' }), preparaCifratura: prepara }), { initialProps: { e: evento } });
    apiService.getIceServers.mockClear();
    evento = { signal_type: 'invite', room_id: 'stanza-r', from_user_id: 'a', from_username: 'ada', data: { sdp: { type: 'offer', sdp: 'x' }, video: false } };
    await act(async () => { rerender({ e: evento }); });
    expect(result.current.callState).toBe('ringing');
    expect(prepara).toHaveBeenCalledWith('stanza-r');
    expect(apiService.getIceServers).toHaveBeenCalled();
  });
});

describe('ios1 - messaggio inviato: una volta sola sullo schermo e un solo suono', () => {
  it('quando il messaggio provvisorio diventa quello del server non suona di nuovo', async () => {
    const { sceltaSuono } = await import('../src/utils/suoniMessaggi.js');
    const ora = Date.now();
    const provvisorio = { id: 'tmp-1', type: 'self', created_at: new Date(ora).toISOString() };
    const dalServer = { id: 'srv-9', client_msg_id: 'tmp-1', type: 'self', created_at: new Date(ora).toISOString() };
    const stato = (ultimo) => ({ stanzaAperta: 's', ultimo, nonLetti: {} });
    expect(sceltaSuono(stato(null), stato(provvisorio), { io: 'io', stanze: [{ id: 's' }], ora })).toBe('inviato');
    expect(sceltaSuono(stato(provvisorio), stato(dalServer), { io: 'io', stanze: [{ id: 's' }], ora })).toBe(null);
  });
  it('la bolla tiene la stessa chiave (niente seconda animazione d\'ingresso)', () => {
    expect(leggi('src/pages/Dashboard.jsx')).toContain('key={/* [palacan-ios1] stessa chiave prima e dopo la conferma del server */ msg?.client_msg_id || msg?.clientMsgId || msg?.id || `${msg?.sender}-${idx}`}');
  });
});
