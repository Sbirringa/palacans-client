// tests/grafica2CasaAzienda.test.jsx  [palacan-grafica2] [palacan-azienda58]
//
// L'app dell'azienda: barra delle sezioni, nome grande, cose da fare (si spuntano, si annullano, si aggiungono), colleghi,
// ingresso. L'app personale resta com'era.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const finto = vi.hoisted(() => ({ attivita: {}, chieste: [], stati: [], rifiuta: false, colleghi: [] }));
vi.mock('../src/apiService', () => ({
  getRoomTasks: async (id) => { finto.chieste.push(id); if (finto.attivita[id] === 'errore') throw new Error('rete'); return finto.attivita[id] || []; },
  updateTaskStatus: async (id, stato, token, gettone) => { if (finto.rifiuta) throw new Error('vietato'); finto.stati.push([id, stato, gettone]); },
  getWorkspaceColleagues: async () => finto.colleghi,
}));
vi.mock('../src/utils/gettoniAttivita', () => ({ gettoneAttivita: async (a, tipo) => `g-${a.id}-${tipo}` }));
import { BarraAzienda, CasaAzienda, PaginaFare, PaginaColleghi, IngressoAzienda, TestataAzienda, coseDaFare } from '../src/components/ImpiantoAzienda.jsx';
import { LINGUE_CASA, testoCasa, saluto, scadenza } from '../src/components/testiCasaAzienda';

const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8').replace(/\r\n/g, '\n');
const rep = (id, altro) => ({ id, name: id, is_corporate: true, room_kind: 'department', ...altro });
const base = { authToken: 't', io: 'd-io', mioId: '7', decifra: (x) => x, nomeStanza: (r) => `Nome ${r.id}`, onApri: () => {}, showToast: () => {} };
const attendi = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
beforeEach(() => { Object.assign(finto, { attivita: {}, chieste: [], stati: [], rifiuta: false, colleghi: [] }); sessionStorage.clear(); });
afterEach(cleanup);

describe('[palacan-azienda58] barra e testata', () => {
  it('quattro sezioni per chi amministra, tre per gli altri; quella aperta e\' segnata; i messaggi da leggere sommati', () => {
    const vai = vi.fn();
    const p = { sezione: 'chat', onVai: vai, etichettaAmministra: 'Administration', stanze: [rep('a', { unread_count: 6 }), rep('b', { unreadCount: 2 }), rep('c', { unread_count: 9, nascosta: true })], io: 'A', onProfilo: vi.fn() };
    const { container, rerender } = render(<BarraAzienda {...p} amministra />);
    expect(container.querySelector('i').textContent).toBe('8');
    expect(container.querySelector('[aria-current="page"]').textContent).toContain('Chat');
    fireEvent.click(screen.getByRole('button', { name: 'Administration' }));
    fireEvent.click(screen.getByRole('button', { name: 'To do' }));
    expect(vai.mock.calls.map((c) => c[0])).toEqual(['gestione', 'fare']);
    rerender(<BarraAzienda {...p} amministra={false} />);
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();
  });

  it('nome dell\'azienda come titolo; la schermata iniziale dice cosa c\'e\' di nuovo e porta a scrivere', async () => {
    render(<TestataAzienda nomeAzienda="Aurora Studio" nome="anna" io="A" onProfilo={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aurora Studio');
    const scrivi = vi.fn();
    const { container } = render(<CasaAzienda {...base} nomeAzienda="Aurora Studio" nome="anna" stanze={[{ id: 'p', unread_count: 8 }]} onScrivi={scrivi} onVediTutte={() => {}} />);
    await attendi();
    expect(container.textContent).toContain('Anna. You have 8 new messages.');
    fireEvent.click(screen.getByRole('button', { name: 'New message' }));
    expect(scrivi).toHaveBeenCalledTimes(1);
  });

  it('ingresso: una volta per sessione, nascosto ai lettori di schermo, non ferma i tocchi', () => {
    const { container, unmount } = render(<IngressoAzienda nomeAzienda="Aurora Studio" nome="anna" />);
    expect(container.querySelector('.az-ingresso').getAttribute('aria-hidden')).toBe('true');
    expect(readFileSync('src/styles/azienda.css', 'utf8')).toMatch(/\.az-ingresso \{[^}]*pointer-events: none;/);
    unmount();
    expect(render(<IngressoAzienda nomeAzienda="Aurora Studio" nome="anna" />).container.innerHTML).toBe('');
  });
});

describe('[palacan-azienda58] da fare', () => {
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
    const stanze = [rep('r1'), rep('r2'), rep('d', { room_kind: 'direct' }), rep('n', { nascosta: true }), { id: 'p', room_kind: 'group' }];
    const vista = render(<PaginaFare {...base} onApri={apri} stanze={stanze} />);
    await attendi();
    vista.rerender(<PaginaFare {...base} decifra={base.decifra} onApri={apri} stanze={stanze.map((s) => ({ ...s, unread_count: 3 }))} />);
    await attendi();
    expect(finto.chieste.sort()).toEqual(['r1', 'r2']);
    fireEvent.click(screen.getByRole('button', { name: /^Listino/ }));
    expect(apri.mock.calls[0][0].id).toBe('r1');
    expect(vista.container.textContent).toContain('Nome r1');
  });

  it('si spunta con il suo gettone e si annulla; se il server rifiuta torna com\'era', async () => {
    finto.attivita = { r1: [{ id: 1, status: 'open', title: 'Listino' }] };
    const avviso = vi.fn();
    render(<PaginaFare {...base} showToast={avviso} stanze={[rep('r1')]} />);
    await attendi();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done: Listino' }));
    await attendi(700);
    expect(finto.stati).toEqual([[1, 'done', 'g-1-stato']]);
    expect(screen.queryByRole('button', { name: /^Listino/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await attendi();
    expect(finto.stati[1]).toEqual([1, 'open', 'g-1-stato']);
    expect(screen.getByRole('button', { name: /^Listino/ })).toBeTruthy();
    finto.rifiuta = true;
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done: Listino' }));
    await attendi(700);
    expect(avviso).toHaveBeenCalledWith('vietato', 'error');
    expect(screen.getByRole('button', { name: /^Listino/ })).toBeTruthy();
  });

  it('se ne aggiunge una nel reparto scelto e si vede subito', async () => {
    const crea = vi.fn(async (id, d) => ({ id: 'nuova', ...d }));
    render(<PaginaFare {...base} stanze={[rep('r1'), rep('r2')]} onCrea={crea} />);
    await attendi();
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    fireEvent.change(screen.getByLabelText('What needs doing?'), { target: { value: ' Buste ' } });
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'r2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await attendi();
    expect(crea).toHaveBeenCalledWith('r2', { title: 'Buste', description: '', dueDate: null });
    expect(screen.getByRole('button', { name: /^Buste/ })).toBeTruthy();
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

describe('[palacan-azienda58] colleghi', () => {
  it('senza se stessi ne\' i bloccati, in ordine; si cerca; un tocco apre la chat', async () => {
    finto.colleghi = [{ id: 1, username: 'sara' }, { id: 2, username: 'io', is_me: true }, { id: 3, username: 'luca', is_active: false }, { id: 4, username: 'giulia', role: 'admin' }];
    const apri = vi.fn(async () => {});
    const { container } = render(<PaginaColleghi authToken="t" onOpen={apri} Volto={() => null} />);
    await attendi();
    expect([...container.querySelectorAll('li b')].map((b) => b.textContent)).toEqual(['giulia', 'sara']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'SA' } });
    fireEvent.click(screen.getByRole('button', { name: 'sara' }));
    await attendi();
    expect(apri).toHaveBeenCalledWith('sara');
  });
});

describe('[palacan-azienda58] Dashboard', () => {
  it('l\'impianto nuovo vale solo in azienda; l\'app personale ha le classi di sempre', () => {
    expect(dash).toContain('usaTemaAzienda(isEnterprise, coloreAzienda);');
    expect(dash).toContain(": 'flex w-full flex-col pa-entra-elenco';");
    expect(dash).toContain("      : 'flex h-full w-full min-h-0 flex-col pa-entra-chat';");
    expect(dash).toContain(': <div className="flex items-center justify-between gap-2">{children}</div>);');
  });

  it('cambiando sezione si lascia la chat: un messaggio non risulta letto se non si vede', () => {
    expect(dash).toContain("if (currentRoom?.id && (dove !== 'chat' || !amministrazioneAperta)) handleBack();");
  });

  it('[palacan-chat60] la chat si chiude: freccia (anche dal computer), Chat nella barra, Esc (prima le finestre aperte e la risposta)', () => {
    const freccia = dash.slice(dash.lastIndexOf('<button', dash.indexOf('data-freccia="si"')), dash.indexOf('data-freccia="si"'));
    expect(freccia).toContain('onClick={handleBack}');
    expect(readFileSync('src/styles/azienda.css', 'utf8')).not.toMatch(/chevron-left\)? ?\{ display: none/);
    const esc = dash.slice(dash.indexOf('escRef.current = () => {'), dash.indexOf("window.addEventListener('keydown', tasto, true)"));
    expect(esc.indexOf('.fixed.inset-0')).toBeLessThan(esc.indexOf('handleBack()'));
    expect(esc.indexOf('setReplyingTo(null); return;')).toBeLessThan(esc.indexOf('handleBack()'));
    expect(esc).toContain('!isEnterprise');
  });

  it('le chat aziendali mostrano l\'anteprima vera e "N nuovi messaggi", non un testo fisso', () => {
    expect(dash).not.toContain('workspace_conversation_preview');
  });
});
