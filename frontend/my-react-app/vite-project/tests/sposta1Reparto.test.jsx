// tests/sposta1Reparto.test.jsx  [palacan-sposta1]
// @vitest-environment jsdom
//
// "Sposta" nel dettaglio di un reparto: finestra, scelta dello storico, richiesta al server ed errori.
import fs from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FinestraTogli from '../src/admin/FinestraTogli';
import RoomDetailPanel from '../src/admin/RoomDetailPanel';
import { LINGUE_REPARTI, testoReparti } from '../src/components/testiReparti';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
const DEST = [{ id: 'r2', name: 'Vendite' }, { id: 'r3', name: 'Magazzino' }];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('finestra "Sposta"', () => {
  it('senza reparto non parte; lo storico e\' gia\' scelto; manda scelta e reparto', () => {
    const onTogli = vi.fn();
    render(<FinestraTogli nome="Anna" reparto="Marketing" destinazioni={DEST} onAnnulla={() => {}} onTogli={onTogli} />);
    screen.getByText('Sposta Anna da Marketing');
    const [lascia, cancella] = screen.getAllByRole('radio');
    expect(lascia.checked).toBe(true);
    expect(lascia.closest('label').textContent).toContain('Lascia lo storico');
    const sposta = screen.getByRole('button', { name: 'Sposta' });
    expect(sposta.disabled).toBe(true);
    fireEvent.submit(screen.getByRole('dialog'));
    expect(onTogli).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reparto nuovo'), { target: { value: 'r3' } });
    fireEvent.click(sposta);
    fireEvent.click(cancella);
    fireEvent.click(sposta);
    expect(onTogli.mock.calls).toEqual([[true, 'r3'], [false, 'r3']]);
  });
});

describe('dettaglio del reparto', () => {
  let richieste; let stato;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('admin_selected_room_capo', 'r1');
    richieste = []; stato = 200;
    vi.stubGlobal('fetch', vi.fn(async (u, o = {}) => {
      const url = String(u);
      if (url.includes('/move')) { richieste.push([url.replace(/^https?:\/\/[^/]+/, ''), o.method, JSON.parse(o.body)]); return new Response(stato === 200 ? '{}' : '{"detail":"no"}', { status: stato, headers: { 'Content-Type': 'application/json' } }); }
      let d = [];
      if (url.includes('members-detail')) d = [{ user_id: 'u2', username: 'turi', role: 'employee', is_active: true }];
      else if (url.includes('/admin/detail')) d = { id: 'r1', name: 'Marketing', status: 'active' };
      else if (url.includes('/azienda/reparti')) d = { azienda: 'w1', reparti: [{ id: 'r1', name: 'Marketing', status: 'active' }, { id: 'r2', name: 'Vendite', status: 'active' }, { id: 'r9', name: 'Vecchio', status: 'archived' }].map((s) => ({ ...s, persone: [] })) };
      return new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } });
    }));
  });
  const apri = async (showToast) => {
    render(<RoomDetailPanel authToken="t" currentUsername="capo" showToast={showToast} />);
    fireEvent.click(await screen.findByTestId('sposta-turi'));
    const elenco = screen.getByLabelText('Reparto nuovo');
    expect([...elenco.options].map((o) => o.textContent)).toEqual(['Scegli un reparto', 'Vendite']); // ne' questo ne' quelli archiviati
    fireEvent.change(elenco, { target: { value: 'r2' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sposta' }));
  };
  it('manda una richiesta sola, chiude la finestra e avvisa', async () => {
    const avviso = vi.fn();
    await apri(avviso);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(richieste).toEqual([['/rooms/admin/employees/u2/move', 'POST', { from_room_id: 'r1', to_room_id: 'r2', storico: true }]]);
    expect(avviso).toHaveBeenCalledWith('Spostamento fatto');
  });
  it('se non riesce la finestra resta aperta e lo dice', async () => {
    stato = 500;
    const avviso = vi.fn();
    await apri(avviso);
    await waitFor(() => expect(avviso).toHaveBeenCalledWith('Non è stato possibile. Riprova.', 'error'));
    screen.getByRole('dialog');
  });
});

it('testi nelle 5 lingue, e l\'app non cancella niente quando resta lo storico', () => {
  for (const l of LINGUE_REPARTI) for (const v of ['sposta', 'spostaTitolo', 'nuovo', 'scegli', 'spostaDa', 'spostato', 'cambiato']) expect(testoReparti(l)[v]?.length, `${l} ${v}`).toBeGreaterThan(3);
  expect(fs.readFileSync('src/App.jsx', 'utf8')).toContain('if (uscita && !contactLiveEvent.storico) await togliStanzaDaQui(uscita, perche);');
});
