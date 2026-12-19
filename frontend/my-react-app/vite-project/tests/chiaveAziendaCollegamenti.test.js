// tests/chiaveAziendaCollegamenti.test.js  [palacan-chiaveaz3]
//
// Blocco A, passo A1.2b: collegamenti della chiave dell'azienda. Nomi cifrati verso il server, leggibili nell'app
// (elenco, inviti, ruoli, membri, registro); all'accesso l'amministratore registra la chiave, la consegna e ricifra i
// nomi di prima. Piu' i punti di App.jsx, apiService, pannelli e Dashboard che li usano.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

const memoria = vi.hoisted(() => ({ accesso: { workspace_id: 'az1', username: 'admin' }, utente: 'admin' }));
vi.mock('../src/secureStorage', () => ({ getSecureItem: vi.fn(async (k) => memoria.accesso[k] ?? null) }));
vi.mock('../src/utils/nomiStanze', () => ({ utenteCorrenteNomi: () => memoria.utente }));
vi.mock('../src/utils/busteSigillate', () => ({ inviaChiaveAziendaSigillata: vi.fn(async () => true) }));
vi.mock('../src/utils/busta', () => ({ deviceIdLocale: () => 'dev1' }));
vi.mock('../src/apiService', () => ({ fetchWithAuth: vi.fn(), getRooms: vi.fn() }));
vi.mock('../src/admin/adminApiService', () => ({ getRoles: vi.fn(), updateRole: vi.fn() }));

import * as apiService from '../src/apiService';
import { getRoles, updateRole } from '../src/admin/adminApiService';
import * as C from '../src/utils/chiaveAzienda';
import * as N from '../src/utils/nomiAziendaliApp';

const disco = new Map();
const srv = { impronta: null, mancanti: [] };
const inviate = [];
C._usaDipendenzeChiave({
  archivio: { leggiDato: async (u, n) => disco.get(`${u}|${n}`) ?? null, salvaDato: async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; } },
  api: {
    impronta: async () => ({ impronta: srv.impronta }),
    registra: async (imp) => { if (!srv.impronta) srv.impronta = imp; return {}; },
    conferma: async () => ({ ok: true }),
    mancanti: async () => srv.mancanti,
  },
  invia: async (io, t, x) => { inviate.push(x.destinatario); return true; },
  dispositivo: () => 'dev1',
});

describe('collegamenti della chiave dell\'azienda (A1.2b)', () => {
  beforeEach(() => { memoria.accesso = { workspace_id: 'az1', username: 'admin' }; memoria.utente = 'admin'; });

  it('senza chiave: tutto in chiaro come prima', async () => {
    expect(await N.nomeStanzaPerIlServer('Vendite')).toBe('Vendite');
    expect(await N.ruoloPerIlServer({ name: 'Capo' })).toEqual({ name: 'Capo' });
    const elenco = [{ id: 1, workspace_id: 'az1', name: 'Vendite' }];
    expect(await N.stanzeDaMostrare(elenco)).toBe(elenco);
  });

  it('amministratore all\'accesso: registra la chiave, la consegna, ricifra i nomi di prima e avvisa', async () => {
    srv.mancanti = [{ username: 'mario', device_id: 'tel' }];
    apiService.fetchWithAuth.mockImplementation(async (url, token, opzioni) => (
      url === '/rooms/' ? [{ id: 'r1', workspace_id: 'az1', name: 'Magazzino', room_kind: 'department' }] : { ok: true, url, opzioni }));
    getRoles.mockResolvedValue([{ id: 'ruolo1', workspace_id: 'az1', name: 'Responsabile', color: '#14B8A6' }, { id: 's', workspace_id: null, is_system: true, name: 'Owner' }]);
    updateRole.mockResolvedValue({});
    const avvisi = vi.fn();
    window.addEventListener('palacan:stanze-cambiate', avvisi);
    expect(await N.avviaChiaveAzienda({ io: 'admin', token: 't', azienda: 'az1', amministratore: true })).toBe('pronta');
    window.removeEventListener('palacan:stanze-cambiate', avvisi);
    expect(srv.impronta).toMatch(/^[0-9a-f]{64}$/);
    expect(inviate).toEqual(['mario']);
    const rinomina = apiService.fetchWithAuth.mock.calls.find(([url, , o]) => url === '/rooms/r1' && o.method === 'PATCH');
    expect(C.eNomeCifrato(JSON.parse(rinomina[2].body).name)).toBe(true);
    expect(updateRole).toHaveBeenCalledTimes(1);
    expect(updateRole.mock.calls[0][0]).toBe('ruolo1');
    expect(C.eNomeCifrato(updateRole.mock.calls[0][1].name)).toBe(true);
    expect(avvisi).toHaveBeenCalled();
  });

  it('con la chiave: verso il server solo cifrato, nell\'app tutto leggibile', async () => {
    const nome = await N.nomeStanzaPerIlServer('Vendite');
    expect(C.eNomeCifrato(nome)).toBe(true);
    expect(await N.nomeStanzaPerIlServer(nome)).toBe(nome);  // gia' cifrato: non si ricifra
    const [stanza] = await N.stanzeDaMostrare([{ id: 'r2', workspace_id: 'az1', name: nome, room_name: nome }]);
    expect(stanza.name).toBe('Vendite');
    expect(stanza.room_name).toBe('Vendite');
    const ruolo = await N.ruoloPerIlServer({ name: 'Capo', description: 'Guida il reparto', color: '#000000', priority: 1 });
    expect(C.eNomeCifrato(ruolo.name) && C.eNomeCifrato(ruolo.description) && C.eNomeCifrato(ruolo.color)).toBe(true);
    const [letto] = await N.ruoliDaMostrare([{ id: 'x', workspace_id: 'az1', ...ruolo }]);
    expect(letto).toMatchObject({ name: 'Capo', description: 'Guida il reparto', color: '#000000' });
    const [membro] = await N.membriDaMostrare([{ username: 'mario', global_role: { id: 's', name: 'Standard', is_system: true }, local_role: { id: 'x', name: ruolo.name } }]);
    expect(membro.global_role.name).toBe('Standard');
    expect(membro.local_role.name).toBe('Capo');
    expect(membro.localRole.name).toBe('Capo');
    const [invito] = await N.invitiDaMostrare([{ id: 9, room_id: 'r2', room_name: nome }]);
    expect(invito.room_name).toBe('Vendite');

    apiService.getRooms.mockResolvedValue([{ id: 'r2', name: 'Vendite' }]);
    getRoles.mockResolvedValue([{ id: 'x', workspace_id: 'az1', ...ruolo }]);
    const [voce, altra] = await N.registroDaMostrare([
      { id: 'a', action: 'member.local_role.assign', metadata: { room_id: 'r2', role_id: 'x' } },
      { id: 'b', action: 'room.status.update', metadata: { room_id: 'sparita', old_status: 'active', new_status: 'locked' } },
    ], 't');
    expect(voce.metadata).toEqual({ room_name: 'Vendite', role_name: 'Capo' });
    expect(altra.metadata).toEqual({ room_name: '—', old_status: 'active', new_status: 'locked' });
  });

  it('dipendente senza la chiave: nomi vuoti, mai il testo cifrato', async () => {
    memoria.utente = 'luigi';
    const cifrato = await C.cifraConChiave(C.generaChiave(), 'az1', 'stanza', 'Segreto');
    const [stanza] = await N.stanzeDaMostrare([{ id: 'r3', workspace_id: 'az1', name: cifrato }]);
    expect(stanza.name).toBe('');
    expect(stanza.nome_illeggibile).toBe(true);
  });

  it('collegamenti nei file', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("if ((data.event_type || data.eventType) === 'palacan.chiave_azienda') {");
    expect(app).toContain('await riceviChiaveAzienda(username, data, {');
    expect(app).toContain('avviaChiaveAzienda({ io: currentUsername, token: authTokenRef.current, azienda: currentWorkspaceId, amministratore })');
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).toContain('conChatPrivate(await stanzeDaMostrare(ordinaStanze(await applicaElenco(res.map(normalizeRoom)))))');
    expect(api).toContain('const nomeMandato = await nomeStanzaPerIlServer(name);');
    expect(api).toContain('body: JSON.stringify({ name: await nomeStanzaPerIlServer(newName) }),');
    expect(api).toContain('const elenco = await invitiDaMostrare(Array.isArray(res) ? res : []);');
    expect(readFileSync('src/admin/RolesPanel.jsx', 'utf8')).toContain('await createRole(await ruoloPerIlServer(payload), authToken);');
    expect(readFileSync('src/admin/RolesPanel.jsx', 'utf8')).toContain('setRoles(await ruoliDaMostrare(Array.isArray(rolesData) ? rolesData : []));');
    expect(readFileSync('src/admin/RoomDetailPanel.jsx', 'utf8')).toContain('membriDaMostrare(Array.isArray(lista) ? lista : [])');
    expect(readFileSync('src/admin/AuditLogPanel.jsx', 'utf8')).toContain('setEntries(await registroDaMostrare(');
    expect(readFileSync('src/pages/Dashboard.jsx', 'utf8')).toContain('(eNomeCifrato(contactLiveEvent.room_name) ? \'\' : contactLiveEvent.room_name)');
  });
});
