// tests/autoelimCitazioniReazioni.test.jsx  [palacan-autoelim3]
//
// Messaggi a tempo: dopo la scadenza non deve restare niente del messaggio sul dispositivo.
//   - le risposte a un messaggio scaduto non ne mostrano piu' la citazione (testo e autore): "Messaggio scaduto";
//   - le reazioni ai messaggi scaduti (chi ha reagito e con che cosa) spariscono dalla memoria e dal dispositivo;
//   - anche nel testo salvato dei propri messaggi la citazione si oscura.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { _usaArchivio, leggiDato } from '../src/utils/cronologiaLocale';
import { applicaScadenza, oscuraCitazioni, filtraMessaggi, filtraSubito, scadutiDi, _azzeraRegistri } from '../src/utils/scadenzaMessaggi';
import { applicaReazione, reazioniDel, esportaStanza, togliReazioniDi, dimenticaReazioni } from '../src/utils/reazioni';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 7, 18, 0, 0);
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const STANZA = '99999999-9999-4999-8999-999999999999';
const risposta = (id, a) => ({ id, text: 'risposta', replyTo: { id: a, sender: 'bob', text: 'testo segreto' } });

function archivioInMemoria() {
  const dati = { stanze: new Map(), chiavi: new Map() };
  return () => ({
    leggi: async (s, k) => dati[s].get(k),
    scrivi: async (s, k, v) => { dati[s].set(k, v); },
    cancella: async () => true,
  });
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

beforeEach(() => {
  _usaArchivio(archivioInMemoria());
  _azzeraRegistri();
  dimenticaReazioni();
});

describe('citazioni di messaggi scaduti', () => {
  it('oscuraCitazioni: via testo e autore, i messaggi non toccati restano gli stessi oggetti', () => {
    const r = risposta(B, A);
    const altro = { id: 'x', text: 'ciao' };
    const { messaggi, oscurate } = oscuraCitazioni([r, altro], new Set([A]));
    expect(oscurate).toBe(1);
    expect(messaggi[0].replyTo).toEqual({ id: A, scaduto: true });
    expect(JSON.stringify(messaggi)).not.toContain('testo segreto');
    expect(JSON.stringify(messaggi)).not.toContain('bob');
    expect(messaggi[1]).toBe(altro);
    const niente = [altro];
    expect(oscuraCitazioni(niente, new Set([A])).messaggi).toBe(niente);
  });

  it('allo scadere del messaggio citato, la risposta resta ma senza la citazione', () => {
    let r = applicaScadenza([{ id: A, text: 'testo segreto' }], 5, { visti: {}, via: {} }, T0);
    r = applicaScadenza([{ id: A, text: 'testo segreto' }, risposta(B, A)], 5, r.registro, T0 + 3 * MIN);
    expect(r.tieni[1].replyTo.text).toBe('testo segreto');  // non ancora scaduto
    r = applicaScadenza([{ id: A, text: 'testo segreto' }, risposta(B, A)], 5, r.registro, T0 + 5 * MIN);
    expect(r.tieni.map((m) => m.id)).toEqual([B]);
    expect(r.tieni[0].replyTo).toEqual({ id: A, scaduto: true });
    expect(r.citazioni).toBe(1);
    expect([...r.viaTutti]).toEqual([A]);
  });

  it('anche dalla storia del server e dopo un ricaricamento (registro cifrato sul dispositivo)', async () => {
    await filtraMessaggi('ada', STANZA, [{ id: A, text: 'testo segreto' }], 5, T0);
    const r = await filtraMessaggi('ada', STANZA, [{ id: A, text: 'testo segreto' }], 5, T0 + 6 * MIN);
    expect(r.tieni).toEqual([]);
    expect(scadutiDi('ada', STANZA).has(A)).toBe(true);
    // la risposta arriva dal server: si mostra gia' oscurata
    expect(filtraSubito('ada', STANZA, [risposta(B, A)], 5, T0 + 7 * MIN)[0].replyTo).toEqual({ id: A, scaduto: true });
    await vi.waitFor(async () => expect(Object.keys((await leggiDato('ada', `scadenze:${STANZA}`))?.via || {})).toContain(A), { timeout: 5000, interval: 50 });  // [palacan-rifiniture1] sotto carico 1 s non bastava
    _azzeraRegistri();
    expect(scadutiDi('ada', STANZA).size).toBe(0);  // registro non ancora riletto
    const dopo = await filtraMessaggi('ada', STANZA, [risposta(B, A)], 5, T0 + 8 * MIN);
    expect(dopo.tieni[0].replyTo).toEqual({ id: A, scaduto: true });
    expect(dopo.citazioni).toBe(1);
  });
});

describe('reazioni ai messaggi scaduti', () => {
  it('togliReazioniDi: via dalla memoria, con l\'avviso che le fa risalvare sul dispositivo', () => {
    applicaReazione({ roomId: STANZA, bersaglio: A, autore: 'bob', emoji: '👍', ordine: 1 });
    applicaReazione({ roomId: STANZA, bersaglio: B, autore: 'bob', emoji: '❤️', ordine: 2 });
    const avviso = vi.fn();
    window.addEventListener('palacan:reazioni-cambiate', avviso);
    expect(togliReazioniDi(STANZA, [A, 'sconosciuto'])).toBe(1);
    expect(reazioniDel(STANZA, [A])).toEqual([]);
    expect(reazioniDel(STANZA, [B])).toHaveLength(1);
    expect(Object.keys(esportaStanza(STANZA))).toEqual([B]);
    expect(avviso).toHaveBeenCalledTimes(1);
    expect(togliReazioniDi(STANZA, [A])).toBe(0);  // niente da togliere: nessun avviso
    expect(togliReazioniDi('altra-stanza', [B])).toBe(0);
    expect(avviso).toHaveBeenCalledTimes(1);
    window.removeEventListener('palacan:reazioni-cambiate', avviso);
  });
});

describe('collegamenti nel codice', () => {
  it('App.jsx: reazioni, citazioni e testo salvato dei propri messaggi', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('if (viaTutti && viaTutti.size) togliReazioniDi(normalizeRoomId(stanza), [...viaTutti]);');
    expect(app).toContain("setMessages((prev) => oscuraCitazioni(prev.filter((m) => !scaduti.has(String(m?.id ?? ''))), viaTutti).messaggi);");
    expect(app).toContain('voce.replyTo = { id: r.id, scaduto: true };');
    expect(app).toContain('togliReazioniDi(stanzaReazioni, [...scadutiDi(currentUsernameRef.current, String(room.id))]);');
  });

  it('Dashboard: citazione scaduta senza autore ne\' testo; il testo nuovo in tutte e 5 le lingue', () => {
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain("{msg.replyTo.scaduto ? t('dashboard.chat_bubble.reply_expired', 'Messaggio scaduto') : msg.replyTo.text}");
    expect(dash).toContain('{!msg.replyTo.scaduto && (');
    for (const lingua of ['it', 'en', 'fr', 'es', 'de']) {
      const testi = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8'));
      expect(testi.dashboard.chat_bubble.reply_expired, lingua).toBeTruthy();
    }
  });
});
