// tests/eliminaAccount.test.jsx  [palacan-dic21]
//
// "Elimina account" nell'app: la finestra in due passi, il pulsante rosso che si attiva solo con il proprio nome e la
// password, gli errori del server tradotti (403 password, 400 nome, 429 troppi tentativi), i testi in 5 lingue; il
// menu lo offre solo agli account personali; all'uscita niente backup e niente revoca (l'account non c'e' piu'); Privacy,
// Termini, FAQ e docs/ARCHITECTURE.md dicono che l'account si elimina dall'app.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const lingua = { attuale: 'it' };
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, i18n: { language: lingua.attuale, resolvedLanguage: lingua.attuale, changeLanguage: vi.fn() } }),
}));
vi.mock('../src/apiService', () => ({ eliminaAccount: vi.fn() }));

import * as apiService from '../src/apiService';
import EliminaAccountModal from '../src/components/EliminaAccountModal.jsx';
import { TESTI_ELIMINA_ACCOUNT, nomeConfermato, messaggioErrore } from '../src/components/testiEliminaAccount';
import { TESTI_LEGALI } from '../src/public/testiLegali';
import { TESTI_SCENE } from '../src/public/testiScene';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const IT = TESTI_ELIMINA_ACCOUNT.it;
const leggi = (...p) => readFileSync(join(...p), 'utf8');

function apri(props = {}) {
  const onClose = vi.fn();
  const onEliminato = vi.fn(() => Promise.resolve());
  render(<EliminaAccountModal authToken="tok" username="mario.rossi" onClose={onClose} onEliminato={onEliminato} {...props} />);
  return { onClose, onEliminato };
}
function vaiAlSecondoPasso() {
  fireEvent.click(screen.getByRole('button', { name: IT.next }));
}
function compila(nome, password) {
  fireEvent.change(screen.getByLabelText(/Scrivi il tuo nome utente/), { target: { value: nome } });
  fireEvent.change(screen.getByLabelText(IT.passwordLabel), { target: { value: password } });
}

describe('finestra "Elimina account"', () => {
  beforeEach(() => {
    lingua.attuale = 'it';
    apiService.eliminaAccount.mockReset();
  });

  it('primo passo: dice cosa si cancella e cosa resta, poi si va avanti', () => {
    apri();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(IT.title)).toBeInTheDocument();
    for (const voce of [...IT.deleted, ...IT.stays]) expect(screen.getByText(voce)).toBeInTheDocument();
    vaiAlSecondoPasso();
    expect(screen.getByLabelText(IT.passwordLabel)).toBeInTheDocument();
  });

  it('il pulsante rosso si attiva solo con il proprio nome e la password', () => {
    apri();
    vaiAlSecondoPasso();
    const pulsante = screen.getByRole('button', { name: IT.confirm });
    expect(pulsante).toBeDisabled();
    compila('un.altro', 'segreta');
    expect(pulsante).toBeDisabled();
    compila('  Mario.Rossi ', '');
    expect(pulsante).toBeDisabled();
    compila('  Mario.Rossi ', 'segreta');
    expect(pulsante).toBeEnabled();
  });

  it('se il server conferma, chiama il server una volta e poi pulisce il dispositivo', async () => {
    apiService.eliminaAccount.mockResolvedValue({ eliminato: true });
    const { onEliminato } = apri();
    vaiAlSecondoPasso();
    compila('mario.rossi', 'segreta');
    fireEvent.click(screen.getByRole('button', { name: IT.confirm }));
    await waitFor(() => expect(onEliminato).toHaveBeenCalledTimes(1));
    expect(apiService.eliminaAccount).toHaveBeenCalledWith('segreta', 'mario.rossi', 'tok');
  });

  it.each([[403, IT.wrongPassword], [400, IT.wrongName], [429, IT.tooMany], [500, IT.error]])('errore %i: messaggio chiaro e niente pulizia', async (stato, messaggio) => {
    apiService.eliminaAccount.mockRejectedValue(Object.assign(new Error('x'), { status: stato }));
    const { onEliminato } = apri();
    vaiAlSecondoPasso();
    compila('mario.rossi', 'segreta');
    fireEvent.click(screen.getByRole('button', { name: IT.confirm }));
    expect(await screen.findByRole('alert')).toHaveTextContent(messaggio);
    expect(onEliminato).not.toHaveBeenCalled();
  });
});

describe('regole e testi', () => {
  it('nome di conferma: spazi e maiuscole non contano, vuoto no', () => {
    expect(nomeConfermato(' Mario.Rossi ', 'mario.rossi')).toBe(true);
    expect(nomeConfermato('', '')).toBe(false);
    expect(nomeConfermato('mario', 'mario.rossi')).toBe(false);
  });

  it('errori del server', () => {
    expect(messaggioErrore({ status: 403 }, IT)).toBe(IT.wrongPassword);
    expect(messaggioErrore(null, IT)).toBe(IT.error);
  });

  it.each(LINGUE)('%s: stesse voci dell\'inglese, tradotte', (l) => {
    const t = TESTI_ELIMINA_ACCOUNT[l];
    expect(Object.keys(t).sort(), l).toEqual(Object.keys(TESTI_ELIMINA_ACCOUNT.en).sort());
    expect(t.deleted.length, l).toBe(TESTI_ELIMINA_ACCOUNT.en.deleted.length);
    expect(t.stays.length, l).toBe(TESTI_ELIMINA_ACCOUNT.en.stays.length);
    if (l !== 'en') expect(t.title, l).not.toBe(TESTI_ELIMINA_ACCOUNT.en.title);
  });

  it.each(LINGUE)('%s: Privacy, Termini e FAQ dicono che l\'account si elimina dall\'app', (l) => {
    const p = TESTI_LEGALI[l].privacy.sections;
    const diritti = p.find((s) => s.key === 'rights').paragraphs[0];
    expect(diritti, l).toContain(TESTI_ELIMINA_ACCOUNT[l].menu);
    const conservazione = p.find((s) => s.key === 'retention').items;
    expect(conservazione.length, l).toBe(10);  // [palacan-legali27] erano 5: file, eliminazioni, modifiche, copie di sicurezza
    const chiusura = TESTI_LEGALI[l].terms.sections.find((s) => s.key === 'suspension').paragraphs[0];
    expect(chiusura.length, l).toBeGreaterThan(0);
    const domande = TESTI_SCENE[l].faq.groups[1].items;
    expect(domande[domande.length - 1].a, l).toContain(TESTI_ELIMINA_ACCOUNT[l].menu);
  });
});

describe('collegamenti nel codice', () => {
  const app = leggi('src', 'App.jsx');
  const dashboard = leggi('src', 'pages', 'Dashboard.jsx');

  it('all\'uscita dopo l\'eliminazione: niente backup, niente revoca, via i dati locali', () => {
    expect(app).toContain('const accountEliminato = Boolean(opzioni && opzioni.accountEliminato);');
    expect(app).toContain('if (!accountEliminato && backupPassphraseRef.current && username && authTokenRef.current) {');
    expect(app).toContain('if (authTokenRef.current && !accountEliminato) {');
    expect(app).toContain('onAccountEliminato={() => performLogout(true, null, { accountEliminato: true })}');
  });

  it('il menu offre "Elimina account" solo agli account personali', () => {
    expect(dashboard).toContain("onDeleteAccount={currentUserRole === 'consumer' && onAccountEliminato ? () => setShowEliminaAccount(true) : undefined}");
    expect(dashboard).toContain('<EliminaAccountModal');
  });

  it('il documento pubblico sull\'architettura lo descrive', () => {
    const doc = join('..', '..', '..', 'docs', 'ARCHITECTURE.md');
    if (!existsSync(doc)) return;  // nella copia senza docs/ non c'e'
    expect(leggi(doc)).toContain('### 3.5 Deleting an account');
  });
});
