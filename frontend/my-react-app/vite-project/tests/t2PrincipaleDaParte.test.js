// tests/t2PrincipaleDaParte.test.js  [palacan-t2principale]
//
// T2-1 (server malevolo): il server pubblica per l'account una chiave principale sua (autofirma valida). Il dispositivo
// non la adotta e smette di usare la propria (come prima), ma la propria NON si cancella: resta da parte, cifrata, e se
// ne da' l'avviso. Un secondo cambio non sovrascrive quella messa da parte.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import Olm from '../src/crypto/olm.js';
import { _usaArchivio } from '../src/utils/chiaveDispositivo';
import { improntaDi } from '../src/utils/firmaPq';
import * as cp from '../src/utils/chiavePrincipale';

function archivioInMemoria() {
  const m = new Map();
  return () => ({ leggi: async (v) => m.get(v), prendiOCrea: async (v, n) => { if (!m.has(v)) m.set(v, n); return m.get(v); } });
}

function server() {
  const s = { principale: null, firme: new Map() };
  const errore = (status, msg) => Object.assign(new Error(msg), { status });
  s.api = {
    getChiavePrincipale: async () => {
      if (!s.principale) throw errore(404, 'Chiave principale non trovata');
      return { ...s.principale };
    },
    putChiavePrincipale: async (dati) => {
      const impronta = await improntaDi(dati.pq);
      if (s.principale && s.principale.impronta !== impronta) throw errore(409, 'gia\' presente');
      s.principale = { ...dati, impronta, versione: 1 };
      return s.principale;
    },
    putFirmaDispositivo: async (deviceId, dati) => {
      s.firme.set(deviceId, dati);
      return { device_id: deviceId };
    },
  };
  return s;
}

async function chiaveDelServer(s) {
  const altra = await cp.nuovaChiavePrincipale();
  const auto = cp.firmaConPrincipale(altra, cp.CONTESTO_PRINCIPALE, cp.testoAutofirma('bob', altra.ed, altra.impronta));
  s.principale = { ed: altra.ed, pq: altra.pq, impronta: altra.impronta, firma_ed: auto.fe, firma_pq: auto.fq, versione: 2 };
  return altra;
}

const prepara = (s) => cp.assicuraChiavePrincipale({ io: 'bob', token: 't', dispositivo: 'D-pc', curva: 'CURVA_PC', api: s.api });

describe('T2-1 - chiave principale sostituita dal server', () => {
  let s;
  beforeAll(async () => {
    if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    await Olm.init();
  });
  beforeEach(() => {
    localStorage.clear();
    _usaArchivio(archivioInMemoria());
    cp._azzeraChiavePrincipale();
    s = server();
  });

  it('la chiave vera non si perde: resta da parte (cifrata) e arriva l\'avviso', async () => {
    const primo = await prepara(s);
    expect(primo.stato).toBe('firmato');
    const vera = cp.chiavePrincipalePerBackup('bob');
    const avvisi = [];
    const ascolta = (e) => avvisi.push(e.detail);
    window.addEventListener(cp.EVENTO_PRINCIPALE_PROPRIA_CAMBIATA, ascolta);
    const falsa = await chiaveDelServer(s);
    const dopo = await prepara(s);
    window.removeEventListener(cp.EVENTO_PRINCIPALE_PROPRIA_CAMBIATA, ascolta);
    expect(dopo.stato, 'il dispositivo adotta o usa una chiave che non e\' quella del server').toBe('da_approvare');
    expect(cp.chiavePrincipalePerBackup('bob')).toBeNull();
    const daParte = await cp.principaleMessaDaParte('bob');
    expect(daParte, 'la chiave principale vera e\' stata cancellata').not.toBeNull();
    expect(daParte.impronta).toBe(vera.impronta);
    expect(daParte.seme).toBe(vera.seme);
    expect(daParte.sostituitaDa).toBe(falsa.impronta);
    const grezzo = localStorage.getItem('palacan_chiave_principale_da_parte_bob');
    expect(grezzo).not.toContain(vera.seme);
    expect(avvisi).toEqual([{ impronta: vera.impronta, nuova: falsa.impronta }]);
  });

  it('un secondo cambio non sovrascrive la chiave messa da parte', async () => {
    await prepara(s);
    const vera = cp.chiavePrincipalePerBackup('bob');
    await chiaveDelServer(s);
    await prepara(s);
    expect((await cp.principaleMessaDaParte('bob')).impronta).toBe(vera.impronta);
    // il dispositivo viene approvato con la nuova (ripristino dal backup della nuova) e poi il server la cambia ancora
    const seconda = await chiaveDelServer(s);
    cp.ripristinaChiavePrincipaleDaBackup('bob', seconda);
    expect((await prepara(s)).stato).toBe('firmato');
    await chiaveDelServer(s);
    await prepara(s);
    expect((await cp.principaleMessaDaParte('bob')).impronta).toBe(vera.impronta);
  });

  it('niente da mettere da parte senza una chiave locale; materiale rotto: false, mai un\'eccezione', async () => {
    await chiaveDelServer(s);
    expect((await prepara(s)).stato).toBe('da_approvare');
    expect(await cp.principaleMessaDaParte('bob')).toBeNull();
    expect(await cp.mettiDaPartePrincipale('bob', { ed: 'x' }, 'y')).toBe(false);
    expect(await cp.mettiDaPartePrincipale('', null, null)).toBe(false);
  });
});
