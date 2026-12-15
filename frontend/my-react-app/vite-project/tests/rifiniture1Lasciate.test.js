// tests/rifiniture1Lasciate.test.js  [palacan-rifiniture1]
//
// Chat lasciate che tornavano dal backup: uscire lascia un segno cifrato (voce stanze_lasciate, anche nel backup);
// la chat non ricompare ne' qui ne' dagli altri dispositivi finche' non si rientra con un invito o con la password.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { _usaArchivio, leggiDato, salvaDato } from '../src/utils/cronologiaLocale';
import { impostaUtenteNomi, dimenticaNomi } from '../src/utils/nomiStanze';
import {
  applicaElenco, dimenticaStanza, rientraStanza, chatLasciata, stanzePrivateNote, dimenticaElenco, _salvaSubito, VOCE_ELENCO,
} from '../src/utils/elencoStanze';
import { eLasciata, unisciLasciate, senzaLasciate, limita, MAX_LASCIATE, VOCE_LASCIATE } from '../src/utils/stanzeLasciate';
import { importaDatiPersonali, esportaDatiPersonali, VOCI_DATI_PERSONALI } from '../src/utils/datiPersonali';
import { unisciBundle } from '../src/utils/backupUnito';

const X = '11111111-1111-4111-8111-111111111111';
const Y = '22222222-2222-4222-8222-222222222222';
const privata = (id) => ({ id, name: '', room_kind: 'consumer', is_corporate: false, workspace_id: null });

function archivioPerUtente() {
  const utenti = new Map();
  return (u) => {
    if (!utenti.has(u)) utenti.set(u, { stanze: new Map(), chiavi: new Map() });
    const d = utenti.get(u);
    return {
      leggi: async (s, k) => d[s].get(k),
      scrivi: async (s, k, v) => { d[s].set(k, v); },
      cancella: async () => { utenti.delete(u); return true; },
    };
  };
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(async () => {
  _usaArchivio(archivioPerUtente());
  dimenticaElenco();
  dimenticaNomi();
  await impostaUtenteNomi('alice');
});

describe('rifiniture1 - registro delle chat lasciate', () => {
  it('vale il piu\' recente tra uscita e rientro', () => {
    expect(eLasciata({ lasciata: 10 })).toBe(true);
    expect(eLasciata({ lasciata: 10, rientrata: 20 })).toBe(false);
    expect(eLasciata({ lasciata: 30, rientrata: 20 })).toBe(true);
    expect(eLasciata(null)).toBe(false);
  });

  it('unione tra dispositivi: per ogni chat uscita e rientro piu\' recenti', () => {
    const a = { [X]: { lasciata: 10 }, [Y]: { lasciata: 5, rientrata: 50 } };
    const b = { [X]: { lasciata: 10, rientrata: 20 }, [Y]: { lasciata: 60 } };
    expect(unisciLasciate(a, b)).toEqual({ [X]: { lasciata: 10, rientrata: 20 }, [Y]: { lasciata: 60, rientrata: 50 } });
    expect(unisciLasciate(undefined, a)).toEqual(a);
  });

  it('senzaLasciate toglie dall\'elenco solo le chat lasciate', () => {
    const r = senzaLasciate({ [X]: { privata: true }, [Y]: { privata: true } }, { [X]: { lasciata: 1 }, [Y]: { lasciata: 1, rientrata: 2 } });
    expect(Object.keys(r.elenco)).toEqual([Y]);
    expect(r.tolte).toBe(1);
  });

  it('il registro non cresce all\'infinito', () => {
    const tanti = {};
    for (let i = 0; i < MAX_LASCIATE + 10; i += 1) tanti[`id${i}`] = { lasciata: i + 1 };
    const tenuti = limita(tanti);
    expect(Object.keys(tenuti)).toHaveLength(MAX_LASCIATE);
    expect(tenuti.id0).toBeUndefined();
    expect(tenuti[`id${MAX_LASCIATE + 9}`]).toBeDefined();
  });

  it('e\' tra i dati personali (va nel backup cifrato)', () => {
    expect(VOCI_DATI_PERSONALI).toContain('stanze_lasciate');
    expect(VOCE_LASCIATE).toBe('stanze_lasciate');
  });
});

describe('rifiniture1 - uscire da una chat', () => {
  it('una chat lasciata non torna dall\'elenco del server ne\' dalla busta di migrazione', async () => {
    await applicaElenco([privata(X), privata(Y)]);
    expect(await stanzePrivateNote()).toEqual([X, Y]);
    await dimenticaStanza(X);
    expect(chatLasciata(X)).toBe(true);
    const visto = await applicaElenco([privata(X), privata(Y)]);
    expect(visto.map((s) => s.id)).toEqual([Y]);
    expect(await stanzePrivateNote()).toEqual([Y]);
  });

  it('torna con un invito accettato (rientro) o con rientraStanza (password)', async () => {
    await applicaElenco([privata(X)]);
    await dimenticaStanza(X);
    const conInvito = await applicaElenco([privata(X)], { rientro: true });
    expect(conInvito.map((s) => s.id)).toEqual([X]);
    expect(chatLasciata(X)).toBe(false);
    await dimenticaStanza(X);
    expect(await rientraStanza(X)).toBe(true);
    expect((await applicaElenco([privata(X)])).map((s) => s.id)).toEqual([X]);
    expect(await rientraStanza(Y)).toBe(false);  // mai lasciata: niente da fare
  });

  it('se il backup la rimette nell\'elenco salvato, rileggendo l\'elenco resta fuori', async () => {
    await applicaElenco([privata(X), privata(Y)]);
    await dimenticaStanza(X);
    await _salvaSubito();
    const salvato = await leggiDato('alice', VOCE_ELENCO);
    await salvaDato('alice', VOCE_ELENCO, { ...salvato, [X]: { privata: true, tipo: 'consumer' } });  // come un backup vecchio
    dimenticaElenco();
    expect(await stanzePrivateNote()).toEqual([Y]);
  });
});

describe('rifiniture1 - backup e sincronia', () => {
  it('importaDatiPersonali: la chat lasciata qui non torna dal backup; quella rientrata altrove si', async () => {
    await salvaDato('alice', VOCE_LASCIATE, { [X]: { lasciata: 100 }, [Y]: { lasciata: 100 } });
    const backup = {
      elenco_stanze: { [X]: { privata: true }, [Y]: { privata: true } },
      stanze_lasciate: { [Y]: { lasciata: 100, rientrata: 200 } },  // un altro dispositivo e' rientrato in Y
    };
    await importaDatiPersonali('alice', backup);
    expect(Object.keys(await leggiDato('alice', 'elenco_stanze'))).toEqual([Y]);
    expect((await leggiDato('alice', VOCE_LASCIATE))[Y]).toEqual({ lasciata: 100, rientrata: 200 });
  });

  it('chi lascia su un dispositivo la vede sparire anche sugli altri alla sincronia', async () => {
    await salvaDato('alice', 'elenco_stanze', { [X]: { privata: true } });
    await importaDatiPersonali('alice', { stanze_lasciate: { [X]: { lasciata: 300 } }, elenco_stanze: { [X]: { privata: true } } });
    expect(await leggiDato('alice', 'elenco_stanze')).toEqual({});
  });

  it('esportato nel backup e unito tra dispositivi (backupUnito)', async () => {
    await applicaElenco([privata(X)]);
    await dimenticaStanza(X);
    await _salvaSubito();
    expect((await esportaDatiPersonali('alice')).stanze_lasciate[X].lasciata).toBeGreaterThan(0);
    const unito = unisciBundle(
      { datiPersonali: { stanze_lasciate: { [X]: { lasciata: 10, rientrata: 99 } } } },
      { datiPersonali: { stanze_lasciate: { [X]: { lasciata: 50 } } } },
    );
    expect(unito.datiPersonali.stanze_lasciate[X]).toEqual({ lasciata: 50, rientrata: 99 });
  });

  it('apiService: invito accettato e ingresso con password fanno rientrare', () => {
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).toContain("is_corporate: false }], { rientro: true });");
    expect(api).toContain('await rientraStanza(stanza || esito?.room_id || esito?.id).catch(() => false);');
    expect(api).toContain('await rientraStanza(safeRoomId).catch(() => false);');
  });
});
