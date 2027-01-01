// tests/grafica2CasaAzienda.test.jsx  [palacan-grafica2] [palacan-azienda58]
//
// L'app dell'azienda: barra delle sezioni, nome grande, colleghi (le attivita' stanno in lavoro1Pagina.test.jsx),
// ingresso. L'app personale resta com'era.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const finto = vi.hoisted(() => ({ colleghi: [] }));
vi.mock('../src/apiService', () => ({
  getWorkspaceColleagues: async () => finto.colleghi,
}));
import { BarraAzienda, CasaAzienda, PaginaColleghi, IngressoAzienda, TestataAzienda } from '../src/components/ImpiantoAzienda.jsx';
import { LINGUE_CASA, testoCasa, saluto } from '../src/components/testiCasaAzienda';

const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8').replace(/\r\n/g, '\n');
const rep = (id, altro) => ({ id, name: id, is_corporate: true, room_kind: 'department', ...altro });
const base = { lavoro: { mieAperte: [], reparti: [], segna: () => {} }, nomeStanza: (r) => `Nome ${r.id}`, showToast: () => {} };  // [palacan-lavoro1]
const attendi = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
beforeEach(() => { finto.colleghi = []; sessionStorage.clear(); });
afterEach(cleanup);

describe('[palacan-azienda58] barra e testata', () => {
  it('quattro sezioni per chi amministra, tre per gli altri; quella aperta e\' segnata; i messaggi da leggere sommati', () => {
    const vai = vi.fn();
    const p = { sezione: 'chat', onVai: vai, etichettaAmministra: 'Administration', stanze: [rep('a', { unread_count: 6 }), rep('b', { unreadCount: 2 }), rep('c', { unread_count: 9, nascosta: true })], io: 'A', onProfilo: vi.fn() };
    const { container, rerender } = render(<BarraAzienda {...p} amministra />);
    expect(container.querySelector('i').textContent).toBe('8');
    expect(container.querySelector('[aria-current="page"]').textContent).toContain('Chat');
    fireEvent.click(screen.getByRole('button', { name: 'Administration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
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

describe('[palacan-azienda58] testi', () => {
  it('saluto secondo l\'ora, testi in 5 lingue', () => {
    const x = testoCasa('it');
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
