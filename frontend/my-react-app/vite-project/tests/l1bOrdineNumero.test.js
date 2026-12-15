// @vitest-environment jsdom
// tests/l1bOrdineNumero.test.js  [palacan-l1b]
// Il numero d'ordine ricordato di una chat puo' solo crescere: un elenco vecchio non lo abbassa, quindi una chat non
// "salta" in cima al giro dopo senza niente di nuovo. Una chat con un numero cresciuto sale ancora.
import { describe, it, expect, beforeEach } from 'vitest';
import { impostaUtenteAttivita, ordinaStanze } from '../src/utils/ultimaAttivita';

const UTENTE = 'prova_l1b';
const mappa = () => JSON.parse(localStorage.getItem(`palacan_ultima_attivita_${UTENTE}`) || '{}');
const ids = (l) => l.map((s) => s.id);
const BASE = Date.now() - 60 * 60000;

describe('[palacan-l1b] numero d\'ordine delle chat', () => {
  beforeEach(() => { localStorage.clear(); impostaUtenteAttivita(UTENTE); });

  it('un elenco vecchio non abbassa il numero e non fa risalire la chat', () => {
    ordinaStanze([{ id: 'a', ultimo_numero: 5 }, { id: 'b', ultimo_numero: 1 }], BASE);
    ordinaStanze([{ id: 'a', ultimo_numero: 7 }, { id: 'b', ultimo_numero: 1 }], BASE + 60000);  // a sale
    ordinaStanze([{ id: 'b', ultimo_numero: 2 }, { id: 'a', ultimo_numero: 7 }], BASE + 120000);  // b sale dopo
    expect(mappa().a.n).toBe(7);
    ordinaStanze([{ id: 'a', ultimo_numero: 5 }, { id: 'b', ultimo_numero: 2 }], BASE + 180000);  // elenco vecchio
    expect(mappa().a.n).toBe(7);
    expect(mappa().a.t).toBe(BASE + 60000);
    const dopo = ordinaStanze([{ id: 'a', ultimo_numero: 7 }, { id: 'b', ultimo_numero: 2 }], BASE + 240000);
    expect(ids(dopo)).toEqual(['b', 'a']);
    expect(mappa().a.t).toBe(BASE + 60000);
  });

  it('un numero cresciuto porta ancora la chat in cima', () => {
    ordinaStanze([{ id: 'a', ultimo_numero: 3 }, { id: 'b', ultimo_numero: 3 }], BASE);
    ordinaStanze([{ id: 'a', ultimo_numero: 4 }, { id: 'b', ultimo_numero: 3 }], BASE + 60000);
    const l = ordinaStanze([{ id: 'a', ultimo_numero: 4 }, { id: 'b', ultimo_numero: 9 }], BASE + 120000);
    expect(ids(l)).toEqual(['b', 'a']);
    expect(l[0].last_message_at).toBe(new Date(BASE + 120000).toISOString());
  });
});
