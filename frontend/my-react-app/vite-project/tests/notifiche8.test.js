// tests/notifiche8.test.js  [palacan-notifiche8]
//
// La notifica non si perde piu' (dimostrato il 10/12: il PC aveva dal backup una chiave di recapito vecchia dell'iPhone,
// il server la rifiutava e nessuna sveglia partiva finche' l'iPhone non scriveva):
//   - UNA chiave di recapito per account: a parita' di generazione vince quella del backup, ovunque;
//   - chiave adottata dal backup -> impronta ripubblicata;
//   - chiave di un contatto rifiutata -> scartata: il backup e le buste non la riportano, Olm si';
//   - contatto senza chiave -> sveglia di riserva (con l'accesso) e richiesta della chiave in busta sigillata;
//   - richiesta ricevuta -> la chiave di stanza delle chat in comune si rimanda (al massimo una volta ogni 5 minuti).
import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const archivio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, n, v) => { archivio.set(`${u}:${n}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, n) => archivio.get(`${u}:${n}`) ?? null),
}));
vi.mock('../src/apiService', () => ({
  setRecapitoImpronta: vi.fn(async () => ({ ok: true })),
  sendAvvisoRecapito: vi.fn(async () => true),
  sendSvegliaRiserva: vi.fn(async () => true),
}));
const richiesteMandate = [];
vi.mock('../src/utils/busteSigillate', () => ({
  inviaRichiestaRecapito: vi.fn(async (io, token, { destinatario }) => { richiesteMandate.push({ io, token, destinatario }); return true; }),
}));

import * as apiService from '../src/apiService';
import { registraCreatore } from '../src/utils/creatoriChiavi';
import { unisciRecapitoMio, unisciScartate, MAX_SCARTATE_PER_CONTATTO } from '../src/utils/unioneRecapito';
import { importaDatiPersonali, VOCI_DATI_PERSONALI } from '../src/utils/datiPersonali';
import { unisciBundle } from '../src/utils/backupUnito';
import {
  impostaUtenteRecapito, pubblicaImprontaSeServe, imparaRecapito, imparaRecapitoDaContatto, ricordaMembri, avvisaStanza,
  dimenticaRecapito, dimenticaChiaveRecapitoDi, chiaveRecapitoDi, impostaAccessoRecapito, stanzeCon,
  rispostaRecapitoConsentita, PAUSA_RISPOSTE_MS,
} from '../src/utils/recapito';

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
const aspetta = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const K = (c) => c.repeat(64);

beforeEach(() => {
  archivio.clear();
  localStorage.clear();
  dimenticaRecapito();
  vi.clearAllMocks();
  richiesteMandate.length = 0;
});

describe('UNA chiave di recapito per account', () => {
  it('generazione piu\' alta vince; a parita\' vince il backup', () => {
    const backup = { chiave: K('a'), generazione: 0, stanze: { s1: 0 } };
    const dispositivo = { chiave: K('b'), generazione: 0, stanze: {} };
    expect(unisciRecapitoMio(backup, dispositivo).chiave).toBe(K('a'));
    expect(unisciRecapitoMio(backup, { chiave: K('b'), generazione: 1 }).chiave).toBe(K('b'));
    expect(unisciRecapitoMio({ chiave: K('c'), generazione: 2 }, { chiave: K('b'), generazione: 1 }).chiave).toBe(K('c'));
    expect(unisciRecapitoMio(null, dispositivo)).toBe(dispositivo);
    expect(unisciRecapitoMio(backup, { chiave: 'corta' })).toBe(backup);
  });

  it('stessa chiave: le chat aggiornate si sommano', () => {
    const r = unisciRecapitoMio({ chiave: K('a'), generazione: 1, stanze: { s1: 1 } }, { chiave: K('a'), generazione: 1, stanze: { s2: 1, s1: 0 } });
    expect(r.stanze).toEqual({ s1: 1, s2: 1 });
  });

  it('ripristino e sincronizzazione: il dispositivo adotta la chiave del backup e ne ripubblica l\'impronta', async () => {
    archivio.set('ada:recapito_mia', { chiave: K('d'), generazione: 0, stanze: {} });
    expect(await impostaUtenteRecapito('ada')).toBe(K('d'));
    expect(await pubblicaImprontaSeServe('JWT')).toBe(true);
    await importaDatiPersonali('ada', { recapito_mia: { chiave: K('e'), generazione: 0, stanze: {} } });
    expect(archivio.get('ada:recapito_mia').chiave).toBe(K('e'), 'a parita\' vince il backup');
    expect(await impostaUtenteRecapito('ada')).toBe(K('e'));
    expect(await pubblicaImprontaSeServe('JWT')).toBe(true, 'chiave cambiata: impronta ripubblicata');
    expect(apiService.setRecapitoImpronta).toHaveBeenCalledTimes(2);
  });

  it('unione del backup: a parita\' resta quella del server, le chiavi scartate si sommano', () => {
    const unito = unisciBundle(
      { datiPersonali: { recapito_mia: { chiave: K('a'), generazione: 0 }, recapito_scartate: { bob: [K('1')] } } },
      { datiPersonali: { recapito_mia: { chiave: K('b'), generazione: 0 }, recapito_scartate: { bob: [K('2')], cia: [K('3')] } } },
    );
    expect(unito.datiPersonali.recapito_mia.chiave).toBe(K('a'));
    expect(unito.datiPersonali.recapito_scartate).toEqual({ bob: [K('1'), K('2')], cia: [K('3')] });
  });

  it('le chiavi scartate entrano nel backup, al massimo 5 per contatto', () => {
    expect(VOCI_DATI_PERSONALI).toContain('recapito_scartate');
    const molte = unisciScartate({ bob: ['1', '2', '3', '4', '5', '6', '7'].map(K) }, null);
    expect(molte.bob).toHaveLength(MAX_SCARTATE_PER_CONTATTO);
  });
});

describe('chiave di un contatto rifiutata dal server', () => {
  it('si scarta: non torna dal backup ne\' da una busta, torna solo da una chiave di stanza verificata da Olm', async () => {
    archivio.set('ada:recapito_contatti', { bob: K('b') });
    await impostaUtenteRecapito('ada');
    expect(chiaveRecapitoDi('bob')).toBe(K('b'));
    expect(dimenticaChiaveRecapitoDi('bob', K('b'))).toBe(true);
    await aspetta();
    expect(archivio.get('ada:recapito_scartate')).toEqual({ bob: [K('b')] });
    // la sincronizzazione riporta la chiave vecchia nei contatti: non si riprende
    archivio.set('ada:recapito_contatti', { bob: K('b') });
    await impostaUtenteRecapito('ada');
    expect(chiaveRecapitoDi('bob')).toBe(null);
    expect(imparaRecapitoDaContatto('bob', K('b'))).toBe(false);
    // Olm (chiave di stanza del creatore verificato) la riporta: e' quella attuale, torna valida
    registraCreatore('ada', 'sess-bob', { utente: 'bob', verifica: 'coincide', stanza: 's1' });
    expect(imparaRecapito('sess-bob', { utente: 'bob', chiave: K('b') })).toBe(true);
    expect(chiaveRecapitoDi('bob')).toBe(K('b'));
  });

  it('si dimentica solo se e\' ancora quella in uso', async () => {
    archivio.set('ada:recapito_contatti', { bob: K('c') });
    await impostaUtenteRecapito('ada');
    expect(dimenticaChiaveRecapitoDi('bob', K('b'))).toBe(false);
    expect(chiaveRecapitoDi('bob')).toBe(K('c'));
  });
});

describe('sveglia di riserva e richiesta della chiave', () => {
  it('contatto senza chiave: sveglia con l\'accesso e richiesta in busta (al massimo una ogni 10 minuti)', async () => {
    await impostaUtenteRecapito('ada');
    impostaAccessoRecapito(() => 'JWT');
    ricordaMembri('s1', [{ username: 'ada' }, { username: 'bob' }], 'ada');
    expect(avvisaStanza('s1')).toBe(0);
    await aspetta();
    expect(apiService.sendSvegliaRiserva).toHaveBeenCalledWith('bob', 'JWT');
    expect(richiesteMandate).toEqual([{ io: 'ada', token: 'JWT', destinatario: 'bob' }]);
    await aspetta(3100);
    avvisaStanza('s1');
    await aspetta();
    expect(apiService.sendSvegliaRiserva).toHaveBeenCalledTimes(2);
    expect(richiesteMandate).toHaveLength(1);
  }, 10000);

  it('chiave rifiutata durante l\'avviso: scartata, sveglia di riserva subito', async () => {
    archivio.set('ada:recapito_contatti', { bob: K('b') });
    await impostaUtenteRecapito('ada');
    impostaAccessoRecapito(() => 'JWT');
    apiService.sendAvvisoRecapito.mockResolvedValueOnce('chiave_non_valida');
    ricordaMembri('s1', [{ username: 'bob' }], 'ada');
    expect(avvisaStanza('s1')).toBe(1);
    await aspetta();
    expect(chiaveRecapitoDi('bob')).toBe(null);
    expect(apiService.sendSvegliaRiserva).toHaveBeenCalledWith('bob', 'JWT');
  });

  it('in un gruppo niente sveglia di riserva (direbbe al server chi ne fa parte), solo la richiesta della chiave', async () => {
    await impostaUtenteRecapito('ada');
    impostaAccessoRecapito(() => 'JWT');
    ricordaMembri('g1', [{ username: 'bob' }, { username: 'cia' }], 'ada');
    expect(avvisaStanza('g1')).toBe(0);
    await aspetta();
    expect(apiService.sendSvegliaRiserva).not.toHaveBeenCalled();
    expect(richiesteMandate.map((r) => r.destinatario).sort()).toEqual(['bob', 'cia']);
  });

  it('senza accesso niente sveglia (e nessun errore)', async () => {
    await impostaUtenteRecapito('ada');
    ricordaMembri('s1', [{ username: 'bob' }], 'ada');
    expect(avvisaStanza('s1')).toBe(0);
    await aspetta();
    expect(apiService.sendSvegliaRiserva).not.toHaveBeenCalled();
  });

  it('richiesta ricevuta: le chat in comune, al massimo una risposta ogni 5 minuti', async () => {
    await impostaUtenteRecapito('ada');
    ricordaMembri('s1', [{ username: 'bob' }, { username: 'cia' }], 'ada');
    ricordaMembri('s2', [{ username: 'cia' }], 'ada');
    expect(stanzeCon('bob')).toEqual(['s1']);
    expect(stanzeCon('cia')).toEqual(['s1', 's2']);
    expect(rispostaRecapitoConsentita('bob', 1000)).toBe(true);
    expect(rispostaRecapitoConsentita('bob', 1000 + PAUSA_RISPOSTE_MS - 1)).toBe(false);
    expect(rispostaRecapitoConsentita('bob', 1000 + PAUSA_RISPOSTE_MS)).toBe(true);
    expect(rispostaRecapitoConsentita('ada', 1000)).toBe(false);
  });
});

describe('collegamenti nel codice', () => {
  it('App, buste, server e consegna anonima', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('impostaAccessoRecapito(() => authTokenRef.current);');
    expect(app).toContain("(data.event_type || data.eventType) === 'palacan.recapito_richiesta'");
    expect(app).toContain('const comuni = stanzeCon(data.sender).slice(0, 5);');
    expect(app).toContain('rispostaRecapitoConsentita(data.sender)');
    expect(app).toContain("if (esito.esito === 'sincronizzato') {");
    const buste = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(buste).toContain("TIPI_SIGILLATI.add('palacan.recapito_richiesta');");
    expect(buste).toContain("event_type: 'palacan.recapito_richiesta',");
    expect(readFileSync('src/apiService.js', 'utf8')).toContain("fetchWithAuth('/recapito/sveglia', token");
    expect(readFileSync('src/utils/consegnaAnonima.js', 'utf8')).toContain('dimentica(destinatario, chiave)');
  });
});
