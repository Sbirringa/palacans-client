// tests/lingua1.test.jsx  [palacan-lingua1]
//
// Lingua nelle impostazioni dell'account (sotto "I miei dispositivi"): le 5 lingue, scritte ciascuna nella propria lingua;
// la scelta vale subito, resta sul dispositivo ("palacan_lang", la stessa della pagina iniziale) e nell'account (backup
// cifrato): all'accesso, anche su un dispositivo nuovo, l'app torna nella lingua scelta.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';
import { I18nextProvider } from 'react-i18next';

const archivio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (u, n, v) => { archivio.set(`${u}:${n}`, JSON.parse(JSON.stringify(v))); return true; }),
  leggiDato: vi.fn(async (u, n) => archivio.get(`${u}:${n}`) ?? null),
}));

import i18n from '../src/i18n';
import ImpostazioniLingua from '../src/components/ImpostazioniLingua.jsx';
import { LINGUE_APP, scegliLingua, applicaLinguaAccount, linguaAttuale, VOCE_LINGUA } from '../src/utils/linguaAccount';
import { VOCI_DATI_PERSONALI } from '../src/utils/datiPersonali';

beforeEach(async () => {
  archivio.clear();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('[palacan-lingua1] lingua dell\'account', () => {
  it('le 5 lingue dell\'app, ciascuna con il suo nome nella sua lingua', () => {
    expect(LINGUE_APP.map((l) => l.code)).toEqual(['en', 'it', 'fr', 'es', 'de']);
    expect(LINGUE_APP.map((l) => l.nome)).toEqual(['English', 'Italiano', 'Français', 'Español', 'Deutsch']);
  });

  it('scelta: cambia subito, resta sul dispositivo e nell\'account', async () => {
    expect(await scegliLingua('anna', 'it')).toBe(true);
    expect(linguaAttuale(i18n)).toBe('it');
    expect(localStorage.getItem('palacan_lang')).toBe('it');
    expect(archivio.get(`anna:${VOCE_LINGUA}`)).toEqual({ lingua: 'it' });
    expect(await scegliLingua('anna', 'xx')).toBe(false);
    expect(linguaAttuale(i18n)).toBe('it');
  });

  it('all\'accesso: la lingua dell\'account (anche arrivata dal backup) si applica; un valore strano si ignora', async () => {
    archivio.set(`bea:${VOCE_LINGUA}`, { lingua: 'de' });
    expect(await applicaLinguaAccount('bea')).toBe('de');
    expect(linguaAttuale(i18n)).toBe('de');
    archivio.set(`carlo:${VOCE_LINGUA}`, { lingua: 'klingon' });
    expect(await applicaLinguaAccount('carlo')).toBeNull();
    expect(linguaAttuale(i18n)).toBe('de');
    expect(await applicaLinguaAccount(null)).toBeNull();
  });

  it('la lingua dell\'account entra nel backup cifrato dei dati personali', () => {
    expect(VOCI_DATI_PERSONALI).toContain('preferenza_lingua');
  });

  it('nel menu: riga "Lingua", si apre, si sceglie Italiano e l\'app passa all\'italiano', async () => {
    render(<I18nextProvider i18n={i18n}><ImpostazioniLingua username="dario" /></I18nextProvider>);
    expect(screen.getByText('Language')).toBeInTheDocument();
    const riga = screen.getByRole('button', { expanded: false });
    fireEvent.click(riga);
    const scelte = screen.getAllByRole('radio');
    expect(scelte).toHaveLength(5);
    expect(screen.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Italiano' }));
    await waitFor(() => expect(linguaAttuale(i18n)).toBe('it'));
    await waitFor(() => expect(screen.getByText('Lingua')).toBeInTheDocument());
    expect(archivio.get(`dario:${VOCE_LINGUA}`)).toEqual({ lingua: 'it' });
    expect(screen.queryAllByRole('radio')).toHaveLength(0); // si richiude dopo la scelta
  });

  it('testi in 5 lingue e collegamenti nel menu e all\'accesso', () => {
    for (const l of ['en', 'it', 'fr', 'es', 'de']) {
      const m = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')).dashboard.account_menu;
      expect(m.language_title, l).toBeTruthy();
      expect(m.language_hint, l).toBeTruthy();
    }
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    const i = dash.indexOf('<ImpostazioniLingua username={username} />');
    expect(i).toBeGreaterThan(dash.indexOf("label: t('dashboard.account_menu.my_devices')"));
    expect(i).toBeLessThan(dash.indexOf('<ImpostazioniSuoni />'));
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('applicaLinguaAccount(currentUsername);  // [palacan-lingua1] la lingua scelta');
  });
});
