// tests/o1CampoSegreto.test.jsx  [palacan-o1segreti]
//
// O1: un solo campo per tutti i segreti dell'app (password, passphrase, codici). Il segreto non deve mai finire nella
// pagina (attributo value="..."), l'occhio deve essere raggiungibile da tastiera e richiudersi da solo, Bloc Maiusc
// avvisato, niente correttore. Piu' due guardie: nessun componente torna a usare un <input type="password"> suo, e
// le finestre vere (accesso, passphrase del backup) non lasciano il segreto nell'HTML.
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import CampoSegreto, { NON_E_LA_PASSWORD } from '../src/components/CampoSegreto';

vi.mock('../src/apiService', () => ({ resetPasswordWithRecoveryCode: vi.fn() }));

afterEach(() => cleanup());

const SEGRETO = 'Segreto-di-prova-42!';

function Prova({ iniziale = '', ...props }) {
  const [v, setV] = useState(iniziale);
  return (
    <>
      <CampoSegreto aria-label="campo" valore={v} onCambia={setV} {...props} />
      <button type="button" onClick={() => setV('')}>svuota</button>
    </>
  );
}

const campo = () => screen.getByLabelText('campo');
const occhio = () => screen.getByRole('button', { name: /password/i });

describe('O1 - il segreto non finisce nella pagina', () => {
  it('scrivendo, il valore resta nella proprieta\' del campo e MAI nell\'attributo value', () => {
    const { container } = render(<Prova />);
    fireEvent.change(campo(), { target: { value: SEGRETO } });
    expect(campo().value).toBe(SEGRETO);
    expect(campo().getAttribute('value')).toBeNull();
    expect(container.innerHTML).not.toContain(SEGRETO);
  });

  it('anche un valore dato dal genitore (e anche da visibile) non compare nell\'HTML', () => {
    const { container } = render(<Prova iniziale={SEGRETO} />);
    expect(campo().value).toBe(SEGRETO);
    fireEvent.click(occhio());
    expect(campo().getAttribute('type')).toBe('text');
    expect(container.innerHTML).not.toContain(SEGRETO);
  });

  it('svuotato dal genitore dopo l\'uso, il campo si svuota davvero', () => {
    render(<Prova />);
    fireEvent.change(campo(), { target: { value: SEGRETO } });
    fireEvent.click(screen.getByText('svuota'));
    expect(campo().value).toBe('');
  });

  it('value/defaultValue/onChange passati per sbaglio vengono ignorati (mai un campo controllato)', () => {
    const { container } = render(<CampoSegreto aria-label="campo" value={SEGRETO} defaultValue={SEGRETO} onChange={() => {}} />);
    expect(container.innerHTML).not.toContain(SEGRETO);
  });
});

describe('O1 - occhio', () => {
  it('parte nascosto; e\' un pulsante vero (tastiera), dice se il testo e\' visibile e quale campo controlla', () => {
    render(<Prova />);
    expect(campo().getAttribute('type')).toBe('password');
    const b = occhio();
    expect(b.getAttribute('type')).toBe('button');
    expect(b.getAttribute('tabindex')).toBeNull();
    expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(b.getAttribute('aria-controls')).toBe(campo().id);
    fireEvent.click(b);
    expect(campo().getAttribute('type')).toBe('text');
    expect(occhio().getAttribute('aria-pressed')).toBe('true');
    expect(occhio().getAttribute('aria-label')).toBe('Nascondi password');
  });

  it('il valore resta quando si mostra e si nasconde', () => {
    render(<Prova />);
    fireEvent.change(campo(), { target: { value: SEGRETO } });
    fireEvent.click(occhio());
    fireEvent.click(occhio());
    expect(campo().value).toBe(SEGRETO);
    expect(campo().getAttribute('type')).toBe('password');
  });

  it('si richiude da solo quando il campo si svuota', () => {
    render(<Prova />);
    fireEvent.change(campo(), { target: { value: SEGRETO } });
    fireEvent.click(occhio());
    fireEvent.click(screen.getByText('svuota'));
    expect(campo().getAttribute('type')).toBe('password');
  });

  it('si richiude da solo quando il campo si disattiva (invio in corso)', () => {
    const { rerender } = render(<CampoSegreto aria-label="campo" valore={SEGRETO} />);
    fireEvent.click(occhio());
    expect(campo().getAttribute('type')).toBe('text');
    rerender(<CampoSegreto aria-label="campo" valore={SEGRETO} disabled />);
    expect(campo().getAttribute('type')).toBe('password');
  });

  it('si richiude da solo quando la scheda va in secondo piano', () => {
    render(<Prova />);
    fireEvent.change(campo(), { target: { value: SEGRETO } });
    fireEvent.click(occhio());
    const stato = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    stato.mockRestore();
    expect(campo().getAttribute('type')).toBe('password');
  });

  it('codice di recupero: parte visibile e resta visibile anche svuotato', () => {
    render(<Prova visibileIniziale />);
    expect(campo().getAttribute('type')).toBe('text');
    fireEvent.change(campo(), { target: { value: 'AAAA-BBBB' } });
    fireEvent.click(screen.getByText('svuota'));
    expect(campo().getAttribute('type')).toBe('text');
  });

  it('conOcchio={false}: nessun pulsante', () => {
    render(<Prova conOcchio={false} />);
    expect(screen.queryByRole('button', { name: /password/i })).toBeNull();
  });
});

describe('O1 - Bloc Maiusc e correttore', () => {
  it('Bloc Maiusc: avviso visibile e letto dai lettori di schermo, sparisce uscendo dal campo', () => {
    render(<Prova />);
    const avviso = screen.getByRole('status');
    expect(avviso.textContent).toBe('');
    fireEvent.keyUp(campo(), { key: 'A', modifierCapsLock: true });
    expect(avviso.textContent).toBe('Bloc Maiusc attivo');
    expect(campo().getAttribute('aria-describedby')).toContain(avviso.id);
    fireEvent.keyUp(campo(), { key: 'a', modifierCapsLock: false });
    expect(avviso.textContent).toBe('');
    fireEvent.keyUp(campo(), { key: 'A', modifierCapsLock: true });
    fireEvent.blur(campo());
    expect(avviso.textContent).toBe('');
    expect(campo().getAttribute('aria-describedby')).toBeNull();
  });

  it('avvisoMaiuscole={false}: niente avviso (codici fatti di maiuscole)', () => {
    render(<Prova avvisoMaiuscole={false} />);
    fireEvent.keyUp(campo(), { key: 'A', modifierCapsLock: true });
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('niente correttore ortografico, correzione automatica o maiuscole automatiche', () => {
    render(<Prova />);
    expect(campo().getAttribute('spellcheck')).toBe('false');
    expect(campo().getAttribute('autocorrect')).toBe('off');
    expect(campo().getAttribute('autocapitalize')).toBe('none');
  });

  it('onKeyDown del genitore arriva (Invio per inviare) e la descrizione del genitore resta', () => {
    const premuto = vi.fn();
    render(<CampoSegreto aria-label="campo" onKeyDown={premuto} aria-describedby="errore-x" />);
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(premuto).toHaveBeenCalledTimes(1);
    expect(campo().getAttribute('aria-describedby')).toBe('errore-x');
  });

  it('il ref arriva al campo vero (per rimettere il cursore dopo un errore)', () => {
    const ref = React.createRef();
    render(<CampoSegreto aria-label="campo" ref={ref} />);
    expect(ref.current).toBe(campo());
  });
});

describe('O1 - segreti che non sono la password di accesso', () => {
  it('i gestori di password non li propongono ne\' li salvano al posto della password', () => {
    render(<CampoSegreto aria-label="campo" {...NON_E_LA_PASSWORD} />);
    expect(campo().getAttribute('autocomplete')).toBe('off');
    expect(campo().getAttribute('data-1p-ignore')).toBe('true');
    expect(campo().getAttribute('data-lpignore')).toBe('true');
    expect(campo().getAttribute('data-bwignore')).toBe('true');
  });
});

// ------------------------------------------------------------------ guardie sull'app vera
const QUI = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(QUI, '..', 'src');
const leggi = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf-8');

function fileSorgenti(cartella) {
  const out = [];
  for (const voce of fs.readdirSync(cartella, { withFileTypes: true })) {
    const p = path.join(cartella, voce.name);
    if (voce.isDirectory()) out.push(...fileSorgenti(p));
    else if (/\.(jsx?|tsx?)$/.test(voce.name)) out.push(p);
  }
  return out;
}

describe('O1 - nessun campo segreto fuori da CampoSegreto', () => {
  it('in tutta l\'app nessun <input> con type="password" scritto a mano (solo CampoSegreto lo crea)', () => {
    const colpevoli = [];
    for (const p of fileSorgenti(SRC)) {
      if (p.endsWith(`${path.sep}CampoSegreto.jsx`)) continue;
      const testo = fs.readFileSync(p, 'utf-8');
      let i = testo.indexOf('<input');
      while (i !== -1) {
        const fine = testo.indexOf('/>', i);
        const tag = testo.slice(i, fine === -1 ? i + 800 : fine);
        if (/\btype=(?:"password"|'password'|\{[^}]*['"]password['"])/.test(tag)) colpevoli.push(path.relative(SRC, p));
        i = testo.indexOf('<input', i + 6);
      }
    }
    expect(colpevoli).toEqual([]);
  });

  it.each([
    'components/BackupPinPrompt.jsx', 'components/BloccoInattivita.jsx', 'components/DeviceManagementPanel.jsx',
    'components/EliminaAccountModal.jsx', 'components/ForcedPasswordChangeScreen.jsx', 'components/InviteRedeemPrompt.jsx',
    'components/UnifiedAuthCard.jsx', 'components/WorkspaceActivationWizard.jsx', 'pages/Dashboard.jsx',
  ])('%s usa CampoSegreto', (rel) => {
    const testo = leggi(rel);
    expect(testo).toMatch(/import CampoSegreto\b/);
    expect(testo).toContain('<CampoSegreto');
  });

  it('passphrase, password delle stanze e del dipendente: segnate "non e\' la password di accesso"', () => {
    expect(leggi('components/BackupPinPrompt.jsx').split('{...NON_E_LA_PASSWORD}').length - 1).toBe(2);
    expect(leggi('components/InviteRedeemPrompt.jsx')).toContain('{...NON_E_LA_PASSWORD}');
    expect(leggi('pages/Dashboard.jsx').split('{...NON_E_LA_PASSWORD').length - 1).toBe(4);
  });

  it('il testo dell\'occhio e del Bloc Maiusc c\'e\' in tutte e 5 le lingue', () => {
    const testi = {};
    for (const l of ['it', 'en', 'fr', 'es', 'de']) testi[l] = JSON.parse(leggi(`locales/${l}.json`)).account;
    for (const l of Object.keys(testi)) {
      for (const chiave of ['secret_show', 'secret_hide', 'caps_lock_on']) {
        expect(typeof testi[l][chiave]).toBe('string');
        expect(testi[l][chiave].length).toBeGreaterThan(3);
        if (l !== 'en') expect(testi[l][chiave]).not.toBe(testi.en[chiave]);
      }
    }
  });
});

describe('O1 - le finestre vere non lasciano il segreto nella pagina', () => {
  it('passphrase del backup (creazione): scritta due volte, mai nell\'HTML, e arriva intera a chi la usa', async () => {
    const { default: BackupPinPrompt } = await import('../src/components/BackupPinPrompt');
    const onSubmit = vi.fn();
    render(<BackupPinPrompt mode="create" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByPlaceholderText('account.backup_passphrase_placeholder'), { target: { value: SEGRETO } });
    fireEvent.change(screen.getByPlaceholderText('account.backup_confirm_passphrase_placeholder'), { target: { value: SEGRETO } });
    fireEvent.click(screen.getAllByRole('button', { name: /password/i })[0]);
    expect(document.body.innerHTML).not.toContain(SEGRETO);
    fireEvent.keyDown(screen.getByPlaceholderText('account.backup_confirm_passphrase_placeholder'), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith(SEGRETO);
  });

  it('accesso e registrazione: la password (anche quella data da App) non compare nell\'HTML', async () => {
    const { default: UnifiedAuthCard } = await import('../src/components/UnifiedAuthCard');
    const props = {
      view: 'register', onViewChange: vi.fn(), loginUser: 'mario_rossi', setLoginUser: vi.fn(),
      loginPass: SEGRETO, setLoginPass: vi.fn(), onLogin: vi.fn(), onRegister: vi.fn(),
      authError: '', loading: false, isOlmReady: true, onClose: vi.fn(),
    };
    render(<UnifiedAuthCard {...props} />);
    expect(document.getElementById('consumer-password').value).toBe(SEGRETO);
    fireEvent.change(document.getElementById('consumer-password-confirm'), { target: { value: SEGRETO } });
    expect(document.body.innerHTML).not.toContain(SEGRETO);
  });
});
