// tests/scadenzaMessaggi.test.js  [palacan-autoelim2]
//
// Messaggi a tempo SUL DISPOSITIVO. Prima nell'app non scadeva niente: un messaggio "a 5 minuti" restava sullo schermo,
// nella memoria e nella cronologia cifrata finche' il server non lo cancellava (fino a circa 25 minuti), e anche dopo:
// la copia sul dispositivo non si svuotava mai e ricompariva all'apertura della chat o senza rete.
//   - ogni messaggio scade dopo la durata scelta, da quando arriva su questo dispositivo; il registro e' cifrato sul
//     dispositivo e al server non va nessuna data;
//   - un messaggio scaduto non ricompare, anche se il server lo consegna ancora o se il timer si toglie;
//   - la copia sul dispositivo si puo' svuotare (chat senza piu' messaggi);
//   - App.jsx: scaduti tolti all'apertura, dalla storia del server, dallo schermo e dal testo dei propri messaggi.
// Crittografia VERA (WebCrypto) per la cronologia del dispositivo, archivio in memoria al posto di IndexedDB.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { salvaStanza, leggiStanza, leggiDato, _usaArchivio } from '../src/utils/cronologiaLocale';
import { applicaScadenza, filtraMessaggi, filtraSubito, _azzeraRegistri } from '../src/utils/scadenzaMessaggi';
import { salvaTimerStanza, timerAttivo, ricordaTimer, EVENTO_TIMER, _azzeraTimerRicordati } from '../src/utils/timerStanza';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 7, 17, 0, 0);
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const STANZA = '99999999-9999-4999-8999-999999999999';
const msg = (id, text = 'ciao') => ({ id, text, sender: 'bob', room_id: STANZA });
const ids = (lista) => lista.map((m) => m.id);
let dati;

function archivioInMemoria() {
  dati = { stanze: new Map(), chiavi: new Map() };
  return () => ({
    leggi: async (s, k) => dati[s].get(k),
    scrivi: async (s, k, v) => { dati[s].set(k, v); },
    cancella: async () => { dati.stanze.clear(); dati.chiavi.clear(); return true; },
  });
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

beforeEach(() => {
  _usaArchivio(archivioInMemoria());
  _azzeraRegistri();
  _azzeraTimerRicordati();
});

describe('scadenza dei messaggi (calcolo)', () => {
  it('senza timer non scade niente', () => {
    const r = applicaScadenza([msg(A), msg(B)], null, { visti: {}, via: {} }, T0);
    expect(ids(r.tieni)).toEqual([A, B]);
    expect(r.scaduti.size).toBe(0);
    expect(r.prossima).toBeNull();
  });

  it('con il timer: scade esattamente dopo la durata, da quando arriva sul dispositivo', () => {
    let r = applicaScadenza([msg(A)], 5, { visti: {}, via: {} }, T0);
    expect(r.prossima).toBe(T0 + 5 * MIN);
    expect(r.registro.visti[A]).toBe(T0);
    r = applicaScadenza([msg(A), msg(B)], 5, r.registro, T0 + 3 * MIN);  // B arriva dopo 3 minuti
    expect(ids(r.tieni)).toEqual([A, B]);
    expect(r.prossima).toBe(T0 + 5 * MIN);
    r = applicaScadenza([msg(A), msg(B)], 5, r.registro, T0 + 5 * MIN);
    expect(ids(r.tieni)).toEqual([B]);
    expect([...r.scaduti]).toEqual([A]);
    expect(r.prossima).toBe(T0 + 8 * MIN);
    r = applicaScadenza([msg(B)], 5, r.registro, T0 + 8 * MIN);
    expect(r.tieni).toEqual([]);
  });

  it('un messaggio scaduto non ricompare: ne\' se il server lo consegna ancora, ne\' se il timer si toglie', () => {
    let r = applicaScadenza([msg(A)], 5, { visti: {}, via: {} }, T0);
    r = applicaScadenza([msg(A)], 5, r.registro, T0 + 6 * MIN);
    expect(r.tieni).toEqual([]);
    for (const timer of [5, null, 10080]) {
      const dopo = applicaScadenza([msg(A), msg(C)], timer, r.registro, T0 + 20 * MIN);
      expect(ids(dopo.tieni)).toEqual([C]);
      expect(dopo.scaduti.has(A)).toBe(true);
    }
  });

  it('messaggi senza id (in invio) restano; il registro resta piccolo', () => {
    const r = applicaScadenza([{ text: 'in invio' }, msg(A)], 5, { visti: { vecchio: T0 - 999 * MIN }, via: { antico: T0 - 40 * 24 * 60 * MIN } }, T0);
    expect(r.tieni).toHaveLength(2);
    expect(r.registro.visti.vecchio).toBeUndefined();
    expect(r.registro.via.antico).toBeUndefined();
  });
});

describe('scadenza dei messaggi (registro cifrato sul dispositivo)', () => {
  it('il momento d\'arrivo si ricorda sul dispositivo, cifrato: dopo un ricaricamento il messaggio scade lo stesso', async () => {
    let r = await filtraMessaggi('ada', STANZA, [msg(A, 'segretissimo')], 5, T0);
    expect(ids(r.tieni)).toEqual([A]);
    await vi.waitFor(async () => expect(await leggiDato('ada', `scadenze:${STANZA}`)).toBeTruthy());
    const record = dati.stanze.get(`dato:scadenze:${STANZA}`);
    expect(new TextDecoder().decode(new Uint8Array(record.dati))).not.toContain(A);  // nemmeno gli identificativi in chiaro
    _azzeraRegistri();  // pagina ricaricata
    r = await filtraMessaggi('ada', STANZA, [msg(A)], 5, T0 + 6 * MIN);
    expect(r.tieni).toEqual([]);
    expect(r.scaduti.has(A)).toBe(true);
  });

  it('filtraSubito: con il registro in memoria toglie subito gli scaduti; senza, li lascia (li toglie poi filtraMessaggi)', async () => {
    expect(ids(filtraSubito('ada', STANZA, [msg(A)], 5, T0 + 6 * MIN))).toEqual([A]);
    await filtraMessaggi('ada', STANZA, [msg(A)], 5, T0);
    expect(filtraSubito('ada', STANZA, [msg(A)], 5, T0 + 6 * MIN)).toEqual([]);
    expect(ids(filtraSubito('ada', STANZA, [msg(A)], 5, T0 + 4 * MIN))).toEqual([A]);
  });

  it('la cronologia del dispositivo si puo\' svuotare (chat senza piu\' messaggi); senza richiesta un elenco vuoto non tocca niente', async () => {
    await salvaStanza('ada', STANZA, [msg(A)]);
    expect(await salvaStanza('ada', STANZA, [])).toBe(false);
    expect(ids(await leggiStanza('ada', STANZA))).toEqual([A]);
    expect(await salvaStanza('ada', STANZA, [], { ancheVuota: true })).toBe(true);
    expect(await leggiStanza('ada', STANZA)).toEqual([]);
  });
});

describe('timer appena salvato', () => {
  it('vale subito per la scadenza sul dispositivo, e lo si annuncia', async () => {
    const ascolta = vi.fn();
    window.addEventListener(EVENTO_TIMER, ascolta);
    const stanza = { id: STANZA, auto_delete_after_minutes: null };
    expect(timerAttivo(stanza)).toBeNull();
    await salvaTimerStanza(STANZA, 5, 't', { setAutoDeleteTimer: async () => ({ auto_delete_after_minutes: 5 }) });
    expect(timerAttivo(stanza)).toBe(5);
    expect(ascolta).toHaveBeenCalledTimes(1);
    ricordaTimer(STANZA, null);
    expect(timerAttivo({ ...stanza, auto_delete_after_minutes: 60 })).toBeNull();
    window.removeEventListener(EVENTO_TIMER, ascolta);
  });
});

describe('collegamenti in App.jsx', () => {
  const app = readFileSync('src/App.jsx', 'utf8');

  it('apertura di una chat: niente scaduti, ne\' dalla memoria ne\' dalla cronologia del dispositivo', () => {
    const i = app.indexOf('const handleSelectChat = async (room, password = null) => {');
    const blocco = app.slice(i, app.indexOf('setSidebarOpen(false);', i));
    expect(blocco).toContain('setMessages(filtraSubito(currentUsernameRef.current, String(room?.id), cacheStanzeRef.current[String(room?.id)] || [], timerAttivo(room)));');
    expect(blocco).toContain('await filtraMessaggi(utenteDaLeggere, stanzaDaLeggere, salvati, timerAttivo(room));');
  });

  it('storia dal server: scaduti tolti, e copia del dispositivo svuotata se il server non ha piu\' messaggi', () => {
    const i = app.indexOf('const fetchHistory = useCallback(');
    const fh = app.slice(i, app.indexOf('}, [decryptIncomingLegacyMessage, decryptMegolmRoomMessage]);', i));
    expect(fh).toContain('if (msgs.length === 0) svuotaCopiaLocale(roomId);');
    expect(fh).toContain('for (const item of daMostrare) unique.set(String(item.id), item);');
    expect(fh).not.toContain('for (const item of decrypted) unique.set(String(item.id), item);');
  });

  it('svuotaCopiaLocale: definita dopo cacheStanzeRef e MAI nelle dipendenze di fetchHistory (definito prima: si romperebbe la pagina)', () => {
    expect(app.indexOf('const svuotaCopiaLocale = useCallback(')).toBeGreaterThan(app.indexOf('const cacheStanzeRef = useRef({});'));
    expect(app).toContain('}, [decryptIncomingLegacyMessage, decryptMegolmRoomMessage]);');
    expect(app).not.toMatch(/\[decryptIncomingLegacyMessage, decryptMegolmRoomMessage, svuotaCopiaLocale\]/);
  });

  it('allo scadere: via dallo schermo, dalla copia del dispositivo e dal testo dei propri messaggi inviati', () => {
    const i = app.indexOf('const [orologioScadenze, setOrologioScadenze] = useState(0);');
    const blocco = app.slice(i, app.indexOf('}, [messages, currentRoom, orologioScadenze, svuotaCopiaLocale]);', i));
    expect(i).toBeGreaterThan(-1);
    expect(blocco).toContain('delete sentMessagesCacheRef.current[k];');
    expect(blocco).toContain('saveSentMessagesCache(utente, sentMessagesCacheRef.current);');
    // [palacan-autoelim3] e in piu' si oscurano le citazioni dei messaggi scaduti
    expect(blocco).toContain("setMessages((prev) => oscuraCitazioni(prev.filter((m) => !scaduti.has(String(m?.id ?? ''))), viaTutti).messaggi);");
    expect(blocco).toContain('if (!tieni.length) svuotaCopiaLocale(stanza);');
    expect(blocco).toContain('setTimeout(() => setOrologioScadenze((n) => n + 1)');
    expect(app).toContain('window.addEventListener(EVENTO_TIMER, aggiorna);');
  });
});
