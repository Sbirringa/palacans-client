// tests/sblocco1Finestra.test.jsx  [palacan-sblocco1]
//
// Sblocco dal pannello: l'azienda sceglie se la persona puo' leggere anche i messaggi scritti mentre era bloccata.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

const persone = [
  { id: 'u1', username: 'capo', role: 'admin', is_active: true, is_me: true },
  { id: 'u2', username: 'anna', role: 'employee', is_active: false, is_me: false },
  { id: 'u3', username: 'bea', role: 'employee', is_active: true, is_me: false },
];
const fetchWithAuth = vi.fn(async () => ({ is_active: true }));
vi.mock('../src/apiService', () => ({
  getWorkspacePeople: vi.fn(async () => persone.map((p) => ({ ...p }))),
  fetchWithAuth: (...a) => fetchWithAuth(...a),
}));
vi.mock('../src/utils/nomiAziendaliApp', () => ({ membriDaMostrare: vi.fn(async (x) => x) }));
vi.mock('../src/admin/RuoloPersona', () => ({ default: () => null }));

import i18n from '../src/i18n';
import UsersTable from '../src/admin/UsersTable.jsx';

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('en');
});

const apri = async (nome) => {
  render(<UsersTable authToken="t" />);
  fireEvent.click(await screen.findByText(nome));
};
const chiamate = (fine) => fetchWithAuth.mock.calls.filter(([url]) => url.endsWith(fine));

describe('sblocco1 - finestra di sblocco', () => {
  it('prima scelta gia\' pronta: legge anche i messaggi del blocco', async () => {
    await apri('anna');
    fireEvent.click(screen.getByRole('button', { name: 'Unblock user' }));
    expect(chiamate('/unblock')).toHaveLength(0);
    const [tutto, daAdesso] = screen.getAllByRole('radio');
    expect(tutto).toBeChecked();
    expect(daAdesso).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(chiamate('/unblock')).toHaveLength(1));
    expect(chiamate('/unblock')[0]).toEqual(['/rooms/admin/users/u2/unblock', 't', { method: 'PATCH', body: '{"riparte_da_adesso":false}' }]);
    expect(await screen.findByRole('button', { name: 'Block user' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"riparte da adesso" arriva al server', async () => {
    await apri('anna');
    fireEvent.click(screen.getByRole('button', { name: 'Unblock user' }));
    fireEvent.click(screen.getByRole('radio', { name: /They start from now/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(chiamate('/unblock')).toHaveLength(1));
    expect(chiamate('/unblock')[0][2].body).toBe('{"riparte_da_adesso":true}');
  });

  it('Annulla ed Esc: non si sblocca niente', async () => {
    await apri('anna');
    fireEvent.click(screen.getByRole('button', { name: 'Unblock user' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Unblock user' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchWithAuth.mock.calls.filter(([, , o]) => o?.method !== 'GET')).toEqual([]);  // [palacan-persone1] le letture dei reparti si
  });

  it('il blocco resta con un solo tocco, con la riga che lo spiega', async () => {
    fetchWithAuth.mockResolvedValueOnce({ is_active: false });
    await apri('bea');
    expect(screen.getByText(/They are signed out right away/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Block user' }));
    await waitFor(() => expect(chiamate('/block')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('i cerchietti si vedono (App.css toglie l\'aspetto nativo a tutti i campi), anche in "Segnala"', () => {
    for (const f of ['src/admin/FinestraSblocco.jsx', 'src/pages/Dashboard.jsx']) {
      const testo = readFileSync(f, 'utf8');
      const punti = testo.split('type="radio"').slice(1);
      expect(punti.length, f).toBeGreaterThan(0);
      for (const p of punti) expect(p.slice(0, 420), f).toContain('w-[18px] shrink-0 appearance-auto');
    }
  });

  it('testi in tutte le lingue', () => {
    const chiavi = ['block_user_hint', 'unblock_title', 'unblock_read_all', 'unblock_read_all_hint', 'unblock_from_now',
      'unblock_from_now_hint', 'unblock_confirm', 'unblock_cancel'];
    for (const l of ['en', 'it', 'fr', 'es', 'de']) {
      const testi = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')).admin.users_table;
      for (const k of chiavi) expect(testi[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
