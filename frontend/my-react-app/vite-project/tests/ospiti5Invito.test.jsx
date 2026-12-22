// tests/ospiti5Invito.test.jsx  [palacan-ospiti5]
// Pagina d'invito dell'ospite: link senza la parte dopo il # -> "link incompleto" (non "non disponibile"); account
// aziendale -> pulsante per uscire, e dopo l'uscita si torna all'invito.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';

const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';
const SEGRETO = 'Ab+/cDeFgHiJkLmNoPqRsTuVwXyZ0123456789+/abc=';
vi.mock('react-router-dom', () => ({ useParams: () => ({ token: TOKEN }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
vi.mock('../src/components/testiHome', () => ({ linguaAttiva: () => 'it' }));
vi.mock('../src/components/palacanBrand', () => ({
  BRAND: { luce: '#fff', abisso: '#000', linea: '#333' },
  FONT: 'x',
  FragmentHero: ({ titolo, sottotitolo, children }) => React.createElement('div', null,
    React.createElement('h1', null, titolo), React.createElement('div', null, sottotitolo), children),
  LanguageSwitcher: () => null,
  SfondoPalacan: () => null,
}));
vi.mock('../src/apiService', () => ({ getLinkOspite: vi.fn(async () => ({ azienda: 'Acme', durata_minuti: 30 })) }));

const { default: OspiteLandingPage } = await import('../src/components/OspiteLandingPage.jsx');
const { testiOspite } = await import('../src/components/testiOspite');
const { segnaRitornoOspite, prendiRitornoOspite, leggiOspitePendente } = await import('../src/utils/linkOspite');
const t = testiOspite('it');

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', `/o/${TOKEN}`);
});

describe('ospiti5 - link senza la parte dopo il #', () => {
  it('dice "link incompleto", non "non disponibile"', async () => {
    render(React.createElement(OspiteLandingPage, { isAuthenticated: false }));
    await waitFor(() => expect(screen.getByText(t.incompleto)).toBeTruthy());
    expect(screen.getByText(t.incompletoSpiega)).toBeTruthy();
    expect(screen.queryByText(t.nonDisponibile)).toBeNull();
  });
  it('con il link completo l\'invito si apre (e il segreto esce dall\'indirizzo)', async () => {
    window.history.replaceState(null, '', `/o/${TOKEN}#s=${encodeURIComponent(SEGRETO)}&e=maria`);
    render(React.createElement(OspiteLandingPage, { isAuthenticated: false }));
    await waitFor(() => expect(screen.getByText(t.titolo('Acme'))).toBeTruthy());
    expect(window.location.hash).toBe('');
    expect(screen.getByText(t.creaAccount)).toBeTruthy();
  });
});

describe('ospiti5 - account aziendale', () => {
  it('pulsante per uscire: segna il ritorno e chiama onEsci', async () => {
    window.history.replaceState(null, '', `/o/${TOKEN}#s=${encodeURIComponent(SEGRETO)}&e=maria`);
    const onEsci = vi.fn();
    render(React.createElement(OspiteLandingPage, { isAuthenticated: true, aziendale: true, onEsci }));
    await waitFor(() => expect(screen.getByText(t.esci)).toBeTruthy());
    expect(screen.getByText(t.aziendale)).toBeTruthy();
    fireEvent.click(screen.getByText(t.esci));
    expect(onEsci).toHaveBeenCalledTimes(1);
    const voce = prendiRitornoOspite();
    expect(voce).toEqual({ token: TOKEN, segreto: SEGRETO, invitante: 'maria', azienda: 'Acme' });  // [palacan-rospiti1] l'azienda resta con l'invito
    expect(prendiRitornoOspite()).toBeNull();  // una volta sola
  });
  it('ritorno non valido: niente', () => {
    segnaRitornoOspite({ token: '../x', segreto: SEGRETO, invitante: 'maria' });
    expect(prendiRitornoOspite()).toBeNull();
    expect(leggiOspitePendente()).toBeNull();
  });
});

describe('ospiti5 - App', () => {
  const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
  it('uscita dalla pagina d\'invito e ritorno, fuori dal layer crypto', () => {
    expect(app).toContain('onEsci={() => performLogout(false) /* [palacan-ospiti5] */}');
    expect(app).toContain('const voce = prendiRitornoOspite();\n    if (!voce) return;\n    salvaOspitePendente(voce);\n    navigate(`/o/${voce.token}`, { replace: true });');
    const inizio = app.indexOf('CRYPTO LAYER START — NON MODIFICARE');
    const fine = app.indexOf('CRYPTO LAYER END', inizio);
    expect(app.slice(inizio, fine)).not.toContain('ospiti5');
  });
});
