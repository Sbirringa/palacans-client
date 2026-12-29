// tests/ordine1Salvataggi.test.js  [palacan-ordine1]
//
// Due salvataggi della stessa voce partiti uno dopo l'altro: sul dispositivo deve restare l'ULTIMO, anche se la cifratura
// del primo finisce dopo. Prima il piu' vecchio poteva sovrascrivere il nuovo (un messaggio scaduto tornava citato).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { _usaArchivio, salvaDato, leggiDato, salvaStanza, leggiStanza } from '../src/utils/cronologiaLocale';

const A = '11111111-1111-4111-8111-111111111111';
const attesa = (ms) => new Promise((r) => { setTimeout(r, ms); });

beforeEach(() => {
  const dati = new Map();
  _usaArchivio(() => ({
    leggi: async (t, n) => dati.get(`${t}|${n}`),
    scrivi: async (t, n, v) => {
      if (n === 'dato:rotto' && !dati.has('fallito')) { dati.set('fallito', 1); throw new Error('disco'); }
      dati.set(`${t}|${n}`, v);
    },
    cancella: async () => { dati.clear(); return true; },
  }));
});
afterEach(() => { vi.restoreAllMocks(); _usaArchivio(null); });

function primaCifraturaLenta() {
  const vera = crypto.subtle.encrypt.bind(crypto.subtle);
  let n = 0;
  vi.spyOn(crypto.subtle, 'encrypt').mockImplementation(async (...a) => { n += 1; if (n === 1) await attesa(60); return vera(...a); });
}

describe('[palacan-ordine1] resta sempre l\'ultimo salvataggio', () => {
  it('dati della cronologia (scadenze, nomi, chiavi...)', async () => {
    await salvaDato('ada', 'altro', 0); // la chiave del dispositivo c'e' gia'
    primaCifraturaLenta();
    const esiti = await Promise.all([salvaDato('ada', 'x', 'vecchio'), salvaDato('ada', 'x', 'nuovo')]);
    expect(esiti).toEqual([true, true]);
    expect(await leggiDato('ada', 'x')).toBe('nuovo');
  });

  it('messaggi di una chat', async () => {
    await salvaDato('ada', 'altro', 0);
    primaCifraturaLenta();
    await Promise.all([salvaStanza('ada', 's', [{ id: A, text: 'uno' }]), salvaStanza('ada', 's', [], { ancheVuota: true })]);
    expect(await leggiStanza('ada', 's')).toEqual([]);
  });

  it('un salvataggio fallito non ferma quelli dopo', async () => {
    const esiti = await Promise.all([salvaDato('ada', 'rotto', 1), salvaDato('ada', 'rotto', 2)]);
    expect(esiti).toEqual([false, true]);
    expect(await leggiDato('ada', 'rotto')).toBe(2);
  });
});
