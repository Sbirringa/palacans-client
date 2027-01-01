// tests/consenso2Azienda.test.jsx  [palacan-consenso2]
// Chi attiva un'azienda accetta i Termini a nome dell'azienda. L'eta' non si chiede; all'accesso non si chiede niente.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
import WorkspaceActivationWizard from '../src/components/WorkspaceActivationWizard.jsx';
import { TESTI_CONSENSO } from '../src/components/testiConsenso';

const PASSWORD = 'Password-Valida-123!';
const props = (altro) => ({
  isActivationMode: true, companyName: 'Rossi', setCompanyName: vi.fn(), enterpriseUsername: 'anna', setEnterpriseUsername: vi.fn(),
  enterprisePassword: PASSWORD, setEnterprisePassword: vi.fn(), licenseToken: 'x', setLicenseToken: vi.fn(),
  onSubmit: vi.fn((e) => e.preventDefault()), onClose: vi.fn(), enterpriseError: '', loading: false, isOlmReady: true, ...altro,
});

describe('[palacan-consenso2] attivazione di un\'azienda', () => {
  it('senza i Termini non si attiva e lo dice; l\'eta\' non si chiede', () => {
    const p = props();
    render(<WorkspaceActivationWizard {...p} />);
    expect(document.querySelector('#consenso-eta')).toBeNull();
    expect(document.querySelector('#consenso-termini').checked).toBe(false);
    fireEvent.change(document.querySelector('#workspace-password-confirm'), { target: { value: PASSWORD } });
    fireEvent.submit(document.querySelector('form'));
    expect(p.onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(TESTI_CONSENSO.it.mancaAzienda);
    fireEvent.click(document.querySelector('#consenso-termini'));
    fireEvent.submit(document.querySelector('form'));
    expect(p.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('i Termini si aprono sopra il modulo: Esc chiude solo loro', async () => {
    const p = props();
    render(<WorkspaceActivationWizard {...p} />);
    fireEvent.click(screen.getByRole('button', { name: TESTI_CONSENSO.it.terminiAzienda }));
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
    expect(p.onClose).not.toHaveBeenCalled();
    expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it('all\'accesso dei dipendenti e dell\'amministratore non si chiede niente', () => {
    const p = props({ isActivationMode: false });
    render(<WorkspaceActivationWizard {...p} />);
    expect(document.querySelector('#consenso-termini')).toBeNull();
    fireEvent.submit(document.querySelector('form'));
    expect(p.onSubmit).toHaveBeenCalledTimes(1);
  });
});
