// tests/elimina1.test.jsx  [palacan-elimina1]  Foto, video, vocali e documenti si eliminano come ogni messaggio, anche dal telefono.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DURATA_PRESSIONE_MS, usaGestiBolla } from '../src/utils/gestiBolla';
import MenuMessaggio from '../src/components/MenuMessaggio.jsx';
import { LINGUE_ALLEGATI, testoAllegato } from '../src/components/testiAllegati';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

function Bolla({ menu, apre, risponde }) {
  const { spostamento: _s, stile: _t, ...gesti } = usaGestiBolla({ onTieniPremuto: menu, onRispondi: risponde });
  return (
    <div {...gesti}>
      <button type="button" className="al-media" onClick={apre}>foto</button>
      <button type="button" className="al-documento" onClick={apre}>documento</button>
      <div className="al-media"><video data-testid="video" /></div>
      <div className="al-audio"><button type="button" onClick={apre}>vocale</button><input type="range" aria-label="onda" /></div>
      <button type="button" onClick={apre}>altro</button>
    </div>
  );
}
const premi = (el) => { fireEvent.pointerDown(el, { button: 0, clientX: 5, clientY: 5 }); act(() => { vi.advanceTimersByTime(DURATA_PRESSIONE_MS + 20); }); fireEvent.pointerUp(el, { clientX: 5, clientY: 5 }); fireEvent.click(el, { detail: 1 }); };

describe('[palacan-elimina1] tieni premuto', () => {
  it.each(['foto', 'documento', 'vocale'])('su %s apre il menu, e alzando il dito non si apre niente', (nome) => {
    const menu = vi.fn();
    const apre = vi.fn();
    render(<Bolla menu={menu} apre={apre} />);
    premi(screen.getByText(nome));
    expect(menu).toHaveBeenCalledTimes(1);
    expect(apre).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText(nome), { button: 0 });
    fireEvent.pointerUp(screen.getByText(nome));
    fireEvent.click(screen.getByText(nome), { detail: 1 });
    expect(apre).toHaveBeenCalledTimes(1);  // il tocco breve fa quello di sempre
  });
  it('anche sul video; spostare il video o l\'audio non risponde al messaggio', () => {
    const menu = vi.fn();
    const risponde = vi.fn();
    render(<Bolla menu={menu} risponde={risponde} />);
    const v = screen.getByTestId('video');
    fireEvent.pointerDown(v, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(v, { clientX: 120, clientY: 0 });
    fireEvent.pointerUp(v, { clientX: 120, clientY: 0 });
    expect(risponde).not.toHaveBeenCalled();
    premi(v);
    expect(menu).toHaveBeenCalledTimes(1);
  });
  it('l\'onda e gli altri pulsanti restano loro', () => {
    const menu = vi.fn();
    render(<Bolla menu={menu} apre={() => {}} />);
    premi(screen.getByLabelText('onda'));
    premi(screen.getByText('altro'));
    expect(menu).not.toHaveBeenCalled();
  });
});

describe('[palacan-elimina1] menu', () => {
  const t = (k) => k.split('.').pop();
  const apri = (piu) => render(<MenuMessaggio aperto rettangolo={{ top: 9, left: 9, right: 99, bottom: 99 }} t={t} onChiudi={piu.chiudi || (() => {})} onRispondi={() => {}} {...piu} />);
  it('il dito che si alza sopra una voce non la sceglie', () => {
    const onRispondi = vi.fn();
    apri({ onRispondi });
    fireEvent.click(screen.getByText('menu_reply'), { detail: 1 });
    expect(onRispondi).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText('menu_reply'));
    fireEvent.click(screen.getByText('menu_reply'), { detail: 1 });
    expect(onRispondi).toHaveBeenCalledTimes(1);
  });
  it('messaggio ricevuto: solo per me; dal visore si apre gia\' sulla conferma', () => {
    const perMe = vi.fn();
    apri({ rettangolo: { top: 9, left: 9, right: 99, bottom: 99, elimina: true }, elimina: { titolo: 'Sicuro?', nota: '4 file', perMe } });
    expect(screen.getByRole('alertdialog').textContent).toContain('4 file');
    expect(screen.queryByText('delete_for_all')).toBe(null);
    fireEvent.click(screen.getByText('delete_for_me'));
    expect(perMe).toHaveBeenCalledTimes(1);
  });
  it('testi nelle 5 lingue', () => {
    for (const l of LINGUE_ALLEGATI) expect(testoAllegato(l).elimina).toEqual({ titolo: expect.any(String), tanti: expect.stringContaining('{n}'), tasto: expect.any(String) });
  });
});

it('[palacan-elimina1] eliminato l\'ultimo messaggio, anche la copia sul dispositivo si svuota', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  expect(app).toMatch(/salvaStanza\(currentUsernameRef\.current, id, elenco, \{ ancheVuota: true \}\)/);
  expect(app.match(/aggiornaCopiaLocale\(stanza, dopo\)/g)).toHaveLength(2);
});
