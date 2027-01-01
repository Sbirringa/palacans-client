// tests/foto1Visore.test.jsx  [palacan-foto1]  Zoom, salvataggio sul dispositivo e velocita' dei vocali.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MASSIMO, dentro, verso } from '../src/utils/zoomFoto';
import { salvaSulDispositivo } from '../src/utils/salvaFile';
import { datiAperti, dimenticaAperti, ricordaAperto } from '../src/utils/fileAperti';
import { Audio, Visore } from '../src/components/Allegati.jsx';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
URL.revokeObjectURL = vi.fn();
const tocco = (si) => vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('coarse') === si, addEventListener() {}, removeEventListener() {} }));
afterEach(() => { cleanup(); dimenticaAperti(); vi.unstubAllGlobals(); delete navigator.canShare; delete navigator.share; });
const blob = () => new Blob(['foto'], { type: 'image/jpeg' });

describe('[palacan-foto1]', () => {
  it('lo zoom tiene fermo il punto toccato, ha un massimo e non esce dallo schermo', () => {
    expect(verso({ s: 1, x: 0, y: 0 }, 2, 100, 50)).toEqual({ s: 2, x: -100, y: -50 });
    expect(verso({ s: 2, x: 9, y: 9 }, 99, 0, 0).s).toBe(MASSIMO);
    expect(verso({ s: 2, x: 9, y: 9 }, 0.3, 0, 0)).toEqual({ s: 1, x: 0, y: 0 });
    expect(dentro({ s: 2, x: 999, y: 50 }, { w: 300, h: 100 }, { w: 400, h: 400 })).toEqual({ s: 2, x: 100, y: 0 });
  });
  it('telefono: foglio del sistema; se ci ripensa non scarica; computer: scarica', async () => {
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    tocco(true);
    navigator.canShare = () => true;
    navigator.share = vi.fn(async () => {});
    expect(await salvaSulDispositivo([{ blob: blob(), nome: 'a.jpg' }])).toBe('condiviso');
    expect(navigator.share.mock.calls[0][0].files[0].name).toBe('a.jpg');
    navigator.share = vi.fn(async () => { throw Object.assign(new Error('no'), { name: 'AbortError' }); });
    expect(await salvaSulDispositivo([{ blob: blob(), nome: 'a.jpg' }])).toBe('annullato');
    expect(clic).not.toHaveBeenCalled();
    tocco(false);
    expect(await salvaSulDispositivo([{ blob: blob(), nome: 'a.jpg' }])).toBe('scaricato');
    expect(clic).toHaveBeenCalledTimes(1);
    clic.mockRestore();
  });
  it('il file aperto sparisce dalla memoria con il suo indirizzo', () => {
    ricordaAperto('x', blob());
    expect(datiAperti('x')).toBeInstanceOf(Blob);
    dimenticaAperti(['x']);
    expect(datiAperti('x')).toBe(null);
  });
  it('a tutto schermo dice chi e quando, e salva', async () => {
    tocco(false);
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const voce = { id: 'f1', nome: 'mare.jpg', genere: 'immagine', byte: 4 };
    ricordaAperto('f1', blob());
    await act(async () => { render(<Visore voci={[voce]} inizio="f1" onChiudi={() => {}} chi={() => ({ type: 'self', created_at: '2027-01-01T15:00:00Z' })} />); });
    expect(document.querySelector('.al-visore header').textContent).toMatch(/Tu.*gennaio/);
    await act(async () => { document.querySelector('.al-salva').click(); });
    expect(clic).toHaveBeenCalled();
    clic.mockRestore();
  });
  it('velocita\' 1, 1,5, 2 e di nuovo 1, per tutti i vocali', async () => {
    tocco(false);
    const voce = (n) => ({ id: n.repeat(64), nome: 'v', genere: 'audio', voce: true, secondi: 9, byte: 3e6 });
    const { container } = render(<><Audio voce={voce('a')} /><Audio voce={voce('b')} /></>);
    const tasti = () => [...container.querySelectorAll('.al-velocita')];
    const audio = () => [...container.querySelectorAll('audio')].map((a) => a.playbackRate);
    for (const [testo, n] of [['1,5×', 1.5], ['2×', 2], ['1×', 1]]) {
      fireEvent.click(tasti()[0]);
      expect(tasti().map((t) => t.textContent)).toEqual([testo, testo]);
      expect(audio()).toEqual([n, n]);
    }
  });
});
