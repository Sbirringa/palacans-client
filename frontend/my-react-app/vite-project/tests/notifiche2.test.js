// tests/notifiche2.test.js  [palacan-notifiche2]
// Notifiche per dispositivo e canale di presenza che non tempesta il server quando l'accesso non e' piu' valido.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/wsClient', () => ({ getWsBaseUrl: () => 'wss://api.example.test' }));

class SocketFinto {
  static tutti = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.inviati = [];
    SocketFinto.tutti.push(this);
  }
  send(testo) { this.inviati.push(JSON.parse(testo)); }
  close() { this.readyState = 3; }
  apri() { this.readyState = 1; this.onopen && this.onopen(); }
  chiudi(code) { this.readyState = 3; this.onclose && this.onclose({ code }); }
  rispondi(dati) { this.onmessage && this.onmessage({ data: JSON.stringify(dati) }); }
}
SocketFinto.OPEN = 1;

describe('notifiche2 - canale di presenza', () => {
  let presenza;
  beforeEach(async () => {
    vi.useFakeTimers();
    SocketFinto.tutti = [];
    globalThis.WebSocket = SocketFinto;
    localStorage.clear();
    vi.resetModules();
    presenza = await import('../src/presenceClient.js');
  });
  afterEach(() => {
    presenza.disconnectPresence();
    vi.useRealTimers();
  });

  it('l\'accesso porta l\'identificativo del dispositivo (se c\'e\')', () => {
    localStorage.setItem('palacan_device_id', 'abc-123');
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    expect(SocketFinto.tutti[0].inviati[0]).toEqual({ type: 'auth', token: 'tok', dispositivo: 'abc-123' });
  });

  it('senza identificativo valido: accesso come prima', () => {
    localStorage.setItem('palacan_device_id', '<script>');
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    expect(SocketFinto.tutti[0].inviati[0]).toEqual({ type: 'auth', token: 'tok' });
  });

  it('accesso rifiutato (1008): due tentativi lenti, poi basta', () => {
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    SocketFinto.tutti[0].chiudi(1008);
    vi.advanceTimersByTime(30000);
    expect(SocketFinto.tutti.length).toBe(1);
    vi.advanceTimersByTime(31000);
    expect(SocketFinto.tutti.length).toBe(2);
    SocketFinto.tutti[1].apri();
    SocketFinto.tutti[1].chiudi(1008);
    vi.advanceTimersByTime(299000);
    expect(SocketFinto.tutti.length).toBe(2);
    vi.advanceTimersByTime(2000);
    expect(SocketFinto.tutti.length).toBe(3);
    SocketFinto.tutti[2].apri();
    SocketFinto.tutti[2].chiudi(1008);
    vi.advanceTimersByTime(3600000);
    expect(SocketFinto.tutti.length).toBe(3);
  });

  it('un nuovo accesso riparte da capo', () => {
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    SocketFinto.tutti[0].chiudi(1008);
    presenza.connectPresence('tok2', {});
    expect(SocketFinto.tutti.length).toBe(2);
  });

  it('chiusura normale (rete): si riprova presto, come prima', () => {
    presenza.connectPresence('tok', {});
    SocketFinto.tutti[0].apri();
    SocketFinto.tutti[0].rispondi({ type: 'pong' });
    SocketFinto.tutti[0].chiudi(1006);
    vi.advanceTimersByTime(2000);
    expect(SocketFinto.tutti.length).toBe(2);
  });
});

describe('notifiche2 - sorgenti', () => {
  it('l\'iscrizione push porta il dispositivo', () => {
    const s = readFileSync('src/pushService.js', 'utf8');
    expect(s).toContain("...(dispositivo ? { dispositivo } : {}),");
  });
  it('dopo un invio la diagnostica dice quanti avvisi di recapito sono partiti (solo numeri)', () => {
    const s = readFileSync('src/utils/recapito.js', 'utf8');
    expect(s).toContain('[DIAG] avviso di recapito: mandati ${mandati}, membri ${quanti}, con chiave di recapito ${conChiave}');
  });
  it('l\'elenco delle chat non si carica due volte insieme', () => {
    const s = readFileSync('src/apiService.js', 'utf8');
    expect(s).toContain('if (elencoInCorso && elencoInCorso.token === token) return elencoInCorso.promessa;');
  });
});
