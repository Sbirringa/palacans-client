// tests/notifiche7.test.js  [palacan-notifiche7] [palacan-olm1c] [palacan-debug2]
//
// 10/12: avvisi (notifiche) e buste anonime verso l'iPhone sparivano in silenzio, perche' il PC usava una chiave di
// recapito vecchia e il server rispondeva sempre "ok". Ora il server dice "non vale" e l'app: manda la busta dal canale
// di presenza, dimentica la chiave vecchia. In piu': i messaggi illeggibili si gestiscono uno alla volta (olm1c) e il
// pannello di diagnostica si accende anche dall'app della Home (debug2).
import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const archivio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, n, v) => { archivio.set(`${u}:${n}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, n) => archivio.get(`${u}:${n}`) ?? null),
}));

import { spedisciAnonima } from '../src/utils/consegnaAnonima';
import { registraCreatore } from '../src/utils/creatoriChiavi';
import {
  impostaUtenteRecapito, imparaRecapito, chiaveRecapitoDi, dimenticaChiaveRecapitoDi, dimenticaRecapito,
} from '../src/utils/recapito';
import { inFila } from '../src/utils/sessioniIncastrate';
import { pannelloAcceso, cambiaPannello, creaContatoreTocchi } from '../src/utils/pannelloDebug';

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(() => { archivio.clear(); localStorage.clear(); dimenticaRecapito(); });
afterEach(() => { vi.unstubAllGlobals(); });

const busta = { _conferma: 'k-1', type: 'to_device', event_type: 'm.sealed', target_username: 'bea', content: { busta: 'QUJD' } };
const aspetta = (ms = 10) => new Promise((r) => setTimeout(r, ms));

describe('[palacan-notifiche7] busta anonima con una chiave che non vale', () => {
  it('parte subito dal canale di presenza e la chiave vecchia si dimentica', async () => {
    const ripiego = vi.fn();
    const dimentica = vi.fn();
    const api = { mandaBustaAnonima: vi.fn(async () => ({ ok: false })), leggiRicevuta: vi.fn() };
    expect(spedisciAnonima(busta, ripiego, { chiaveDi: () => 'k'.repeat(64), api, dimentica })).toBe(true);
    await aspetta();
    expect(ripiego).toHaveBeenCalledWith(busta);
    expect(dimentica).toHaveBeenCalledWith('bea', 'k'.repeat(64));  // [palacan-notifiche8] con la chiave rifiutata
    expect(api.leggiRicevuta).not.toHaveBeenCalled(); // niente attesa di una ricevuta che non puo' arrivare
  });

  it('con la chiave giusta resta tutto come prima (ricevuta, niente ripiego)', async () => {
    const ripiego = vi.fn();
    const dimentica = vi.fn();
    const api = { mandaBustaAnonima: vi.fn(async () => ({ ok: true, ricevuta: 'r' })), leggiRicevuta: vi.fn(async () => true) };
    spedisciAnonima(busta, ripiego, { chiaveDi: () => 'k'.repeat(64), api, dimentica });
    await aspetta(1700);
    expect(ripiego).not.toHaveBeenCalled();
    expect(dimentica).not.toHaveBeenCalled();
    expect(api.leggiRicevuta).toHaveBeenCalled();
  });
});

describe('[palacan-notifiche7] chiave di recapito di un contatto dimenticata', () => {
  it('si toglie dalla memoria e dal salvataggio; senza chiave le buste vanno dal canale di presenza', async () => {
    await impostaUtenteRecapito('alice');
    registraCreatore('alice', 'sessione-bea', { utente: 'bea', verifica: 'coincide', stanza: 's1' });
    expect(imparaRecapito('sessione-bea', { utente: 'bea', chiave: 'b'.repeat(64) })).toBe(true);
    expect(chiaveRecapitoDi('bea')).toBe('b'.repeat(64));
    expect(dimenticaChiaveRecapitoDi('BEA')).toBe(true);
    expect(chiaveRecapitoDi('bea')).toBeNull();
    await aspetta();
    expect(archivio.get('alice:recapito_contatti')).toEqual({});
    expect(dimenticaChiaveRecapitoDi('bea')).toBe(false);
    // senza chiave di recapito la consegna anonima non si tenta: parte come prima
    expect(spedisciAnonima(busta, () => {}, { api: { mandaBustaAnonima: vi.fn() } })).toBe(false);
  });

  it('sendAvvisoRecapito: "chiave_non_valida" se il server dice ok:false, true se ok, false se errore', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.test');
    const { sendAvvisoRecapito } = await import('../src/apiService');
    const risposte = [{ ok: true, json: async () => ({ ok: false }) }, { ok: true, json: async () => ({ ok: true }) }, { ok: false, json: async () => ({}) }];
    vi.stubGlobal('fetch', vi.fn(async () => risposte.shift()));
    expect(await sendAvvisoRecapito('bea', 'k'.repeat(64))).toBe('chiave_non_valida');
    expect(await sendAvvisoRecapito('bea', 'k'.repeat(64))).toBe(true);
    expect(await sendAvvisoRecapito('bea', 'k'.repeat(64))).toBe(false);
  });

  it('collegamento: un avviso con chiave che non vale fa dimenticare la chiave', () => {
    const r = readFileSync('src/utils/recapito.js', 'utf8');
    // [palacan-notifiche8] con la chiave rifiutata, e subito la sveglia di riserva
    expect(r).toContain("if (esito === 'chiave_non_valida' && dimenticaChiaveRecapitoDi(nome, chiave)) soccorso(nome, { sveglia: diretta });");
  });
});

describe('[palacan-olm1c] messaggi illeggibili uno alla volta', () => {
  it('il secondo lavoro parte solo quando il primo e\' finito, anche se il primo fallisce', async () => {
    const ordine = [];
    const lento = () => new Promise((r) => setTimeout(() => { ordine.push('riparazione finita'); r(); }, 30));
    const a = inFila(async () => { ordine.push('primo inizia'); await lento(); });
    const b = inFila(async () => { ordine.push('segnale'); throw new Error('x'); });
    const c = inFila(async () => { ordine.push('terzo'); });
    await Promise.allSettled([a, b, c]);
    expect(ordine).toEqual(['primo inizia', 'riparazione finita', 'segnale', 'terzo']);
  });

  it('App usa la fila', () => {
    expect(readFileSync('src/App.jsx', 'utf8')).toContain('await inFila(() => gestisciSessioneRotta({');
  });
});

describe('[palacan-debug2] pannello di diagnostica anche dall\'app della Home', () => {
  it('?debug=1 lo accende e lo ricorda, ?debug=0 lo spegne', () => {
    expect(pannelloAcceso('')).toBe(false);
    expect(pannelloAcceso('?debug=1')).toBe(true);
    expect(pannelloAcceso('')).toBe(true); // ricordato su questo dispositivo
    expect(pannelloAcceso('?debug=0')).toBe(false);
    expect(pannelloAcceso('')).toBe(false);
  });

  it('cambiaPannello lo accende e lo spegne', () => {
    expect(cambiaPannello()).toBe(true);
    expect(pannelloAcceso('')).toBe(true);
    expect(cambiaPannello()).toBe(false);
    expect(pannelloAcceso('')).toBe(false);
  });

  it('5 tocchi entro 3 secondi, non di meno e non piu\' lenti', () => {
    let t = 0;
    const fatto = vi.fn();
    const tocca = creaContatoreTocchi({ quandoFatto: fatto, ora: () => t });
    for (let i = 0; i < 4; i += 1) { tocca(); t += 500; }
    expect(fatto).not.toHaveBeenCalled();
    t += 5000; // pausa lunga: si riparte da zero
    for (let i = 0; i < 4; i += 1) { tocca(); t += 100; }
    expect(fatto).not.toHaveBeenCalled();
    tocca();
    expect(fatto).toHaveBeenCalledTimes(1);
  });

  it('collegamenti: pannello e titolo "Notifiche"', () => {
    expect(readFileSync('src/debugLogOverlay.jsx', 'utf8')).toContain('useState(() => pannelloAcceso())');
    // [palacan-disp2] i 5 tocchi sono passati al titolo "I miei dispositivi" (su "Notifiche" aprivano il pannello)
    expect(readFileSync('src/components/DeviceManagementPanel.jsx', 'utf8')).toContain('onClick={toccaTitolo}');
    expect(readFileSync('src/components/ImpostazioniNotifiche.jsx', 'utf8')).not.toContain('onClick={toccaTitolo}');
  });
});
