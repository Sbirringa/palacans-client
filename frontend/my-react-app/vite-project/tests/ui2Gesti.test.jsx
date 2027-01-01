// tests/ui2Gesti.test.jsx  [palacan-ui2]
//
// Gesti sui messaggi: tieni premuto -> menu (reazioni rapide + azioni), scorri a destra -> rispondi, doppio tocco ->
// cuore; suggerimento una volta sola. Il tocco semplice non fa niente.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';
import { usaGestiBolla, calcolaScorrimento, DURATA_PRESSIONE_MS, SOGLIA_RISPOSTA_PX } from '../src/utils/gestiBolla';
import MenuMessaggio, { posizioneMenu, REAZIONI_RAPIDE } from '../src/components/MenuMessaggio.jsx';
import SuggerimentoGesti, { CHIAVE_SUGGERIMENTO } from '../src/components/SuggerimentoGesti.jsx';
import DialogoApp, { chiediTesto, chiediConferma } from '../src/components/DialogoApp.jsx';

const t = (k, f) => f || k;
const leggi = (f) => readFileSync(f, 'utf8');
const ev = (x, y, extra = {}) => ({ clientX: x, clientY: y, button: 0, target: document.createElement('p'), currentTarget: { getBoundingClientRect: () => ({ top: 100, left: 10, right: 200, bottom: 140 }) }, preventDefault() {}, ...extra });

describe('ui2 - scorrimento', () => {
  it('solo verso destra e piu\' orizzontale che verticale', () => {
    expect(calcolaScorrimento(-50, 0)).toEqual({ spostamento: 0, rispondi: false });
    expect(calcolaScorrimento(30, 60).rispondi).toBe(false);
    expect(calcolaScorrimento(SOGLIA_RISPOSTA_PX, 5).rispondi).toBe(true);
    expect(calcolaScorrimento(500, 0).spostamento).toBeLessThanOrEqual(84);
  });
});

describe('ui2 - gesti sulla bolla', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('tieni premuto apre il menu con la posizione della bolla; il clic dopo non conta', () => {
    const onTieniPremuto = vi.fn();
    const onDoppioTocco = vi.fn();
    const { result } = renderHook(() => usaGestiBolla({ onTieniPremuto, onDoppioTocco }));
    act(() => { result.current.onPointerDown(ev(50, 50)); });
    act(() => { vi.advanceTimersByTime(DURATA_PRESSIONE_MS + 10); });
    expect(onTieniPremuto).toHaveBeenCalledWith({ top: 100, left: 10, right: 200, bottom: 140 });
    act(() => { result.current.onPointerUp(ev(50, 50)); result.current.onClick(ev(50, 50)); result.current.onClick(ev(50, 50)); });
    expect(onDoppioTocco).toHaveBeenCalledTimes(0);
  });

  it('muovere il dito annulla la pressione (si sta scorrendo la chat)', () => {
    const onTieniPremuto = vi.fn();
    const { result } = renderHook(() => usaGestiBolla({ onTieniPremuto }));
    act(() => { result.current.onPointerDown(ev(50, 50)); result.current.onPointerMove(ev(50, 90)); });
    act(() => { vi.advanceTimersByTime(DURATA_PRESSIONE_MS + 10); });
    expect(onTieniPremuto).not.toHaveBeenCalled();
  });

  it('scorrere a destra risponde, scorrere poco no', () => {
    const onRispondi = vi.fn();
    const { result } = renderHook(() => usaGestiBolla({ onRispondi }));
    act(() => { result.current.onPointerDown(ev(10, 10)); result.current.onPointerMove(ev(40, 12)); });
    expect(result.current.spostamento).toBe(30);
    act(() => { result.current.onPointerUp(ev(40, 12)); });
    expect(onRispondi).not.toHaveBeenCalled();
    act(() => { result.current.onPointerDown(ev(10, 10)); result.current.onPointerMove(ev(90, 12)); result.current.onPointerUp(ev(90, 12)); });
    expect(onRispondi).toHaveBeenCalledTimes(1);
    expect(result.current.spostamento).toBe(0);
  });

  it('doppio tocco -> cuore; un tocco solo non fa niente', () => {
    const onDoppioTocco = vi.fn();
    const { result } = renderHook(() => usaGestiBolla({ onDoppioTocco }));
    act(() => { result.current.onClick(ev(5, 5)); });
    expect(onDoppioTocco).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(100); result.current.onClick(ev(5, 5)); });
    expect(onDoppioTocco).toHaveBeenCalledTimes(1);
  });

  it('tasto destro (computer) apre il menu; spento in modalita\' selezione', () => {
    const onTieniPremuto = vi.fn();
    const { result, rerender } = renderHook((p) => usaGestiBolla(p), { initialProps: { attivo: true, onTieniPremuto } });
    act(() => { result.current.onContextMenu(ev(5, 5)); });
    expect(onTieniPremuto).toHaveBeenCalledTimes(1);
    rerender({ attivo: false, onTieniPremuto });
    act(() => { result.current.onContextMenu(ev(5, 5)); result.current.onPointerDown(ev(5, 5)); vi.advanceTimersByTime(1000); });
    expect(onTieniPremuto).toHaveBeenCalledTimes(1);
  });
});

describe('ui2 - menu del messaggio', () => {
  const base = { aperto: true, rettangolo: { top: 300, left: 20, right: 300, bottom: 340 }, isSelf: true, testo: 'ci sei?', reazioneMia: '❤️', t };

  it('reazioni rapide: tocco -> reagisce e chiude; la propria reazione e\' evidenziata', () => {
    const onReagisci = vi.fn();
    const onChiudi = vi.fn();
    render(<MenuMessaggio {...base} onReagisci={onReagisci} onAltreEmoji={() => {}} onChiudi={onChiudi} />);
    expect(screen.getByRole('button', { name: '❤️' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '👍' }));
    expect(onReagisci).toHaveBeenCalledWith('👍');
    expect(onChiudi).toHaveBeenCalled();
    expect(REAZIONI_RAPIDE).toHaveLength(5);
  });

  it('azioni: Rispondi, Copia, Seleziona, Elimina (solo quelle permesse)', () => {
    const onElimina = vi.fn();
    const { rerender } = render(<MenuMessaggio {...base} onReagisci={() => {}} onAltreEmoji={() => {}} onChiudi={() => {}} onRispondi={() => {}} onCopia={() => {}} onSeleziona={() => {}} elimina={{ titolo: 'Sicuro?', perTutti: onElimina }} />);
    expect(screen.getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Reply', 'Copy', 'Select', 'Delete']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onElimina).not.toHaveBeenCalled();  // [palacan-elimina1] prima si conferma, nello stesso menu
    fireEvent.click(screen.getByText('dashboard.chat_bubble.delete_for_all'));
    expect(onElimina).toHaveBeenCalled();
    rerender(<MenuMessaggio {...base} isSelf={false} testo="" onReagisci={() => {}} onAltreEmoji={() => {}} onChiudi={() => {}} onRispondi={() => {}} onCopia={() => {}} />);
    expect(screen.getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Reply']);
  });

  it('si chiude toccando fuori e con Esc', () => {
    const onChiudi = vi.fn();
    const { container } = render(<MenuMessaggio {...base} onReagisci={() => {}} onAltreEmoji={() => {}} onChiudi={onChiudi} />);
    fireEvent.click(document.querySelector('.pa-menu-sfondo'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onChiudi).toHaveBeenCalledTimes(2);
    expect(container).toBeTruthy();
  });

  it('resta dentro lo schermo, accanto alla bolla', () => {
    const p = posizioneMenu({ top: 760, left: 300, right: 380, bottom: 790 }, true, { innerWidth: 390, innerHeight: 800 });
    expect(p.left + p.width).toBeLessThanOrEqual(390 - 12);
    expect(p.top).toBeLessThanOrEqual(800 - 300 - 12);
    // [palacan-app70] con l'altezza vera: un menu piu' alto sale di piu', e non esce mai in cima
    expect(posizioneMenu({ top: 760, left: 300, right: 380, bottom: 790 }, true, { innerWidth: 390, innerHeight: 800 }, 380).top).toBe(800 - 380 - 12);
    expect(posizioneMenu({ top: 760, left: 300, right: 380, bottom: 790 }, true, { innerWidth: 390, innerHeight: 300 }, 380).top).toBe(12);
    expect(posizioneMenu({ top: 5, left: 0, right: 50, bottom: 30 }, false, { innerWidth: 390, innerHeight: 800 }).top).toBe(12);
  });
});

describe('ui2 - suggerimento', () => {
  beforeEach(() => localStorage.removeItem(CHIAVE_SUGGERIMENTO));

  it('una volta sola per dispositivo', () => {
    const { unmount } = render(<SuggerimentoGesti attivo t={t} />);
    expect(screen.getByRole('status')).toHaveTextContent('Press and hold a message');
    unmount();
    render(<SuggerimentoGesti attivo t={t} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('ui2 - collegamenti', () => {
  it('Dashboard: gesti sulla bolla, menu e suggerimento; il tocco semplice non apre piu\' niente', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain('const gesti = usaGestiBolla({');
    expect(d).toContain('onPointerDown={gesti.onPointerDown}');
    expect(d).toContain('<MenuMessaggio');
    expect(d).toContain('<SuggerimentoGesti attivo={Boolean(currentRoom?.id)} t={t} />');
    expect(d).not.toContain('onTouchStart={handlePressStart}');
    expect(d).not.toContain('toccoApreAzioni');
  });

  it.each(['en', 'it', 'fr', 'es', 'de'])('%s: testi del menu e del suggerimento', (lingua) => {
    const b = JSON.parse(leggi(`src/locales/${lingua}.json`)).dashboard.chat_bubble;
    for (const k of ['menu_reply', 'menu_copy', 'menu_select', 'menu_delete', 'hint_gestures']) expect(typeof b[k], k).toBe('string');
  });
});

describe('ui2 - finestre dell\'app al posto di "palacans.com dice"', () => {
  it('senza la finestra montata si usa quella del browser (mai bloccati)', async () => {
    const p = vi.spyOn(window, 'prompt').mockReturnValue('Amici');
    const c = vi.spyOn(window, 'confirm').mockReturnValue(true);
    expect(await chiediTesto({ etichetta: 'Nome' })).toBe('Amici');
    expect(await chiediConferma({ messaggio: 'Sicuro?' })).toBe(true);
    p.mockRestore();
    c.mockRestore();
  });

  it('nuova lista: si scrive il nome e "Crea" lo restituisce (spazi tolti); vuoto non si puo\' confermare', async () => {
    render(<DialogoApp />);
    let risposta;
    await act(async () => { risposta = chiediTesto({ titolo: 'Nuova lista', etichetta: 'Nome della nuova lista:', conferma: 'Crea', annulla: 'Annulla' }); });
    expect(screen.getByRole('dialog')).toHaveTextContent('Nuova lista');
    expect(screen.getByRole('button', { name: 'Crea' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Amici  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crea' }));
    expect(await risposta).toBe('Amici');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('conferma pericolosa: Annulla e Esc danno false, conferma da\' true', async () => {
    render(<DialogoApp />);
    let r1;
    await act(async () => { r1 = chiediConferma({ messaggio: 'Uscire dal gruppo?', conferma: 'Esci', annulla: 'Annulla', pericolo: true }); });
    expect(screen.getByRole('button', { name: 'Esci' }).className).toContain('pa-dialogo-pericolo');
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(await r1).toBe(false);
    let r2;
    await act(async () => { r2 = chiediConferma({ messaggio: 'Uscire?', conferma: 'Esci' }); });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(await r2).toBe(false);
    let r3;
    await act(async () => { r3 = chiediConferma({ messaggio: 'Uscire?', conferma: 'Esci' }); });
    fireEvent.click(screen.getByRole('button', { name: 'Esci' }));
    expect(await r3).toBe(true);
  });

  it('nell\'app non restano window.prompt / window.confirm', () => {
    for (const f of ['src/pages/Dashboard.jsx', 'src/admin/RolesPanel.jsx']) {
      const testo = leggi(f);
      expect(testo, f).not.toMatch(/window\.(prompt|confirm|alert)\(/);
    }
    expect(leggi('src/pages/Dashboard.jsx')).toContain('<DialogoApp />');
  });
});
