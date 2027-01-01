// tests/limiti1File.test.js  [palacan-limiti1]  Limiti dei Free: conto del mese, somma tra dispositivi, invio troppo grande, copie.
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const archivio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({ leggiDato: async (io, v) => archivio.get(`${io}/${v}`) || null, salvaDato: async (io, v, d) => { archivio.set(`${io}/${v}`, structuredClone(d)); } }));
vi.mock('../src/utils/invioFile', () => ({ inviaFile: vi.fn(), eliminaFile: vi.fn(async () => true), scaricaFile: vi.fn(async () => new Blob(['x'])) }));
vi.mock('../src/utils/archivioFile', () => ({ giaCopiato: vi.fn(async () => false) }));
const { inviaFile, eliminaFile, scaricaFile } = await import('../src/utils/invioFile');
const { aggiungiConsumo, consumoDelMese, inizioProssimoMese, unisciConsumo } = await import('../src/utils/consumoFile');
const { aggiornaLimiti, limiteMese, limitiFile } = await import('../src/utils/limitiFile');
const { avviaInvio, annullaInvio, fermaInvii, inviiInCorso } = await import('../src/utils/inviiInCorso');
const { scegli, MB } = await import('../src/utils/preparaAllegati');
const { copiaMedia, daCopiareOra, fermaCopia } = await import('../src/utils/copiaMedia');
const { importaDatiPersonali } = await import('../src/utils/datiPersonali');

const finto = (mb, type = 'application/pdf', name = 'a.pdf') => ({ size: mb * MB, type, name });
const id = (c) => c.repeat(64);
const buono = (c = 'a') => ({ id: id(c), k: btoa('k'.repeat(32)), h: btoa('h'.repeat(32)), byte: 500 });
const vocale = () => ({ vocale: true, nome: 'v.webm', secondi: 5, blob: new Blob([new Uint8Array(500)], { type: 'audio/webm' }) });
const dati = (x = {}) => ({ stanza: { id: 'r1' }, files: [vocale()], azienda: false, personale: true, token: 't', io: 'anna', manda: vi.fn(), ...x });
beforeEach(() => { archivio.clear(); localStorage.clear(); fermaInvii(); fermaCopia(); [inviaFile, eliminaFile, scaricaFile].forEach((f) => f.mockClear()); });

describe('conto del mese', () => {
  const dic = new Date('2026-12-31T23:30:00Z');
  const gen = new Date('2027-01-01T00:10:00Z');
  it('somma, non perde invii insieme, riparte da zero il mese dopo', async () => {
    await Promise.all([aggiungiConsumo('anna', 100, dic), aggiungiConsumo('anna', 50, dic), aggiungiConsumo('anna', 7, dic)]);
    expect(await consumoDelMese('anna', dic)).toBe(157);
    expect(await consumoDelMese('anna', gen)).toBe(0);
    await aggiungiConsumo('anna', 5, gen);
    expect(await consumoDelMese('anna', gen)).toBe(5);
    expect(inizioProssimoMese(dic).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
  it('due dispositivi si sommano; la stessa copia due volte non raddoppia; un backup vecchio non torna indietro', () => {
    const tel = { mese: '2027-01', da: { tel: 300, pc: 10 } };
    const pc = { mese: '2027-01', da: { pc: 40 } };
    const insieme = { mese: '2027-01', da: { tel: 300, pc: 40 } };
    expect(unisciConsumo(tel, pc)).toEqual(insieme);
    expect(unisciConsumo(insieme, insieme)).toEqual(insieme);
    expect(unisciConsumo({ mese: '2026-12', da: { tel: 9e9 } }, pc)).toEqual(pc);
    expect(unisciConsumo({ mese: 'x' }, pc)).toEqual(pc);
    expect(unisciConsumo(null, null)).toEqual({});
  });
  it('entra davvero nei dati personali del backup', async () => {
    archivio.set('anna/consumo_file', { mese: '2027-01', da: { pc: 40 } });
    await importaDatiPersonali('anna', { consumo_file: { mese: '2027-01', da: { tel: 300, pc: 10 } } });
    expect(archivio.get('anna/consumo_file').da).toEqual({ tel: 300, pc: 40 });
  });
});

describe('invio', () => {
  it('oltre 1 GB nel mese non parte; un account aziendale non ha il limite', async () => {
    await aggiungiConsumo('anna', limiteMese() - 100);
    const d = dati();
    avviaInvio(d);
    await vi.waitFor(() => expect(inviiInCorso()[0]?.motivo).toBe('limite_mese'));
    expect(inviaFile).not.toHaveBeenCalled();
    inviaFile.mockResolvedValue(buono());
    const az = dati({ personale: false, azienda: true });
    avviaInvio(az);
    await vi.waitFor(() => expect(az.manda).toHaveBeenCalledTimes(1));
    expect(await consumoDelMese('anna')).toBe(limiteMese() - 100);
  });
  it('si conta solo quello che parte', async () => {
    inviaFile.mockResolvedValue(buono());
    const d = dati();
    avviaInvio(d);
    await vi.waitFor(() => expect(d.manda).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect(await consumoDelMese('anna')).toBe(500));
    expect(eliminaFile).not.toHaveBeenCalled();
  });
  it('annullato al secondo file: il primo, gia\' caricato, si toglie dal server e non si conta', async () => {
    let finisci;
    inviaFile.mockReset();
    inviaFile.mockResolvedValueOnce(buono('a')).mockImplementationOnce(() => new Promise((_, ko) => { finisci = () => ko(Object.assign(new Error('x'), { codice: 'annullato' })); }));
    const k = avviaInvio(dati({ files: [vocale(), vocale()] }));
    await vi.waitFor(() => expect(finisci).toBeTypeOf('function'));
    annullaInvio(k);
    finisci();
    await vi.waitFor(() => expect(eliminaFile).toHaveBeenCalledTimes(1));
    expect(eliminaFile.mock.calls[0][1].map((v) => v.id)).toEqual([id('a')]);
    expect(await consumoDelMese('anna')).toBe(0);
  });
  it('200 MB insieme per i Free, 500 per le aziende; le foto contano ridotte', () => {
    const video = () => finto(49, 'video/mp4', 'v.mp4');
    const free = scegli([video(), video(), video(), video(), video()]);
    expect([free.buoni.length, free.scartati[0].motivo, free.scartati[0].limiteMb]).toEqual([4, 'insieme', 200]);
    expect(scegli(Array.from({ length: 10 }, () => finto(24, 'image/jpeg', 'f.jpg'))).buoni).toHaveLength(10);
    expect(scegli(Array.from({ length: 6 }, () => finto(99)), { azienda: true }).buoni).toHaveLength(5);
  });
});

describe('copia sul dispositivo', () => {
  const g = 24 * 3600 * 1000;
  const v = (mb) => ({ id: id('b'), byte: mb * MB });
  it('piccoli subito; grandi solo con Wi-Fi; su iPhone dopo 20 giorni; mai con il risparmio dati', () => {
    const ora = Date.now();
    const vecchio = new Date(ora - 21 * g).toISOString();
    expect(daCopiareOra(v(3), null, { rete: { type: 'cellular' } })).toBe(true);
    expect(daCopiareOra(v(40), vecchio, { rete: { type: 'cellular' }, telefono: true })).toBe(false);
    expect(daCopiareOra(v(40), null, { rete: { type: 'wifi' }, telefono: true })).toBe(true);
    expect(daCopiareOra(v(40), new Date(ora).toISOString(), { telefono: true })).toBe(false);
    expect(daCopiareOra(v(40), vecchio, { telefono: true })).toBe(true);
    expect(daCopiareOra(v(40), null, {})).toBe(true);
    expect(daCopiareOra(v(1), null, { rete: { saveData: true } })).toBe(false);
  });
  it('un file che non c\'e\' piu\' non si richiede; gli eliminati non si toccano', async () => {
    const m = (c, x = {}) => ({ created_at: new Date().toISOString(), allegati: { voci: [{ id: id(c), byte: 100 }] }, ...x });
    scaricaFile.mockRejectedValueOnce(Object.assign(new Error('x'), { stato: 404 }));
    const cosa = { messaggi: [m('1'), m('2', { eliminato: true }), m('3')], roomId: 'r1', token: 't', io: 'anna' };
    expect(await copiaMedia(cosa)).toBe(1);
    expect(await copiaMedia(cosa)).toBe(0);
    expect(scaricaFile).toHaveBeenCalledTimes(2);
  });
});

describe('limiti decisi dal pannello', () => {  // [palacan-limiti2]
  const risposta = (x) => vi.fn(async () => new Response(JSON.stringify(x)));
  it('valgono quelli del server; una risposta strana o la rete assente non cambiano niente', async () => {
    const nuovi = { free: { file: 40, video: 120, invio: 300, mese_gb: 5 }, azienda: { file: 150, video: 150, invio: 900 } };
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('rete'); }));
    await aggiornaLimiti(1e13);
    expect(limitiFile().free.video).toBe(50);
    for (const storta of [{}, { ...nuovi, free: { ...nuovi.free, video: 5000 } }, { ...nuovi, free: { ...nuovi.free, mese_gb: '9' } }]) {
      vi.stubGlobal('fetch', risposta(storta));
      await aggiornaLimiti(1e13);
      expect(limitiFile().free.video).toBe(50);
    }
    vi.stubGlobal('fetch', risposta(nuovi));
    await aggiornaLimiti(1e13);
    await aggiornaLimiti(1e13 + 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(limiteMese()).toBe(5 * 1024 * MB);
    expect(scegli([finto(100, 'video/mp4', 'v.mp4'), finto(41)]).scartati.map((s) => [s.motivo, s.limiteMb])).toEqual([['grande', 40]]);
    expect(JSON.parse(localStorage.getItem('palacan_limiti_file')).free.mese_gb).toBe(5);
    vi.unstubAllGlobals();
  });
});
