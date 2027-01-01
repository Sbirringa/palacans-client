// tests/consenso1Registrazione.test.jsx  [palacan-consenso1]
// Account personale: senza le due spunte (eta' minima e Termini) non si crea. Termini e Privacy si aprono sopra il modulo.
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('../src/apiService', () => ({}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
import UnifiedAuthCard from '../src/components/UnifiedAuthCard.jsx';
import { ETA_REGISTRAZIONE, TESTI_CONSENSO } from '../src/components/testiConsenso';
import { ETA_MINIMA, TESTI_LEGALI } from '../src/public/testiLegali';

const PASSWORD = 'Password-Valida-123!';
function Prova({ onRegister, inizio = 'register' }) {
  const [vista, setVista] = useState(inizio);
  return <UnifiedAuthCard view={vista} onViewChange={setVista} loginUser="mario_rossi" setLoginUser={() => {}} loginPass={PASSWORD} setLoginPass={() => {}} onLogin={() => {}} onRegister={onRegister} authError="" loading={false} isOlmReady onClose={() => {}} />;
}
const eta = () => document.querySelector('#consenso-eta');
const termini = () => document.querySelector('#consenso-termini');
const crea = () => screen.getByText('account.title_register', { selector: 'span' }).closest('button');
const conferma = () => fireEvent.change(document.querySelector('#consumer-password-confirm'), { target: { value: PASSWORD } });

describe('[palacan-consenso1] registrazione personale', () => {
  it('mai gia\' spuntate; una sola non basta; con tutte e due si registra', () => {
    const onRegister = vi.fn();
    render(<Prova onRegister={onRegister} />);
    expect(eta().checked || termini().checked).toBe(false);
    conferma();
    fireEvent.click(crea());
    expect(screen.getByRole('alert')).toHaveTextContent(TESTI_CONSENSO.it.manca);
    fireEvent.click(eta());
    fireEvent.click(crea());
    fireEvent.keyDown(document.querySelector('#consumer-password-confirm'), { key: 'Enter' });
    expect(onRegister).not.toHaveBeenCalled();
    fireEvent.click(termini());
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(crea());
    expect(onRegister).toHaveBeenCalledTimes(1);
  });

  it('all\'accesso non si chiede niente e, tornando a registrarsi, si riparte da capo', () => {
    render(<Prova onRegister={() => {}} />);
    fireEvent.click(eta());
    fireEvent.click(screen.getByText('account.switch_to_login'));
    expect(eta()).toBeNull();
    fireEvent.click(screen.getByText('account.switch_to_register'));
    expect(eta().checked).toBe(false);
  });

  it('i Termini si aprono e si chiudono senza spuntare la casella ne\' perdere quello che si e\' scritto', async () => {
    render(<Prova onRegister={() => {}} />);
    conferma();
    for (const [nome, pagina] of [['termini', 'terms'], ['privacy', 'privacy']]) {
      fireEvent.click(screen.getByRole('button', { name: TESTI_CONSENSO.it[nome] }));
      const finestra = await screen.findByRole('dialog');
      expect(finestra).toHaveTextContent(TESTI_LEGALI.it[pagina].sections.at(-1).title);
      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(termini().checked).toBe(false);
    expect(document.querySelector('#consumer-password-confirm')).toBeInTheDocument();
    expect(crea()).toBeEnabled();
  });

  it('stessa eta\' dei Termini, stesse voci in 5 lingue', () => {
    expect(ETA_REGISTRAZIONE).toBe(ETA_MINIMA);
    for (const l of ['en', 'it', 'fr', 'es', 'de']) {
      expect(Object.keys(TESTI_CONSENSO[l]), l).toEqual(Object.keys(TESTI_CONSENSO.en));
      expect(TESTI_CONSENSO[l].eta, l).toContain(String(ETA_MINIMA));
    }
  });
});
