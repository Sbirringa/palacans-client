// @vitest-environment jsdom
// tests/grp3ChiavePqDaScaricare.test.js  [palacan-grp3]
// Lo stato di un gruppo firmato in modo ibrido si rifiutava PER SEMPRE se la chiave ML-DSA-65 dell'autore non era stata
// scaricata (il download partiva solo quando l'impronta si imparava via Olm). Ora la si chiede di nuovo, al massimo una
// volta al minuto, e lo scaricatore la verifica come sempre.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { richiediChiavePqFirma, impostaScaricatorePqFirma, CHIAVE_ARCHIVIO_FIRMA } from '../src/utils/firmaAutore';

const attendi = () => new Promise((ok) => setTimeout(ok, 5));

describe('[palacan-grp3] chiave post-quantum dell\'autore da scaricare', () => {
  let chiamate;
  beforeEach(() => {
    localStorage.clear();
    chiamate = [];
    impostaScaricatorePqFirma((v) => { chiamate.push(v); return Promise.resolve(null); });
    localStorage.setItem(CHIAVE_ARCHIVIO_FIRMA('io_g3'), JSON.stringify({ lui_g3: { curvaX: { ed25519: 'ED-LUI' } } }));
  });

  it('chiede la chiave per il dispositivo giusto (curva trovata dalla chiave ed25519)', async () => {
    expect(richiediChiavePqFirma('io_g3', 'lui_g3', 'ED-LUI', 'impronta-1', 1000000)).toBe(true);
    await attendi();
    expect(chiamate).toEqual([{ utente: 'lui_g3', curva: 'curvaX', ed: 'ED-LUI', impronta: 'impronta-1' }]);
  });

  it('al massimo una volta al minuto per impronta', async () => {
    expect(richiediChiavePqFirma('io_g3', 'lui_g3', 'ED-LUI', 'impronta-2', 2000000)).toBe(true);
    expect(richiediChiavePqFirma('io_g3', 'lui_g3', 'ED-LUI', 'impronta-2', 2030000)).toBe(false);
    expect(richiediChiavePqFirma('io_g3', 'lui_g3', 'ED-LUI', 'impronta-2', 2061000)).toBe(true);
  });

  it('chiave ed25519 mai imparata via Olm: niente richiesta', () => {
    expect(richiediChiavePqFirma('io_g3', 'lui_g3', 'ED-SCONOSCIUTA', 'impronta-3', 3000000)).toBe(false);
  });

  it('lo stato del gruppo la chiede quando manca', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/utils/statoGruppo.js'), 'utf8');
    expect(testo).toContain('richiediChiavePqFirma(io, contenuto.autore, contenuto.chiave_firma, fp.q);');
  });
});
