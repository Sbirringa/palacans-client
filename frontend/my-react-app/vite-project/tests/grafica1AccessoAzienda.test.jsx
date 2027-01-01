// tests/grafica1AccessoAzienda.test.jsx  [palacan-grafica1]
//
// Nuove schermate di accesso dell'azienda: nome grande, la password provvisoria non si scrive due volte, testi in 5 lingue.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import ForcedPasswordChangeScreen from '../src/components/ForcedPasswordChangeScreen.jsx';
import WorkspaceActivationWizard from '../src/components/WorkspaceActivationWizard.jsx';
import { LINGUE_ACCESSO, testoAccesso, misureNome } from '../src/components/testiAccessoAzienda';

afterEach(cleanup);
const PW = 'PasswordValida1!';
const scrivi = (id, value) => fireEvent.change(document.getElementById(id), { target: { value } });

describe('[palacan-grafica1] primo accesso del dipendente', () => {
  it('saluta, mostra l\'azienda, non richiede la password provvisoria gia\' scritta e non la mette nella pagina', async () => {
    const api = { changePassword: vi.fn(async () => ({})) };
    const fatto = vi.fn();
    const { container } = render(<ForcedPasswordChangeScreen apiService={api} token="t" username="d-1" nome="marco" nomeAzienda="Aurora Studio" passwordAttuale="Provv-1234!" onSuccess={fatto} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aurora Studio');
    expect(container.textContent).toContain('marco');
    expect(document.getElementById('fpc-current')).toBeNull();
    expect(container.innerHTML).not.toContain('Provv-1234!');
    scrivi('fpc-new', PW); scrivi('fpc-confirm', PW);
    fireEvent.click(document.getElementById('consenso-termini'));  // [palacan-consenso3]
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    await waitFor(() => expect(fatto).toHaveBeenCalled());
    expect(api.changePassword).toHaveBeenCalledWith('Provv-1234!', PW, 't');
  });

  it('rifiutata dal server: compare il campo e si riprova senza riscrivere la nuova', async () => {
    const api = { changePassword: vi.fn().mockRejectedValueOnce(new Error('Password attuale errata')).mockResolvedValue({}) };
    render(<ForcedPasswordChangeScreen apiService={api} token="t" nome="marco" passwordAttuale="Vecchia-123!" />);
    scrivi('fpc-new', PW); scrivi('fpc-confirm', PW);
    fireEvent.click(document.getElementById('consenso-termini'));  // [palacan-consenso3]
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Password attuale errata');
    scrivi('fpc-current', 'Giusta-1234!');
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }));
    await waitFor(() => expect(api.changePassword).toHaveBeenLastCalledWith('Giusta-1234!', PW, 't'));
  });

  it('App: la password provvisoria resta solo in memoria e si dimentica dopo il cambio e all\'uscita', () => {
    const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
    expect(app.split('primoAccessoRef.current = ').length - 1).toBe(3);
    expect(app).toContain('useEffect(() => { if (!authToken) primoAccessoRef.current = null; }, [authToken]);');
    expect(app).not.toMatch(/setSecureItem\([^)]*primoAccesso|localStorage[^\n]*primoAccesso/);
  });
});

describe('[palacan-grafica1] accesso e attivazione', () => {
  it('Esc chiude, ma non durante l\'invio; la pagina sotto si ferma e poi riparte', () => {
    const chiudi = vi.fn();
    const p = { isActivationMode: false, companyName: 'Aurora', setCompanyName() {}, enterpriseUsername: '', setEnterpriseUsername() {}, enterprisePassword: '', setEnterprisePassword() {}, licenseToken: '', setLicenseToken() {}, onSubmit() {}, onClose: chiudi, enterpriseError: '', isOlmReady: true };
    const { rerender, unmount } = render(<WorkspaceActivationWizard {...p} loading />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(chiudi).not.toHaveBeenCalled();
    expect(document.documentElement.style.overflow).toBe('hidden');
    rerender(<WorkspaceActivationWizard {...p} loading={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(chiudi).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('nomi corti su una riga, lunghi su due; la parola piu\' lunga entra sempre', () => {
    expect(misureNome('Aurora Studio')).toEqual({ '--az-lettere': 13, '--az-riga': 13, '--az-parola': 6 });
    const lungo = misureNome('Costruzioni Meccaniche Fratelli Bianchi');
    expect(lungo['--az-riga']).toBeLessThan(lungo['--az-lettere']);
    const parola = misureNome('Elettromeccanicabergamasca srl');
    expect(parola['--az-riga']).toBeGreaterThanOrEqual(parola['--az-parola']);
  });

  it('testi in 5 lingue', () => {
    expect([...LINGUE_ACCESSO].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const chiavi = Object.keys(testoAccesso('en')).sort();
    for (const l of LINGUE_ACCESSO) expect(Object.keys(testoAccesso(l)).sort()).toEqual(chiavi);
  });
});
