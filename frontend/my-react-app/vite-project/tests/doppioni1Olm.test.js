// tests/doppioni1Olm.test.js  [palacan-doppioni1]
//
// Con la crittografia vera (vodozemac): lo stesso messaggio Olm consegnato due volte. La seconda copia non si puo' piu'
// aprire (la chiave che lo apriva e' consumata): deve uscire come DOPPIONE, senza toccare la sessione buona, e i
// messaggi dopo devono continuare a leggersi. Un messaggio davvero illeggibile (chiave di un altro) NON e' un doppione.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import Olm from '../src/crypto/olm.js';

vi.mock('../src/apiService.js', () => ({
  getKeyBundle: vi.fn(),
}));

import {
  initOlm,
  createOlmAccount,
  generateAndGetOTKs,
  decryptOlmEvent,
  sessioneDaUsare,
} from '../src/olmService.js';

beforeEach(async () => {
  localStorage.clear();
  vi.clearAllMocks();
  await initOlm();
});

const chiavi = (account) => JSON.parse(account.identity_keys()).curve25519;
const idSessione = (s) => (s ? s.session_id() : null);

describe('doppioni1 - lo stesso messaggio Olm due volte', () => {
  it('pre-key consegnato due volte: la seconda copia e\' un doppione; la sessione resta e il messaggio dopo si legge', async () => {
    const alice = createOlmAccount('alice_dop1');
    const bob = createOlmAccount('bob_dop1');
    const otk = Object.values(generateAndGetOTKs(alice, 'alice_dop1', 1))[0];
    const sessioneBob = new Olm.Session();
    sessioneBob.create_outbound(bob, chiavi(alice), otk);
    const m1 = sessioneBob.encrypt('uno');
    const m2 = sessioneBob.encrypt('due');

    const sessions = {};
    const base = { account: alice, username: 'alice_dop1', senderUsername: 'bob_dop1', senderIdentityKey: chiavi(bob), sessions, token: 't' };

    expect((await decryptOlmEvent({ ...base, messageType: m1.type, messageBody: m1.body })).plaintext).toBe('uno');
    await expect(decryptOlmEvent({ ...base, messageType: m1.type, messageBody: m1.body })).rejects.toMatchObject({ code: 'OLM_DOPPIONE' });
    expect(sessions.bob_dop1, 'la sessione buona e\' stata toccata').toBeTruthy();
    expect((await decryptOlmEvent({ ...base, messageType: m2.type, messageBody: m2.body })).plaintext).toBe('due');
  });

  it('messaggio normale (non pre-key) consegnato due volte: doppione, e la sessione NON viene ritirata dall\'invio', async () => {
    const alice = createOlmAccount('alice_dop2');
    const bob = createOlmAccount('bob_dop2');
    const otk = Object.values(generateAndGetOTKs(alice, 'alice_dop2', 1))[0];
    const sessioneBob = new Olm.Session();
    sessioneBob.create_outbound(bob, chiavi(alice), otk);
    const m1 = sessioneBob.encrypt('ciao');

    const sessions = {};
    const base = { account: alice, username: 'alice_dop2', senderUsername: 'bob_dop2', senderIdentityKey: chiavi(bob), sessions, token: 't' };
    await decryptOlmEvent({ ...base, messageType: m1.type, messageBody: m1.body });

    // Alice risponde: da qui Bob scrive con messaggi normali (tipo 1)
    const sessioneAlice = [].concat(sessions.bob_dop2)[0];
    const risposta = sessioneAlice.encrypt('risposta');
    expect(sessioneBob.decrypt(risposta.type, risposta.body)).toBe('risposta');
    const m3 = sessioneBob.encrypt('tre');
    const m4 = sessioneBob.encrypt('quattro');
    expect(m3.type).toBe(1);

    expect((await decryptOlmEvent({ ...base, messageType: m3.type, messageBody: m3.body })).plaintext).toBe('tre');
    const prima = idSessione(sessioneDaUsare('alice_dop2', 'bob_dop2', [].concat(sessions.bob_dop2)));
    await expect(decryptOlmEvent({ ...base, messageType: m3.type, messageBody: m3.body })).rejects.toMatchObject({ code: 'OLM_DOPPIONE' });
    expect(idSessione(sessioneDaUsare('alice_dop2', 'bob_dop2', [].concat(sessions.bob_dop2)))).toBe(prima);
    expect((await decryptOlmEvent({ ...base, messageType: m4.type, messageBody: m4.body })).plaintext).toBe('quattro');
  });

  it('un messaggio davvero illeggibile (chiave usa e getta di un altro) NON e\' un doppione', async () => {
    const alice = createOlmAccount('alice_dop3');
    const bob = createOlmAccount('bob_dop3');
    const estraneo = createOlmAccount('estraneo_dop3');
    const sbagliata = new Olm.Session();
    sbagliata.create_outbound(bob, chiavi(alice), chiavi(estraneo));
    const illeggibile = sbagliata.encrypt('mai');
    const base = { account: alice, username: 'alice_dop3', senderUsername: 'bob_dop3', senderIdentityKey: chiavi(bob), sessions: {}, token: 't' };
    let errore = null;
    try {
      await decryptOlmEvent({ ...base, messageType: illeggibile.type, messageBody: illeggibile.body });
    } catch (e) {
      errore = e;
    }
    expect(errore).toBeTruthy();
    expect(errore.code).not.toBe('OLM_DOPPIONE');
    // e anche riprovato resta "illeggibile", non diventa un doppione (non e' mai stato aperto)
    await expect(decryptOlmEvent({ ...base, messageType: illeggibile.type, messageBody: illeggibile.body })).rejects.not.toMatchObject({ code: 'OLM_DOPPIONE' });
  });

  it('collegamenti: il controllo del doppione viene PRIMA di ogni altra decisione nel catch di decryptOlmEvent', () => {
    const testo = readFileSync('src/olmService.js', 'utf8');
    const doppione = testo.indexOf('if (messaggioGiaAperto(username, improntaMessaggio)) throw erroreDoppione();');
    expect(doppione).toBeGreaterThan(0);
    expect(doppione).toBeLessThan(testo.indexOf('if (numericType !== 0 && isStaleSessionError(e)) {'));
    expect(testo.split('segnaMessaggioAperto(username, improntaMessaggio);').length - 1).toBe(2);
    const sblocco = readFileSync('src/utils/sessioniIncastrate.js', 'utf8');
    expect(sblocco.indexOf('if (eDoppione(errore)) {')).toBeLessThan(sblocco.indexOf('if (!erroreDefinitivo(errore)'));
  });
});
