// tests/errori1Riquadro.test.js  [palacan-errori1]
// Il riquadro rosso degli errori JavaScript compare solo con ?debug=1 (anche dopo, nella stessa scheda): mai agli
// utenti. E "Script error." senza file (uno script di un altro sito: estensioni, traduttore di Safari) non si mostra mai.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

vi.mock('../src/apiService.js', () => ({ getIceServers: vi.fn(), signalCall: vi.fn() }));

function carica(search, memoria = {}) {
  const ascolta = {};
  const aggiunti = [];
  const contesto = {
    location: { search },
    sessionStorage: { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); } },
    document: {
      getElementById: () => null,
      createElement: () => ({ style: {}, textContent: '' }),
      body: { appendChild: (n) => aggiunti.push(n) },
    },
    window: { addEventListener: (nome, f) => { ascolta[nome] = f; } },
  };
  vm.runInNewContext(readFileSync('public/errori-pagina.js', 'utf8'), contesto);
  return { ascolta, aggiunti, memoria };
}

const errore = { message: 'TypeError: x is undefined', filename: 'https://app.esempio.test/assets/index.js', lineno: 1, colno: 2 };

describe('errori1 - riquadro degli errori', () => {
  it('senza ?debug=1 non compare mai', () => {
    const { ascolta, aggiunti } = carica('');
    ascolta.error(errore);
    ascolta.unhandledrejection({ reason: new Error('x') });
    expect(aggiunti).toHaveLength(0);
  });
  it('con ?debug=1 compare, e resta attivo nella stessa scheda', () => {
    const { ascolta, aggiunti, memoria } = carica('?debug=1');
    ascolta.error(errore);
    expect(aggiunti).toHaveLength(1);
    const dopo = carica('', memoria);
    dopo.ascolta.error(errore);
    expect(dopo.aggiunti).toHaveLength(1);
  });
  it('"Script error." di un altro sito non compare nemmeno con ?debug=1', () => {
    const { ascolta, aggiunti } = carica('?debug=1');
    ascolta.error({ message: 'Script error.', filename: '', lineno: 0, colno: 0 });
    expect(aggiunti).toHaveLength(0);
  });
});

describe('errori1 - schermata di blocco', () => {
  it('sfondo pieno: le chat sotto non si vedono (prima il centro era trasparente)', () => {
    const testo = readFileSync('src/components/BloccoInattivita.jsx', 'utf8');
    expect(testo).toContain("background: `radial-gradient(ellipse at 50% 30%, rgba(157,180,255,0.12), transparent 65%), ${BRAND.abisso}`");
    expect(testo).not.toContain('rgba(157,180,255,0.12), ${BRAND.abisso} 65%)`');
  });
});

describe('errori1 - tasto Invia sul telefono', () => {
  it('toccarlo non toglie la tastiera: il primo tocco manda il messaggio', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    const i = d.indexOf("aria-label={inModifica ? xa.salva : t('dashboard.chat_layout.send_aria')}");
    const pezzo = d.slice(i - 1100, i);
    expect(pezzo).toContain('onPointerDown={(e) => e.preventDefault()}');
    expect(pezzo).toContain('onMouseDown={(e) => e.preventDefault()}');
  });
});

describe('errori1 - separatori di giorno nella chat', () => {
  it('compaiono dove cambia il giorno, con Oggi/Ieri/giorno/data', async () => {
    const { serveSeparatore, etichettaGiorno } = await import('../src/utils/giorniMessaggi.js');
    const ora = new Date(2026, 11, 9, 17, 0).getTime();
    const m = (g, h) => ({ created_at: new Date(2026, 11, g, h, 0).toISOString() });
    const lista = [m(1, 10), m(1, 11), m(7, 9), m(8, 9), m(9, 8), m(9, 16), { created_at: '' }, m(9, 17)];
    expect(lista.map((_, i) => serveSeparatore(lista, i))).toEqual([true, false, true, true, true, false, false, false]);
    const op = { ora, lingua: 'it', oggi: 'Oggi', ieri: 'Ieri' };
    expect(etichettaGiorno(m(9, 8), op)).toBe('Oggi');
    expect(etichettaGiorno(m(8, 9), op)).toBe('Ieri');
    expect(etichettaGiorno(m(7, 9), op)).toBe('lunedì');
    expect(etichettaGiorno(m(1, 10), op)).toBe('1 dicembre');
    expect(etichettaGiorno({ created_at: new Date(2025, 2, 3).toISOString() }, op)).toBe('3 marzo 2025');
  });
  it('la chat mostra il separatore sopra la bolla', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(d).toContain('serveSeparatore(messages, idx) ? (');
    expect(d).toContain('className="pa-giorno"');
  });
});

describe('errori1 - aprendo una chat i messaggi arrivati si vedono subito', () => {
  it('prima la cronologia, poi la condivisione della chiave (che, se falliva, la bloccava)', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    const a = app.indexOf('[palacan-errori1] prima la cronologia');
    expect(a).toBeGreaterThan(0);
    const pezzo = app.slice(a, a + 1400);
    expect(pezzo.indexOf('await fetchHistory();')).toBeLessThan(pezzo.indexOf('await ensureRoomKeyShared(roomId);'));
  });
});

describe('errori1 - videochiamate', () => {
  it('H264 preferito, movimento fluido, banda massima', () => {
    const cm = readFileSync('src/callManager.js', 'utf8');
    expect(cm).toContain('export function preferisciH264(pc)');
    expect(cm).toContain("track.contentHint = 'motion'");
    expect((cm.match(/preferisciH264\(pc\);/g) || []).length).toBe(2);
    expect((cm.match(/limitaInvio\(pc\)\.catch/g) || []).length).toBe(2);
  });
  it('preferisciH264 e limitaInvio non rompono un collegamento senza queste funzioni', async () => {
    const { preferisciH264 } = await import('../src/callManager.js');
    const { limitaInvio } = await import('../src/utils/qualitaChiamata.js');  // [palacan-qualita1]
    expect(() => preferisciH264({})).not.toThrow();
    await expect(limitaInvio({})).resolves.toBeUndefined();
  });
});
