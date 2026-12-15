// tests/grp1CambioConStato.test.js  [palacan-grp1]
// Il segreto nuovo parte INSIEME allo stato del gruppo cifrato con il segreto nuovo. Se lo stato non e' pronto il
// segreto NON cambia: un segreto nuovo senza stato rendeva il gruppo illeggibile a tutti (gruppo "Weeeeee").
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { confermaSegreto, ruotaSegretoStanza, segretoConfermato, nuovoSegretoStanza, verificatoreDa } from '../src/utils/segretiStanze';

async function stanzaConSegreto(id) {
  const s = nuovoSegretoStanza();
  confermaSegreto(id, s, await verificatoreDa(s));
  return s;
}

describe('[palacan-grp1] cambio del segreto con lo stato del gruppo', () => {
  it('lo stato cifrato con il segreto nuovo va al server insieme al verificatore', async () => {
    const vecchio = await stanzaConSegreto('g1-a');
    const chiamate = [];
    let visto = null;
    const ok = await ruotaSegretoStanza('g1-a', {
      cambia: async (...a) => { chiamate.push(a); return { ok: true }; },
      conStato: async (nuovo) => { visto = nuovo; return { stato: 'STATO-CIFRATO-COL-NUOVO', versione_attesa: 3 }; },
    });
    expect(ok).toBe(true);
    expect(chiamate).toHaveLength(1);
    expect(chiamate[0][2]).toBe(await verificatoreDa(visto));
    expect(chiamate[0][3]).toEqual({ stato: 'STATO-CIFRATO-COL-NUOVO', versione_attesa: 3 });
    expect(segretoConfermato('g1-a')).toBe(visto);
    expect(visto).not.toBe(vecchio);
  });

  it('stato non pronto: niente cambio, il segreto resta quello di prima', async () => {
    const vecchio = await stanzaConSegreto('g1-b');
    let chiamato = false;
    const ok = await ruotaSegretoStanza('g1-b', { cambia: async () => { chiamato = true; }, conStato: async () => null });
    expect(ok).toBe(false);
    expect(chiamato).toBe(false);
    expect(segretoConfermato('g1-b')).toBe(vecchio);
  });

  it('il server rifiuta (versione cambiata): il segreto resta quello di prima', async () => {
    const vecchio = await stanzaConSegreto('g1-c');
    const ok = await ruotaSegretoStanza('g1-c', {
      cambia: async () => { throw Object.assign(new Error('409'), { status: 409 }); },
      conStato: async () => ({ stato: 'X'.repeat(20), versione_attesa: 1 }),
    });
    expect(ok).toBe(false);
    expect(segretoConfermato('g1-c')).toBe(vecchio);
  });

  it('senza stato: come prima (tre argomenti al server)', async () => {
    await stanzaConSegreto('g1-d');
    const chiamate = [];
    expect(await ruotaSegretoStanza('g1-d', { cambia: async (...a) => { chiamate.push(a); } })).toBe(true);
    expect(chiamate[0]).toHaveLength(3);
  });

  it('statoGruppo: dopo un\'uscita si cambia il segreto con lo stato riscritto, non da solo', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/utils/statoGruppo.js'), 'utf8');
    expect(testo).toContain('Promise.resolve(ruotaConStato(roomId, contenuto, io, dip))');
    expect(testo).not.toContain('(dip.ruota || ruotaSegretoStanza)(roomId)');
    expect(testo).toContain("return { stato: await cifraStato(segretoNuovo, id, nuovo), versione_attesa: contenuto.versione };");
    const api = readFileSync(resolve(process.cwd(), 'src/apiService.js'), 'utf8');
    expect(api).toContain('stato: conStato.stato, versione_attesa: conStato.versione_attesa');
  });
});
