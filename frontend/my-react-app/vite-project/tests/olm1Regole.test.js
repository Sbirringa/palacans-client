// tests/olm1Regole.test.js  [palacan-olm1]
// Regole dello sblocco delle sessioni incastrate (utils/sessioniIncastrate.js) e collegamenti in App e olmService.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  gestisciSessioneRotta, puoiAdesso, erroreDefinitivo, chiaveUsaEGettaSconosciuta, segnaleValidoPerMe,
  EVENTO_SESSIONE_ROTTA, PAUSA_SBLOCCO_MS, PAUSA_RIPARAZIONE_MS, _azzeraFreni,
} from '../src/utils/sessioniIncastrate';

const errOtk = new Error('OLM.BAD_MESSAGE_KEY_ID: sessione in entrata non creata: The pre-key message contained an unknown one-time key: AAAA');
const errChiave = new Error('OLM.BAD_MESSAGE_KEY_ID: bad message key id');

function chiamata(extra = {}) {
  const ripara = vi.fn(async () => {});
  const mandaSegnale = vi.fn(async () => true);
  const conferma = vi.fn();
  const registra = vi.fn();
  return {
    parametri: { errore: errOtk, io: 'pc', mittente: 'iphone', chiaveMittente: 'CHIAVE_X', ripara, mandaSegnale, conferma, registra, ...extra },
    ripara, mandaSegnale, conferma, registra,
  };
}

beforeEach(() => {
  localStorage.clear();
  _azzeraFreni();
});

describe('[palacan-olm1] quali errori', () => {
  it('definitivi: chiave usa e getta sconosciuta, BAD_MESSAGE_KEY_ID, non pre-key, OTK_MISMATCH', () => {
    expect(erroreDefinitivo(errOtk)).toBe(true);
    expect(erroreDefinitivo(errChiave)).toBe(true);
    expect(erroreDefinitivo(new Error('Messaggio Olm non decryptabile con sessioni esistenti e non è pre-key.'))).toBe(true);
    expect(erroreDefinitivo(Object.assign(new Error('x'), { code: 'OTK_MISMATCH' }))).toBe(true);
    expect(erroreDefinitivo(new Error('Failed to fetch'))).toBe(false);
    expect(erroreDefinitivo(null)).toBe(false);
    expect(chiaveUsaEGettaSconosciuta(errOtk)).toBe(true);
    expect(chiaveUsaEGettaSconosciuta(errChiave)).toBe(false);
  });
});

describe('[palacan-olm1] gestisciSessioneRotta', () => {
  it('chiave sconosciuta: ripara, manda il segnale, conferma il messaggio', async () => {
    const c = chiamata();
    const esito = await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    expect(esito).toEqual({ gestito: true, riparato: true, segnale: true, confermato: true });
    expect(c.ripara).toHaveBeenCalledTimes(1);
    expect(c.mandaSegnale).toHaveBeenCalledTimes(1);
    expect(c.conferma).toHaveBeenCalledTimes(1);
  });

  it('altro errore definitivo: niente riparazione delle chiavi, ma segnale e conferma', async () => {
    const c = chiamata({ errore: errChiave });
    const esito = await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    expect(c.ripara).not.toHaveBeenCalled();
    expect(esito.segnale).toBe(true);
    expect(esito.confermato).toBe(true);
  });

  it('errore di rete o simili: non tocca niente', async () => {
    const c = chiamata({ errore: new Error('Failed to fetch') });
    expect((await gestisciSessioneRotta(c.parametri)).gestito).toBe(false);
    expect(c.mandaSegnale).not.toHaveBeenCalled();
    expect(c.conferma).not.toHaveBeenCalled();
  });

  it('mai verso se stessi, mai senza mittente o chiave del dispositivo', async () => {
    for (const extra of [{ mittente: 'pc' }, { mittente: null }, { chiaveMittente: null }, { io: null }]) {
      const c = chiamata(extra);
      expect((await gestisciSessioneRotta(c.parametri)).gestito).toBe(false);
      expect(c.mandaSegnale).not.toHaveBeenCalled();
    }
  });

  it('freni: un segnale ogni 2 minuti per dispositivo, una riparazione ogni 10 minuti', async () => {
    const t0 = 5_000_000;
    const c = chiamata();
    await gestisciSessioneRotta({ ...c.parametri, adesso: t0 });
    await gestisciSessioneRotta({ ...c.parametri, adesso: t0 + 1000 });
    await gestisciSessioneRotta({ ...c.parametri, adesso: t0 + PAUSA_SBLOCCO_MS - 1 });
    expect(c.mandaSegnale).toHaveBeenCalledTimes(1);
    await gestisciSessioneRotta({ ...c.parametri, adesso: t0 + PAUSA_SBLOCCO_MS });
    expect(c.mandaSegnale).toHaveBeenCalledTimes(2);
    expect(c.ripara).toHaveBeenCalledTimes(1);
    await gestisciSessioneRotta({ ...c.parametri, adesso: t0 + PAUSA_RIPARAZIONE_MS });
    expect(c.ripara).toHaveBeenCalledTimes(2);
    // un altro dispositivo ha il suo freno
    const d = chiamata({ chiaveMittente: 'CHIAVE_Z' });
    await gestisciSessioneRotta({ ...d.parametri, adesso: t0 + 1 });
    expect(d.mandaSegnale).toHaveBeenCalledTimes(1);
  });

  it('i freni sopravvivono al ricaricamento della pagina (sul dispositivo)', async () => {
    expect(puoiAdesso('prova', 1000, 10_000)).toBe(true);
    _azzeraFreni(); // come una pagina nuova
    expect(puoiAdesso('prova', 1000, 10_500)).toBe(false);
    expect(puoiAdesso('prova', 1000, 11_000)).toBe(true);
  });

  it('segnale non partito: il messaggio NON si conferma (resta sul server, si riprova dopo)', async () => {
    const c = chiamata({ mandaSegnale: vi.fn(async () => false) });
    const esito = await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    expect(esito.segnale).toBe(false);
    expect(esito.confermato).toBe(false);
    expect(c.conferma).not.toHaveBeenCalled();
  });

  it('segnale gia\' partito da poco: i messaggi illeggibili successivi si confermano senza un altro segnale', async () => {
    const c = chiamata();
    await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    const d = chiamata();
    const esito = await gestisciSessioneRotta({ ...d.parametri, adesso: 2000 });
    expect(d.mandaSegnale).not.toHaveBeenCalled();
    expect(esito.confermato).toBe(true);
  });

  it('riparazione che fallisce: si va avanti con il segnale', async () => {
    const c = chiamata({ ripara: vi.fn(async () => { throw new Error('rete'); }) });
    const esito = await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    expect(esito.riparato).toBe(false);
    expect(esito.segnale).toBe(true);
  });

  it('il registro riceve solo parole fisse', async () => {
    const c = chiamata();
    await gestisciSessioneRotta({ ...c.parametri, adesso: 1000 });
    for (const [testo, numero] of c.registra.mock.calls) {
      expect(testo).not.toMatch(/iphone|pc|CHIAVE/);
      expect(numero === undefined || Number.isFinite(numero)).toBe(true);
    }
  });
});

describe('[palacan-olm1] segnale ricevuto', () => {
  it('vale solo se e\' il segnale giusto e per questo dispositivo', () => {
    const ok = { type: EVENTO_SESSIONE_ROTTA, content: { chiave_dispositivo: 'MIA' } };
    expect(segnaleValidoPerMe(ok, 'MIA')).toBe(true);
    expect(segnaleValidoPerMe(ok, 'ALTRA')).toBe(false);
    expect(segnaleValidoPerMe({ type: 'm.room_key', content: { chiave_dispositivo: 'MIA' } }, 'MIA')).toBe(false);
    expect(segnaleValidoPerMe(null, 'MIA')).toBe(false);
    expect(segnaleValidoPerMe(ok, null)).toBe(false);
  });
});

describe('[palacan-olm1] collegamenti', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  const olm = readFileSync('src/olmService.js', 'utf8');
  const buste = readFileSync('src/utils/busteSigillate.js', 'utf8');

  it('App: il segnale si riceve solo decifrato con Olm e verificato per questo dispositivo, poi si conferma', () => {
    const i = app.indexOf('if (eventType === EVENTO_SESSIONE_ROTTA) {');
    expect(i).toBeGreaterThan(0);
    const blocco = app.slice(i, app.indexOf('fine [palacan-olm1] ricezione', i));
    expect(blocco).toContain('olmService.decryptOlmEvent(');
    expect(blocco).toContain('segnaleValidoPerMe(segnale, miaChiave)');
    expect(blocco).toContain('olmService.ritiraPerSessioneRotta(');
    expect(blocco).toContain('ensureRoomKeyShared(aperta)');
    expect(blocco).toContain('sendAck(');
    // prima del ramo "mittente = io" e prima del filtro m.room_key
    expect(i).toBeLessThan(app.indexOf("if (eventType !== 'm.room_key') return;"));
  });

  it('App: dopo un messaggio illeggibile si chiama lo sblocco (riparazione, segnale in busta, conferma)', () => {
    const i = app.indexOf('await inFila(() => gestisciSessioneRotta({');  // [palacan-olm1c] in fila
    expect(i).toBeGreaterThan(app.indexOf('/* ── fine v1.11-AB ──'));
    const blocco = app.slice(i, app.indexOf('fine [palacan-olm1] invio', i));
    expect(blocco).toContain('segnaOtkDaSostituire(username)');
    expect(blocco).toContain('await checkKeysHealth()');
    expect(blocco).toContain('olmService.cifraSegnaleSessioneRotta(');
    expect(blocco).toContain('inviaChiaveDiStanza(username, token, {');
    expect(blocco).toContain('eventType: EVENTO_SESSIONE_ROTTA');
    expect(blocco).toContain('dispositivo: cifrato.deviceId');
  });

  it('il segnale viaggia solo in busta sigillata (mai in chiaro al server)', () => {
    expect(buste).toContain("TIPI_IN_BUSTA.add('palacan.sessione_rotta')");
    expect(buste).toContain("TIPI_SIGILLATI.add('palacan.sessione_rotta')");
    expect(buste).not.toMatch(/TIPI_DA_ME = new Set\(\[[^\]]*sessione_rotta/); // mai dai propri dispositivi
  });

  it('olmService: il segnale parte sempre su una sessione nuova e il salvataggio fallito non cambia la memoria', () => {
    const i = olm.indexOf('export async function cifraSegnaleSessioneRotta(');
    const f = olm.slice(i, olm.indexOf('\n}\n', i));
    expect(f).toContain('session.create_outbound(account, bundle.identity_key, bundle.one_time_key)');
    expect(f).toContain('prependSessionForPeer(sessions, chiaveSessioni, session)');
    expect(f).toContain('scriviRitirate(io, mappa)');
    expect(olm).toContain("if (!salvato) {\n      registraOlm('account: salvataggio NON riuscito');");
  });
});
