// tests/olm1Sblocco.test.js  [palacan-olm1]
//
// Il guasto del 10/12 rifatto con la crittografia VERA (vodozemac), poi sbloccato:
//  - x (l'iPhone) manda a y (il PC) un messaggio pre-key con una chiave usa e getta che l'account di y non ha piu'
//    (account tornato indietro): y lo rifiuta con "unknown one-time key", come nei log;
//  - y manda a x il segnale "sessione rotta" su una sessione Olm NUOVA; x lo apre (prova che viene da y), vede che
//    riguarda proprio lui e ritira le sue sessioni d'invio verso y;
//  - x manda di nuovo la chiave della chat: parte una sessione nuova con una chiave usa e getta sana, e y la legge.
// In piu': il segnale per un altro dispositivo non vale; il salvataggio dell'account che non riesce non fa piu'
// tornare indietro l'account in memoria; il registro scrive solo parole fisse e numeri.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';

vi.mock('../src/apiService', async (importOriginal) => {
  const vero = await importOriginal();
  return {
    ...vero,
    getDeviceBundles: vi.fn(async () => []),
    getOtkCount: vi.fn(async () => 50),
    uploadOneTimeKeys: vi.fn(async () => ({ count: 1 })),
    claimPqKeys: vi.fn(async () => []),  // [palacan-olm1b] mai una richiesta di rete dai test (prima: "fetch failed")
  };
});

import * as apiService from '../src/apiService';
import * as svc from '../src/olmService';
import { _consentiSenzaPqSoloTest } from '../src/utils/bustePq';
import {
  erroreDefinitivo, chiaveUsaEGettaSconosciuta, segnaleValidoPerMe, EVENTO_SESSIONE_ROTTA,
} from '../src/utils/sessioniIncastrate';
import { righeRegistroOlm } from '../src/utils/registroOlm';

const X = 'olm1_x';
const Y = 'olm1_y';
const curva = (a) => JSON.parse(a.identity_keys()).curve25519;
const unaOtk = (account, chi) => Object.values(svc.generateAndGetOTKs(account, chi, 1))[0];

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await svc.initOlm();
});

beforeEach(() => {
  localStorage.clear();
  svc.invalidateOlmAccountCache(X);
  svc.invalidateOlmAccountCache(Y);
  apiService.getDeviceBundles.mockReset();
  _consentiSenzaPqSoloTest(true);
});

describe('[palacan-olm1] sessione incastrata: rifatta con la crittografia vera e sbloccata', () => {
  it('guasto, segnale, ritiro, chiave nuova letta', async () => {
    const contoX = svc.createOlmAccount(X);
    let contoY = svc.createOlmAccount(Y);
    const curvaX = curva(contoX);
    const curvaY = curva(contoY);
    const salvataggioVecchioY = localStorage.getItem(`olm_account_${Y}`);

    // y genera chiavi usa e getta e le "carica": x ne prende una
    const otkPersa = unaOtk(contoY, Y);
    const sessioniX = {};
    const rotta = new (await import('../src/crypto/olm.js')).default.Session();
    rotta.create_outbound(contoX, curvaY, otkPersa);
    sessioniX[`${Y}::device::DY`] = [rotta];
    const preKey = rotta.encrypt(JSON.stringify({ type: 'm.room_key', content: { room_id: 'r', session_id: 'vecchia', session_key: 'k' } }));

    // l'account di y torna indietro (salvataggio di prima delle chiavi): la chiave usata da x non esiste piu'
    localStorage.setItem(`olm_account_${Y}`, salvataggioVecchioY);
    svc.invalidateOlmAccountCache(Y);
    contoY = svc.loadOlmAccount(Y);
    const sessioniY = {};
    let errore = null;
    try {
      await svc.decryptOlmEvent({
        account: contoY, username: Y, senderUsername: X, senderIdentityKey: curvaX,
        messageType: preKey.type, messageBody: preKey.body, sessions: sessioniY, token: 't',
      });
    } catch (e) {
      errore = e;
    }
    expect(errore, 'il messaggio con la chiave persa doveva essere rifiutato').not.toBeNull();
    expect(String(errore.message)).toContain('unknown one-time key');
    expect(erroreDefinitivo(errore)).toBe(true);
    expect(chiaveUsaEGettaSconosciuta(errore)).toBe(true);

    // y manda il segnale al dispositivo esatto di x, su una sessione nuova
    apiService.getDeviceBundles.mockImplementation(async (chi) => (chi === X
      ? [{ device_id: 'DX', identity_key: curvaX, one_time_key: unaOtk(contoX, X) }]
      : []));
    const segnale = await svc.cifraSegnaleSessioneRotta({
      account: contoY, username: Y, targetUsername: X, chiaveDispositivo: curvaX, sessions: sessioniY, token: 't',
    });
    expect(segnale).toBeTruthy();
    expect(segnale.type).toBe(0); // sessione nuova: messaggio pre-key, sempre apribile
    expect(segnale.deviceId).toBe('DX');
    expect(segnale.body).not.toContain(EVENTO_SESSIONE_ROTTA); // cifrato

    // x lo apre: viene davvero da y (Olm) e riguarda proprio questo dispositivo
    const aperto = await svc.decryptOlmEvent({
      account: contoX, username: X, senderUsername: Y, senderIdentityKey: curvaY,
      messageType: segnale.type, messageBody: segnale.body, sessions: sessioniX, token: 't',
    });
    const contenuto = svc.safeParseOlmPayload(aperto.plaintext);
    expect(segnaleValidoPerMe(contenuto, curvaX)).toBe(true);
    expect(segnaleValidoPerMe(contenuto, 'UN_ALTRO_DISPOSITIVO')).toBe(false);

    // x ritira le sue sessioni d'invio verso y (anche quella per dispositivo, senza il freno dei 30 s)
    svc.ritiraSessioniDispositivi(X, Y, { [`${Y}::device::DY`]: [] }); // un ritiro appena fatto non deve bloccare questo
    expect(svc.ritiraPerSessioneRotta(X, Y, sessioniX)).toBeGreaterThan(0);
    expect(svc.sessioneDaUsare(X, `${Y}::device::DY`, sessioniX[`${Y}::device::DY`]), 'la sessione rotta si usa ancora').toBeNull();

    // x rimanda la chiave della chat: sessione nuova con una chiave usa e getta sana di y, e y la legge
    apiService.getDeviceBundles.mockImplementation(async (chi) => (chi === Y
      ? [{ device_id: 'DY', identity_key: curvaY, one_time_key: unaOtk(contoY, Y) }]
      : []));
    const risultati = await svc.encryptRoomKeyForAllDevices({
      account: contoX, username: X, targetUsername: Y, sessions: sessioniX, token: 't',
      roomKeyContent: { algorithm: 'm.megolm.v1.aes-sha2', room_id: 'r', session_id: 'nuova', session_key: 'chiave' },
    });
    expect(risultati).toHaveLength(1);
    expect(risultati[0].type).toBe(0);
    const letto = await svc.decryptOlmEvent({
      account: contoY, username: Y, senderUsername: X, senderIdentityKey: curvaX,
      messageType: risultati[0].type, messageBody: risultati[0].body, sessions: sessioniY, token: 't',
    });
    const chiave = svc.safeParseOlmPayload(letto.plaintext);
    expect(chiave?.content?.session_id).toBe('nuova');
  });

  it('salvataggio dell\'account che non riesce: la copia in memoria resta quella giusta (niente ritorno indietro)', () => {
    const conto = svc.createOlmAccount(Y);
    const prima = localStorage.getItem(`olm_account_${Y}`);
    const originale = Storage.prototype.setItem;
    const spia = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function finto(k, v) {
      if (String(k).startsWith('olm_account_')) throw new DOMException('pieno', 'QuotaExceededError');
      return originale.call(this, k, v);
    });
    try {
      const nuove = svc.generateAndGetOTKs(conto, Y, 3); // prova a salvare: non riesce
      expect(Object.keys(nuove)).toHaveLength(3);
      expect(localStorage.getItem(`olm_account_${Y}`)).toBe(prima); // sul dispositivo e' rimasto il vecchio
      const riletto = svc.loadOlmAccount(Y);
      expect(riletto, 'l\'account e\' tornato indietro alla copia vecchia').toBe(conto); // la copia in memoria, con le chiavi nuove
    } finally {
      spia.mockRestore();
    }
    expect(righeRegistroOlm().some((r) => r.includes('account: salvataggio NON riuscito'))).toBe(true);
  });

  it('il registro ha solo parole fisse e numeri (mai nomi o chiavi) e al massimo 60 righe', async () => {
    const conto = svc.createOlmAccount(X);
    for (let i = 0; i < 70; i += 1) svc.generateAndGetOTKs(conto, X, 1);
    const righe = righeRegistroOlm();
    expect(righe.length).toBe(60);
    const testo = righe.join('\n');
    expect(testo).not.toContain(X);
    expect(testo).not.toContain(curva(conto));
    for (const r of righe) expect(r).toMatch(/^[a-z: ,'A-Z]+( \d+)?$/);  // [palacan-d1diag] senza data ne' ora
  });
});
