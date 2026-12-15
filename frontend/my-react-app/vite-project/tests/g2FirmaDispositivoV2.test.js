// tests/g2FirmaDispositivoV2.test.js  [palacan-g2firmav2]
// Firma v2 dei dispositivi: la chiave principale garantisce la chiave di FIRMA ed25519 di ogni dispositivo. Lo stato di
// un gruppo firmato da un dispositivo mai incontrato (o da un tuo altro dispositivo) si verifica con la catena:
// chiave principale (autofirma) -> firma v2 del dispositivo ATTIVO -> chiave che ha firmato. Revocati e falsi: no.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  nuovaChiavePrincipale, firmaConPrincipale, testoAutofirma, testoFirmaDispositivo, testoFirmaDispositivoV2,
  dispositivoFirmatoV2, CONTESTO_PRINCIPALE, CONTESTO_DISPOSITIVO,
} from '../src/utils/chiavePrincipale';
import { chiaveGarantitaDaPrincipale, _azzeraGaranzie } from '../src/utils/firmaDispositiviV2';

async function persona(nome) {
  const m = await nuovaChiavePrincipale();
  const auto = firmaConPrincipale(m, CONTESTO_PRINCIPALE, testoAutofirma(nome, m.ed, m.impronta));
  const vista = { ed: m.ed, pq: m.pq, impronta: m.impronta, firma_ed: auto.fe, firma_pq: auto.fq, versione: 1 };
  const dispositivo = (id, curva, ed, chi = nome) => {
    const f1 = firmaConPrincipale(m, CONTESTO_DISPOSITIVO, testoFirmaDispositivo(chi, id, curva));
    const f2 = firmaConPrincipale(m, CONTESTO_DISPOSITIVO, testoFirmaDispositivoV2(chi, id, curva, ed));
    return { device_id: id, identity_key: curva, firma_principale: { impronta: m.impronta, firma_ed: f1.fe, firma_pq: f1.fq, ed, firma_ed_v2: f2.fe, firma_pq_v2: f2.fq } };
  };
  return { m, vista, dispositivo };
}
const elenco = (lista, principale) => { const l = [...lista]; l.principale = principale; return l; };
const serverCon = (mappa, conta = { n: 0 }) => ({
  getDispositiviDi: async (u) => { conta.n += 1; if (!mappa[u]) throw Object.assign(new Error('404'), { status: 404 }); return mappa[u]; },
});

describe('[palacan-g2firmav2] firma v2 dei dispositivi', () => {
  beforeEach(() => { localStorage.clear(); _azzeraGaranzie(); });

  it('il testo v2 lega utente, dispositivo, curve25519 e ed25519', () => {
    expect(testoFirmaDispositivoV2('Bob', 'D1', 'CURVA', 'ED')).toBe('palacan-firma-dispositivo-v2|bob|D1|CURVA|ED');
  });

  it('dispositivoFirmatoV2: vera solo per la stessa chiave, lo stesso dispositivo e la stessa chiave principale', async () => {
    const bob = await persona('bob');
    const altra = await persona('bob');
    const pc = bob.dispositivo('bob-pc', 'CURVA_PC', 'ED_PC');
    expect(dispositivoFirmatoV2('bob', bob.vista, pc, 'ED_PC')).toBe(true);
    expect(dispositivoFirmatoV2('bob', bob.vista, pc, 'ED_ALTRA')).toBe(false);
    expect(dispositivoFirmatoV2('bob', bob.vista, { ...pc, identity_key: 'CURVA_ALTRA' }, 'ED_PC')).toBe(false);
    expect(dispositivoFirmatoV2('bob', bob.vista, { ...pc, device_id: 'bob-altro' }, 'ED_PC')).toBe(false);
    expect(dispositivoFirmatoV2('bob', altra.vista, pc, 'ED_PC')).toBe(false);
    const soloV1 = { ...pc, firma_principale: { impronta: pc.firma_principale.impronta, firma_ed: pc.firma_principale.firma_ed, firma_pq: pc.firma_principale.firma_pq } };
    expect(dispositivoFirmatoV2('bob', bob.vista, soloV1, 'ED_PC')).toBe(false);
  });

  it('chiave garantita: dispositivo attivo firmato v2 dalla chiave principale vera', async () => {
    const bob = await persona('bob');
    const api = serverCon({ bob: elenco([bob.dispositivo('bob-pc', 'CURVA_PC', 'ED_PC')], bob.vista) });
    expect(await chiaveGarantitaDaPrincipale('alice', 'bob', 'ED_PC', { api })).toBe(true);
  });

  it('dispositivo revocato (non nell\'elenco degli attivi): la sua chiave non vale', async () => {
    const bob = await persona('bob');
    const api = serverCon({ bob: elenco([bob.dispositivo('bob-tel', 'CURVA_TEL', 'ED_TEL')], bob.vista) });
    expect(await chiaveGarantitaDaPrincipale('alice', 'bob', 'ED_VECCHIO_PC', { api })).toBe(false);
  });

  it('dispositivo firmato da un\'altra chiave principale (il server lo infila): non vale', async () => {
    const bob = await persona('bob');
    const intruso = await persona('bob');
    const api = serverCon({ bob: elenco([intruso.dispositivo('bob-falso', 'CURVA_X', 'ED_X')], bob.vista) });
    expect(await chiaveGarantitaDaPrincipale('alice', 'bob', 'ED_X', { api })).toBe(false);
  });

  it('anche per i propri dispositivi (autore = io)', async () => {
    const ada = await persona('ada');
    const api = serverCon({ ada: elenco([ada.dispositivo('ada-vecchio', 'CURVA_V', 'ED_V'), ada.dispositivo('ada-nuovo', 'CURVA_N', 'ED_N')], ada.vista) });
    expect(await chiaveGarantitaDaPrincipale('ada', 'ada', 'ED_V', { api })).toBe(true);
  });

  it('risultato ricordato: non si chiede l\'elenco a ogni lettura', async () => {
    const bob = await persona('bob');
    const conta = { n: 0 };
    const api = serverCon({ bob: elenco([bob.dispositivo('bob-pc', 'CURVA_PC', 'ED_PC')], bob.vista) }, conta);
    await chiaveGarantitaDaPrincipale('alice', 'bob', 'ED_PC', { api, ora: 1000 });
    await chiaveGarantitaDaPrincipale('alice', 'bob', 'ED_PC', { api, ora: 2000 });
    expect(conta.n).toBe(1);
  });

  it('collegamenti: stato del gruppo, firma del proprio dispositivo, App', () => {
    const stato = readFileSync(resolve(process.cwd(), 'src/utils/statoGruppo.js'), 'utf8');
    expect(stato).toContain('|| chiaveGarantitaDaPrincipale(altre.io, utente, chiave, { token }),');
    expect(stato).toContain('&& !(await daRifirmare(contenuto, io, miaChiave, token))) return true;');
    const cp = readFileSync(resolve(process.cwd(), 'src/utils/chiavePrincipale.js'), 'utf8');
    expect(cp).toContain('testoFirmaDispositivoV2(me, dispositivo, curva, ed)');
    const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
    expect(app).toContain('ed: olmService.getEd25519Key(contoL4c2)');
  });
});
