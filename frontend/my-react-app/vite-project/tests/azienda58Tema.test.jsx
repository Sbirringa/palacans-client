// tests/azienda58Tema.test.jsx  [palacan-azienda58]
//
// Colori delle aziende: leggibili in tutti e cinque i colori, chiaro e scuro; il tema ricavato e' aggiornato; senza azienda
// non resta niente sulla pagina.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { genera, traduci } from '../scripts/genera-tema-azienda.mjs';
import { TINTE_AZIENDA, COLORI_AZIENDA } from '../src/utils/coloreAzienda';
import { usaTemaAzienda, impostaAspetto, temaEmoji, _azzeraAspetto } from '../src/utils/temaAzienda';
import { SceltaAspetto } from '../src/components/ImpiantoAzienda.jsx';

const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const css = leggi('src/styles/azienda.css');
const luce = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrasto = (a, b) => { const [x, y] = [luce(a), luce(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const variabili = (blocco) => Object.fromEntries([...blocco.matchAll(/--([a-z]+): (#[0-9A-F]{6})/g)].map((m) => [m[1], m[2]]));
const chiaro = variabili(css.slice(css.indexOf('html.az-tema {'), css.indexOf("html.az-tema[data-az-modo='scuro']")));
const scuro = variabili(css.slice(css.indexOf("html.az-tema[data-az-modo='scuro']"), css.indexOf('html.palacan-app.az-tema,')));

beforeEach(() => { localStorage.clear(); _azzeraAspetto(); });
afterEach(cleanup);

describe('[palacan-azienda58] colori', () => {
  it('testi leggibili (almeno 4,5) in ogni colore, di giorno e di notte', () => {
    expect(Object.keys(TINTE_AZIENDA)).toEqual(Object.keys(COLORI_AZIENDA));
    for (const [nome, c] of Object.entries(TINTE_AZIENDA)) {
      expect(contrasto('#FFFFFF', c.d), `${nome}: bianco sul fondo`).toBeGreaterThan(7);
      expect(contrasto('#101C1B', c.p), `${nome}: scuro sul chiaro`).toBeGreaterThan(7);
      expect(contrasto(c.d, chiaro.velo), `${nome}: nome nella bolla`).toBeGreaterThan(4.5);
      expect(contrasto(c.p, c.n2), `${nome}: nome nella bolla, notte`).toBeGreaterThan(4.5);
      expect(contrasto(chiaro.mu, c.t), `${nome}: ora nella bolla`).toBeGreaterThan(4.5);
      expect(contrasto(scuro.ink, c.ts), `${nome}: testo nella bolla, notte`).toBeGreaterThan(6);
      for (const t of ['ink', 'mu', 'allarme', 'ambra']) for (const f of ['n0', 'n1', 'n2']) expect(contrasto(scuro[t], c[f]), `${nome}, notte: ${t} su ${f}`).toBeGreaterThan(4.5);  // [palacan-chat60]
    }
    for (const t of ['ink', 'mu', 'allarme', 'ambra']) for (const f of ['carta', 'velo']) expect(contrasto(chiaro[t], chiaro[f]), `${t} su ${f}`).toBeGreaterThan(4.5);
  });

  it('[palacan-notte1] di notte e\' scuro davvero: fondo e foglio quasi neri, barra, elenco e testate comprese', () => {
    for (const [nome, c] of Object.entries(TINTE_AZIENDA)) {
      expect(luce(c.n0), `${nome}: fondo`).toBeLessThan(0.005);
      expect(luce(c.n1), `${nome}: foglio`).toBeLessThan(0.01);
      expect(luce(c.n2), `${nome}: riquadri`).toBeLessThan(0.025);
      expect(luce(c.n0) < luce(c.n1) && luce(c.n1) < luce(c.n2), `${nome}: tre livelli distinti`).toBe(true);
    }
    expect(css.slice(css.indexOf("html.az-tema[data-az-modo='scuro']"))).toContain('--fondo: var(--az-n0)');
    expect(css).not.toMatch(/background(-color)?: var\(--az-d\)/);  // il colore pieno solo attraverso --fondo, che di notte cambia
  });

  it('il tema ricavato e\' quello del tema generale di adesso e vale solo in azienda', () => {
    const nuovo = genera(leggi('src/styles/palacan-tema.css'));
    expect(leggi('src/styles/aziendaTema.css'), 'eseguire: node scripts/genera-tema-azienda.mjs').toBe(nuovo);
    for (const riga of nuovo.split('\n').filter((r) => r.includes('{') && !r.includes('@media') && !r.startsWith('/*'))) expect(riga.trim().startsWith('html.palacan-app.az-tema')).toBe(true);
    expect(traduci('color', '#07080E')).toBe('var(--suaz)');
    expect(traduci('background-color', '#07080E')).toBe('var(--carta)');
  });
});

describe('[palacan-azienda58] aspetto', () => {
  const Prova = ({ attivo }) => { usaTemaAzienda(attivo, 'pesca'); return <SceltaAspetto />; };
  it('mette classe, modo e tinte, e li toglie quando l\'azienda non c\'e\' piu\'', () => {
    const h = document.documentElement;
    const { rerender } = render(<Prova attivo />);
    expect(h.classList.contains('az-tema')).toBe(true);
    expect(h.style.getPropertyValue('--az-d')).toBe(TINTE_AZIENDA.pesca.d);
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(h.dataset.azModo).toBe('scuro');
    expect(temaEmoji()).toBe('dark');
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(temaEmoji()).toBe('light');
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(localStorage.getItem('palacan_aspetto_azienda')).toBe('scuro');
    act(() => impostaAspetto('boh'));
    expect(screen.getByRole('radio', { name: 'Automatic' }).getAttribute('aria-checked')).toBe('true');
    rerender(<Prova attivo={false} />);
    expect(h.classList.contains('az-tema')).toBe(false);
    expect(h.dataset.azModo).toBeUndefined();
    expect(temaEmoji()).toBe('dark');  // l'app personale e' scura
    expect(h.style.getPropertyValue('--az-d')).toBe('');
  });
  it('automatico segue il sistema', () => {
    const vero = window.matchMedia;
    window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<Prova attivo />);
    expect(document.documentElement.dataset.azModo).toBe('scuro');
    window.matchMedia = vero;
  });
});
