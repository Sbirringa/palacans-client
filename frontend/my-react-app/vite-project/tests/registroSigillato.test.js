// tests/registroSigillato.test.js  [palacan-registro1]
//
// Blocco A, passo A3a: registro sigillato. La chiave di sigillo si ricava dalla chiave dell'azienda (stessa pubblica
// che calcola Python), una riga sigillata dal server (vettore prodotto da backend/utils/registro_sigillato.py) si apre
// nell'app, e il pannello mostra chi e su chi solo dopo averla aperta.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const memoria = vi.hoisted(() => ({ accesso: { workspace_id: 'az1', username: 'admin' } }));
vi.mock('../src/secureStorage', () => ({ getSecureItem: vi.fn(async (k) => memoria.accesso[k] ?? null) }));
vi.mock('../src/utils/nomiStanze', () => ({ utenteCorrenteNomi: () => 'admin' }));
vi.mock('../src/utils/busteSigillate', () => ({ inviaChiaveAziendaSigillata: vi.fn(async () => true) }));
vi.mock('../src/utils/busta', () => ({ deviceIdLocale: () => 'dev1' }));
vi.mock('../src/apiService', () => ({ fetchWithAuth: vi.fn(), getRooms: vi.fn(async () => [{ id: 'r1', name: 'Vendite' }]) }));
vi.mock('../src/admin/adminApiService', () => ({ getRoles: vi.fn(async () => []), updateRole: vi.fn() }));

import * as C from '../src/utils/chiaveAzienda';
import { registroDaMostrare } from '../src/utils/nomiAziendaliApp';

const CHIAVE = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
const PUBBLICA_PYTHON = 'w9qJWvgC4UzhcdnBn+mgdJj49w+KwI5Wqsi72/qJUQM=';
const SIGILLATO_PYTHON = 'AVpOfSgwKUbYCJiepYSDYU+xbOk6AqA54gw1AqdL/ZlZJfygxx5ESX3iGkyeyIo5LLHfgMTUGbiC9D6xPe+u+6Zyj7Lxd26fD/DqMHl3N6KF3gvlzc0IT7aYlzhfAVglDoN41TNkgK7uIp+GpTEoqGEYSw==';

describe('registro sigillato (A3a)', () => {
  it('la pubblica ricavata nell\'app e\' la stessa di Python e la riga sigillata dal server si apre', async () => {
    const { pubblica } = await C.sigilloDaChiave(CHIAVE);
    expect(pubblica).toBe(PUBBLICA_PYTHON);
    expect(await C.apriConSigillo(CHIAVE, SIGILLATO_PYTHON)).toEqual({ actor_username: 'admin', metadata: { room_id: 'r1' } });
    expect(await C.apriConSigillo(C.generaChiave(), SIGILLATO_PYTHON)).toBeNull();
    expect(await C.apriConSigillo(CHIAVE, 'AQ' + SIGILLATO_PYTHON.slice(2))).toBeNull();
  });

  it('il pannello apre le righe sigillate e mostra i nomi; senza chiave solo l\'azione', async () => {
    const disco = new Map();
    disco.set('admin|chiave_azienda', { az1: { chiave: CHIAVE, impronta: await C.improntaDi(CHIAVE) } });
    C._usaDipendenzeChiave({ archivio: { leggiDato: async (u, n) => disco.get(`${u}|${n}`) ?? null, salvaDato: async () => true } });
    const [aperta, vecchia] = await registroDaMostrare([
      { id: 'a', action: 'member.mute', actor_username: null, metadata: {}, sigillato: SIGILLATO_PYTHON },
      { id: 'b', action: 'user.block', actor_username: 'admin', metadata: {} },
    ], 't');
    expect(aperta.actor_username).toBe('admin');
    expect(aperta.metadata).toEqual({ room_name: 'Vendite' });
    expect(vecchia.actor_username).toBe('admin');
    disco.clear();
    const [chiusa] = await registroDaMostrare([{ id: 'c', action: 'member.mute', metadata: {}, sigillato: SIGILLATO_PYTHON }], 't');
    expect(chiusa.actor_username).toBeNull();
    expect(chiusa.metadata).toBeNull();
  });

  it('collegamenti', () => {
    const n = readFileSync('src/utils/nomiAziendaliApp.js', 'utf8');
    expect(n).toContain('await registraSigilloRegistro({ io, token, azienda });');
    expect(n).toContain('const voci = await righeSigillateAperte(vociDalServer);');
  });
});
