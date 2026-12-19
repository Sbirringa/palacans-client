// tests/a2Aziendali.test.js  [palacan-a2]
//
// Blocco A, passo A2: delle chat AZIENDALI preferita, silenziata e "letto fino a" vivono sul dispositivo. La prima
// volta si importano dal server (letto fino a = ultimo numero meno i non letti); poi niente va piu' al server: i non
// letti si chiedono con GET /rooms/{id}/letture-membro?dopo=N, che non salva niente; POST /read non parte piu'.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { _usaArchivio } from '../src/utils/cronologiaLocale';
import { impostaUtenteNomi, dimenticaNomi } from '../src/utils/nomiStanze';
import { voceElenco, dimenticaElenco, aziendaleNota, privataNota } from '../src/utils/elencoStanze';
import * as api from '../src/apiService';

function archivioPerUtente() {
  const utenti = new Map();
  return (u) => {
    if (!utenti.has(u)) utenti.set(u, { stanze: new Map(), chiavi: new Map() });
    const d = utenti.get(u);
    return { leggi: async (s, k) => d[s].get(k), scrivi: async (s, k, v) => { d[s].set(k, v); }, cancella: async () => true };
  };
}

const risposta = (dati, stato = 200) => new Response(JSON.stringify(dati), { status: stato, headers: { 'Content-Type': 'application/json' } });
const AZ = { id: '77777777-7777-7777-7777-777777777777', name: 'Reparto', room_kind: 'department', is_corporate: true,
  workspace_id: 'w1', is_favorite: true, notifications_muted: false, ultimo_numero: 10, unread_count: 4 };

let chiamate;
let server;
const chiamata = (inizio) => chiamate.filter((c) => c.percorso.startsWith(inizio));

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(async () => {
  _usaArchivio(archivioPerUtente());
  dimenticaElenco();
  dimenticaNomi();
  await impostaUtenteNomi('alice');
  chiamate = [];
  server = { 'GET /rooms/': [AZ] };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opzioni = {}) => {
    const percorso = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = opzioni.method || 'GET';
    chiamate.push({ percorso: `${metodo} ${percorso}`, intestazioni: opzioni.headers || {} });
    const chiave = Object.keys(server).find((k) => `${metodo} ${percorso}` === k || `${metodo} ${percorso.split('?')[0]}` === k);
    return risposta(chiave ? server[chiave] : { ok: true });
  });
});
afterEach(() => vi.restoreAllMocks());

describe('[palacan-a2] chat aziendali: preferenze e letture sul dispositivo', () => {
  it('prima volta: preferenze dal server, letto fino a ricavato dai non letti', async () => {
    await api.getRooms('t');
    expect(voceElenco(AZ.id)).toMatchObject({ aziendale: true, preferita: true, silenziata: false, ultimo: 10, letto: 6 });
    expect(await aziendaleNota(AZ.id)).toBe(true);
    expect(await privataNota(AZ.id)).toBe(false);
  });

  it('non letti: chiesti al server dopo il letto del dispositivo, con l\'accesso', async () => {
    await api.getRooms('t');
    chiamate = [];
    server['GET /rooms/'] = [{ ...AZ, ultimo_numero: 12, unread_count: 99 }];
    server[`GET /rooms/${AZ.id}/letture-membro`] = { ultimo_numero: 12, non_letti: 5 };
    const stanza = (await api.getRooms('t')).find((s) => s.id === AZ.id);
    expect(stanza.unread_count).toBe(5);
    const c = chiamata(`GET /rooms/${AZ.id}/letture-membro`);
    expect(c.length).toBe(1);
    expect(c[0].percorso).toContain('dopo=6');
  });

  it('segna come letto: solo sul dispositivo, POST /read non parte', async () => {
    await api.getRooms('t');
    chiamate = [];
    server[`GET /rooms/${AZ.id}/letture-membro`] = { ultimo_numero: 15, non_letti: 0 };
    await api.markRoomRead(AZ.id, 't');
    expect(chiamata(`POST /rooms/${AZ.id}/read`)).toEqual([]);
    expect(voceElenco(AZ.id).letto).toBe(15);
    // niente di nuovo dopo il letto: zero senza chiedere
    chiamate = [];
    server['GET /rooms/'] = [{ ...AZ, ultimo_numero: 15, unread_count: 99 }];
    expect((await api.getRooms('t')).find((s) => s.id === AZ.id).unread_count).toBe(0);
    expect(chiamata(`GET /rooms/${AZ.id}/letture-membro`)).toEqual([]);
  });

  it('preferita e silenziata: niente al server', async () => {
    await api.getRooms('t');
    chiamate = [];
    await api.unfavoriteRoom(AZ.id, 't');
    await api.muteRoomNotifications(AZ.id, 't');
    expect(chiamate).toEqual([]);
    expect(voceElenco(AZ.id)).toMatchObject({ preferita: false, silenziata: true });
  });
});
