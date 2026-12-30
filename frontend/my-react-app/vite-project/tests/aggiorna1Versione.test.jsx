// tests/aggiorna1Versione.test.jsx  [palacan-aggiorna1]
//
// Una finestra rimasta aperta dopo una pubblicazione lo dice e si aggiorna con un tocco (app personale e aziende); il colore
// scelto dall'amministratore arriva ai dipendenti senza ricaricare; sotto il nome c'e' la propria azienda.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { versioneNuova, fileDellaPagina } from '../src/utils/versioneSito';
import AvvisoVersione, { LINGUE_VERSIONE } from '../src/components/AvvisoVersione';
import { useColoreAzienda, _azzeraColore } from '../src/utils/coloreAzienda';

const pagina = (nome) => `<!doctype html><script type="module" crossorigin src="/assets/${nome}"></script>`;
const risposta = (testo, ok = true) => async () => ({ ok, text: async () => testo });
const scriptVecchio = () => { const s = document.createElement('script'); s.type = 'module'; s.setAttribute('src', '/assets/index-AAAA1111.js'); s.id = 'mio'; document.body.append(s); };
const torna = () => act(async () => { window.dispatchEvent(new Event('focus')); await Promise.resolve(); await new Promise((r) => setImmediate(r)); });

beforeEach(() => { localStorage.clear(); _azzeraColore(); });
afterEach(() => { cleanup(); document.getElementById('mio')?.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('[palacan-aggiorna1] versione nuova', () => {
  it('nuova solo se il sito indica un altro file; in ogni dubbio no', async () => {
    expect(await versioneNuova('index-AAAA1111.js', risposta(pagina('index-BBBB2222.js')))).toBe(true);
    expect(await versioneNuova('index-AAAA1111.js', risposta(pagina('index-AAAA1111.js')))).toBe(false);
    expect(await versioneNuova('index-AAAA1111.js', risposta(pagina('index-BBBB2222.js'), false))).toBe(false);
    expect(await versioneNuova('index-AAAA1111.js', risposta('manutenzione'))).toBe(false);
    expect(await versioneNuova('index-AAAA1111.js', async () => { throw new Error('rete'); })).toBe(false);
    const chiedi = vi.fn();
    expect(await versioneNuova(fileDellaPagina(), chiedi)).toBe(false);  // in sviluppo non chiede niente
    expect(chiedi).not.toHaveBeenCalled();
  });

  it('al ritorno sulla finestra compare l\'avviso; si ricarica solo se lo dice la persona', async () => {
    scriptVecchio();
    const chiedi = vi.fn(risposta(pagina('index-BBBB2222.js')));
    vi.stubGlobal('fetch', chiedi);
    const ora = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const ricarica = vi.fn();
    render(<AvvisoVersione ricarica={ricarica} />);
    await torna();
    expect(chiedi).not.toHaveBeenCalled();  // appena caricata: e' gia' quella giusta
    ora.mockReturnValue(1_000_000 + 61_000);
    await torna();
    expect(chiedi).toHaveBeenCalledWith('/index.html', { cache: 'no-store', credentials: 'omit' });
    expect(screen.getByRole('status').textContent).toContain('new version');
    expect(ricarica).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(ricarica).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('5 lingue; montato per tutti nella Dashboard; index.html mai in cache', () => {
    expect([...LINGUE_VERSIONE].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    expect(readFileSync('src/pages/Dashboard.jsx', 'utf8')).toMatch(/\n {6}<AvvisoVersione \/>/);
    expect(readFileSync('nginx/nginx.conf', 'utf8')).toMatch(/location = \/index\.html \{[^}]*no-store/);
  });
});

describe('[palacan-aggiorna1] azienda: colore e nome per i dipendenti', () => {
  it('il colore cambiato dall\'amministratore arriva tornando sulla finestra', async () => {
    const ora = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    let colore = 'acqua';
    const chiedi = vi.fn(async () => ({ colore }));
    let vista;
    await act(async () => { vista = renderHook(() => useColoreAzienda('t', chiedi)); });
    expect(vista.result.current).toBe('acqua');
    colore = 'glicine';
    ora.mockReturnValue(1_000_000 + 61_000);
    await torna();
    expect(vista.result.current).toBe('glicine');
    vista.unmount();
    ora.mockReturnValue(1_000_000 + 200_000);
    await torna();
    expect(chiedi).toHaveBeenCalledTimes(2);
  });

  it('nel profilo c\'e\' il nome dell\'azienda', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(d).toContain("userRole === 'admin' ? `${roleLabel}, ${nomeAzienda}` : nomeAzienda;");
    expect(d).toContain('{sottoIlNome}</p>');
  });
});
