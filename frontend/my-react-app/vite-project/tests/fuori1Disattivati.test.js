// tests/fuori1Disattivati.test.js  [palacan-fuori1]
//
// Persona bloccata o sospesa: nessuna chiave della chat parte verso di lei (nemmeno con il bundle singolo o con una
// sessione Olm vecchia) e non si insiste con il server. Nel pannello resta visibile, cosi' si puo' sbloccare.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/apiService.js', () => ({ getDeviceBundles: vi.fn(), getKeyBundle: vi.fn() }));
import * as apiService from '../src/apiService.js';
import { encryptRoomKeyForAllDevices } from '../src/olmService';
import { etichettaRuolo } from '../src/admin/etichettaRuolo';

const leggi = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const roomKeyContent = { algorithm: 'm.megolm.v1.aes-sha2', room_id: 'r', session_id: 's', session_key: 'k' };

beforeEach(() => vi.clearAllMocks());

describe('fuori1 - chiavi verso chi e\' disattivato', () => {
  it('il server dice "disattivato": niente chiave, niente ripiego, nessuna sessione vecchia usata', async () => {
    apiService.getDeviceBundles.mockResolvedValue(Object.assign([], { principale: null, elenco: null, disattivato: true }));
    const cifra = vi.fn();
    const r = await encryptRoomKeyForAllDevices({
      account: {}, username: 'alice', targetUsername: 'bob', sessions: { bob: [{ encrypt: cifra }] }, token: 't', roomKeyContent,
    });
    expect(r).toEqual([]);
    expect(cifra).not.toHaveBeenCalled();
    expect(apiService.getKeyBundle).not.toHaveBeenCalled();
  });

  it('App: i membri disattivati restano nella stanza ma non ricevono la chiave', () => {
    const app = leggi('src/App.jsx');
    const i = app.indexOf('const peers = (Array.isArray(users) ? users : []).filter(');
    expect(app.slice(i, i + 260)).toContain('u.is_active !== false');
  });

  it('apiService: la risposta "disattivato" si ricorda per un minuto, poi si richiede', () => {
    const s = leggi('src/apiService.js');
    expect(s).toContain('const DISATTIVATO_MS = 60 * 1000;');
    expect(s).toContain('bundles.disattivato = Boolean(res && res.disattivato);');
  });
});

describe('fuori1 - pannello', () => {
  it('Persone e Sessioni usano l\'elenco dell\'amministratore, con i bloccati', () => {
    expect(leggi('src/admin/UsersTable.jsx')).toContain('await getWorkspacePeople(authToken)');
    expect(leggi('src/admin/SessionsPanel.jsx')).toContain('apiService.getWorkspacePeople(authToken)');
    expect(leggi('src/apiService.js')).toContain("fetchWithAuth('/auth/admin/persone', token");
  });

  it('ruolo uguale nelle due pagine', () => {
    const t = (k) => ({ 'admin.users_table.role_admin': 'Amministratore', 'admin.users_table.role_employee': 'Dipendente', 'admin.room_detail.no_global_role': 'n/d' })[k];
    expect(etichettaRuolo(t, { role: 'admin' })).toBe('Amministratore');
    expect(etichettaRuolo(t, { role: 'employee', global_role: { name: 'Recruiter' } })).toBe('Dipendente · Recruiter');
    expect(etichettaRuolo(t, { role: 'employee', globalRole: { name: 'dipendente' } })).toBe('Dipendente');
    expect(etichettaRuolo(t, { role: 'x' })).toBe('n/d');
    expect(etichettaRuolo(t, null)).toBe('n/d');
    for (const f of ['UsersTable', 'RoomDetailPanel']) expect(leggi(`src/admin/${f}.jsx`)).toContain('etichettaRuolo(t, ');
  });

  it('i moduli non si riempiono con le credenziali dell\'amministratore', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).not.toContain('autoComplete="username" required value={newEmpUser}');
    for (const campo of ['roomPwdInput', 'newEmpPass', 'sheetPasswordInput']) {
      const i = d.indexOf(`valore={${campo}}`);
      expect(i, campo).toBeGreaterThan(0);
      expect(d.slice(i - 160, i), campo).toContain('autoComplete="new-password"');
    }
  });
});
