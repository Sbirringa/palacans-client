// tests/notifiche5.test.js  [palacan-notifiche5]
// L'app dice al server se e' in primo piano: con lo schermo spento la notifica deve partire anche se il collegamento
// risulta ancora aperto.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../src/wsClient', () => ({ getWsBaseUrl: () => 'wss://api.example.test' }));

class SocketFinto {
  static tutti = [];
  constructor() { this.readyState = 0; this.inviati = []; SocketFinto.tutti.push(this); }
  send(t) { this.inviati.push(JSON.parse(t)); }
  close() { this.readyState = 3; }
  apri() { this.readyState = 1; this.onopen && this.onopen(); }
}
SocketFinto.OPEN = 1;

let visibilita = 'visible';
Object.defineProperty(document, 'visibilityState', { get: () => visibilita, configurable: true });

describe('notifiche5 - visibilita\' sul canale di presenza', () => {
  let presenza;
  beforeEach(async () => {
    SocketFinto.tutti = [];
    globalThis.WebSocket = SocketFinto;
    visibilita = 'visible';
    vi.resetModules();
    presenza = await import('../src/presenceClient.js');
  });
  afterEach(() => presenza.disconnectPresence());

  it('subito dopo l\'accesso dice se e\' in primo piano', () => {
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    expect(SocketFinto.tutti[0].inviati[1]).toEqual({ type: 'visibilita', visibile: true });
  });

  it('schermo spento o altra app: lo dice subito', () => {
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    visibilita = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(SocketFinto.tutti[0].inviati.at(-1)).toEqual({ type: 'visibilita', visibile: false });
  });

  it('senza collegamento aperto non fa nulla', () => {
    expect(presenza.segnalaVisibilita(false)).toBe(false);
  });
});
