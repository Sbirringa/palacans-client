// tests/t22ElencoFirmato.test.js  [palacan-t22elenco]
//
// T2-2 / T2-3 (server malevolo): elenco dei dispositivi firmato dalla chiave principale, con crittografia VERA (WASM).
//   - chi ha la chiave principale pubblica l'elenco dei propri dispositivi attivi e firmati, solo quando cambia, con una
//     versione che non scende mai (nemmeno se il server ne dice una piu' bassa);
//   - un dispositivo revocato che il server rimostra (con la sua firma ancora valida) non riceve piu' niente;
//   - elenco vecchio, firma falsa o elenco tolto dal server: vale l'ultimo visto;
//   - persona senza elenco: regole di prima; chiave principale cambiata: l'elenco ricordato non vale piu'.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import Olm from '../src/crypto/olm.js';
import { _usaArchivio } from '../src/utils/chiaveDispositivo';
import { improntaDi } from '../src/utils/firmaPq';
import * as cp from '../src/utils/chiavePrincipale';
import { valutaElenco, ammessoDallElencoRicordato } from '../src/utils/elencoFirmato';
import { filtraDispositiviFirmati } from '../src/utils/fiduciaContatti';

function archivioInMemoria() {
  const m = new Map();
  return () => ({ leggi: async (v) => m.get(v), prendiOCrea: async (v, n) => { if (!m.has(v)) m.set(v, n); return m.get(v); } });
}

// server finto: chiave principale, firme, dispositivi, elenco (accetta solo versioni che salgono, come il vero)
function server() {
  const s = { principale: null, firme: new Map(), dispositivi: [], elenco: null, scritture: 0, mente: null };
  const errore = (status, msg) => Object.assign(new Error(msg), { status });
  s.api = {
    getChiavePrincipale: async () => { if (!s.principale) throw errore(404, 'no'); return { ...s.principale }; },
    putChiavePrincipale: async (dati) => {
      const impronta = await improntaDi(dati.pq);
      if (s.principale && s.principale.impronta !== impronta) throw errore(409, 'gia\' presente');
      s.principale = { ...dati, impronta, versione: 1 };
      return s.principale;
    },
    putFirmaDispositivo: async (deviceId, dati) => { s.firme.set(deviceId, { impronta: dati.impronta_principale, firma_ed: dati.firma_ed, firma_pq: dati.firma_pq }); return {}; },
    getMyDevices: async () => s.dispositivi.map((d) => ({ ...d, firma_principale: s.firme.get(d.device_id) || null })),
    getDispositiviDi: async () => {
      const lista = s.dispositivi.filter((d) => !d.revoked_at).map((d) => ({ device_id: d.device_id, identity_key: d.identity_key, firma_principale: s.firme.get(d.device_id) || null }));
      lista.principale = s.principale ? { ...s.principale } : null;
      lista.elenco = s.mente ? s.mente(s.elenco) : s.elenco;
      return lista;
    },
    putElencoDispositivi: async (corpo) => {
      if (s.elenco && s.elenco.impronta === corpo.impronta && corpo.versione <= s.elenco.versione) throw errore(409, 'versione vecchia');
      s.scritture += 1;
      s.elenco = JSON.parse(JSON.stringify(corpo));
      return {};
    },
  };
  return s;
}

async function bobConDueDispositivi(s) {
  s.dispositivi = [{ device_id: 'D-pc', identity_key: 'CURVA_PC' }, { device_id: 'D-tel', identity_key: 'CURVA_TEL' }];
  expect((await cp.assicuraChiavePrincipale({ io: 'bob', token: 't', dispositivo: 'D-pc', curva: 'CURVA_PC', api: s.api })).stato).toBe('firmato');
  expect(await cp.firmaAltroDispositivo({ io: 'bob', token: 't', deviceId: 'D-tel', curva: 'CURVA_TEL', api: s.api })).toBe(true);
  await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api });
}

const bundle = (s, id, curva) => ({ device_id: id, identity_key: curva, firma_principale: s.firme.get(id) || null });

describe('T2-2 - elenco dei dispositivi firmato', () => {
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

  it('si pubblica firmato, con tutti i dispositivi firmati, e solo quando cambia', async () => {
    await bobConDueDispositivi(s);
    expect(s.elenco.versione).toBeGreaterThanOrEqual(1);
    expect(s.elenco.dispositivi.map((v) => v.device_id).sort()).toEqual(['D-pc', 'D-tel']);
    expect(cp.verificaFirmaElenco('bob', s.principale, s.elenco)).toBe(true);
    const prima = s.scritture;
    expect(await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api })).toBe(false);
    expect(s.scritture).toBe(prima);
  });

  it('un dispositivo revocato che il server rimostra (firma ancora valida) non riceve piu\' le chiavi', async () => {
    await bobConDueDispositivi(s);
    const v1 = s.elenco.versione;
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: s.elenco, principale: s.principale }).has('CURVA_TEL')).toBe(true);
    s.dispositivi[1].revoked_at = 'revocato';
    expect(await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api })).toBe(true);
    expect(s.elenco.versione).toBe(v1 + 1);
    // il server malevolo rimostra il telefono come attivo
    s.dispositivi[1].revoked_at = null;
    const bundles = Object.assign([bundle(s, 'D-pc', 'CURVA_PC'), bundle(s, 'D-tel', 'CURVA_TEL')], { principale: s.principale, elenco: s.elenco });
    const { ammessi, esclusi } = await filtraDispositiviFirmati({ io: 'alice', utente: 'bob', bundles });
    expect(ammessi.map((b) => b.device_id)).toEqual(['D-pc']);
    expect(esclusi.map((b) => b.device_id)).toEqual(['D-tel']);
  });

  it('elenco vecchio (rollback), firma falsa o elenco tolto: vale l\'ultimo visto', async () => {
    await bobConDueDispositivi(s);
    const vecchio = JSON.parse(JSON.stringify(s.elenco));
    s.dispositivi[1].revoked_at = 'revocato';
    await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api });
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: s.elenco, principale: s.principale }).has('CURVA_TEL')).toBe(false);
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: vecchio, principale: s.principale }).has('CURVA_TEL')).toBe(false);
    const falso = { ...s.elenco, versione: s.elenco.versione + 5, dispositivi: [...s.elenco.dispositivi, { device_id: 'X', identity_key: 'CURVA_SERVER' }] };
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: falso, principale: s.principale }).has('CURVA_SERVER')).toBe(false);
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: null, principale: s.principale }).has('CURVA_PC')).toBe(true);
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: null, principale: s.principale }).has('CURVA_TEL')).toBe(false);
    expect(ammessoDallElencoRicordato('alice', 'bob', s.principale, 'CURVA_TEL')).toBe(false);
    expect(ammessoDallElencoRicordato('alice', 'bob', s.principale, 'CURVA_PC')).toBe(true);
  });

  it('il server dice una versione piu\' bassa: il nuovo elenco sale comunque sopra quella gia\' pubblicata', async () => {
    await bobConDueDispositivi(s);
    const alta = s.elenco.versione;
    s.mente = () => null;  // il server "dimentica" l'elenco
    s.elenco = null;
    s.dispositivi[1].revoked_at = 'revocato';
    await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api });
    expect(s.elenco.versione).toBe(alta + 1);
  });

  it('persona senza elenco: regole di prima; chiave principale cambiata: l\'elenco ricordato non vale piu\'', async () => {
    await bobConDueDispositivi(s);
    const senza = Object.assign([bundle(s, 'D-pc', 'CURVA_PC'), bundle(s, 'D-tel', 'CURVA_TEL')], { principale: s.principale, elenco: null });
    expect((await filtraDispositiviFirmati({ io: 'carla', utente: 'bob', bundles: senza })).ammessi).toHaveLength(2);
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: s.elenco, principale: s.principale })).not.toBeNull();
    const altra = await cp.nuovaChiavePrincipale();
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: null, principale: { ed: altra.ed, pq: altra.pq, impronta: altra.impronta } })).toBeNull();
  });

  it('senza la chiave principale su questo dispositivo non si pubblica niente; mai un\'eccezione', async () => {
    expect(await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: s.api })).toBe(false);
    expect(await cp.pubblicaElencoDispositivi({ io: 'bob', token: 't', api: {} })).toBe(false);
    expect(valutaElenco({ io: 'alice', utente: 'bob', elenco: { impronta: 'x' }, principale: null })).toBeNull();
  });

  it('collegamenti: chi riceve, chi manda, le buste, la v2, l\'apiService e il pannello', () => {
    const leggi = (p) => readFileSync(p, 'utf8');
    expect(leggi('src/utils/fiduciaContatti.js')).toContain('valutaElenco({ io, utente, elenco: bundles && bundles.elenco, principale })');
    expect(leggi('src/utils/garanziaDispositivi.js')).toContain('elenco.has(t(d.identity_key))');
    expect(leggi('src/utils/firmaDispositiviV2.js')).toContain('valutaElenco(');
    expect(leggi('src/utils/bustaFirmata.js')).toContain('ammessoDallElencoRicordato(io, utente, usata, voce.identity_key)');
    const api = leggi('src/apiService.js');
    expect(api).toContain('export const putElencoDispositivi');
    expect(api.match(/\.elenco = res && res\.elenco \? res\.elenco : null;/g)).toHaveLength(2);
    expect(leggi('src/utils/chiavePrincipale.js')).toContain('pubblicaElencoDispositivi({ io: me, token, api }).catch(() => {});');
    expect(leggi('src/components/DeviceManagementPanel.jsx').match(/pubblicaElencoDispositivi\(\{ io, token, api: apiService \}\)/g)).toHaveLength(2);
  });
});
