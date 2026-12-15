// tests/d1PannelloRegistro.test.js  [palacan-d1diag]
// D1 (pulizia prima del lancio):
//   - il pannello di diagnostica si spegne da solo dopo 24 ore (prima restava acceso per sempre su quel dispositivo);
//   - il registro dell'account Olm non salva piu' data e ora degli eventi (sul dispositivo restava la cronologia di quando
//     l'app aveva lavorato); le righe vecchie perdono la data alla prima lettura.
// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { pannelloAcceso, cambiaPannello, DURATA_PANNELLO_MS } from '../src/utils/pannelloDebug';
import { registraOlm, righeRegistroOlm, mostraRegistroOlm } from '../src/utils/registroOlm';

const ORA = Date.UTC(2026, 11, 14, 12, 0, 0);

describe('D1 - pannello di diagnostica a tempo', () => {
  beforeEach(() => localStorage.clear());

  it('?debug=1 lo accende per 24 ore, poi si spegne da solo', () => {
    expect(pannelloAcceso('?debug=1', ORA)).toBe(true);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS - 1)).toBe(true);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS)).toBe(false);
    expect(localStorage.getItem('palacan_debug')).toBe(null);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS + 1)).toBe(false);
  });

  it('?debug=0 lo spegne subito', () => {
    pannelloAcceso('?debug=1', ORA);
    expect(pannelloAcceso('?debug=0', ORA + 1)).toBe(false);
    expect(pannelloAcceso('', ORA + 2)).toBe(false);
  });

  it('i 5 tocchi lo accendono a tempo e lo spengono', () => {
    expect(cambiaPannello(ORA)).toBe(true);
    expect(pannelloAcceso('', ORA + 1000)).toBe(true);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS + 1)).toBe(false);
    expect(cambiaPannello(ORA)).toBe(true);
    expect(cambiaPannello(ORA + 5)).toBe(false);
    expect(pannelloAcceso('', ORA + 10)).toBe(false);
  });

  it('acceso prima di questa versione (senza scadenza): vale 24 ore da adesso', () => {
    localStorage.setItem('palacan_debug', '1');
    expect(pannelloAcceso('', ORA)).toBe(true);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS - 1)).toBe(true);
    expect(pannelloAcceso('', ORA + DURATA_PANNELLO_MS)).toBe(false);
  });

  it('spento resta spento', () => {
    expect(pannelloAcceso('', ORA)).toBe(false);
  });
});

describe('D1 - registro Olm senza data ne ora', () => {
  beforeEach(() => localStorage.clear());

  it('le righe nuove non hanno data ne ora', () => {
    registraOlm('chiave sconosciuta: gia\' usata qui, minuti fa', 3);
    const righe = righeRegistroOlm();
    expect(righe[righe.length - 1]).toBe('chiave sconosciuta: gia\' usata qui, minuti fa 3');
    expect(JSON.stringify(righe)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('le righe vecchie perdono la data, anche nella memoria del dispositivo', () => {
    localStorage.setItem('palacan_registro_olm', JSON.stringify(['2026-12-10 19:37:51 account salvato', '2026-12-10 19:38:02 dispositivo revocato: uscita']));
    expect(righeRegistroOlm()).toEqual(['account salvato', 'dispositivo revocato: uscita']);
    mostraRegistroOlm();
    expect(localStorage.getItem('palacan_registro_olm')).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    registraOlm('nuova');
    expect(righeRegistroOlm()).toEqual(['account salvato', 'dispositivo revocato: uscita', 'nuova']);
  });
});
