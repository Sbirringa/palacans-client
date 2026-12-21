// tests/rimanda1PiuTardi.test.jsx  [palacan-rimanda1]
// Finestra della passphrase del backup: in creazione si puo' rimandare ("Piu' tardi" o la X), con l'avviso; nel recupero
// niente X (saltare li' vuol dire ripartire senza storico: resta il pulsante Salta). Lo sfondo non chiude.
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
const { default: BackupPinPrompt } = await import('../src/components/BackupPinPrompt.jsx');
const { testoBackup, LINGUE_BACKUP } = await import('../src/components/testiBackup.js');

describe('rimanda1 - creazione', () => {
  it('"Piu\' tardi" e la X chiamano onSkip; l\'avviso c\'e\'', () => {
    const salta = vi.fn();
    render(React.createElement(BackupPinPrompt, { mode: 'create', onSubmit: vi.fn(), onSkip: salta }));
    expect(screen.getByText(testoBackup('avviso', 'it'))).toBeTruthy();
    fireEvent.click(screen.getByText('Più tardi'));
    fireEvent.click(screen.getByLabelText('Chiudi'));
    expect(salta).toHaveBeenCalledTimes(2);
    cleanup();
  });
  it('senza onSkip niente X e niente "Piu\' tardi"', () => {
    render(React.createElement(BackupPinPrompt, { mode: 'create', onSubmit: vi.fn() }));
    expect(screen.queryByLabelText('Chiudi')).toBeNull();
    expect(screen.queryByText('Più tardi')).toBeNull();
    cleanup();
  });
  it('un clic sullo sfondo non chiude', () => {
    const salta = vi.fn();
    const { container } = render(React.createElement(BackupPinPrompt, { mode: 'create', onSubmit: vi.fn(), onSkip: salta }));
    fireEvent.mouseDown(container.firstChild);
    fireEvent.click(container.firstChild);
    expect(salta).not.toHaveBeenCalled();
    cleanup();
  });
});

describe('rimanda1 - recupero e riattivazione', () => {
  it('recupero: Salta si, X no', () => {
    render(React.createElement(BackupPinPrompt, { mode: 'recover', onSubmit: vi.fn(), onSkip: vi.fn() }));
    expect(screen.queryByLabelText('Chiudi')).toBeNull();
    expect(screen.getAllByText('account.backup_skip_button').length).toBeGreaterThan(0);
    cleanup();
  });
  it('riattivazione: la X c\'e\'', () => {
    render(React.createElement(BackupPinPrompt, { mode: 'unlock', onSubmit: vi.fn(), onSkip: vi.fn() }));
    expect(screen.getByLabelText('Chiudi')).toBeTruthy();
    cleanup();
  });
});

describe('rimanda1 - App e testi', () => {
  it('ogni creazione passa da chiediCreazioneBackup (rimandare vale per la sessione)', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app.split("askBackupPassphrase('create')").length - 1).toBe(1);
    expect(app.split('await chiediCreazioneBackup();  // [palacan-rimanda1]').length - 1).toBe(5);
    expect(app).toContain('if (!passphrase) backupRimandatoRef.current = true;');
  });
  it('5 lingue, inglese di riserva', () => {
    expect(LINGUE_BACKUP.sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    for (const l of LINGUE_BACKUP) for (const k of ['piuTardi', 'chiudi', 'avviso']) expect(testoBackup(k, l)).toBeTruthy();
    expect(testoBackup('piuTardi', 'pt-BR')).toBe('Later');
  });
});
