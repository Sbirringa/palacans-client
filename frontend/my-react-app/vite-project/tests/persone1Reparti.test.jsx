// tests/persone1Reparti.test.jsx  [palacan-persone1]
// @vitest-environment jsdom
//
// I reparti nella scheda di una persona (Aggiungi, Sposta, Togli) e le persone nell'elenco dei reparti.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RoomDetailPanel from '../src/admin/RoomDetailPanel';
import UsersTable from '../src/admin/UsersTable';
import { LINGUE_REPARTI, testoReparti } from '../src/components/testiReparti';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));

let dentro; let richieste; let stato;
beforeEach(() => {
  localStorage.clear();
  dentro = { r1: ['u2', 'u1'], r2: [], r3: ['u1'] };
  richieste = []; stato = 200;
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (u, o = {}) => {
    const via = String(u).replace(/^https?:\/\/[^/]+/, '');
    const metodo = o.method || 'GET';
    if (metodo !== 'GET') {
      richieste.push([metodo, via, o.body ? JSON.parse(o.body) : null]);
      if (stato !== 200) return json({ detail: 'no' }, stato);
      if (via.endsWith('/move')) { const b = JSON.parse(o.body); dentro[b.from_room_id] = dentro[b.from_room_id].filter((x) => x !== 'u2'); dentro[b.to_room_id].push('u2'); }
      else if (metodo === 'DELETE') dentro.r1 = dentro.r1.filter((x) => x !== 'u2');
      else dentro[via.split('/')[2]]?.push('u2'); // creare un reparto non aggiunge nessuno
      return json({});
    }
    if (via.includes('/azienda/reparti')) return json({ azienda: 'w1', reparti: [['r1', 'Vendite'], ['r2', 'Magazzino'], ['r3', 'Archivio', 'archived']].map(([id, name, status = 'active']) => ({ id, name, status, persone: dentro[id] })) });
    if (via.includes('/admin/persone')) return json([{ id: 'u1', username: 'zoe', role: 'admin', is_active: true, is_me: true }, { id: 'u2', username: 'anna', role: 'employee', is_active: true }, { id: 'u3', username: 'ugo', role: 'guest', is_active: true }]);
    return json([]);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('scheda della persona', () => {
  const apri = async (chi = 'anna') => {
    const avviso = vi.fn();
    render(<UsersTable authToken="t" showToast={avviso} />);
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(chi) }));
    return avviso;
  };
  const reparti = () => screen.getByRole('region', { name: 'Reparti' });

  it('nell\'elenco si leggono gia\' i suoi reparti', async () => {
    render(<UsersTable authToken="t" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /anna/ }).textContent).toContain(', Vendite'));
  });

  it('aggiungi: solo reparti attivi in cui non c\'e\', e l\'elenco si aggiorna', async () => {
    const avviso = await apri();
    await within(reparti()).findByText('Vendite');
    const elenco = within(reparti()).getByRole('combobox', { name: 'Aggiungi a un reparto' });
    expect([...elenco.options].map((o) => o.textContent)).toEqual(['Aggiungi a un reparto', 'Magazzino']);
    fireEvent.change(elenco, { target: { value: 'r2' } });
    fireEvent.click(within(reparti()).getByRole('button', { name: 'admin.room_detail.add_member_button' }));
    await waitFor(() => expect(reparti().querySelectorAll('li')).toHaveLength(2));
    expect(richieste).toEqual([['POST', '/rooms/r2/admin/members', { username: 'anna' }]]);
    expect(avviso).toHaveBeenCalledWith('Aggiunta al reparto fatta', 'success');
  });

  it('sposta e togli usano le stesse finestre del reparto', async () => {
    await apri();
    fireEvent.click(await within(reparti()).findByRole('button', { name: 'Sposta: Vendite' }));
    fireEvent.change(screen.getByLabelText('Reparto nuovo'), { target: { value: 'r2' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sposta' }));
    await within(reparti()).findByRole('button', { name: 'Togli dal reparto: Magazzino' });
    expect(richieste).toEqual([['POST', '/rooms/admin/employees/u2/move', { from_room_id: 'r1', to_room_id: 'r2', storico: true }]]);
    fireEvent.click(within(reparti()).getByRole('button', { name: 'Togli dal reparto: Magazzino' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Togli dal reparto' }));
    await waitFor(() => expect(richieste[1]).toEqual(['DELETE', '/rooms/r2/admin/members/u2?storico=false', null]));
  });

  it('se non riesce lo dice e non cambia niente; per un ospite la sezione non c\'e\'', async () => {
    stato = 500;
    const avviso = await apri();
    fireEvent.click(await within(reparti()).findByRole('button', { name: 'Togli dal reparto: Vendite' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Togli dal reparto' }));
    await waitFor(() => expect(avviso).toHaveBeenCalledWith('Non è stato possibile. Riprova.', 'error'));
    screen.getByRole('dialog');
    cleanup();
    await apri('ugo');
    expect(screen.queryByRole('region', { name: 'Reparti' })).toBeNull();
  });
});

it('elenco dei reparti: in ordine, con quante persone e chi sono', async () => {
  render(<RoomDetailPanel authToken="t" currentUsername="zoe" />);
  await waitFor(() => expect([...document.querySelectorAll('.az-riga-testo')].map((e) => e.textContent.trim())).toEqual(['Archivio1 persona: zoe', 'MagazzinoAncora nessuno', 'Vendite2 persone: anna, zoe']));
});

it('reparto creato senza farne parte: lo dice al server; con lui, come prima', async () => {
  const { createRoom } = await import('../src/apiService');
  await createRoom('Vendite', '', 't', true, false);
  await createRoom('Vendite', '', 't', true);
  expect(richieste.map((r) => r[1])).toEqual(['/rooms/?con_me=false', '/rooms/']);
});

it('testi nelle 5 lingue', () => {
  for (const l of LINGUE_REPARTI) for (const v of ['reparti', 'nessunReparto', 'nessuno', 'persone1', 'persone', 'aggiungiA', 'aggiunto', 'togliBreve', 'conMe', 'conMeNota']) expect(testoReparti(l)[v]?.length, `${l} ${v}`).toBeGreaterThan(3);
});
