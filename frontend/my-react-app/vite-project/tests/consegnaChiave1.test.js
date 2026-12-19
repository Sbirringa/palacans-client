// tests/consegnaChiave1.test.js  [palacan-consegna1]
//
// Consegna della chiave dell'azienda a un dispositivo nuovo: nei suoi primi 10 minuti si riprova ogni minuto (le sue
// chiavi pubbliche possono non esserci ancora), poi ogni 30 minuti; l'app di un amministratore controlla ogni 30 s.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/utils/busteSigillate', () => ({ inviaChiaveAziendaSigillata: vi.fn(async () => true) }));
vi.mock('../src/utils/busta', () => ({ deviceIdLocale: () => 'dev1' }));

import * as C from '../src/utils/chiaveAzienda';

describe('consegna della chiave a un dispositivo nuovo', () => {
  it('riprova ogni minuto nei primi 10 minuti, poi ogni 30', async () => {
    const disco = new Map();
    const archivio = { leggiDato: async (u, n) => disco.get(`${u}|${n}`) ?? null, salvaDato: async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; } };
    const srv = { impronta: null, mancanti: [] };
    const api = {
      impronta: async () => ({ impronta: srv.impronta }),
      registra: async (imp) => { srv.impronta = srv.impronta || imp; return {}; },
      conferma: async () => ({ ok: true }),
      mancanti: async () => srv.mancanti,
    };
    const inviate = [];
    C._usaDipendenzeChiave({ archivio, api, invia: async (io, t, x) => { inviate.push(x.destinatario); return true; }, dispositivo: () => 'dev1' });
    expect(await C.assicuraChiaveAzienda({ io: 'capo', token: 't', azienda: 'az9', amministratore: true })).toBe('pronta');
    srv.mancanti = [{ username: 'nuovo', device_id: 'n1' }];
    const T0 = 10_000_000;
    const consegna = (dopo) => C.consegnaChiaveMancante({ io: 'capo', token: 't', azienda: 'az9', adesso: T0 + dopo });
    expect(await consegna(0)).toBe(1);
    expect(await consegna(30_000)).toBe(0);
    expect(await consegna(C.PAUSA_CONSEGNA_NUOVO_MS + 1)).toBe(1);
    expect(await consegna(9 * 60_000)).toBe(1);  // ancora nei primi 10 minuti
    expect(await consegna(C.NUOVO_PER_MS + 1)).toBe(0);  // dopo: pausa di 30 minuti dall'ultima
    expect(await consegna(9 * 60_000 + C.PAUSA_CONSEGNA_MS + 1)).toBe(1);
    expect(inviate.every((d) => d === 'nuovo')).toBe(true);
  });

  it("l'app dell'amministratore controlla ogni 30 secondi e la prova end-to-end aspetta la chiave", () => {
    const app = readFileSync('src/utils/nomiAziendaliApp.js', 'utf8');
    expect(app).toContain('const CONSEGNA_OGNI_MS = 30 * 1000;');
    expect(app).toContain('tieniConsegne({ io, token, azienda });');
    expect(readFileSync('e2e/azienda-reparto.e2e.js', 'utf8')).toContain('await apriChatCon(paginaDip, reparto, 150_000);');
  });
});
