// tests/colore1Azienda.test.jsx  [palacan-colore1]
//
// Ogni azienda sceglie il colore della sua insegna: all'attivazione o dopo, nell'Amministrazione; lo vedono tutti.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const finto = vi.hoisted(() => ({ get: null, put: null }));
vi.mock('../src/apiService', () => ({
  getColoreAzienda: (...a) => finto.get(...a),
  impostaColoreAzienda: (...a) => finto.put(...a),
}));
import SceltaColore, { ColoreAzienda, LINGUE_COLORE, testoColore } from '../src/components/SceltaColore';
import WorkspaceActivationWizard from '../src/components/WorkspaceActivationWizard';
import { COLORI_AZIENDA, coloreAzienda, ricordaColore, stileColore, useColoreAzienda, _azzeraColore } from '../src/utils/coloreAzienda';

const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
beforeEach(() => {
  localStorage.clear(); _azzeraColore();
  finto.get = vi.fn(async () => ({ colore: 'pesca' }));
  finto.put = vi.fn(async (colore) => ({ colore }));
});
afterEach(cleanup);

const luce = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('[palacan-colore1] i colori', () => {
  it('la scritta scura si legge su tutti e cinque (contrasto almeno 7 a 1)', () => {
    expect(Object.keys(COLORI_AZIENDA)).toHaveLength(5);
    for (const tinta of Object.values(COLORI_AZIENDA)) expect((luce(tinta) + 0.05) / (luce('#06282A') + 0.05), tinta).toBeGreaterThan(7);
  });

  it('non scelto o sconosciuto: acqua; l\'ultimo visto resta sul dispositivo', () => {
    expect(coloreAzienda()).toBe('acqua');
    ricordaColore('lime');
    _azzeraColore();
    expect(coloreAzienda()).toBe('lime');
    for (const c of [null, undefined, 'rosso', 'constructor']) { ricordaColore(c); expect(coloreAzienda()).toBe('acqua'); }
    expect(stileColore('boh')).toEqual({ '--az-campo': COLORI_AZIENDA.acqua });
  });

  it('si rilegge dal server una volta al minuto; un errore non cambia niente', async () => {
    let vista;
    await act(async () => { vista = renderHook(() => useColoreAzienda('t', finto.get)); });
    expect(vista.result.current).toBe('pesca');
    vista.unmount();
    await act(async () => { renderHook(() => useColoreAzienda('t', finto.get)); });
    expect(finto.get).toHaveBeenCalledTimes(1);
    const rotto = vi.fn(async () => { throw new Error('rete'); });
    await act(async () => { renderHook(() => useColoreAzienda('t2', rotto)); });
    expect(coloreAzienda()).toBe('pesca');
  });
});

describe('[palacan-colore1] scelta', () => {
  it('Amministrazione: vale subito; se il server rifiuta torna quello di prima, con un avviso', async () => {
    const avviso = vi.fn();
    let vista;
    await act(async () => { vista = render(<ColoreAzienda authToken="t" nomeAzienda="Aurora" showToast={avviso} />); });
    expect(vista.container.textContent).toContain('Aurora');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Wisteria' })); });
    expect(finto.put).toHaveBeenCalledWith('glicine', 't');
    expect(coloreAzienda()).toBe('glicine');
    finto.put = vi.fn(async () => { throw new Error('403'); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sand' })); });
    expect(coloreAzienda()).toBe('glicine');
    expect(avviso).toHaveBeenCalledWith(testoColore('en').errore, 'error');
  });

  it('attivazione: si sceglie prima di creare l\'azienda; all\'accesso no', () => {
    const setColore = vi.fn();
    const p = { companyName: '', setCompanyName() {}, enterpriseUsername: '', setEnterpriseUsername() {}, enterprisePassword: '', setEnterprisePassword() {}, licenseToken: '', setLicenseToken() {}, onSubmit() {}, onClose() {}, enterpriseError: '', isOlmReady: true, colore: 'pesca', setColore };
    const { rerender } = render(<WorkspaceActivationWizard {...p} isActivationMode />);
    expect(screen.getByRole('dialog').style.getPropertyValue('--az-campo')).toBe(COLORI_AZIENDA.pesca);
    expect(screen.getByRole('button', { name: 'Peach' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Lime' }));
    expect(setColore).toHaveBeenCalledWith('lime');
    rerender(<WorkspaceActivationWizard {...p} isActivationMode={false} />);
    expect(screen.queryByRole('button', { name: 'Lime' })).toBeNull();
  });

  it('App e Dashboard collegate; al server va solo il nome del colore', () => {
    const app = leggi('src/App.jsx');
    expect(app).toContain('          codiceAdmin,\n          coloreScelto\n');
    expect(app).toContain('ricordaColore(workspace?.colore);');
    expect(leggi('src/pages/Dashboard.jsx')).toContain('useColoreAzienda(casa ? authToken : null, apiService.getColoreAzienda);');
    expect(leggi('src/apiService.js')).toContain("fetchWithAuth('/auth/azienda/colore', token, { method: 'PUT', body: JSON.stringify({ colore }) });");
  });

  it('testi in 5 lingue', () => {
    expect([...LINGUE_COLORE].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const chiavi = Object.keys(testoColore('en')).sort();
    for (const l of LINGUE_COLORE) expect(Object.keys(testoColore(l)).sort()).toEqual(chiavi);
    expect(render(<SceltaColore valore="acqua" onScegli={() => {}} />).container.querySelectorAll('button')).toHaveLength(5);
  });
});
