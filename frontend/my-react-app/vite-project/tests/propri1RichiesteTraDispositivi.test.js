// tests/propri1RichiesteTraDispositivi.test.js  [palacan-propri1]
//
// Una richiesta di contatto gestita su un mio dispositivo (accettata, rifiutata o mandata) vale anche sugli altri miei
// dispositivi: busta "gestita" (solo da un mio altro dispositivo firmato, controllato da busteSigillate). Da un altro utente
// quella busta non conta. Nel backup una richiesta gestita non torna da gestire.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const stato = vi.hoisted(() => ({ dati: new Map(), contatti: [] }));
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, k, v) => { stato.dati.set(`${u}:${k}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, k) => (stato.dati.has(`${u}:${k}`) ? JSON.parse(JSON.stringify(stato.dati.get(`${u}:${k}`))) : null)),
}));
vi.mock('../src/utils/nomiStanze', () => ({ utenteCorrenteNomi: () => 'alice' }));
vi.mock('../src/utils/rubricaLocale', () => ({
  aggiungiContatto: vi.fn(async (n) => { if (!stato.contatti.includes(n)) stato.contatti.push(n); return true; }),
  contattiLocali: vi.fn(async () => stato.contatti.map((username) => ({ username }))),
}));
vi.mock('../src/utils/recapito', () => ({
  recapitoDaCondividere: () => null,
  imparaRecapitoDaContatto: () => {},
  pubblicaImprontaSeServe: async () => false,
  recapitoPubblicato: () => false,
}));
vi.mock('../src/utils/busteSigillate', () => ({
  inviaContattoSigillato: vi.fn(async () => true),
  dimenticaBustaDi: vi.fn(),
  inviaContattoAiMieiDispositivi: vi.fn(async () => true),
}));
vi.mock('../src/utils/chatDirette', () => ({ creaChatDiretta: vi.fn(async () => null) }));
import * as buste from '../src/utils/busteSigillate';
import {
  riceviBustaContatto, accettaRichiesta, rifiutaRichiesta, chiediContatto, richiesteRicevute, richiesteInviate,
} from '../src/utils/richiesteContatto';
import { unisciRichieste } from '../src/utils/unioneRichieste';

const gestita = (con, verso, s, extra = {}) => ({ azione: 'gestita', con, verso, stato: s, ...extra });
const SYNC = (n) => ({ type: 'friend_request_sync', from_username: n });
const attendi = () => new Promise((ok) => setTimeout(ok, 0));
const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

beforeEach(() => {
  stato.dati.clear();
  stato.contatti = [];
  vi.clearAllMocks();
});

describe('propri1 - richieste gestite su un altro mio dispositivo', () => {
  it('accettata altrove: qui sparisce dalle richieste e diventa contatto; una seconda volta niente', async () => {
    await riceviBustaContatto('bob', { azione: 'richiesta' }, 't');
    expect((await richiesteRicevute()).map((r) => r.sender_username)).toEqual(['bob']);
    expect(await riceviBustaContatto('alice', gestita('bob', 'entrata', 'accettata'), 't')).toEqual(SYNC('bob'));
    expect(await richiesteRicevute()).toEqual([]);
    expect(stato.contatti).toEqual(['bob']);
    expect(await riceviBustaContatto('alice', gestita('bob', 'entrata', 'accettata'), 't')).toBe(null);
  });

  it('rifiutata altrove: sparisce, nessun contatto', async () => {
    await riceviBustaContatto('bob', { azione: 'richiesta' }, 't');
    expect(await riceviBustaContatto('alice', gestita('bob', 'entrata', 'rifiutata'), 't')).toEqual(SYNC('bob'));
    expect(await richiesteRicevute()).toEqual([]);
    expect(stato.contatti).toEqual([]);
  });

  it('la busta "gestita" vale solo da me: da un altro utente non conta', async () => {
    await riceviBustaContatto('bob', { azione: 'richiesta' }, 't');
    expect(await riceviBustaContatto('mallory', gestita('bob', 'entrata', 'accettata'), 't')).toBe(null);
    expect(await riceviBustaContatto('bob', gestita('bob', 'entrata', 'accettata'), 't')).toBe(null);
    expect((await richiesteRicevute()).map((r) => r.sender_username)).toEqual(['bob']);
    expect(stato.contatti).toEqual([]);
  });

  it('dati sbagliati: con me stesso, nome vuoto, verso o stato sconosciuti, "in attesa" in entrata: niente', async () => {
    for (const c of [gestita('alice', 'entrata', 'accettata'), gestita('', 'entrata', 'accettata'), gestita('bob', 'laterale', 'accettata'),
      gestita('bob', 'entrata', 'cancellata'), gestita('bob', 'entrata', 'in_attesa'), { azione: 'gestita' }]) {
      expect(await riceviBustaContatto('alice', c, 't')).toBe(null);
    }
    expect(await riceviBustaContatto('alice', { azione: 'richiesta' }, 't')).toBe(null);  // come prima: da me nient'altro
    expect(stato.contatti).toEqual([]);
    expect(await richiesteRicevute()).toEqual([]);
  });

  it('richiesta mandata da un altro mio dispositivo: qui risulta inviata e la risposta "accettata" vale', async () => {
    expect(await riceviBustaContatto('alice', gestita('bob', 'uscita', 'in_attesa'), 't')).toEqual(SYNC('bob'));
    expect((await richiesteInviate()).map((r) => [r.receiver_username, r.status])).toEqual([['bob', 'pending']]);
    expect(await riceviBustaContatto('bob', { azione: 'accettata' }, 't'))
      .toEqual({ type: 'friend_request_response', from_username: 'bob', status: 'accepted' });
    expect(stato.contatti).toEqual(['bob']);
    expect(await riceviBustaContatto('alice', gestita('bob', 'uscita', 'in_attesa'), 't')).toBe(null);  // gia' contatti
  });

  it('bloccati: la busta gestita che li riguarda non conta', async () => {
    stato.dati.set('alice:specchio_bloccati', { aggiornato: 'x', dati: [{ id: 'u9', username: 'Bob' }] });
    expect(await riceviBustaContatto('alice', gestita('bob', 'entrata', 'accettata'), 't')).toBe(null);
    expect(stato.contatti).toEqual([]);
  });

  it('accettare, rifiutare e chiedere qui: avvisati i miei altri dispositivi (in sottofondo)', async () => {
    await riceviBustaContatto('bob', { azione: 'richiesta' }, 't');
    await riceviBustaContatto('carla', { azione: 'richiesta' }, 't');
    expect(await accettaRichiesta('bob', 't')).toBe(true);
    expect(await rifiutaRichiesta('carla', 't')).toBe(true);
    await chiediContatto('dario', 't');
    await vi.waitFor(() => expect(buste.inviaContattoAiMieiDispositivi).toHaveBeenCalledTimes(3));
    const chiamate = buste.inviaContattoAiMieiDispositivi.mock.calls.map((c) => [c[0], c[1], c[2]])
      .sort((x, y) => x[2].con.localeCompare(y[2].con));
    expect(chiamate).toEqual([
      ['alice', 't', gestita('bob', 'entrata', 'accettata')],
      ['alice', 't', gestita('carla', 'entrata', 'rifiutata')],
      ['alice', 't', gestita('dario', 'uscita', 'in_attesa', { via_invito: false })],
    ]);
  });

  it('con le buste finte dei test vecchi (dip.invia senza dip.sincronizza) non parte nessuna sincronizzazione', async () => {
    await riceviBustaContatto('bob', { azione: 'richiesta' }, 't');
    await accettaRichiesta('bob', 't', { invia: vi.fn(async () => true), dimentica: vi.fn() });
    await attendi();
    await attendi();
    expect(buste.inviaContattoAiMieiDispositivi).not.toHaveBeenCalled();
  });
});

describe('propri1 - backup delle richieste', () => {
  const V = (s, id, verso = 'entrata') => ({ verso, stato: s, via_invito: false, id });

  it('nel backup gia\' gestita, qui ancora in attesa (la STESSA richiesta): vince quella gestita', () => {
    expect(unisciRichieste({ bob: V('accettata', 'aaaaaaaa') }, { bob: V('in_attesa', 'aaaaaaaa') })).toEqual({ bob: V('accettata', 'aaaaaaaa') });
    expect(unisciRichieste({ bob: V('rifiutata', 'aaaaaaaa') }, { bob: V('in_attesa', 'aaaaaaaa') })).toEqual({ bob: V('rifiutata', 'aaaaaaaa') });
  });

  it('richiesta NUOVA (id diverso, per esempio dopo un rifiuto): resta quella del dispositivo', () => {
    expect(unisciRichieste({ bob: V('rifiutata', 'aaaaaaaa') }, { bob: V('in_attesa', 'bbbbbbbb') })).toEqual({ bob: V('in_attesa', 'bbbbbbbb') });
  });

  it('altrimenti vince il dispositivo; le voci di una sola parte restano; dati rotti: nessun errore', () => {
    expect(unisciRichieste({ bob: V('in_attesa', 'a1a1a1a1'), dario: V('accettata', 'd1d1d1d1') },
      { bob: V('rifiutata', 'a1a1a1a1'), carla: V('in_attesa', 'c1c1c1c1') }))
      .toEqual({ bob: V('rifiutata', 'a1a1a1a1'), dario: V('accettata', 'd1d1d1d1'), carla: V('in_attesa', 'c1c1c1c1') });
    expect(unisciRichieste({ dario: V('accettata', 'd1d1d1d1') }, null)).toEqual({ dario: V('accettata', 'd1d1d1d1') });
    expect(unisciRichieste(null, undefined)).toEqual({});
    expect(unisciRichieste([], 'x')).toEqual({});
  });

  it('collegamenti: datiPersonali usa l\'unione, Dashboard rilegge le richieste senza avvisi', () => {
    const dati = leggi('src/utils/datiPersonali.js');
    expect(dati).toContain("voce === 'richieste_contatto'");
    expect(dati).toContain('? unisciRichieste(dalBackup, locali)');
    const dash = leggi('src/pages/Dashboard.jsx');
    expect(dash).toContain("if (contactLiveEvent && contactLiveEvent.type === 'friend_request_sync') refreshContactRequests();");
    expect(dash).not.toMatch(/case 'friend_request_sync':/);
  });
});
