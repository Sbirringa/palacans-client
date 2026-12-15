// tests/l2PresenzaRientro.test.js  [palacan-l2] [palacan-l3]
// L2: al rientro in primo piano il canale di presenza si riapre mentre il vecchio si sta ancora chiudendo. La chiusura
// in ritardo della connessione VECCHIA azzerava quella NUOVA: "Presence auth send fallito: Cannot read properties of
// null (reading 'send')" (11/12, 03:43:53) e, finche' non si riapriva, niente conferme delle buste dalla presenza.
// L3: il lucchetto dei 30 minuti aveva un campo password senza il nome utente accanto (avviso di Chrome).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const istanze = [];
class SocketFinto {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.mandati = [];
    istanze.push(this);
  }
  send(testo) { this.mandati.push(JSON.parse(testo)); }
  close() { this.readyState = 3; }
}

describe('[palacan-l2] canale di presenza: una connessione vecchia non tocca quella nuova', () => {
  let presenza;
  beforeEach(async () => {
    istanze.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', SocketFinto);
    vi.resetModules();
    presenza = await import('../src/presenceClient');
  });
  afterEach(() => {
    try { presenza.disconnectPresence(); } catch (_) { /* gia' chiuso */ }
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('la chiusura in ritardo della vecchia non azzera la nuova: l\'accesso parte sulla nuova', () => {
    const errori = vi.spyOn(console, 'error').mockImplementation(() => {});
    presenza.connectPresence('gettone-1');
    const vecchia = istanze[0];
    presenza.connectPresence('gettone-1');  // rientro in primo piano: la vecchia si chiude, se ne apre un'altra
    const nuova = istanze[1];
    expect(nuova).toBeDefined();
    vecchia.onclose?.({ code: 1006 });  // arriva DOPO: prima metteva a null la connessione nuova
    nuova.readyState = SocketFinto.OPEN;
    nuova.onopen();
    expect(nuova.mandati[0]).toMatchObject({ type: 'auth', token: 'gettone-1' });
    expect(presenza.isPresenceConnected()).toBe(true);
    expect(presenza.inviaSuPresenza({ type: 'ack', event_id: 'x' })).toBe(true);
    expect(errori.mock.calls.some((c) => String(c[0]).includes('Presence auth send fallito'))).toBe(false);
    expect(istanze.length).toBe(2);  // nessuna terza connessione aperta dalla chiusura vecchia
    errori.mockRestore();
  });

  it('una vecchia che si apre in ritardo si chiude da sola e non manda niente', () => {
    presenza.connectPresence('gettone-2');
    const vecchia = istanze[0];
    presenza.connectPresence('gettone-2');
    const nuova = istanze[1];
    vecchia.readyState = SocketFinto.OPEN;
    vecchia.onopen?.();
    expect(vecchia.mandati).toEqual([]);
    expect(vecchia.readyState).toBe(SocketFinto.CLOSED);
    nuova.readyState = SocketFinto.OPEN;
    nuova.onopen();
    expect(nuova.mandati[0]).toMatchObject({ type: 'auth', token: 'gettone-2' });
  });
});

describe('[palacan-l3] lucchetto: campo password con il nome utente accanto', () => {
  it('il modulo del lucchetto ha un campo nome utente (nascosto) con autocomplete="username"', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/components/BloccoInattivita.jsx'), 'utf8');
    const modulo = testo.slice(testo.indexOf('<form'), testo.indexOf('</form>'));
    expect(modulo).toContain('autoComplete="username"');
    expect(modulo.indexOf('autoComplete="username"')).toBeLessThan(modulo.indexOf('id="blocco-password"'));
  });
});
