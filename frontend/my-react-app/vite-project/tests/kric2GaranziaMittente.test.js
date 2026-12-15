// tests/kric2GaranziaMittente.test.js  [palacan-kric2]
//
// Revisione del crypto layer (R1): K2 dispositivi non firmati dalla chiave principale, K3 non membri dei gruppi
// privati. Ogni prova e' un attacco che prima passava (un messaggio mostrato a nome di qualcuno).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { creatori, stati, curveFirma } = vi.hoisted(() => ({ creatori: new Map(), stati: new Map(), curveFirma: new Map() }));
vi.mock('../src/apiService', () => ({ getDispositiviDi: vi.fn() }));
vi.mock('../src/utils/fiduciaContatti', () => ({ valutaPrincipale: vi.fn(async ({ principale }) => ({ principale: principale || null })) }));
vi.mock('../src/utils/chiavePrincipale', () => ({
  dispositivoFirmato: (u, p, d) => d.firmato === true,
  dispositivoFirmatoV2: (u, p, d, ed) => d.firmato === true && d.ed === ed,
}));
vi.mock('../src/utils/creatoriChiavi', () => ({ leggiCreatore: (io, sid) => creatori.get(sid) || null }));
vi.mock('../src/utils/statoGruppo', () => ({ statoConosciuto: (s) => stati.get(s) || null, leggiStatoGruppo: vi.fn(async (s) => stati.get(s) || null) }));
vi.mock('../src/utils/segretiStanze', () => ({ segretoConfermato: (s) => (String(s).startsWith('G') ? 'segreto' : null) }));
vi.mock('../src/utils/firmaAutore', () => ({ riprovaInAttesa: vi.fn(), curveDellaChiaveFirma: (io, u, ed) => curveFirma.get(`${u}|${ed}`) || [] }));
import * as apiService from '../src/apiService';
import { riprovaInAttesa } from '../src/utils/firmaAutore';
import { mittenteGarantito, _azzeraGaranzieMittente } from '../src/utils/garanziaMittente';
import { chiaveOlmAncoraGarantita, _azzeraGaranzieDispositivi } from '../src/utils/garanziaDispositivi';

const ORA = 2_000_000;
const alice = Object.assign([
  { device_id: 'A1', identity_key: 'curva-alice', ed: 'ed-alice', firmato: true },
  { device_id: 'FINTO', identity_key: 'curva-finta', ed: 'ed-finta', firmato: false },
], { principale: { ed: 'p' } });
const vecchia = Object.assign([{ device_id: 'V1', identity_key: 'curva-vecchia', firmato: false }], {});
const chiedi = (campi) => mittenteGarantito({ io: 'bob', sessionId: 'S1', stanza: 'D1', token: 't', ora: ORA, ...campi });

beforeEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  creatori.clear(); stati.clear(); curveFirma.clear();
  _azzeraGaranzieMittente(); _azzeraGaranzieDispositivi();
  apiService.getDispositiviDi.mockReset();
  apiService.getDispositiviDi.mockImplementation(async (u) => (u === 'alice' ? alice : vecchia));
  riprovaInAttesa.mockReset();
  // primo avvio del controllo: le chiavi "di prima" restano come prima
  localStorage.setItem('palacan_garanzie_sessioni_bob', JSON.stringify({ inizio: ORA - 10, ok: {} }));
});

describe('K2 - dispositivo garantito dalla chiave principale', () => {
  it('chiave di stanza da un dispositivo di Alice NON firmato (es. creato dal server): non si mostra', async () => {
    creatori.set('S1', { utente: 'alice', chiave: 'curva-finta', verifica: 'prima_volta', registrato: ORA });
    expect(await chiedi({ ora: ORA + 11 * 60 * 1000 })).toBe('rifiutata');  // [palacan-kric2b] oltre l'attesa per un dispositivo appena nato
  });
  it('da un dispositivo firmato: si mostra, e l\'esito si ricorda', async () => {
    creatori.set('S1', { utente: 'alice', chiave: 'curva-alice', verifica: 'coerente', registrato: ORA });
    expect(await chiedi()).toBe('ok');
    apiService.getDispositiviDi.mockRejectedValue(new Error('rete'));
    expect(await chiedi()).toBe('ok');
  });
  it('chiave attribuita dall\'attestato: vale la chiave di firma (v2 o la sua curva firmata)', async () => {
    creatori.set('S1', { utente: 'alice', chiave: null, verifica: 'firmata', registrato: ORA });
    expect(await chiedi({ attestato: { u: 'alice', k: 'ed-finta' }, ora: ORA + 11 * 60 * 1000 })).toBe('rifiutata');  // [palacan-kric2b]
    expect(await chiedi({ attestato: { u: 'alice', k: 'ed-alice' } })).toBe('ok');
  });
  it('persona senza chiave principale (app vecchia): regole di prima', async () => {
    creatori.set('S1', { utente: 'carol', chiave: 'curva-vecchia', verifica: 'coerente', registrato: ORA });
    expect(await chiedi()).toBe('ok');
  });
  it('elenco non leggibile (rete, o server che non risponde apposta): il messaggio aspetta e si riprova', async () => {
    vi.useFakeTimers();
    creatori.set('S1', { utente: 'alice', chiave: 'curva-alice', verifica: 'coerente', registrato: ORA });
    apiService.getDispositiviDi.mockRejectedValue(new Error('rete'));
    expect(await chiedi()).toBe('in_attesa');
    vi.advanceTimersByTime(30000);
    expect(riprovaInAttesa).toHaveBeenCalledWith('alice');
  });
  it('chiavi arrivate prima del controllo, chiavi proprie, sessioni senza registro: come prima', async () => {
    creatori.set('S1', { utente: 'alice', chiave: 'curva-finta', verifica: 'prima_volta', registrato: ORA - 100 });
    expect(await chiedi()).toBe('ok');
    creatori.set('S2', { utente: 'bob', verifica: 'propria', registrato: ORA });
    expect(await chiedi({ sessionId: 'S2' })).toBe('ok');
    expect(await chiedi({ sessionId: 'S3' })).toBe('ok');
  });
});

describe('K3 - gruppi privati: solo i membri dello stato firmato', () => {
  it('chiave di chi non e\' membro: non si mostra (anche se il suo dispositivo e\' firmato)', async () => {
    stati.set('G1', { creatore: 'carol', membri: ['bob', 'carol'] });
    creatori.set('S1', { utente: 'alice', chiave: 'curva-alice', verifica: 'coerente', registrato: ORA });
    expect(await chiedi({ stanza: 'G1' })).toBe('rifiutata');
    stati.set('G1', { creatore: 'carol', membri: ['alice', 'bob', 'carol'] });
    expect(await chiedi({ stanza: 'G1' })).toBe('ok');
  });
});

describe('chiave di firma imparata via Olm (stato dei gruppi)', () => {
  it('vale solo se la sua curva o lei stessa e\' garantita; per se stessi decide firmaAutore', async () => {
    curveFirma.set('alice|ed-finta', ['curva-finta']);
    curveFirma.set('alice|ed-alice', ['curva-alice']);
    expect(await chiaveOlmAncoraGarantita('bob', 'alice', 'ed-finta')).toBe(false);
    expect(await chiaveOlmAncoraGarantita('bob', 'alice', 'ed-alice')).toBe(true);
    expect(await chiaveOlmAncoraGarantita('bob', 'carol', 'qualsiasi')).toBe(true);  // senza chiave principale
    expect(await chiaveOlmAncoraGarantita('bob', 'bob', 'qualsiasi')).toBe(true);
  });
});

describe('K2 - dispositivo appena nato (account ripristinato): la firma arriva pochi secondi dopo la chiave  [palacan-kric2b]', () => {
  it('non firmato appena arrivato: aspetta e si ricontrolla; firmato poco dopo: si mostra; mai prima', async () => {
    vi.useFakeTimers();
    const nuovo = { device_id: 'A2', identity_key: 'curva-nuova', firmato: false };
    apiService.getDispositiviDi.mockImplementation(async () => Object.assign([alice[0], nuovo], { principale: { ed: 'p' } }));
    creatori.set('S1', { utente: 'alice', chiave: 'curva-nuova', verifica: 'prima_volta', registrato: ORA });
    expect(await chiedi()).toBe('in_attesa');
    vi.advanceTimersByTime(10000);
    expect(riprovaInAttesa).toHaveBeenCalledWith('alice');
    nuovo.firmato = true;  // la firma del nuovo dispositivo e' arrivata
    expect(await chiedi({ ora: ORA + 15000 })).toBe('ok');  // elenco riletto, non quello di prima
  });
  it('ancora non firmato dopo 10 minuti: rifiutato', async () => {
    creatori.set('S1', { utente: 'alice', chiave: 'curva-finta', verifica: 'prima_volta', registrato: ORA });
    expect(await chiedi()).toBe('in_attesa');
    expect(await chiedi({ ora: ORA + 10 * 60 * 1000 + 1 })).toBe('rifiutata');
  });
});

describe('collegamenti (eccezione mirata approvata nel crypto layer)', () => {
  it('App: controllo prima di mostrare il messaggio; statoGruppo: chiave via Olm solo se ancora garantita', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    const da = app.indexOf('if (!verificaMittente.mittente) return null;');
    const a = app.indexOf("registraCreatore(username, sessionId, { utente: verificaMittente.mittente", da);
    expect(da).toBeGreaterThan(0);
    expect(app.slice(da, a)).toContain('await mittenteGarantito({');
    const sg = readFileSync('src/utils/statoGruppo.js', 'utf8');
    expect(sg).toContain('(chiaveFirmaPerQuestoAccount(utente, chiave) && await chiaveOlmAncoraGarantita(altre.io, utente, chiave, { token }))');
  });
});
