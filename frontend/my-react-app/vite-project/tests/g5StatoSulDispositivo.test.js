// tests/g5StatoSulDispositivo.test.js  [palacan-g5stato]
//
// G5: l'ultimo stato valido di ogni gruppo resta sul dispositivo. Dopo un ricaricamento il server non puo' riproporre uno
// stato piu' vecchio o diverso alla stessa versione, ne' cambiare il creatore; le modifiche fatte mentre si era via
// valgono con le regole del primo stato visto (come prima); chi torna non cambia il segreto per uscite gia' gestite.
import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto, generateKeyPairSync, sign, verify } from 'node:crypto';

const { disco } = vi.hoisted(() => ({ disco: new Map() }));
vi.mock('../src/crypto/olm.js', () => ({ default: { Utility: class { ed25519_verify() { throw new Error('non usato nei test'); } free() {} } } }));
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, n) => (disco.has(`${u}|${n}`) ? JSON.parse(JSON.stringify(disco.get(`${u}|${n}`))) : null)),
}));
vi.mock('../src/apiService', () => ({ getRoomState: vi.fn(), putRoomState: vi.fn(), queryMatrixKeys: vi.fn() }));
import { confermaSegreto, nuovoSegretoStanza, dimenticaSegreti } from '../src/utils/segretiStanze';
import { dimenticaNomi } from '../src/utils/nomiStanze';
import { cifraStato, sincronizzaStatoGruppo, statoConosciuto, dimenticaStati, canonico } from '../src/utils/statoGruppo';

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

const chiaviPubbliche = new Map();
const pubblicate = new Set();
function persona(nome) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const chiave = publicKey.export({ format: 'jwk' }).x;
  chiaviPubbliche.set(chiave, publicKey);
  pubblicate.add(`${nome}|${chiave}`);
  return { nome, chiave, firmatore: (testo) => sign(null, Buffer.from(testo), privateKey).toString('base64') };
}
const verifica = (chiave, testo, firma) => {
  const k = chiaviPubbliche.get(chiave);
  return Boolean(k) && verify(null, Buffer.from(testo), k, Buffer.from(firma, 'base64'));
};
const chiavePubblicata = async (utente, chiave) => pubblicate.has(`${utente}|${chiave}`);

const STANZA = 'stanza-g5';
let segreto;
let alice;
let bob;
let server;
let ruota;
const leggi = async () => ({ stato: server.stato, versione: server.versione });
const scrivi = async (stanza, gettone, stato, attesa) => {
  if (attesa !== server.versione) throw Object.assign(new Error('conflitto'), { status: 409 });
  server.stato = stato;
  server.versione += 1;
  return { versione: server.versione };
};
const utenti = (nomi) => Object.assign(nomi.map((n) => ({ username: n })), { creatore: 'alice' });
const da = (p) => ({ roomId: STANZA, io: p.nome, token: 't', firmatore: p.firmatore, miaChiave: p.chiave, leggi, scrivi, verifica, chiavePubblicata, ruota });
const aspettaSalvataggio = () => new Promise((ok) => setTimeout(ok, 400));

// Stato firmato a mano dall'autore (come lo scriverebbe il suo dispositivo).
function stato(autore, campi) {
  const c = { v: 1, stanza: STANZA, creatore: 'alice', nome: null, autore: autore.nome, chiave_firma: autore.chiave, modificato_il: '2026-12-13T20:00:00.000Z', ...campi };
  c.membri = [...c.membri].sort();
  c.firma = autore.firmatore(canonico(c));
  return c;
}
async function sulServer(contenuto) {
  server.stato = await cifraStato(segreto, STANZA, contenuto);
  server.versione = contenuto.versione;
}
function salvatoPer(nome, contenuto) {
  disco.set(`${nome}|stati_gruppi`, { [STANZA]: JSON.parse(JSON.stringify(contenuto)) });
}

describe('G5 - stato del gruppo salvato sul dispositivo', () => {
  beforeEach(() => {
    dimenticaStati(); dimenticaSegreti(); dimenticaNomi(); disco.clear();
    server = { stato: null, versione: 0 };
    segreto = nuovoSegretoStanza();
    confermaSegreto(STANZA, segreto, 'v'.repeat(64));
    alice = persona('alice'); bob = persona('bob');
    ruota = vi.fn(async () => false);
  });

  const v1 = () => stato(alice, { versione: 1, membri: ['alice', 'bob', 'carol'], ingressi: { alice: 1, bob: 1, carol: 1 } });

  it('lo stato valido si salva sul dispositivo (solo i gruppi in cui si e\' dentro)', async () => {
    await sulServer(v1());
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(true);
    await aspettaSalvataggio();
    expect(disco.get('bob|stati_gruppi')[STANZA].versione).toBe(1);
  });

  it('dopo un ricaricamento: il server non puo\' riproporre uno stato piu\' vecchio (rollback)', async () => {
    const vecchio = v1();
    const nuovo = stato(alice, { versione: 2, membri: ['alice', 'bob'], ingressi: { alice: 1, bob: 1 } });  // carol tolta
    salvatoPer('bob', nuovo);
    await sulServer(vecchio);  // il server rimette carol
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(false);
    expect(statoConosciuto(STANZA)).toBe(null);
  });

  it('dopo un ricaricamento: stessa versione ma contenuto diverso (fork) respinto; uguale accettato', async () => {
    const mio = v1();
    salvatoPer('bob', mio);
    await sulServer(stato(alice, { versione: 1, membri: ['alice', 'bob', 'mallory'], ingressi: { alice: 1, bob: 1, mallory: 1 } }));
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'mallory']) })).toBe(false);
    dimenticaStati();
    await sulServer(mio);
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(true);
    expect(statoConosciuto(STANZA).versione).toBe(1);
  });

  it('dopo un ricaricamento: il creatore non si puo\' cambiare', async () => {
    salvatoPer('bob', v1());
    await sulServer(stato(bob, { versione: 3, creatore: 'bob', membri: ['alice', 'bob', 'carol'], ingressi: { alice: 1, bob: 1, carol: 1 } }));
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(false);
  });

  it('piu\' passi fatti mentre si era via: accettati come primo stato visto, e chi torna NON cambia il segreto', async () => {
    salvatoPer('bob', v1());
    // v2: alice (creatrice) toglie carol; v3: bob da un altro dispositivo aggiunge dave. Il server ha solo la v3.
    const v3 = stato(bob, { versione: 3, membri: ['alice', 'bob', 'dave'], ingressi: { alice: 1, bob: 1, dave: 3 } });
    await sulServer(v3);
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'dave']) })).toBe(true);
    expect(statoConosciuto(STANZA).versione).toBe(3);
    await new Promise((ok) => setTimeout(ok, 20));
    expect(ruota).not.toHaveBeenCalled();
  });

  it('nella stessa sessione (stato visto dal server) l\'uscita di qualcuno fa ancora cambiare il segreto', async () => {
    await sulServer(v1());
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(true);
    await sulServer(stato(alice, { versione: 2, membri: ['alice', 'bob'], ingressi: { alice: 1, bob: 1 } }));
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob']) })).toBe(true);
    await new Promise((ok) => setTimeout(ok, 20));
    expect(ruota).toHaveBeenCalledTimes(1);
  });

  it('salvato ma non ancora confermato dal server: per l\'app non e\' ancora noto', async () => {
    salvatoPer('bob', v1());
    const giu = async () => { throw new Error('rete'); };
    expect(await sincronizzaStatoGruppo({ ...da(bob), leggi: giu, utenti: utenti(['alice', 'bob', 'carol']) })).toBe(false);
    expect(statoConosciuto(STANZA)).toBe(null);
    await sulServer(v1());
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(true);
    expect(statoConosciuto(STANZA).versione).toBe(1);
  });

  it('salvato rovinato o di un altro gruppo: ignorato, si va avanti come prima', async () => {
    disco.set('bob|stati_gruppi', { [STANZA]: { v: 1, stanza: 'altra', versione: 9, membri: ['bob'] }, x: 'rotto' });
    await sulServer(v1());
    expect(await sincronizzaStatoGruppo({ ...da(bob), utenti: utenti(['alice', 'bob', 'carol']) })).toBe(true);
    expect(statoConosciuto(STANZA).versione).toBe(1);
  });

  it('collegamenti nel codice', () => {
    const sg = readFileSync('src/utils/statoGruppo.js', 'utf8');
    expect(sg).toContain("leggiDatoG5(chi, 'stati_gruppi')");
    expect(sg).toContain('await caricaStatiSalvati(dip.io);');
    expect(sg).toContain('if (valido && !precedenteDalDisco) ruotaSeTolti(');
  });
});
