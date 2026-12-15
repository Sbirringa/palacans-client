// tests/olm3NonButtare.test.js  [palacan-olm3]
//
// 10/12: dopo un messaggio pre-key illeggibile (chiave usa e getta sconosciuta o gia' usata: es. lo stesso messaggio
// consegnato due volte, o uno partito con una chiave che qui non c'e' piu') l'app buttava TUTTE le sessioni con quella
// persona, anche quella buona appena nata. I messaggi successivi dell'altro (ancora pre-key, stessa chiave usa e getta,
// gia' consumata qui) diventavano illeggibili a cascata: "chiave sconosciuta: gia' usata qui". Ora:
//   - un pre-key illeggibile non tocca le sessioni;
//   - la "sessione incastrata" (dropStaleSessionForPeer) ritira dall'invio ma lascia decifrare.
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
  dropStaleSessionForPeer,
  sessioneDaUsare,
} from '../src/olmService.js';

beforeEach(async () => {
  localStorage.clear();
  vi.clearAllMocks();
  await initOlm();
});

function chiavi(account) {
  return JSON.parse(account.identity_keys()).curve25519;
}

describe('olm3 - un pre-key illeggibile non butta la sessione buona', () => {
  it('dopo un messaggio con una chiave usa e getta sconosciuta, il messaggio successivo sulla sessione buona si legge', async () => {
    const alice = createOlmAccount('alice_olm3');
    const bob = createOlmAccount('bob_olm3');
    const estraneo = createOlmAccount('estraneo_olm3');
    const otk = Object.values(generateAndGetOTKs(alice, 'alice_olm3', 1))[0];

    const buona = new Olm.Session();
    buona.create_outbound(bob, chiavi(alice), otk);
    const m1 = buona.encrypt('uno');
    const m2 = buona.encrypt('due');  // ancora pre-key: Bob non ha ricevuto risposta

    // una sessione di Bob partita con una chiave usa e getta che Alice NON ha (es. account ripristinato altrove)
    const sbagliata = new Olm.Session();
    sbagliata.create_outbound(bob, chiavi(alice), chiavi(estraneo));
    const illeggibile = sbagliata.encrypt('mai');

    const sessions = {};
    const base = { account: alice, username: 'alice_olm3', senderUsername: 'bob_olm3', senderIdentityKey: chiavi(bob), sessions, token: 't' };

    expect((await decryptOlmEvent({ ...base, messageType: m1.type, messageBody: m1.body })).plaintext).toBe('uno');
    await expect(decryptOlmEvent({ ...base, messageType: illeggibile.type, messageBody: illeggibile.body })).rejects.toThrow();
    expect(sessions.bob_olm3, 'la sessione buona e\' stata buttata').toBeTruthy();
    expect(m2.type).toBe(0);
    expect((await decryptOlmEvent({ ...base, messageType: m2.type, messageBody: m2.body })).plaintext).toBe('due');
  });

  it('sessione incastrata: ritirata dall\'invio ma ancora buona per decifrare', async () => {
    const alice = createOlmAccount('alice_olm3b');
    const bob = createOlmAccount('bob_olm3b');
    const otk = Object.values(generateAndGetOTKs(alice, 'alice_olm3b', 1))[0];
    const sessioneBob = new Olm.Session();
    sessioneBob.create_outbound(bob, chiavi(alice), otk);
    const m1 = sessioneBob.encrypt('prima');
    const m2 = sessioneBob.encrypt('dopo il ritiro');

    const sessions = {};
    const base = { account: alice, username: 'alice_olm3b', senderUsername: 'bob_olm3b', senderIdentityKey: chiavi(bob), sessions, token: 't' };
    await decryptOlmEvent({ ...base, messageType: m1.type, messageBody: m1.body });

    expect(dropStaleSessionForPeer('alice_olm3b', 'bob_olm3b', sessions)).toBe(true);
    expect(sessions.bob_olm3b).toBeTruthy();
    expect(sessioneDaUsare('alice_olm3b', 'bob_olm3b', [].concat(sessions.bob_olm3b)), 'ancora usata per scrivere').toBeNull();
    expect((await decryptOlmEvent({ ...base, messageType: m2.type, messageBody: m2.body })).plaintext).toBe('dopo il ritiro');
  });

  it('collegamenti: nel catch di decryptOlmEvent si ritira solo per i messaggi NON pre-key', () => {
    const testo = readFileSync('src/olmService.js', 'utf8');
    expect(testo).toContain('if (numericType !== 0 && isStaleSessionError(e)) {');
    expect(testo).not.toContain('delete sessionsMap[normalizedPeer];');
  });
});
