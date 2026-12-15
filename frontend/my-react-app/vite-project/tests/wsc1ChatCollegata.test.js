// tests/wsc1ChatCollegata.test.js  [palacan-wsc1]
// (1) Aprendo un'altra chat mentre la prima si stava ancora collegando, connect() ritornava subito: il socket restava quello
//     della chat VECCHIA. Ora si apre il socket della chat nuova.
// (2) Un socket ancora in apertura chiuso subito faceva scrivere al browser "closed before the connection is established":
//     ora si chiude appena si apre, senza mandare l'autenticazione.
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/apiService', () => ({ API_URL: 'https://api.prova' }));
vi.mock('../src/utils/segretiStanze', () => ({
  gettoneInMemoria: () => null, stanzaAnonima: () => false, gettonePronto: async () => null,
  cifraChi: async () => null, apriChi: async () => null, riprovaCandidato: () => {},
}));
vi.mock('../src/presenceClient', () => ({ inviaSuPresenza: () => false, impostaGestoreConferme: () => {} }));
vi.mock('../src/utils/busteUnaVolta', () => ({ segnaConfermata: () => {} }));
vi.mock('../src/utils/consegnaAnonima', () => ({ spedisciAnonima: () => false, impostaConfermaAnonima: () => {} }));

class FintoWs {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  static creati = [];
  constructor(url) { this.url = url; this.readyState = 0; this.inviati = []; this.chiuso = null; FintoWs.creati.push(this); }
  send(t) { this.inviati.push(t); }
  close(codice, motivo) { if (this.readyState === 0) throw new Error('chiuso prima di aprirsi'); this.chiuso = { codice, motivo }; this.readyState = 3; }
  apri() { this.readyState = 1; this.onopen && this.onopen(); }
}

describe('[palacan-wsc1] collegamento della chat', () => {
  let ws;
  beforeEach(async () => {
    vi.resetModules();
    FintoWs.creati = [];
    globalThis.WebSocket = FintoWs;
    ws = await import('../src/wsClient');
  });

  it('un\'altra chat mentre la prima si collega: si apre il socket della chat nuova', () => {
    ws.connect('chat-A', 'tok', {});
    ws.connect('chat-B', 'tok', {});
    expect(FintoWs.creati.map((s) => s.url)).toEqual(['wss://api.prova/ws/chat-A', 'wss://api.prova/ws/chat-B']);
    const [a, b] = FintoWs.creati;
    a.apri();
    expect(a.chiuso).not.toBeNull();
    expect(a.inviati).toEqual([]);
    b.apri();
    expect(JSON.parse(b.inviati[0]).type).toBe('auth');
  });

  it('stessa chat mentre si collega: non apre un secondo socket', () => {
    ws.connect('chat-A', 'tok', {});
    ws.connect('chat-A', 'tok', {});
    expect(FintoWs.creati).toHaveLength(1);
  });

  it('uscita mentre si collega: niente "chiuso prima di aprirsi", si chiude appena aperto, senza autenticazione', () => {
    ws.connect('chat-A', 'tok', {});
    expect(() => ws.disconnect()).not.toThrow();
    const [a] = FintoWs.creati;
    expect(a.chiuso).toBeNull();
    a.apri();
    expect(a.chiuso).toEqual({ codice: 1000, motivo: 'Manual disconnect' });
    expect(a.inviati).toEqual([]);
  });
});
