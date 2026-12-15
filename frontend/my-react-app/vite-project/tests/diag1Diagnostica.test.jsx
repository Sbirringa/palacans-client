// tests/diag1Diagnostica.test.jsx  [palacan-diag1]
//
// La diagnostica arriva al pannello ?debug=1 anche nel sito pubblicato (dove console.log viene tolto dalla build).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { diagnostica, righeDiagnostica, _azzeraDiagnostica, EVENTO_DIAGNOSTICA } from '../src/utils/diagnostica';
import DebugLogOverlay from '../src/debugLogOverlay';

const leggi = (f) => readFileSync(f, 'utf8');

describe('diagnostica', () => {
  beforeEach(() => { _azzeraDiagnostica(); vi.restoreAllMocks(); });

  it('tiene le righe in memoria (al massimo 60) e avvisa il pannello', () => {
    const ricevute = [];
    const ascolta = (e) => ricevute.push(e.detail);
    window.addEventListener(EVENTO_DIAGNOSTICA, ascolta);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    for (let i = 0; i < 65; i += 1) diagnostica(`riga ${i}`);
    window.removeEventListener(EVENTO_DIAGNOSTICA, ascolta);
    expect(ricevute).toHaveLength(65);
    expect(righeDiagnostica()).toHaveLength(60);
    expect(righeDiagnostica()[0]).toContain('riga 5');
    expect(righeDiagnostica().at(-1)).toContain('DIAG: riga 64');
  });

  it('il pannello mostra le righe scritte PRIMA che si aprisse e quelle dopo', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    window.history.replaceState(null, '', '/?debug=1');
    diagnostica('chat private del dispositivo: nel_dispositivo=3');
    render(<DebugLogOverlay />);
    expect(screen.getAllByText(/nel_dispositivo=3/).length).toBeGreaterThan(0);
    act(() => { diagnostica('ripristino dal backup: chat=4'); });
    expect(screen.getAllByText(/chat=4/).length).toBeGreaterThan(0);
    window.history.replaceState(null, '', '/');
  });

  it('le righe [DIAG] del ripristino e dell\'elenco passano dalla diagnostica, non da console.log', () => {
    const app = leggi('src/App.jsx');
    const api = leggi('src/apiService.js');
    expect(app).not.toContain('console.log(`[DIAG] ripristino dal backup');
    expect((app.match(/diagnostica\(`\[DIAG\] ripristino dal backup: \$\{riassuntoRipristino\(bundle\)\}`\)/g) || []).length).toBe(2);
    expect(api).not.toContain('console.log(`[DIAG] chat private del dispositivo');
    expect(api).toContain('diagnostica(`[DIAG] chat private del dispositivo: ${riga}`);');
  });

  it('la build di produzione toglie ancora console.log (nessun identificativo nel sito vero)', () => {
    expect(leggi('vite.config.js')).toContain("pure: ['console.log'");
  });
});
