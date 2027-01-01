// tests/lavoro1Stato.test.js  [palacan-lavoro1]  Dal registro alle attivita': scadenze, registro delle fatte, chi puo' fare cosa.
import { describe, expect, it } from 'vitest';
import { attivitaDaiFatti, contaFatte, daVecchia, faiScadenza, fatteVisibili, fineDi, inRitardo, perQuando, posso, possoSpuntare, ritardoDi } from '../src/utils/lavoroStato';

const ORA = new Date(2027, 0, 12, 10, 0).getTime();
const G = 'a'.repeat(32);
let n = 0;
const f = (t, d = {}, piu = {}) => { n += 1; return { id: `r${n}`, seq: n, gruppo: G, da: 'anna', quando: ORA - 1000 + n, t, d, sicuro: true, ...piu }; };
const una = (...fatti) => attivitaDaiFatti([f('nuova', { titolo: 'Listino', scade: '2027-01-12' }), ...fatti], 'S', ORA + 1e6)[0];

describe('[palacan-lavoro1] dal registro alle attivita\'', () => {
  it('ogni cambio resta nella storia con chi e cosa; quello che non cambia niente non fa rumore', () => {
    const a = una(f('cambia', { scade: '2027-01-15', titolo: 'Listino' }, { da: 'marco' }), f('cambia', { chi: ['giulia', 'giulia'] }), f('fatta', {}, { da: 'giulia' }), f('fatta', {}, { da: 'marco' }), f('riaperta'), f('fatta', {}, { da: 'marco' }));
    expect(a.storia.map((s) => [s.t, s.da])).toEqual([['nuova', 'anna'], ['scade', 'marco'], ['chi', 'anna'], ['fatta', 'giulia'], ['riaperta', 'anna'], ['fatta', 'marco']]);
    expect(a).toMatchObject({ scade: '2027-01-15', chi: ['giulia'], fatta: { da: 'marco' } });
  });

  it('passaggi e commenti', () => {
    const a = attivitaDaiFatti([f('nuova', { titolo: 'x', passi: [{ id: '1', t: 'uno' }, { id: '2', t: '  ' }, 'rotto'] }), f('passo', { id: '1', fatto: true }), f('passo', { id: '1', fatto: true }), f('passo', { id: 'boh', fatto: true }), f('commento', { testo: ' ciao ' }), f('commento', { testo: '' })], 'S')[0];
    expect(a.passi).toEqual([{ id: '1', t: 'uno', fatto: true }]);
    expect(a.commenti.map((c) => c.testo)).toEqual(['ciao']);
    expect(a.storia.map((s) => s.t)).toEqual(['nuova', 'passo']);
  });

  it('contenuti strani: senza la riga che la crea non esiste, i campi sbagliati si ignorano, il futuro non esiste', () => {
    expect(attivitaDaiFatti([f('fatta'), f('commento', { testo: 'x' })], 'S')).toEqual([]);
    const a = una(f('cambia', { titolo: '', prio: 9, scade: 'domani', chi: 'x', passi: 5 }), f('boh', { titolo: 'no' }), f('fatta', {}, { quando: ORA + 1e12 }));
    expect(a).toMatchObject({ titolo: 'Listino', prio: 0, scade: '2027-01-12', chi: [], passi: [] });
    expect(a.fatta.quando).toBe(ORA + 1e6);
  });

  it('scadenza di un giorno = fino a mezzanotte, dovunque; con l\'ora = a quell\'ora', () => {
    expect(fineDi('2027-01-12')).toEqual(new Date(2027, 0, 12, 23, 59, 59, 999));
    expect(faiScadenza('2027-01-12', '')).toBe('2027-01-12');
    expect(new Date(faiScadenza('2027-01-12', '16:00'))).toEqual(new Date(2027, 0, 12, 16, 0));
    expect(faiScadenza('', '16:00')).toBeNull();
    const a = una();
    expect(inRitardo(a, new Date(2027, 0, 12, 22))).toBe(false);
    expect(inRitardo(a, new Date(2027, 0, 13, 0, 1))).toBe(true);
    expect(inRitardo({ ...a, scade: faiScadenza('2027-01-12', '09:00') }, new Date(ORA))).toBe(true);
  });

  it('divise per quando scadono, le piu\' urgenti prima', () => {
    const a = (id, scade, prio = 0) => ({ id, scade, prio, creata: 1, fatta: null });
    const g = perQuando([a(1, null), a(2, '2027-01-12'), a(3, '2027-01-12', 2), a(4, '2027-01-11'), a(5, '2027-01-14'), a(6, '2027-03-01'), { ...a(7, '2027-01-12'), fatta: {} }], new Date(ORA));
    expect(g.map(([k, v]) => [k, v.map((x) => x.id)])).toEqual([['ritardo', [4]], ['oggi', [3, 2]], ['settimana', [5]], ['dopo', [6]], ['senza', [1]]]);
  });
});

describe('[palacan-lavoro1] registro e permessi', () => {
  const fatta = (id, da, quando, altro) => ({ id, stanza: 'S', creatore: 'capo', chi: [da], scade: '2027-01-10', fatta: { da, quando: new Date(...quando).getTime() }, ...altro });
  it('in tempo, in ritardo, senza scadenza', () => {
    const t = [fatta(1, 'anna', [2027, 0, 10, 23]), fatta(2, 'anna', [2027, 0, 12, 1]), fatta(3, 'anna', [2027, 0, 11, 0, 5]), fatta(4, 'anna', [2027, 0, 5], { scade: null })];
    expect(t.map(ritardoDi)).toEqual([0, 2, 1, null]);
    expect(contaFatte(t)).toEqual({ totale: 4, entro: 1, dopo: 2 });
  });
  it('ognuno vede le sue; il responsabile tutte; le piu\' recenti prima', () => {
    const t = [fatta(1, 'anna', [2027, 0, 1]), fatta(2, 'marco', [2027, 0, 2]), fatta(3, 'anna', [2027, 0, 3])];
    expect(fatteVisibili(t, { io: 'anna', tuttoDi: () => false }).map((a) => a.id)).toEqual([3, 1]);
    expect(fatteVisibili(t, { io: 'anna', tuttoDi: (s) => s === 'S' }).map((a) => a.id)).toEqual([3, 2, 1]);
  });
  it('la cambia chi l\'ha creata, chi la fa o il responsabile; quella di nessuno la prende chiunque', () => {
    const a = { creatore: 'anna', chi: ['marco'] };
    expect(['anna', 'marco', 'luca'].map((io) => posso(a, { io }))).toEqual([true, true, false]);
    expect(posso(a, { io: 'luca', responsabile: true })).toBe(true);
    expect(posso({ ...a, chi: [] }, { io: 'luca' })).toBe(true);
    const v = daVecchia({ id: 5, title: 'Prima', status: 'done', due_date: '2027-01-09T17:00:00Z', assegnato: { username: 'luca' }, creatore: 'anna', updated_at: '2027-01-08T10:00:00Z' }, 'S');
    expect(v).toMatchObject({ id: 'v:5', titolo: 'Prima', chi: ['luca'], scade: '2027-01-09T17:00:00Z' });
    expect([posso(v, { io: 'anna' }), possoSpuntare(v, { io: 'anna' }), daVecchia({ undecryptable: true }, 'S')]).toEqual([false, true, null]);
  });
});
