// tests/uscita2Subito.test.js  [palacan-uscita2]
//
// Chi viene bloccato (azienda) o sospeso (Free) esce subito: il canale di presenza avvisa l'app, che controlla la sessione.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/wsClient', () => ({ getWsBaseUrl: () => 'wss://api.example.test' }));

class SocketFinto {
  static ultimo = null;
  constructor() { this.readyState = 0; SocketFinto.ultimo = this; }
  send() {}
  close() { this.readyState = 3; }
  apri() { this.readyState = 1; this.onopen?.(); }
  chiudi(code) { this.readyState = 3; this.onclose?.({ code }); }
  rispondi(dati) { this.onmessage?.({ data: JSON.stringify(dati) }); }
}
SocketFinto.OPEN = 1;

describe('[palacan-uscita2] uscita immediata', () => {
  let presenza; let avvisi; let messaggi;
  const conta = () => { avvisi += 1; };
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', SocketFinto);
    vi.resetModules();
    avvisi = 0; messaggi = [];
    window.addEventListener('palacan:accesso-rifiutato', conta);
    presenza = await import('../src/presenceClient.js');
    presenza.connectPresence('tok', { onMessage: (m) => messaggi.push(m) });
    SocketFinto.ultimo.apri();
  });
  afterEach(() => {
    presenza.disconnectPresence();
    window.removeEventListener('palacan:accesso-rifiutato', conta);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('collegamento chiuso perche\' l\'accesso non vale piu\': avvisa subito', () => {
    SocketFinto.ultimo.chiudi(1008);
    expect(avvisi).toBe(1);
  });

  it('ordine di uscita dal server: avvisa e non arriva ai gestori della chat', () => {
    SocketFinto.ultimo.rispondi({ type: 'force_reauth', reason: 'account_blocked' });
    expect(avvisi).toBe(1);
    expect(messaggi).toEqual([]);
  });

  it('rete caduta, server riavviato o uscita normale: nessun controllo', () => {
    SocketFinto.ultimo.chiudi(1006);
    expect(avvisi).toBe(0);
    presenza.connectPresence('tok', {});
    const s = SocketFinto.ultimo;
    s.apri();
    presenza.disconnectPresence();
    s.chiudi(1008);
    expect(avvisi).toBe(0);
  });

  it('App controlla la sessione con il server, fuori dal CRYPTO LAYER', () => {
    const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
    const dove = app.indexOf("window.addEventListener('palacan:accesso-rifiutato', controlla);");
    expect(dove).toBeGreaterThan(app.indexOf('CRYPTO LAYER END\n'));
    expect(app.slice(dove - 700, dove)).toContain("apiService.fetchWithAuth('/auth/me', authTokenRef.current, { method: 'GET' })");
  });
});
