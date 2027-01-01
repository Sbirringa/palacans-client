// tests/lavoro1Pagina.test.jsx  [palacan-lavoro1]
// @vitest-environment jsdom
//
// La sezione Lavoro come la usa una persona: elenco, spunta e annulla, modulo, commenti, registro, chi puo' fare cosa.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const mondo = vi.hoisted(() => ({ fatti: {}, scritti: [], eliminati: [], rifiuta: null, responsabile: false, segreto: false, regole: {}, vecchie: [], pronto: true, chieste: [] }));
vi.mock('../src/apiService', () => ({
  getRegoleAzienda: async () => mondo.regole, getRoomTasks: async () => mondo.vecchie,
  updateTaskStatus: async (...a) => { mondo.scritti.push(['vecchia', ...a]); }, deleteTask: async () => {}, getWorkspaceColleagues: async () => [], cambiaRegoleAzienda: async () => {},
}));
vi.mock('../src/utils/gettoniAttivita', () => ({ gettoneAttivita: async (a, uso) => `g-${a.id}-${uso}` }));
vi.mock('../src/utils/lavoro', () => {
  const vista = (s) => ({ fatti: [...(mondo.fatti[s] || [])], membri: ['io', 'anna', 'marco'].map((username) => ({ username })), responsabile: mondo.responsabile, illeggibili: 0, pronto: mondo.pronto });
  return {
    ATTESE: [], ponteLavoroPronto: () => true, possoEliminare: async () => mondo.segreto,
    aggiornaReparto: async ({ stanza }) => { mondo.chieste.push(stanza); return vista(stanza); },
    scriviFatto: async ({ io, stanza, gruppo, t, d }) => {
      if (mondo.rifiuta) throw Object.assign(new Error('no'), { status: mondo.rifiuta });
      const g = gruppo || `g${mondo.scritti.length}`.padEnd(32, '0');
      mondo.scritti.push([stanza, gruppo, t, d]);
      (mondo.fatti[stanza] ||= []).push({ id: `n${mondo.scritti.length}`, gruppo: g, da: io, quando: Date.now(), t, d, sicuro: true });
      return { gruppo: g, ...vista(stanza) };
    },
    eliminaDelTutto: async ({ stanza, gruppo }) => { mondo.eliminati.push(gruppo); mondo.fatti[stanza] = mondo.fatti[stanza].filter((f) => f.gruppo !== gruppo); return vista(stanza); },
  };
});
import PaginaLavoro, { dettoQuando } from '../src/components/PaginaLavoro';
import { BarraAzienda } from '../src/components/ImpiantoAzienda';
import { repartiAperti, usaLavoro } from '../src/components/usaLavoro';
import { LINGUE_LAVORO, testoLavoro } from '../src/components/testiLavoro';
import { foglioExcel } from '../src/utils/foglioExcel';

const rep = (id, altro) => ({ id, name: id, is_corporate: true, room_kind: 'department', ...altro });
const STANZE = [rep('r1'), rep('r2')];
let n = 0;
const metti = (stanza, gruppo, da, t, d = {}, quando = Date.now() - 1e6) => { n += 1; (mondo.fatti[stanza] ||= []).push({ id: `f${n}`, gruppo, da, quando, t, d, sicuro: true }); };
const giorno = (k) => { const d = new Date(Date.now() + k * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const attendi = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const avviso = vi.fn();
function Prova({ stanze = STANZE, attivo = true, ...altro }) {
  const lavoro = usaLavoro({ attivo, stanze, authToken: 't', io: 'io', decifra: (x) => x });
  return <><BarraAzienda sezione="fare" onVai={() => {}} stanze={[]} urgenti={lavoro.urgenti} io="I" /><PaginaLavoro lavoro={lavoro} nomeStanza={(r) => `Dept ${r.id}`} nomeAzienda="Aurora" showToast={avviso} {...altro} /></>;
}
const apri = async (p) => { const v = render(<Prova {...p} />); await attendi(); return v; };
const attivita = async () => { fireEvent.click(screen.getAllByRole('button', { name: /^Tasks/ })[0]); await attendi(); };
const filtro = (nome) => fireEvent.click(within(screen.getAllByRole('group', { name: 'Show' }).at(-1)).getByRole('button', { name: nome }));
const titoli = () => [...document.querySelectorAll('.lv-riga-testo b')].map((b) => b.textContent);

beforeEach(() => { localStorage.clear(); avviso.mockClear(); Object.assign(mondo, { fatti: {}, scritti: [], eliminati: [], rifiuta: null, responsabile: false, segreto: false, regole: {}, vecchie: [], pronto: true, chieste: [] }); });
afterEach(cleanup);

describe('[palacan-lavoro1] elenco', () => {
  it('Oggi: le mie e quelle di nessuno, prima le urgenti; il numero sulla barra conta oggi e in ritardo', async () => {
    metti('r1', 'a', 'anna', 'nuova', { titolo: 'In ritardo', scade: giorno(-2), chi: ['io'] });
    metti('r2', 'b', 'anna', 'nuova', { titolo: 'Di tutti', scade: giorno(0) });
    metti('r1', 'c', 'anna', 'nuova', { titolo: 'Di Marco', scade: giorno(0), chi: ['marco'] });
    metti('r1', 'd', 'io', 'nuova', { titolo: 'Poi', chi: ['io'] });
    await apri();
    expect(titoli()).toEqual(['In ritardo', 'Di tutti', 'Poi']);
    expect(document.querySelector('.az-barra i').textContent).toBe('2');
    await attivita(); filtro('Department');
    expect(titoli()).toContain('Di Marco');
    expect(screen.getByRole('button', { name: 'Mark as done: Di Marco' }).disabled).toBe(true);
    filtro('Overdue');
    expect(titoli()).toEqual(['In ritardo']);
  });

  it('solo i reparti aperti; chi non e\' in un\'azienda non chiede niente', async () => {
    expect(repartiAperti([rep('1'), rep('2', { storico: true }), rep('3', { nascosta: true }), rep('4', { chiusa: true }), { id: '5', room_kind: 'group' }]).map((r) => r.id)).toEqual(['1']);
    await apri({ attivo: false });
    expect(mondo.chieste).toEqual([]);
    cleanup();
    await apri();
    expect(mondo.chieste.sort()).toEqual(['r1', 'r2']);
  });

  it('spuntata: registrata e annullabile; se il server rifiuta resta li\' e lo dice', async () => {
    metti('r1', 'a', 'anna', 'nuova', { titolo: 'Listino', chi: ['io'] });
    await apri();
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done: Listino' }));
    await attendi(650);
    expect(mondo.scritti.at(-1)).toEqual(['r1', 'a', 'fatta', {}]);
    expect(titoli()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await attendi();
    expect(mondo.scritti.at(-1)[2]).toBe('riaperta');
    mondo.rifiuta = 500;
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done: Listino' }));
    await attendi(650);
    expect(avviso).toHaveBeenCalledWith('Not saved. Try again.', 'error');
    expect(titoli()).toEqual(['Listino']);
  });

  it('le attivita\' di prima si vedono ancora e si segnano fatte col loro gettone', async () => {
    mondo.vecchie = [{ id: 7, title: 'Di prima', status: 'open', assegnato: { username: 'io' } }, { id: 8, undecryptable: true }];
    await apri({ stanze: [rep('r1')] });
    expect(titoli()).toEqual(['Di prima']);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as done: Di prima' }));
    await attendi(650);
    expect(mondo.scritti).toEqual([['vecchia', 7, 'done', 't', 'g-7-stato']]);
  });
});

describe('[palacan-lavoro1] creare e modificare', () => {
  it('modulo: reparto, persone, passaggi; anche il passaggio scritto e non aggiunto', async () => {
    await apri();
    fireEvent.click(screen.getAllByRole('button', { name: 'New task' })[0]);
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'r2' } });
    fireEvent.change(screen.getByLabelText('What needs doing'), { target: { value: ' Buste ' } });
    fireEvent.click(screen.getByRole('button', { name: 'anna' }));
    fireEvent.click(screen.getByRole('radio', { name: 'High' }));
    fireEvent.change(screen.getByLabelText('Add a step'), { target: { value: 'Carta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
    await attendi();
    const [stanza, gruppo, t, d] = mondo.scritti[0];
    expect([stanza, gruppo, t]).toEqual(['r2', null, 'nuova']);
    expect(d).toMatchObject({ titolo: 'Buste', chi: ['anna'], prio: 2, scade: null, passi: [{ t: 'Carta', fatto: false }] });
    expect(screen.getByRole('heading', { level: 1, name: 'Buste' })).toBeTruthy();
  });

  it('si salva solo cio\' che cambia', async () => {
    metti('r1', 'a', 'io', 'nuova', { titolo: 'Listino', descr: 'x' });
    await apri();
    fireEvent.click(screen.getByRole('button', { name: /^Listino/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit task' }));
    fireEvent.change(screen.getByLabelText('What needs doing'), { target: { value: 'Listino nuovo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await attendi();
    expect(mondo.scritti).toEqual([['r1', 'a', 'cambia', { titolo: 'Listino nuovo' }]]);
    expect(document.querySelector('.lv-storia').textContent).toContain('Title changed by io');
  });

  it('se l\'amministratore vuole, ognuno assegna solo a se stesso; il responsabile a tutti', async () => {
    mondo.regole = { lavoro_assegna_altri: false };
    await apri();
    fireEvent.click(screen.getAllByRole('button', { name: 'New task' })[0]);
    expect([...document.querySelectorAll('.lv-persone button')].map((b) => b.textContent.slice(1))).toEqual(['io']);
    cleanup(); mondo.responsabile = true;
    await apri();
    fireEvent.click(screen.getAllByRole('button', { name: 'New task' })[0]);
    expect(document.querySelectorAll('.lv-persone button')).toHaveLength(3);
  });

  it('passaggi, commenti ed elimina; non mia e di un altro = solo lettura e commenti', async () => {
    metti('r1', 'a', 'anna', 'nuova', { titolo: 'Listino', chi: ['io'], passi: [{ id: 'p', t: 'Uno' }] });
    metti('r1', 'b', 'anna', 'nuova', { titolo: 'Di Marco', chi: ['marco'] });
    mondo.segreto = false;
    await apri();
    fireEvent.click(screen.getByRole('button', { name: /^Listino/ }));
    await attendi();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Uno' }));
    fireEvent.change(screen.getByLabelText('Write a comment'), { target: { value: ' ciao ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await attendi();
    expect(mondo.scritti.map((s) => s.slice(2))).toEqual([['passo', { id: 'p', fatto: true }], ['commento', { testo: 'ciao' }]]);
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    await attendi();
    await attivita(); filtro('Department');
    fireEvent.click(screen.getByRole('button', { name: /^Di Marco/ }));
    await attendi();
    expect(screen.queryByRole('button', { name: 'Edit task' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark as done' })).toBeNull();
    expect(screen.getByLabelText('Write a comment')).toBeTruthy();
  });

  it('autore non confermato: si dice', async () => {
    metti('r1', 'a', 'anna', 'nuova', { titolo: 'Listino' });
    metti('r1', 'a', 'marco', 'commento', { testo: 'boh' });
    mondo.fatti.r1[1].sicuro = false;
    await apri();
    fireEvent.click(screen.getByRole('button', { name: /^Listino/ }));
    expect(document.querySelector('.lv-commenti').textContent).toContain('author not confirmed');
  });
});

describe('[palacan-lavoro1] registro', () => {
  const riempi = () => {
    for (const [g, chi, scade] of [['a', 'io', giorno(0)], ['b', 'anna', giorno(-3)]]) { metti('r1', g, 'anna', 'nuova', { titolo: `T ${chi}`, chi: [chi], scade }); metti('r1', g, chi, 'fatta', {}, Date.now()); }
  };
  const righe = () => [...document.querySelectorAll('.lv-registro tbody tr')].map((r) => r.textContent);
  it('ognuno le sue, con l\'avviso; il responsabile o la regola dell\'azienda: tutte', async () => {
    riempi();
    await apri(); await attivita(); filtro('Done');
    expect(righe()).toHaveLength(1);
    expect(screen.getByText('You see tasks you completed, created or were assigned.')).toBeTruthy();
    cleanup(); mondo.regole = { lavoro_registro_tutti: true };
    await apri(); await attivita(); filtro('Done');
    expect(righe()).toHaveLength(2);
    expect([...document.querySelectorAll('.lv-cifre dd')].map((d) => d.textContent)).toEqual(['2', '1', '1']);
    fireEvent.change(screen.getByLabelText('Done by'), { target: { value: 'anna' } });
    expect(righe()).toHaveLength(1);
    expect(righe()[0]).toContain('3 days late');
  });

  it('foglio Excel: uno zip valido, testo che sembra una formula resta testo, caratteri speciali a posto', async () => {
    const b = foglioExcel({ nome: 'Fatte: [a/b]', righe: [['Titolo', 'Quando'], ['=1+1 <b>&"', new Date(2027, 0, 1, 12, 0)], [null, { giorno: new Date(2027, 0, 2) }]] });
    const byte = new Uint8Array(await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsArrayBuffer(b); }));
    const t = new TextDecoder().decode(byte);
    expect([...byte.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(t).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;&amp;&quot;</t>');
    expect(t).not.toContain('<f>');
    expect(t).toContain('<v>46388.5</v>');
    expect(t).toContain('<v>46389</v>');
    expect(t).toContain('<sheet name="Fatte   a b "');
  });
});

describe('[palacan-lavoro1] testi e collegamenti', () => {
  it('5 lingue con le stesse voci, anche dentro la cronologia e le regole', () => {
    const forma = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v === 'object' ? forma(v) : typeof v]).sort());
    expect([...LINGUE_LAVORO].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    for (const l of LINGUE_LAVORO) {
      expect(forma(testoLavoro(l))).toEqual(forma(testoLavoro('en')));
      for (const [k, v] of Object.entries(testoLavoro(l).storia)) expect([k, v.includes('{chi}')]).toEqual([k, true]);
    }
  });

  it('scadenze a parole', () => {
    const x = testoLavoro('it'); const ora = new Date(2027, 0, 12, 10);
    const d = (s) => dettoQuando(s, x, 'it', ora);
    expect([d('2027-01-12'), d('2027-01-13'), d('2027-01-11'), d('2027-01-15'), d('2027-01-09'), d('2026-12-31')]).toEqual(['Oggi', 'Domani', 'Ieri', 'Venerdì', '9 gennaio', '31 dicembre 2026']);
    expect(d(new Date(2027, 0, 12, 16).toISOString())).toBe('16:00');
    expect(d(new Date(2027, 0, 13, 9, 5).toISOString())).toBe('Domani, 09:05');
  });

  it('chiave non ancora arrivata: si dice, e quello che c\'e\' si vede', async () => {
    mondo.pronto = false;
    await apri();
    expect(screen.getAllByRole('status').some((s) => s.textContent.includes('department key'))).toBe(true);
  });

  it('Dashboard: nei reparti "Attivita\'" della chat porta in Lavoro; l\'app personale non chiede niente', () => {
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain("currentRoom?.room_kind === 'department' ? () => {");
    expect(dash).toContain('usaLavoro({ attivo: isEnterprise,');
  });
});
