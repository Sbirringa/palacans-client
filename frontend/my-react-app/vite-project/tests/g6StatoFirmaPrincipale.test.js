// tests/g6StatoFirmaPrincipale.test.js  [palacan-g6stato]
//
// G6: lo stato del gruppo firmato anche con la CHIAVE PRINCIPALE dell'autore. Prima, se il dispositivo che l'aveva scritto
// non era piu' attivo (cambio di telefono, ripristino, revoca, scadenza dopo 30 giorni), chi non ne aveva gia' una copia
// verificata lo rifiutava per sempre: gruppo bloccato. Ogni prova di sicurezza e' un attacco che deve restare respinto.
// Firme ed25519 vere (Node) per i dispositivi e per le chiavi principali; la parte ML-DSA-65 qui e' finta (la verifica
// ibrida vera e' del modulo Rust, provata in firmaIbrida). Server finto con la regola del backend (versione attesa, 409).
import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto, generateKeyPairSync, sign, verify, createHash } from 'node:crypto';

const { disco } = vi.hoisted(() => ({ disco: new Map() }));
vi.mock('../src/crypto/olm.js', () => ({ default: { Utility: class { ed25519_verify() { throw new Error('non usato nei test'); } free() {} } } }));
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, n) => (disco.has(`${u}|${n}`) ? JSON.parse(JSON.stringify(disco.get(`${u}|${n}`))) : null)),
}));
vi.mock('../src/apiService', () => ({ getRoomState: vi.fn(), putRoomState: vi.fn(), queryMatrixKeys: vi.fn(), getDispositiviDi: vi.fn() }));
import { confermaSegreto, nuovoSegretoStanza, dimenticaSegreti } from '../src/utils/segretiStanze';
import { dimenticaNomi } from '../src/utils/nomiStanze';
import {
  cifraStato, decifraStato, sincronizzaStatoGruppo, statoConosciuto, statoValido, dimenticaStati, canonico, _dimenticaRiletture,
} from '../src/utils/statoGruppo';
import { unisciStatiGruppi, statoMigliore } from '../src/utils/unioneStatiGruppi';
import { unisciBundle } from '../src/utils/backupUnito';
import { importaDatiPersonali, esportaDatiPersonali } from '../src/utils/datiPersonali';

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

const chiavi = new Map();
function coppia() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pub = publicKey.export({ format: 'jwk' }).x;
  chiavi.set(pub, publicKey);
  return { pub, firma: (testo) => sign(null, Buffer.from(testo), privateKey).toString('base64') };
}
const verificaEd = (k, testo, f) => {
  const p = chiavi.get(k);
  try {
    return Boolean(p) && verify(null, Buffer.from(testo), p, Buffer.from(String(f), 'base64'));
  } catch (_) {
    return false;
  }
};

const attivi = new Set();  // "utente|chiave di firma del dispositivo" dei dispositivi ancora attivi
const principali = new Map();  // utente -> chiave principale come la consegna fiduciaContatti (autofirma gia' controllata)
function persona(nome, { conPrincipale = true } = {}) {
  const disp = coppia();
  attivi.add(`${nome}|${disp.pub}`);
  let principale = null;
  if (conPrincipale) {
    const k = coppia();
    principale = { ed: k.pub, pq: `pq-${nome}`, impronta: createHash('sha256').update(k.pub).digest('hex'), firma: k.firma };
    principali.set(nome, { ed: principale.ed, pq: principale.pq, impronta: principale.impronta });
  }
  return { nome, chiave: disp.pub, firmatore: disp.firma, principale };
}
const firmaPrincipaleDi = (p) => (p && p.principale
  ? (testo) => { const fe = p.principale.firma(testo); return { q: p.principale.impronta, fe, fq: `fq:${fe}` }; }
  : () => null);
const verificaPrincipale = (pr, testo, f) => verificaEd(pr.ed, testo, f.fe) && f.fq === `fq:${f.fe}`;
const chiavePubblicata = async (u, k) => attivi.has(`${u}|${k}`);
const principaleAutore = async (u) => principali.get(u) || null;
const scaduto = (p) => attivi.delete(`${p.nome}|${p.chiave}`);  // telefono cambiato, revocato o scaduto dopo 30 giorni

const STANZA = 'stanza-g6';
let segreto;
let server;
let alice;
let bob;
let carol;
const leggi = async () => ({ stato: server.stato, versione: server.versione });
const scrivi = async (stanza, gettone, stato, attesa) => {
  if (attesa !== server.versione) throw Object.assign(new Error('conflitto'), { status: 409 });
  server.stato = stato;
  server.versione += 1;
  return { versione: server.versione };
};
const da = (p) => ({
  roomId: STANZA, io: p.nome, token: 't', firmatore: p.firmatore, miaChiave: p.chiave, leggi, scrivi, verifica: verificaEd,
  chiavePubblicata, principaleAutore, verificaPrincipale, firmaPrincipale: firmaPrincipaleDi(p),
  improntaPrincipale: () => (p.principale ? p.principale.impronta : null), ruota: vi.fn(async () => false),
});
const utenti = (nomi) => Object.assign(nomi.map((n) => ({ username: n })), { creatore: 'alice' });
const tutti = utenti(['alice', 'bob', 'carol']);
const sincronizza = (p, chi = tutti) => sincronizzaStatoGruppo({ ...da(p), utenti: chi });
const nuovoDispositivo = () => dimenticaStati();  // niente in memoria (il disco lo decide ogni prova)
const sulServer = async (c) => { server.stato = await cifraStato(segreto, STANZA, c); server.versione = c.versione; };
const dalServer = () => decifraStato(segreto, STANZA, server.stato);
const aspettaSalvataggio = () => new Promise((ok) => setTimeout(ok, 400));

// Stato firmato a mano (come lo scriverebbe il dispositivo dell'autore): prima la chiave principale, poi il dispositivo.
function statoFirmato(autore, campi, { conPrincipale = true } = {}) {
  const c = { v: 1, stanza: STANZA, creatore: 'alice', nome: null, autore: autore.nome, chiave_firma: autore.chiave, modificato_il: '2026-12-14T20:00:00.000Z', ...campi };
  c.membri = [...c.membri].sort();
  if (conPrincipale && autore.principale) c.firma_principale = firmaPrincipaleDi(autore)(canonico(c));
  c.firma = autore.firmatore(canonico(c));
  return c;
}
const v1 = (autore = null, opzioni) => statoFirmato(autore || alice, { versione: 1, membri: ['alice', 'bob', 'carol'], ingressi: { alice: 1, bob: 1, carol: 1 } }, opzioni);

beforeEach(() => {
  dimenticaStati(); dimenticaSegreti(); dimenticaNomi(); disco.clear(); localStorage.clear();
  attivi.clear(); principali.clear();
  server = { stato: null, versione: 0 };
  segreto = nuovoSegretoStanza();
  confermaSegreto(STANZA, segreto, 'v'.repeat(64));
  alice = persona('alice'); bob = persona('bob'); carol = persona('carol');
});

describe('G6 - il blocco riprodotto', () => {
  it('il dispositivo che ha scritto lo stato non e\' piu\' attivo: chi arriva dopo lo legge lo stesso', async () => {
    expect(await sincronizza(alice)).toBe(true);
    expect((await dalServer()).firma_principale.q).toBe(alice.principale.impronta);
    scaduto(alice);
    nuovoDispositivo();  // bob su un telefono nuovo: nessuna copia verificata
    expect(await sincronizza(bob)).toBe(true);
    expect(statoConosciuto(STANZA)).toMatchObject({ creatore: 'alice', versione: 1 });
    expect(server.versione).toBe(1);  // niente riscritture: lo stato ha gia' la firma principale
  });

  it('senza firma principale (dispositivo da approvare, app di prima): regole di prima, compreso il blocco', async () => {
    const senza = { ...alice, principale: null };
    expect(await sincronizza(senza)).toBe(true);
    expect((await dalServer()).firma_principale).toBeUndefined();
    const lettore = { ...carol, principale: null };
    nuovoDispositivo();
    expect(await sincronizza(lettore)).toBe(true);  // dispositivo di alice ancora attivo
    scaduto(alice);
    nuovoDispositivo();
    expect(await sincronizza(lettore)).toBe(false);
  });
});

describe('G6 - attacchi che restano respinti', () => {
  it('firma principale di un\'altra persona (o falsa con l\'impronta giusta): respinto', async () => {
    const mallory = persona('mallory');
    await sulServer(statoFirmato(alice, { versione: 1, membri: ['alice', 'bob'], ingressi: { alice: 1, bob: 1 } }, { conPrincipale: false }));
    const c = await dalServer();
    c.firma_principale = firmaPrincipaleDi(mallory)(canonico((({ firma, ...r }) => r)(c)));
    delete c.firma;
    c.firma = alice.firmatore(canonico(c));
    await sulServer(c);
    scaduto(alice);
    expect(await sincronizza(bob, utenti(['alice', 'bob']))).toBe(false);

    const d = statoFirmato(alice, { versione: 1, membri: ['alice', 'bob'], ingressi: { alice: 1, bob: 1 } }, { conPrincipale: false });
    delete d.firma;
    const fe = mallory.principale.firma(canonico(d));
    d.firma_principale = { q: alice.principale.impronta, fe, fq: `fq:${fe}` };
    d.firma = alice.firmatore(canonico(d));
    await sulServer(d);
    nuovoDispositivo();
    expect(await sincronizza(bob, utenti(['alice', 'bob']))).toBe(false);
  });

  it('contenuto cambiato dopo la firma principale: respinto; firma del dispositivo rotta: respinto', async () => {
    const vero = v1();
    const alterato = { ...vero, membri: ['alice', 'bob', 'carol', 'mallory'], ingressi: { ...vero.ingressi, mallory: 1 } };
    delete alterato.firma;
    alterato.firma = alice.firmatore(canonico(alterato));  // anche rifirmato dal dispositivo: la firma principale non regge
    await sulServer(alterato);
    scaduto(alice);
    expect(await sincronizza(bob)).toBe(false);

    attivi.add(`alice|${alice.chiave}`);
    await sulServer({ ...v1(), firma: alice.firmatore('un altro testo') });
    nuovoDispositivo();
    expect(await sincronizza(bob)).toBe(false);
  });

  it('un membro (non creatore) rinomina con firme valide: respinto dalle regole della modifica', async () => {
    await sulServer(v1());
    expect(await sincronizza(carol)).toBe(true);
    await sulServer(statoFirmato(bob, { versione: 2, nome: 'Rinomina abusiva', membri: ['alice', 'bob', 'carol'], ingressi: { alice: 1, bob: 1, carol: 1 } }));
    expect(await sincronizza(carol)).toBe(false);
    expect(statoConosciuto(STANZA).nome).toBeNull();
  });

  it('la firma del dispositivo copre la firma principale: un\'app di prima verifica come sempre, toglierla rompe tutto', async () => {
    const c = v1();
    const comePrima = { verifica: verificaEd, chiavePubblicata, io: 'bob', ibrido: () => 'ammessa' };
    expect(await statoValido(c, null, STANZA, comePrima)).toBe(true);
    const { firma_principale, ...senza } = c;
    expect(firma_principale).toBeTruthy();
    expect(await statoValido(senza, null, STANZA, comePrima)).toBe(false);
  });
});

describe('G6 - migrazione dei gruppi esistenti', () => {
  it('stato valido senza firma principale: lo riscrive una volta chi ce l\'ha, poi nessuno lo tocca piu\'', async () => {
    await sulServer(v1(alice, { conPrincipale: false }));
    expect(await sincronizza(bob)).toBe(true);
    expect(server.versione).toBe(2);
    const v2 = await dalServer();
    expect(v2).toMatchObject({ autore: 'bob', creatore: 'alice', membri: ['alice', 'bob', 'carol'] });
    expect(v2.firma_principale.q).toBe(bob.principale.impronta);
    expect(await sincronizza(bob)).toBe(true);
    nuovoDispositivo();
    expect(await sincronizza(carol)).toBe(true);
    expect(server.versione).toBe(2);
    scaduto(alice); scaduto(bob);
    nuovoDispositivo();
    expect(await sincronizza(carol)).toBe(true);  // gli autori non hanno piu' i dispositivi di allora
  });

  it('firma principale che non riesce: un solo tentativo, niente riscritture a ripetizione', async () => {
    await sulServer(v1(alice, { conPrincipale: false }));
    const rotto = { ...bob, principale: { ...bob.principale } };
    const dip = { ...da(rotto), firmaPrincipale: () => null };
    for (let i = 0; i < 3; i += 1) await sincronizzaStatoGruppo({ ...dip, utenti: tutti });
    expect(server.versione).toBe(2);
  });
});

describe('G6 - stati verificati nel backup', () => {
  it('copia verificata arrivata dal backup dopo l\'avvio: il gruppo bloccato si sblocca per tutti', async () => {
    await sulServer(v1(alice, { conPrincipale: false }));
    scaduto(alice);
    expect(await sincronizza(bob)).toBe(false);  // bloccato
    disco.set('bob|stati_gruppi', { [STANZA]: await dalServer() });  // portata dal backup di un mio altro dispositivo
    _dimenticaRiletture();
    expect(await sincronizza(bob)).toBe(true);
    expect(server.versione).toBe(2);
    expect((await dalServer()).firma_principale.q).toBe(bob.principale.impronta);
    nuovoDispositivo();
    expect(await sincronizza(carol)).toBe(true);
  });

  it('una copia "dal backup" con un altro creatore, o di un altro gruppo, non sblocca niente', async () => {
    await sulServer(v1(alice, { conPrincipale: false }));
    scaduto(alice);
    const vera = await dalServer();
    disco.set('bob|stati_gruppi', { [STANZA]: { ...vera, creatore: 'mallory' } });
    expect(await sincronizza(bob)).toBe(false);
    nuovoDispositivo();
    disco.set('bob|stati_gruppi', { [STANZA]: { ...vera, stanza: 'altra' } });
    expect(await sincronizza(bob)).toBe(false);
    expect(server.versione).toBe(1);
  });

  it('il salvataggio non cancella gli stati arrivati dal backup; un gruppo da cui si e\' tolti sparisce', async () => {
    await sulServer(v1());
    expect(await sincronizza(bob)).toBe(true);
    const altro = statoFirmato(alice, { stanza: 'altro', versione: 4, membri: ['alice', 'bob'], ingressi: { alice: 1, bob: 1 } });
    disco.set('bob|stati_gruppi', { altro });
    await sulServer(statoFirmato(alice, { versione: 2, membri: ['alice', 'carol'], ingressi: { alice: 1, carol: 1 } }));  // alice toglie bob
    await sincronizza(bob);
    await aspettaSalvataggio();
    const salvati = disco.get('bob|stati_gruppi');
    expect(salvati.altro.versione).toBe(4);
    expect(salvati[STANZA]).toBeUndefined();
  });

  it('unione: per gruppo il piu\' recente, a parita\' il locale, mai un altro creatore o un altro gruppo', () => {
    const s = (stanza, versione, creatore = 'alice') => ({ v: 1, stanza, versione, creatore, membri: ['alice', 'bob'] });
    expect(statoMigliore(s('g', 3), s('g', 2), 'g').versione).toBe(3);
    expect(statoMigliore(s('g', 2), s('g', 3), 'g').versione).toBe(3);
    expect(statoMigliore(s('g', 5, 'mallory'), s('g', 2), 'g').versione).toBe(2);
    expect(statoMigliore(s('altra', 5), s('g', 2), 'g').versione).toBe(2);
    expect(unisciStatiGruppi({ g: s('g', 3), h: s('h', 1), x: 'rotto' }, { g: s('g', 2) })).toEqual({ g: s('g', 3), h: s('h', 1) });
    const u = unisciBundle({ datiPersonali: { v: 1, stati_gruppi: { g: s('g', 4) } } }, { datiPersonali: { v: 1, stati_gruppi: { g: s('g', 2), h: s('h', 1) } } });
    expect(u.datiPersonali.stati_gruppi).toEqual({ g: s('g', 4), h: s('h', 1) });
  });

  it('dati personali: gli stati entrano nel backup e al ripristino vince il piu\' recente', async () => {
    const s = (stanza, versione) => ({ v: 1, stanza, versione, creatore: 'alice', membri: ['alice', 'bob'] });
    disco.set('alice|stati_gruppi', { g: s('g', 2) });
    await importaDatiPersonali('alice', { stati_gruppi: { g: s('g', 5), h: s('h', 1) } });
    expect(disco.get('alice|stati_gruppi')).toEqual({ g: s('g', 5), h: s('h', 1) });
    expect((await esportaDatiPersonali('alice')).stati_gruppi.g.versione).toBe(5);
  });
});

describe('G6 - collegamenti (eccezione mirata approvata nel crypto layer)', () => {
  it('statoGruppo, datiPersonali e backupUnito', () => {
    const sg = readFileSync('src/utils/statoGruppo.js', 'utf8');
    for (const pezzo of [
      'aggiungiFirmaPrincipale(contenuto, dip);',
      'if (!(await firmaPrincipaleRegge(contenuto, principaleAutore, verificaPrincipale))) {',
      '&& !daFirmareConPrincipale(contenuto, io, dip)',
      'await dalDiscoSeServe(dip.io, roomId, contenuto);',
      "const CONTESTO_STATO = 'stato-gruppo';",
    ]) expect(sg).toContain(pezzo);
    expect(readFileSync('src/utils/datiPersonali.js', 'utf8')).toContain('VOCI_DATI_PERSONALI.push(VOCE_STATI_GRUPPI);');
    expect(readFileSync('src/utils/backupUnito.js', 'utf8')).toContain('else if (voce === VOCE_STATI_GRUPPI) dati[voce] = unisciStatiGruppi(a, b);');
  });
});
