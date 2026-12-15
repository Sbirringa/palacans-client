// tests/mobile1Telefono.test.jsx  [palacan-mobile1]
//
// Telefono: l'app segue l'area visibile (tastiera aperta compresa), "indietro" dalla chat torna all'elenco, la pagina
// ripresa dalla cache si ricarica, niente "tira per aggiornare", pulsante delle reazioni visibile e tradotto.
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { aggiornaAltezzaSchermo, usaAltezzaSchermo } from '../src/utils/altezzaSchermo';
import { usaIndietroDallaChat, SEGNO_CHAT } from '../src/utils/indietroChat';
import { installaRicaricaSeRipresa } from '../src/utils/paginaRipresa';

const leggi = (f) => readFileSync(f, 'utf8');
const aspettaPopstate = () => new Promise((r) => { window.addEventListener('popstate', () => setTimeout(r, 0), { once: true }); });

function finestraFinta({ altezza = 800, sopra = 0, interna = 800 } = {}) {
  const vv = new EventTarget();
  vv.height = altezza;
  vv.offsetTop = sopra;
  const f = new EventTarget();
  f.visualViewport = vv;
  f.innerHeight = interna;
  f.document = document;
  f.requestAnimationFrame = (fn) => { fn(); return 1; };
  f.cancelAnimationFrame = () => {};
  return f;
}

describe('altezza dello schermo', () => {
  it('scrive area visibile e spostamento (tastiera aperta su iPhone)', () => {
    const radice = document.createElement('div');
    const f = finestraFinta({ altezza: 412, sopra: 318, interna: 830 });
    expect(aggiornaAltezzaSchermo(f, radice)).toEqual({ altezza: 412, sopra: 318 });
    expect(radice.style.getPropertyValue('--app-height')).toBe('412px');
    expect(radice.style.getPropertyValue('--app-top')).toBe('318px');
  });

  it('senza visualViewport usa la finestra, spostamento zero', () => {
    const radice = document.createElement('div');
    const f = finestraFinta({ interna: 700 });
    f.visualViewport = undefined;
    expect(aggiornaAltezzaSchermo(f, radice)).toEqual({ altezza: 700, sopra: 0 });
  });

  it('segue la tastiera e alla chiusura toglie le variabili', () => {
    const f = finestraFinta({ altezza: 800 });
    const radice = document.documentElement;
    const { unmount } = renderHook(() => usaAltezzaSchermo(f));
    expect(radice.style.getPropertyValue('--app-height')).toBe('800px');
    f.visualViewport.height = 450;
    f.visualViewport.offsetTop = 300;
    act(() => { f.visualViewport.dispatchEvent(new Event('resize')); });
    expect(radice.style.getPropertyValue('--app-height')).toBe('450px');
    expect(radice.style.getPropertyValue('--app-top')).toBe('300px');
    unmount();
    expect(radice.style.getPropertyValue('--app-height')).toBe('');
  });

  it('Dashboard usa il gancio (prima il codice c\'era ma nessuno lo chiamava)', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain("import { usaAltezzaSchermo } from '../utils/altezzaSchermo';");
    expect(d).toMatch(/\n\s+usaAltezzaSchermo\(\);/);
    expect(d).not.toContain('function useRealViewportHeight');
  });

  it('il tema blocca la pagina sull\'area visibile e toglie il "tira per aggiornare"', () => {
    const css = leggi('src/styles/palacan-tema.css');
    expect(css).toContain('[palacan-mobile1]');
    expect(css).toMatch(/html\.palacan-app body \{[^}]*position: fixed;[^}]*top: var\(--app-top, 0px\);[^}]*height: var\(--app-height, 100dvh\);[^}]*overflow: hidden;/);
    expect(css).toMatch(/html\.palacan-app,\s*html\.palacan-app body \{[^}]*overscroll-behavior: none;/);
    expect(css).toMatch(/html\.palacan-app \.app-shell \{\s*height: 100%;/);
  });
});

describe('"indietro" dalla chat', () => {
  it('aprire una chat aggiunge un passo; "indietro" chiude la chat, non esce dall\'app', async () => {
    const prima = window.history.length;
    const onIndietro = vi.fn();
    const { rerender, unmount } = renderHook((p) => usaIndietroDallaChat(p), { initialProps: { attivo: true, aperta: false, onIndietro } });
    rerender({ attivo: true, aperta: true, onIndietro });
    expect(window.history.length).toBe(prima + 1);
    expect(window.history.state[SEGNO_CHAT]).toBe(true);
    // un'altra chat: nessun passo in piu'
    rerender({ attivo: true, aperta: true, onIndietro });
    expect(window.history.length).toBe(prima + 1);
    const fatto = aspettaPopstate();
    window.history.back();
    await fatto;
    expect(onIndietro).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('freccia dell\'app: la chat si chiude e il passo aggiunto si toglie (nessun doppio "indietro")', async () => {
    const onIndietro = vi.fn();
    const { rerender, unmount } = renderHook((p) => usaIndietroDallaChat(p), { initialProps: { attivo: true, aperta: true, onIndietro } });
    expect(window.history.state[SEGNO_CHAT]).toBe(true);
    const fatto = aspettaPopstate();
    rerender({ attivo: true, aperta: false, onIndietro });
    await fatto;
    expect(window.history.state && window.history.state[SEGNO_CHAT]).toBeFalsy();
    expect(onIndietro).not.toHaveBeenCalled();
    unmount();
  });

  it('spento (amministratore con due pannelli): nessun passo', () => {
    const prima = window.history.length;
    const { unmount } = renderHook(() => usaIndietroDallaChat({ attivo: false, aperta: true, onIndietro: () => {} }));
    expect(window.history.length).toBe(prima);
    unmount();
  });

  it('Dashboard collega l\'indietro alla chat a pannello singolo', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain("import { usaIndietroDallaChat } from '../utils/indietroChat';");
    expect(d).toContain('usaIndietroDallaChat({ attivo: singlePane, aperta: Boolean(currentRoom?.id), onIndietro: onBack });');
  });
});

describe('pagina ripresa dalla cache', () => {
  it('si ricarica solo se ripresa dalla cache', () => {
    const f = new EventTarget();
    const ricarica = vi.fn();
    const togli = installaRicaricaSeRipresa(f, ricarica);
    const normale = new Event('pageshow');
    normale.persisted = false;
    f.dispatchEvent(normale);
    expect(ricarica).not.toHaveBeenCalled();
    const ripresa = new Event('pageshow');
    ripresa.persisted = true;
    f.dispatchEvent(ripresa);
    expect(ricarica).toHaveBeenCalledTimes(1);
    togli();
  });

  it('main.jsx la installa prima di disegnare l\'app', () => {
    const m = leggi('src/main.jsx');
    const i = m.indexOf('installaRicaricaSeRipresa();');
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(m.indexOf('ReactDOM.createRoot'));
  });
});

describe('chat: tastiera e reazioni', () => {
  it('con la tastiera si resta in fondo alla chat, e la lista dei messaggi non trascina la pagina', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain("vv.addEventListener('resize', restaInFondo);");
    expect(d).toContain('className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-6"');
  });

  it('pulsante delle reazioni: visibile sulla bolla chiara, etichette tradotte', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).not.toContain('aria-label="Reagisci"');
    expect(d).not.toContain('aria-label="Altre emoji"');
    expect(d).toContain("aria-label={t('dashboard.chat_bubble.react_aria', 'React')}");
    expect(d).toContain("aria-label={t('dashboard.chat_bubble.more_emoji_aria', 'More emoji')}");
    expect(d).toContain("isSelf ? 'border-black/15 bg-black/[0.06]'");
  });

  it.each(['en', 'it', 'fr', 'es', 'de'])('%s: etichette delle reazioni presenti', (lingua) => {
    const bolla = JSON.parse(leggi(`src/locales/${lingua}.json`)).dashboard.chat_bubble;
    expect(typeof bolla.react_aria).toBe('string');
    expect(bolla.react_aria.length).toBeGreaterThan(0);
    expect(typeof bolla.more_emoji_aria).toBe('string');
  });
});
