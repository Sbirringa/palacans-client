// tests/reparti1App.test.jsx  [palacan-reparti1]
// @vitest-environment jsdom
//
// Quando le meta' si chiedono, si tengono e si dimenticano; la finestra "Togli dal reparto"; i testi nelle 5 lingue.
import fs from 'node:fs';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as sigillo from '../src/utils/sigilloStanze';
import { useSigillo } from '../src/utils/useSigillo';
import FinestraTogli from '../src/admin/FinestraTogli';
import { LINGUE_REPARTI, conNomi, testoReparti } from '../src/components/testiReparti';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));

const A = 'aaaaaaaa-1111-4111-8111-111111111111';
const B = 'bbbbbbbb-2222-4222-8222-222222222222';
const voce = (room_id) => ({ room_id, meta: btoa('x'.repeat(32)), storico: false });
let dal;
const props = (x) => ({
  username: 'd-anna', workspaceId: 'w1', token: 't', primaVolta: false, stanze: [], collegato: () => dal.collegato, chiedi: dal.chiedi,
  alleAperte: dal.aperte, alleChiuse: dal.chiuse, togli: dal.togli, ...x,
});
const usa = (x) => renderHook((p) => useSigillo(p), { initialProps: props(x) });
const passa = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  localStorage.clear();
  sigillo.spegniSigillo();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  dal = { collegato: true, chiedi: vi.fn(async () => ({ stanze: [voce(A)] })), aperte: vi.fn(), chiuse: vi.fn(), togli: vi.fn(async () => {}) };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useSigillo', () => {
  it('account personale: pronto subito, niente richieste, niente sigillo', () => {
    const { result } = usa({ workspaceId: null });
    expect(result.current).toMatchObject({ pronto: true, chiuse: false });
    expect(dal.chiedi).not.toHaveBeenCalled();
    expect(sigillo.sigilloAttivo()).toBe(false);
  });

  it('azienda: pronto solo dopo la risposta; collegati al server non si richiede piu\' niente', async () => {
    const { result } = usa();
    expect(result.current.pronto).toBe(false);
    await vi.waitFor(() => expect(result.current.pronto).toBe(true));
    expect(dal.aperte).toHaveBeenCalledWith([A]);
    await passa(60 * 60 * 1000);
    expect(dal.chiedi).toHaveBeenCalledTimes(1);
    expect(sigillo.stanzaAperta(A)).toBe(true);
  });

  it('senza server per piu\' di 5 minuti si chiude; tornata la rete si riapre', async () => {
    const { result } = usa();
    await vi.waitFor(() => expect(result.current.pronto).toBe(true));
    dal.collegato = false;
    dal.chiedi.mockRejectedValue(new Error('rete'));
    await passa(4 * 60 * 1000);
    expect(dal.chiuse).not.toHaveBeenCalled();
    await passa(2 * 60 * 1000);
    expect(dal.chiuse).toHaveBeenCalledTimes(1);
    expect(sigillo.tutteChiuse()).toBe(true);
    dal.chiedi.mockResolvedValue({ stanze: [voce(A)] });
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await vi.waitFor(() => expect(sigillo.stanzaAperta(A)).toBe(true));
    expect(dal.aperte).toHaveBeenCalledTimes(2);
  });

  it('il server rifiuta (bloccato): si chiude subito e non cancella niente', async () => {
    const { result } = usa();
    await vi.waitFor(() => expect(result.current.pronto).toBe(true));
    dal.chiedi.mockRejectedValue(Object.assign(new Error('no'), { status: 403 }));
    await act(async () => { await result.current.verifica(); });
    expect(dal.chiuse).toHaveBeenCalledTimes(1);
    expect(dal.togli).not.toHaveBeenCalled();
  });

  it('tolto mentre l\'app era chiusa: alla riapertura si toglie dal dispositivo', async () => {
    localStorage.setItem('palacan_stanze_sigillate_d-anna', JSON.stringify([A, B]));
    usa();
    await vi.waitFor(() => expect(dal.togli).toHaveBeenCalledWith(B));
    expect(dal.togli).toHaveBeenCalledTimes(1);
  });

  it('password provvisoria: non si chiede; cambiata, si chiede. Un reparto nuovo nell\'elenco: si richiede', async () => {
    const { result, rerender } = usa({ primaVolta: true });
    expect(result.current.pronto).toBe(true);
    expect(dal.chiedi).not.toHaveBeenCalled();
    rerender(props());
    await vi.waitFor(() => expect(dal.chiedi).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(sigillo.stanzaAperta(A)).toBe(true));
    dal.chiedi.mockResolvedValue({ stanze: [voce(A), voce(B)] });
    rerender(props({ stanze: [{ id: A }, { id: B }] }));
    await passa(6000);
    expect(dal.chiedi).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(sigillo.stanzaAperta(B)).toBe(true));
  });
});

describe('finestra "Togli dal reparto"', () => {
  beforeEach(() => vi.useRealTimers());
  it('parte da "cancella" e manda la scelta', async () => {
    const onTogli = vi.fn();
    render(<FinestraTogli nome="Anna" reparto="Marketing" onAnnulla={() => {}} onTogli={onTogli} />);
    screen.getByText('Togli Anna da Marketing');
    const [cancella, lascia] = screen.getAllByRole('radio');
    expect(cancella.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Togli dal reparto' }));
    fireEvent.click(lascia);
    fireEvent.click(screen.getByRole('button', { name: 'Togli dal reparto' }));
    await waitFor(() => expect(onTogli.mock.calls).toEqual([[false], [true]]));
  });
  it('mentre lavora non si chiude e non si preme due volte', () => {
    const onAnnulla = vi.fn(); const onTogli = vi.fn();
    render(<FinestraTogli nome="Anna" reparto="M" inCorso onAnnulla={onAnnulla} onTogli={onTogli} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.submit(screen.getByRole('dialog'));
    expect(onAnnulla).not.toHaveBeenCalled();
    expect(onTogli).not.toHaveBeenCalled();
  });
});

describe('testi e collegamenti', () => {
  it('5 lingue con le stesse voci, e nessuna promessa assoluta', () => {
    expect(LINGUE_REPARTI.sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const voci = Object.keys(testoReparti('it')).sort();
    for (const l of LINGUE_REPARTI) {
      expect(Object.keys(testoReparti(l)).sort()).toEqual(voci);
      expect(Object.values(testoReparti(l)).join(' ')).not.toMatch(/100%|garant|impossib/i);
      expect(conNomi(testoReparti(l).titolo, '$&Anna', 'Vendite')).toMatch(/\$&Anna.*Vendite/);
    }
    expect(testoReparti('pt').togli).toBe(testoReparti('en').togli);
  });
  it('App: prima le meta\', poi gli archivi e il canale; nessun collegamento per lo storico', () => {
    const app = fs.readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('if (!isOlmReady || !authToken || !currentUsername || !sigilloPronto) return;');
    expect(app).toContain('if (!sigilloPronto) return;');
    expect(app.indexOf('if (eStorico(roomId))')).toBeLessThan(app.indexOf('connectWs(roomId, token, {'));
    expect((app.match(/stanza: roomId/g) || []).length).toBeGreaterThanOrEqual(2);
  });
});
