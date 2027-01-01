// tests/consenso3Termini.test.jsx  [palacan-consenso3]
// Due documenti: Termini personali e Termini per le aziende. I dipendenti accettano quelli aziendali al primo accesso.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
vi.mock('../src/public/PublicLayout', () => ({ default: ({ children }) => <div>{children}</div> }));
import ForcedPasswordChangeScreen from '../src/components/ForcedPasswordChangeScreen.jsx';
import ConsensoRegistrazione from '../src/components/ConsensoRegistrazione.jsx';
import TermsPage from '../src/public/TermsPage.jsx';
import { TESTI_CONSENSO } from '../src/components/testiConsenso';
import { TESTI_LEGALI } from '../src/public/testiLegali';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const PW = 'Nuova-Password-123!';
const forma = (v) => (Array.isArray(v) ? v.map(forma) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'key' ? x : forma(x)])) : typeof v);

describe('[palacan-consenso3] Termini separati', () => {
  it('i personali non hanno la parte aziendale; gli aziendali ce l\'hanno, con chi ci lavora; stessa forma in 5 lingue', () => {
    for (const l of LINGUE) {
      const { terms, termsCompany } = TESTI_LEGALI[l];
      expect(terms.sections.some((s) => s.key === 'companies'), l).toBe(false);
      const chiavi = termsCompany.sections.map((s) => s.key);
      expect(chiavi, l).toEqual(expect.arrayContaining(['companies', 'people', 'rules', 'suspension', 'law']));
      expect(new Set(chiavi).size, l).toBe(chiavi.length);
      expect(forma(termsCompany), l).toEqual(forma(TESTI_LEGALI.en.termsCompany));
      expect(JSON.stringify(termsCompany), l).toContain('60');
      expect(termsCompany.title, l).toBe(TESTI_CONSENSO[l].terminiAzienda);
    }
  });

  it('il dipendente non entra senza accettare; l\'eta\' non si chiede; si aprono i Termini per le aziende', async () => {
    const api = { changePassword: vi.fn(async () => ({})) };
    const fatto = vi.fn();
    render(<ForcedPasswordChangeScreen apiService={api} token="t" nome="marco" passwordAttuale="Provv-1234!" onSuccess={fatto} />);
    for (const id of ['fpc-new', 'fpc-confirm']) fireEvent.change(document.getElementById(id), { target: { value: PW } });
    expect(document.getElementById('consenso-eta')).toBeNull();
    fireEvent.submit(document.querySelector('form'));
    expect(screen.getByRole('alert')).toHaveTextContent(TESTI_CONSENSO.it.mancaDipendente);
    expect(api.changePassword).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: TESTI_CONSENSO.it.terminiAzienda }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(TESTI_LEGALI.it.termsCompany.sections.find((s) => s.key === 'people').title);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(document.getElementById('consenso-termini'));
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(fatto).toHaveBeenCalled());
  });

  it('chi si registra da solo legge i suoi Termini', async () => {
    render(<ConsensoRegistrazione valore={{ eta: false, termini: false }} onCambia={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: TESTI_CONSENSO.it.termini }));
    const finestra = await screen.findByRole('dialog');
    expect(finestra).not.toHaveTextContent(TESTI_LEGALI.it.termsCompany.sections.find((s) => s.key === 'people').title);
  });

  it('la pagina /termini mostra i due documenti', () => {
    render(<MemoryRouter initialEntries={['/termini']}><TermsPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(TESTI_LEGALI.it.terms.title);
    fireEvent.click(screen.getByRole('button', { name: 'Aziende' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(TESTI_LEGALI.it.termsCompany.title);
  });
});
