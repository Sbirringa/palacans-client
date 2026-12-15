// tests/f5ConsegnaPrincipale.test.js  [palacan-f5principale]
//
// F5a: chi approva consegna la chiave principale al dispositivo approvato (nella sua busta confrontata);
// F5b: inviti, contatti e ingressi SENZA firma da chi ha una chiave principale si scartano (come Signal).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { stato } = vi.hoisted(() => ({ stato: { mia: null, ripristinata: null } }));
vi.mock('../src/utils/chiavePrincipale', () => ({
  chiavePrincipalePerBackup: () => stato.mia,
  firmaConPrincipale: (m, c, testo) => ({ fe: `fe:${m.seme}:${testo}`, fq: `fq:${m.seme}` }),
  verificaChiavePrincipale: async (io, v) => v.firma_ed === `fe:SEME-VERO:palacan-principale-v1|${io}|${v.ed}|${v.impronta}` && v.firma_pq === 'fq:SEME-VERO',
  testoAutofirma: (u, ed, imp) => `palacan-principale-v1|${u}|${ed}|${imp}`,
  CONTESTO_PRINCIPALE: 'principale',
  ripristinaChiavePrincipaleDaBackup: (io, m) => { stato.ripristinata = { io, m }; },
  assicuraChiavePrincipale: vi.fn(async () => ({ stato: 'firmato' })),
}));
vi.mock('../src/utils/firmaPq', () => ({ improntaDi: async (pq) => `imp-${pq}` }));
vi.mock('../src/utils/busteSigillate', () => ({ inviaPrincipaleSigillata: vi.fn(async () => true) }));
vi.mock('../src/utils/busta', () => ({ deviceIdLocale: () => 'NUOVO' }));
import { assicuraChiavePrincipale } from '../src/utils/chiavePrincipale';
import { inviaPrincipaleSigillata } from '../src/utils/busteSigillate';
import { consegnaPrincipaleAlDispositivo, adottaPrincipaleRicevuta, materialePrincipaleValido } from '../src/utils/consegnaPrincipale';

const VERO = { ed: 'ED', pq: 'PQ', impronta: 'imp-PQ', seme: 'SEME-VERO', pickle: 'P', chiavePickle: 'K' };
const evento = (campi = {}) => ({ sender: 'alice', content: { materiale: VERO, per: 'NUOVO' }, ...campi });

beforeEach(() => {
  stato.mia = null;
  stato.ripristinata = null;
  vi.clearAllMocks();
});

describe('F5a - consegna della chiave principale al dispositivo approvato', () => {
  it('chi approva la manda SOLO nella busta confrontata, per quel dispositivo', async () => {
    stato.mia = VERO;
    const busta = { chiave: 'BUSTA-NUOVO', pq: 'PQ-NUOVO' };
    expect(await consegnaPrincipaleAlDispositivo({ io: 'alice', token: 't', deviceId: 'NUOVO', busta })).toBe(true);
    expect(inviaPrincipaleSigillata).toHaveBeenCalledWith('alice', { deviceId: 'NUOVO', busta, contenuto: { materiale: VERO, per: 'NUOVO' } });
  });
  it('senza busta confrontata o senza chiave principale su questo dispositivo: non parte niente', async () => {
    stato.mia = VERO;
    expect(await consegnaPrincipaleAlDispositivo({ io: 'alice', token: 't', deviceId: 'NUOVO', busta: null })).toBe(false);
    stato.mia = null;
    expect(await consegnaPrincipaleAlDispositivo({ io: 'alice', token: 't', deviceId: 'NUOVO', busta: { chiave: 'B' } })).toBe(false);
    expect(inviaPrincipaleSigillata).not.toHaveBeenCalled();
  });
  it('chi riceve: materiale valido, per questo dispositivo, da se stesso -> adottata e dispositivo firmato', async () => {
    expect(await adottaPrincipaleRicevuta('alice', evento(), { token: 't', dispositivo: 'NUOVO', curva: 'C', ed: 'E' })).toBe(true);
    expect(stato.ripristinata).toEqual({ io: 'alice', m: VERO });
    expect(assicuraChiavePrincipale).toHaveBeenCalledWith({ io: 'alice', token: 't', dispositivo: 'NUOVO', curva: 'C', ed: 'E' });
  });
  it('destinata a un altro dispositivo, da un altro utente, o materiale che non regge: ignorata', async () => {
    expect(await adottaPrincipaleRicevuta('alice', evento({ content: { materiale: VERO, per: 'ALTRO' } }), { dispositivo: 'NUOVO' })).toBe(false);
    expect(await adottaPrincipaleRicevuta('alice', evento({ sender: 'mallory' }), { dispositivo: 'NUOVO' })).toBe(false);
    expect(await adottaPrincipaleRicevuta('alice', evento({ content: { materiale: { ...VERO, seme: 'FALSO' }, per: 'NUOVO' } }), { dispositivo: 'NUOVO' })).toBe(false);
    expect(await adottaPrincipaleRicevuta('alice', evento({ content: { materiale: { ...VERO, impronta: 'imp-ALTRA' }, per: 'NUOVO' } }), { dispositivo: 'NUOVO' })).toBe(false);
    expect(stato.ripristinata).toBe(null);
  });
  it('materiale incompleto: non valido', async () => {
    expect(await materialePrincipaleValido('alice', { ...VERO, pickle: '' })).toBe(false);
    expect(await materialePrincipaleValido('alice', VERO)).toBe(true);
  });
});

describe('collegamenti', () => {
  it('busteSigillate: tipo "da me", consegna mirata e F5b (senza firma da chi ha la chiave principale = scartata)', () => {
    const bs = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(bs).toContain("TIPI_SIGILLATI.add('palacan.principale');");
    expect(bs).toContain("TIPI_DA_ME.add('palacan.principale');");
    expect(bs).toContain('export async function inviaPrincipaleSigillata(');
    expect(bs).toContain("if (esito === 'senza_firma') {");
  });
  it('App: la busta ricevuta si adotta e si conferma; pannello: chi approva la consegna', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("=== 'palacan.principale') {");
    expect(app).toContain('await adottaPrincipaleRicevuta(username, data, {');
    expect(app).toContain("import { adottaPrincipaleRicevuta } from './utils/consegnaPrincipale';");
    const pannello = readFileSync('src/components/DeviceManagementPanel.jsx', 'utf8');
    expect(pannello).toContain("import { consegnaPrincipaleAlDispositivo } from '../utils/consegnaPrincipale';");
    expect(pannello).toContain('await consegnaPrincipaleAlDispositivo({ io, token, deviceId: d.device_id, busta: busteViste[d.id] || null })');
  });
});
