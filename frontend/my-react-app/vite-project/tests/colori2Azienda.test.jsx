// tests/colori2Azienda.test.jsx  [palacan-colori2]
//
// Qualunque colore dal pannello: l'app resta leggibile di giorno e di notte. Il pannello prova senza salvare, "Annulla" torna
// indietro. Il pulsante per creare un reparto si trova sempre.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const finto = vi.hoisted(() => ({ get: null, put: null }));
vi.mock('../src/apiService', () => ({ getColoreAzienda: (...a) => finto.get(...a), impostaColoreAzienda: (...a) => finto.put(...a) }));
import { ColoreAzienda } from '../src/components/SceltaColore';
import { ALTRI_COLORI, TINTE_AZIENDA, coloreAzienda, ricordaColore, tinteDi, chiaroDi, _azzeraColore } from '../src/utils/coloreAzienda';
import { tinteDaColore, contrasto, daHsv, inHsv, inOklch } from '../src/utils/tinteDaColore';

const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const pagina = () => document.documentElement.style.getPropertyValue('--az-d');

beforeEach(() => {
  localStorage.clear(); _azzeraColore(); document.documentElement.removeAttribute('style');
  finto.get = vi.fn(async () => ({ colore: 'acqua' }));
  finto.put = vi.fn(async (colore) => ({ colore }));
});
afterEach(cleanup);

describe('[palacan-colori2] tinte da un colore qualsiasi', () => {
  it('leggibili in ogni punto del pannello, nero, bianco e grigi compresi', () => {
    const prove = ['#000000', '#FFFFFF', '#808080', ...Object.values(ALTRI_COLORI)];
    for (let h = 0; h < 360; h += 15) for (const s of [0.15, 0.5, 1]) for (const v of [0.1, 0.45, 1]) prove.push(daHsv({ h, s, v }));
    for (const hex of prove) {
      const c = tinteDaColore(hex);
      expect(Object.keys(c).sort()).toEqual(Object.keys(TINTE_AZIENDA.acqua).sort());
      for (const [k, v] of Object.entries(c)) expect(v, `${hex} ${k}`).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrasto('#FFFFFF', c.d), `${hex}: bianco sul fondo`).toBeGreaterThan(7);
      expect(contrasto('#101C1B', c.p), `${hex}: scuro sul chiaro`).toBeGreaterThan(7);
      expect(contrasto('#06282A', c.p), `${hex}: scritta dell'accesso`).toBeGreaterThan(6);
      expect(contrasto(c.d, '#F2F5F4'), `${hex}: nome nella bolla`).toBeGreaterThan(4.5);
      expect(contrasto('#566563', c.t), `${hex}: ora nella bolla`).toBeGreaterThan(4.5);
      expect(contrasto('#F4F4F3', c.ts), `${hex}: bolla di notte`).toBeGreaterThan(6);
      for (const f of ['n0', 'n1', 'n2']) { expect(contrasto('#B7B9B8', c[f]), `${hex}: notte ${f}`).toBeGreaterThan(4.5); expect(contrasto(c.p, c[f]), `${hex}: colore su ${f}`).toBeGreaterThan(4.5); }
    }
  });

  it('la tonalita\' resta quella scelta', () => {
    for (const hex of Object.values(ALTRI_COLORI)) {
      const a = inOklch(hex); const b = inOklch(tinteDaColore(hex).g1);
      if (a.C > 0.05) expect(Math.abs(Math.atan2(Math.sin(a.H - b.H), Math.cos(a.H - b.H))), hex).toBeLessThan(0.06);
    }
  });

  it('dal codice al pannello e ritorno senza perdite; i nomi di prima non cambiano', () => {
    for (const hex of ['#000000', '#FFFFFF', '#2563EB', '#F2B705', '#5B6470', '#00FF7F']) expect(daHsv(inHsv(hex))).toBe(hex);
    ricordaColore('#2563eb');
    expect(coloreAzienda()).toBe('#2563EB');
    expect(tinteDi('pesca')).toBe(TINTE_AZIENDA.pesca);
    expect(tinteDi('#12345')).toBe(TINTE_AZIENDA.acqua);
    expect(chiaroDi('#2563EB')).toBe(tinteDaColore('#2563EB').p);
  });
});

describe('[palacan-colori2] pannello', () => {
  const apri = async (avviso = vi.fn()) => {
    let vista;
    await act(async () => { vista = render(<ColoreAzienda authToken="t" showToast={avviso} />); });
    fireEvent.click(screen.getByRole('button', { name: 'All colors' }));
    return vista;
  };
  const passo = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); });

  it('mentre si sceglie cambia la pagina ma non si salva; Annulla rimette le tinte dell\'azienda', async () => {
    await apri();
    fireEvent.change(screen.getByLabelText('Color code'), { target: { value: '#dc2626' } });
    await passo();
    expect(pagina()).toBe(tinteDaColore('#DC2626').d);
    expect(finto.put).not.toHaveBeenCalled();
    expect(coloreAzienda()).toBe('acqua');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(pagina()).toBe(TINTE_AZIENDA.acqua.d);
    expect(screen.queryByLabelText('Color code')).toBeNull();
  });

  it('cambiando sezione senza salvare tornano le tinte dell\'azienda', async () => {
    const vista = await apri();
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '300' } });
    await passo();
    expect(pagina()).not.toBe(TINTE_AZIENDA.acqua.d);
    vista.unmount();
    expect(pagina()).toBe(TINTE_AZIENDA.acqua.d);
  });

  it('salva il codice; se il server rifiuta torna quello di prima con un avviso', async () => {
    const avviso = vi.fn();
    await apri(avviso);
    fireEvent.change(screen.getByLabelText('Color code'), { target: { value: '8B3FD9' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Use this color' })); });
    expect(finto.put).toHaveBeenCalledWith('#8B3FD9', 't');
    expect(coloreAzienda()).toBe('#8B3FD9');
    finto.put = vi.fn(async () => { throw new Error('422'); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Red' })); });
    expect(coloreAzienda()).toBe('#8B3FD9');
    expect(avviso).toHaveBeenCalled();
  });

  it('riquadro con la tastiera, codice sbagliato ignorato', async () => {
    await apri();
    const codice = screen.getByLabelText('Color code');
    fireEvent.change(codice, { target: { value: '#808080' } });
    const riquadro = within(screen.getByRole('group', { name: 'All colors' })).getByRole('slider', { name: 'Intensity and brightness' });
    fireEvent.keyDown(riquadro, { key: 'ArrowRight', shiftKey: true });
    expect(riquadro.getAttribute('aria-valuenow')).toBe('10');
    const prima = codice.value;
    fireEvent.change(codice, { target: { value: '#12' } });
    fireEvent.blur(codice);
    expect(codice.value).toBe(prima);
  });
});

describe('[palacan-colori2] nuovo reparto si trova sempre', () => {
  it('toccare "Reparti" dimentica l\'ultimo aperto; dal + della chat solo per l\'amministratore', () => {
    const admin = leggi('src/admin/AdminApp.jsx');
    expect(admin.match(/localStorage\.removeItem\(getSelectedRoomKey\(currentUsername\)\)/g)).toHaveLength(2);
    expect(leggi('src/pages/Dashboard.jsx')).toContain('onNuovoReparto={isEnterprise && isAdmin ? onNuovoReparto : null}');
    expect(leggi('src/styles/azienda.css')).toContain('.az-pannello:has(.az-indietro) > .az-titolo:not(:has(.az-bottone))');
  });
});
