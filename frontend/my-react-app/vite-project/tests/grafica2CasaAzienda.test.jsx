// tests/grafica2CasaAzienda.test.jsx  [palacan-grafica2]
//
// La schermata dell'azienda dopo l'accesso: nome grande, messaggi da leggere, cose da fare. L'app personale resta com'era.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const finto = vi.hoisted(() => ({ attivita: {}, chieste: [] }));
vi.mock('../src/apiService', () => ({
  getRoomTasks: async (id) => { finto.chieste.push(id); if (finto.attivita[id] === 'errore') throw new Error('rete'); return finto.attivita[id] || []; },
}));
import { InsegnaAzienda, LatoAzienda, coseDaFare } from '../src/components/CasaAzienda.jsx';
import { LINGUE_CASA, testoCasa, saluto, scadenza } from '../src/components/testiCasaAzienda';

const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8').replace(/\r\n/g, '\n');
const rep = (id, altro) => ({ id, name: id, is_corporate: true, room_kind: 'department', ...altro });
beforeEach(() => { finto.attivita = {}; finto.chieste = []; });
afterEach(cleanup);

describe('[palacan-grafica2] insegna', () => {
  it('nome dell\'azienda come titolo, messaggi da leggere sommati (le chat nascoste no), Scrivi', () => {
    const scrivi = vi.fn();
    const { container } = render(<InsegnaAzienda nomeAzienda="Aurora Studio" nome="anna" stanze={[rep('a', { unread_count: 6 }), rep('b', { unreadCount: 2 }), rep('c', { unread_count: 9, nascosta: true })]} onScrivi={scrivi} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aurora Studio');
    expect(container.textContent).toContain('anna. You have 8 new messages.');
    fireEvent.click(screen.getByRole('button', { name: 'New message' }));
    expect(scrivi).toHaveBeenCalledTimes(1);
  });
});

describe('[palacan-grafica2] da fare', () => {
  it('solo aperte, leggibili, mie o di nessuno; prima quelle che scadono prima', () => {
    const a = (id, altro) => ({ id, status: 'open', title: `t${id}`, ...altro });
    const cose = coseDaFare([{ stanza: rep('r'), attivita: [
      a(1), a(2, { due_date: '2027-01-09' }), a(3, { due_date: '2027-01-02', assegnato: { id: 7 } }), a(4, { assegnato: { id: 8, username: 'altro' } }),
      a(5, { status: 'done' }), a(6, { undecryptable: true, title: '' }), a(7, { assegnato: { id: null, username: 'd-io' } }),
    ] }], { io: 'd-io', mioId: '7' });
    expect(cose.map((c) => c.id)).toEqual([3, 2, 1, 7]);
  });

  it('chiede solo i reparti, una volta sola; un errore non ferma gli altri; un tocco apre il reparto', async () => {
    finto.attivita = { r1: [{ id: 1, status: 'open', title: 'Listino' }], r2: 'errore' };
    const apri = vi.fn();
    const p = { authToken: 't', io: 'd-io', mioId: '7', decifra: (x) => x, nomeStanza: (r) => `Nome ${r.id}`, onApri: apri };
    const stanze = [rep('r1'), rep('r2'), rep('d', { room_kind: 'direct' }), rep('n', { nascosta: true }), { id: 'p', room_kind: 'group' }];
    let vista;
    await act(async () => { vista = render(<LatoAzienda {...p} stanze={stanze} />); });
    await act(async () => { vista.rerender(<LatoAzienda {...p} stanze={stanze.map((s) => ({ ...s, unread_count: 3 }))} />); });
    expect(finto.chieste.sort()).toEqual(['r1', 'r2']);
    fireEvent.click(screen.getByRole('button', { name: /Listino/ }));
    expect(apri.mock.calls[0][0].id).toBe('r1');
    expect(vista.container.textContent).toContain('Nome r1');
    expect(screen.queryByRole('button', { name: 'Manage company' })).toBeNull();
  });

  it('scadenze a parole, saluto secondo l\'ora, testi in 5 lingue', () => {
    const x = testoCasa('it');
    const ora = new Date(2026, 11, 29, 23, 30);
    const tra = (g) => new Date(2026, 11, 29 + g, 0, 10).toISOString();
    expect(scadenza(tra(0), x, 'it', ora)).toEqual({ testo: 'Oggi', scaduta: false });
    expect(scadenza(tra(1), x, 'it', ora).testo).toBe('Domani');
    expect(scadenza(tra(-1), x, 'it', ora)).toEqual({ testo: 'Scaduta', scaduta: true });
    expect(scadenza('boh', x, 'it', ora)).toBeNull();
    expect([6, 15, 20, 2].map((h) => saluto(x, h))).toEqual(['Buongiorno', 'Buon pomeriggio', 'Buonasera', 'Buonasera']);
    expect([...LINGUE_CASA].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const chiavi = Object.keys(testoCasa('en')).sort();
    for (const l of LINGUE_CASA) expect(Object.keys(testoCasa(l)).sort()).toEqual(chiavi);
  });
});

describe('[palacan-grafica2] Dashboard', () => {
  it('solo in azienda e senza chat aperta; con la chat aperta l\'elenco resta a sinistra dal computer', () => {
    expect(dash).toContain('const casa = isEnterprise && !currentRoom?.id;');
    expect(dash).toContain("? (isEnterprise ? `az-colonna flex flex-col border-r ${T.border}` : 'hidden')");
    expect(dash).toContain(": 'flex w-full flex-col pa-entra-elenco';");
    expect(dash).toContain('onAmministra={isAdmin ? onOpenAdminApp : undefined}');
  });

  it('le chat aziendali mostrano l\'anteprima vera e "N nuovi messaggi", non un testo fisso', () => {
    expect(dash).not.toContain('workspace_conversation_preview');
  });
});
