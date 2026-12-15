// tests/vel2IdentitaRientro.test.jsx  [palacan-vel2]
// 1) Avviso di cambio identita' come Signal/Matrix: un dispositivo nuovo FIRMATO dalla chiave principale gia' nota del
//    contatto non mostra nulla; negli altri casi una riga discreta; rosso solo per i contatti verificati.
// 2) Rientro nell'app: la chat aperta si rilegge dal server e il collegamento morto (iPhone) si rifa'.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

vi.mock('../src/olmService', () => ({
  getPeerIdentityChangeWarning: vi.fn(),
  acknowledgePeerIdentityChange: vi.fn(),
  haVerificatoContatto: vi.fn(() => false),
  segnalaCambioIdentita: vi.fn(),
  aggiungiChiaviNoteDelContatto: vi.fn(),
}));

vi.mock('../src/utils/fiduciaContatti', () => ({
  principaleDelContatto: vi.fn(),
  filtraDispositiviFirmati: vi.fn(),
}));

vi.mock('../src/apiService', () => ({
  getDispositiviDi: vi.fn(async () => []),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (typeof opts === 'object' && opts?.defaultValue) || (typeof opts === 'string' ? opts : key),
  }),
}));

import IdentityChangeWarningBanner from '../src/components/IdentityChangeWarningBanner.jsx';
import { controllaDispositivoNuovo, serveControllo } from '../src/utils/avvisoIdentita.js';
import { getPeerIdentityChangeWarning, acknowledgePeerIdentityChange } from '../src/olmService';
import { principaleDelContatto, filtraDispositiviFirmati } from '../src/utils/fiduciaContatti';
import { getDispositiviDi } from '../src/apiService';

const PRINCIPALE = { ed: 'ed', pq: 'pq', impronta: 'impronta' };
const AVVISO = { previousKey: 'vecchia', newKey: 'nuova', changedAt: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  getPeerIdentityChangeWarning.mockReturnValue(null);
  principaleDelContatto.mockReturnValue(null);
  filtraDispositiviFirmati.mockResolvedValue({ ammessi: [], esclusi: [], principale: null });
  getDispositiviDi.mockResolvedValue([]);
});

describe('vel2 - controllo del dispositivo nuovo', () => {
  it('dispositivo nuovo firmato dalla chiave principale nota: avviso tolto', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    filtraDispositiviFirmati.mockResolvedValue({ ammessi: [{ identity_key: 'nuova' }], esclusi: [], principale: PRINCIPALE });
    const prendi = vi.fn(async () => [{ identity_key: 'nuova' }]);
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: prendi })).resolves.toBe('chiuso');
    expect(prendi).toHaveBeenCalledWith('bob', 'x');
    expect(acknowledgePeerIdentityChange).toHaveBeenCalledWith('alice', 'bob');
  });

  it('dispositivo non firmato: l\'avviso resta e si riprova', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    filtraDispositiviFirmati.mockResolvedValue({ ammessi: [{ identity_key: 'altra' }], esclusi: [{ identity_key: 'nuova' }], principale: PRINCIPALE });
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: async () => [] })).resolves.toBe('riprova');
    expect(acknowledgePeerIdentityChange).not.toHaveBeenCalled();
  });

  it('chiave principale cambiata: avviso vero, nessun controllo', async () => {
    getPeerIdentityChangeWarning.mockReturnValue({ ...AVVISO, tipo: 'principale' });
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    const prendi = vi.fn();
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: prendi })).resolves.toBe('resta');
    expect(prendi).not.toHaveBeenCalled();
    expect(acknowledgePeerIdentityChange).not.toHaveBeenCalled();
  });

  it('contatto senza chiave principale (app vecchia): regole di prima, avviso resta', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    const prendi = vi.fn();
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: prendi })).resolves.toBe('resta');
    expect(prendi).not.toHaveBeenCalled();
    expect(serveControllo(AVVISO)).toBe(true);
    expect(serveControllo({ ...AVVISO, tipo: 'principale' })).toBe(false);
  });

  it('la chiave principale cambia durante il controllo: avviso vero', async () => {
    getPeerIdentityChangeWarning.mockReturnValueOnce(AVVISO).mockReturnValue({ ...AVVISO, tipo: 'principale' });
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    filtraDispositiviFirmati.mockResolvedValue({ ammessi: [{ identity_key: 'nuova' }], esclusi: [], principale: PRINCIPALE });
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: async () => [] })).resolves.toBe('resta');
    expect(acknowledgePeerIdentityChange).not.toHaveBeenCalled();
  });

  it('server non raggiungibile o senza accesso: niente tolto', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: 'x', prendiDispositivi: async () => { throw new Error('rete'); } })).resolves.toBe('riprova');
    await expect(controllaDispositivoNuovo({ io: 'alice', peer: 'bob', token: null })).resolves.toBe('resta');
    expect(acknowledgePeerIdentityChange).not.toHaveBeenCalled();
  });
});

describe('vel2 - banner', () => {
  it('dispositivo nuovo firmato: non si vede nulla e l\'avviso si chiude da solo', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    getDispositiviDi.mockResolvedValue([{ identity_key: 'nuova' }]);
    filtraDispositiviFirmati.mockResolvedValue({ ammessi: [{ identity_key: 'nuova' }], esclusi: [], principale: PRINCIPALE });
    const { container } = render(<IdentityChangeWarningBanner username="alice" peerUsername="bob" authToken="x" />);
    expect(container.textContent).not.toMatch(/bob/);
    await waitFor(() => expect(acknowledgePeerIdentityChange).toHaveBeenCalledWith('alice', 'bob'));
    expect(container.textContent).not.toMatch(/bob/);
  });

  it('dispositivo non firmato: riga discreta con Verifica e OK, niente arancione', async () => {
    getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
    principaleDelContatto.mockReturnValue(PRINCIPALE);
    filtraDispositiviFirmati.mockResolvedValue({ ammessi: [], esclusi: [{ identity_key: 'nuova' }], principale: PRINCIPALE });
    const onVerifica = vi.fn();
    const { container } = render(<IdentityChangeWarningBanner username="alice" peerUsername="bob" authToken="x" onVerifica={onVerifica} />);
    await screen.findByText(/numero di sicurezza con bob/i);
    expect(container.innerHTML).not.toMatch(/amber/);
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(onVerifica).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(acknowledgePeerIdentityChange).toHaveBeenCalledWith('alice', 'bob');
  });

  it('contatto verificato: resta rosso con lo sblocco', async () => {
    getPeerIdentityChangeWarning.mockReturnValue({ ...AVVISO, verificato: true });
    render(<IdentityChangeWarningBanner username="alice" peerUsername="bob" authToken="x" />);
    expect(await screen.findByText(/Hai verificato bob/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sblocca/ })).toBeInTheDocument();
  });

  it('server che non risponde: l\'avviso compare comunque dopo pochi secondi', async () => {
    vi.useFakeTimers();
    try {
      getPeerIdentityChangeWarning.mockReturnValue(AVVISO);
      principaleDelContatto.mockReturnValue(PRINCIPALE);
      getDispositiviDi.mockImplementation(() => new Promise(() => {}));
      const { container } = render(<IdentityChangeWarningBanner username="alice" peerUsername="bob" authToken="x" />);
      expect(container.textContent).not.toMatch(/bob/);
      await act(async () => { vi.advanceTimersByTime(6500); });
      expect(container.textContent).toMatch(/numero di sicurezza con bob/i);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('vel2 - rientro nell\'app', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  const blocco = app.slice(app.indexOf('/* [palacan-vel2] Rientro'), app.indexOf('}, [authToken, fetchHistory]);'));

  it('al rientro la chat aperta si rilegge dal server e il collegamento morto si rifa\'', () => {
    expect(blocco.length).toBeGreaterThan(100);
    expect(blocco).toContain('fetchHistory()');
    expect(blocco).toContain('disconnectWs();');
    expect(blocco).toContain('reconnectNow();');
    expect(blocco).toContain('!chiamataAttiva()');
    expect(blocco).toContain("window.addEventListener('online', suRete);");
  });

  it('la diagnostica ha solo numeri, mai id di chat', () => {
    const righe = blocco.split('\n').filter((r) => r.includes('diagnostica('));
    expect(righe.length).toBe(1);
    expect(righe[0]).not.toMatch(/stanza\}|roomId|\.id\}/);
  });

  it('il banner riceve il token e apre il numero di sicurezza', () => {
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain('authToken={authToken}  /* [palacan-vel2] controllo della firma del dispositivo nuovo */');
    expect(dash).toContain('onVerifica={() => setSafetyNumberPanelOpen(true)}');
  });
});
