// tests/app74Regole.test.jsx  [palacan-app74]
// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({ getRegoleAzienda: vi.fn(), cambiaRegoleAzienda: vi.fn() }));
vi.mock('../src/apiService', () => api);
vi.mock('../src/utils/invioFile', () => ({ statoFile: vi.fn(async () => null) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' } }) }));

const { default: RegoleMessaggi, REGOLE_CAMBIATE } = await import('../src/components/RegoleMessaggi');

describe('interruttore "eliminare i messaggi"', () => {
  beforeEach(() => { vi.clearAllMocks(); api.getRegoleAzienda.mockResolvedValue({ messaggi_eliminabili: true }); });

  it('salvato: avvisa la chat aperta, dopo la risposta del server', async () => {
    let risposto;
    api.cambiaRegoleAzienda.mockReturnValue(new Promise((ok) => { risposto = ok; }));
    const avviso = vi.fn();
    window.addEventListener(REGOLE_CAMBIATE, avviso);
    render(<RegoleMessaggi authToken="t" />);
    fireEvent.click((await screen.findAllByRole('switch'))[0]);
    expect(api.cambiaRegoleAzienda).toHaveBeenCalledWith(false, 't');
    expect(avviso).not.toHaveBeenCalled();
    risposto({});
    await waitFor(() => expect(avviso).toHaveBeenCalledTimes(1));
    window.removeEventListener(REGOLE_CAMBIATE, avviso);
  });

  it('non salvato: torna com\'era e non avvisa nessuno', async () => {
    api.cambiaRegoleAzienda.mockRejectedValue(new Error('rete'));
    const avviso = vi.fn();
    const showToast = vi.fn();
    window.addEventListener(REGOLE_CAMBIATE, avviso);
    render(<RegoleMessaggi authToken="t" showToast={showToast} />);
    const interruttore = (await screen.findAllByRole('switch'))[0];
    fireEvent.click(interruttore);
    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(interruttore.checked).toBe(true);
    expect(avviso).not.toHaveBeenCalled();
    window.removeEventListener(REGOLE_CAMBIATE, avviso);
  });

  it('[palacan-lavoro1] le regole del lavoro si cambiano una per volta', async () => {
    api.cambiaRegoleAzienda.mockResolvedValue({});
    render(<RegoleMessaggi authToken="t" />);
    const [, assegna, registro] = await screen.findAllByRole('switch');
    expect([assegna.checked, registro.checked]).toEqual([true, false]);
    fireEvent.click(registro);
    expect(api.cambiaRegoleAzienda).toHaveBeenCalledWith({ lavoro_registro_tutti: true }, 't');
  });
});
