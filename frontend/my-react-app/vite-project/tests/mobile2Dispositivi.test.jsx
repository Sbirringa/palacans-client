// tests/mobile2Dispositivi.test.jsx  [palacan-mobile2]
//
// "I miei dispositivi" leggibile e sicuro: schede ordinate (questo dispositivo in cima), impronta breve della chiave per
// distinguere i dispositivi senza nome, revoca in due passi (Annulla / Si', revoca) e mai su questo dispositivo.
// In piu': la faccina delle reazioni sulla bolla si vede anche su touch (prima il pulsante restava vuoto).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

vi.mock('../src/apiService', () => ({
  getMyDevices: vi.fn(),
  revokeDevice: vi.fn(),
}));
vi.mock('../src/olmService', async (originale) => ({
  ...(await originale()),
  getOrCreateDeviceId: () => 'mio-dispositivo',
}));
const tStabile = (key, fallback) => fallback || key;
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: tStabile }),
}));

import DeviceManagementPanel from '../src/components/DeviceManagementPanel.jsx';
import * as apiService from '../src/apiService';

// chiave Curve25519 finta (32 byte, base64 senza "=" come Olm): i primi 4 byte sono 3F 9A 21 C0
const CHIAVE = btoa(String.fromCharCode(0x3f, 0x9a, 0x21, 0xc0, ...new Array(28).fill(7))).replace(/=+$/, '');

beforeEach(() => {
  vi.clearAllMocks();
});

const elenco = () => [
  { id: 'r1', device_id: 'altro', identity_key: CHIAVE, display_name: null, last_seen_at: null, revoked_at: null },
  { id: 'r2', device_id: 'vecchio', identity_key: null, display_name: 'Vecchio', last_seen_at: null, revoked_at: 'revocato' },
  { id: 'r3', device_id: 'mio-dispositivo', identity_key: null, display_name: 'Il mio telefono', last_seen_at: null, revoked_at: null },
];

describe('mobile2 - I miei dispositivi', () => {
  it('questo dispositivo in cima, i revocati in fondo, quanti sono collegati', async () => {
    apiService.getMyDevices.mockResolvedValue(elenco());
    const { container } = render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Il mio telefono'));
    const nomi = [...container.querySelectorAll('.device-item-name')].map((n) => n.textContent.trim());
    expect(nomi).toEqual(['Il mio telefono', 'Dispositivo senza nome', 'Vecchio']);
    expect(screen.getByText('Questo dispositivo')).toBeInTheDocument();
    expect(screen.getByText(/Dispositivi collegati/).textContent).toContain('2');
  });

  it('codice breve del dispositivo per distinguere i dispositivi senza nome', async () => {  // [palacan-sync1] dall'identificativo
    apiService.getMyDevices.mockResolvedValue(elenco());
    render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Il mio telefono'));
    expect(screen.getByText('Codice ALTR O')).toBeInTheDocument();
  });

  it('niente "Revoca" su questo dispositivo (per lui c\'e\' "Esci")', async () => {
    apiService.getMyDevices.mockResolvedValue(elenco());
    render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Il mio telefono'));
    expect(screen.getAllByRole('button', { name: 'Revoca' })).toHaveLength(1);  // solo "altro"; "Vecchio" e' gia' revocato
  });

  it('revoca in due passi: "Annulla" non revoca niente', async () => {
    apiService.getMyDevices.mockResolvedValue(elenco());
    render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Il mio telefono'));
    fireEvent.click(screen.getByRole('button', { name: 'Revoca' }));
    expect(screen.getByText(/Revocare questo dispositivo\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(apiService.revokeDevice).not.toHaveBeenCalled();
    expect(screen.queryByText(/Revocare questo dispositivo\?/)).not.toBeInTheDocument();
  });

  it('revoca in due passi: "Si\', revoca" revoca il dispositivo giusto', async () => {
    apiService.getMyDevices.mockResolvedValue(elenco());
    apiService.revokeDevice.mockResolvedValue({ ok: true });
    render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Il mio telefono'));
    fireEvent.click(screen.getByRole('button', { name: 'Revoca' }));
    fireEvent.change(screen.getByLabelText("Password dell'account"), { target: { value: 'pw-di-prova' } });  // [palacan-r1sessioni]
    fireEvent.click(screen.getByRole('button', { name: 'Sì, revoca' }));
    await waitFor(() => expect(apiService.revokeDevice).toHaveBeenCalledWith('r1', 't', 'pw-di-prova'));  // [palacan-r1sessioni]
  });

  it('il pannello ha una chiusura leggibile e una scheda curata', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(d).not.toContain('className="mb-2 text-sm text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"');
    expect(d).toContain('[palacan-mobile2] pannello dei dispositivi');
  });
});

describe('mobile2 - faccina delle reazioni su touch', () => {
  it('il pulsante della reazione ha una misura sua: la regola generale (padding 7px 10px) non lo svuota piu\'', () => {
    const css = readFileSync('src/styles/palacan-tema.css', 'utf8');
    expect(css).toMatch(/\.relative > button\.h-5\.w-5 \{[^}]*width: 30px;[^}]*height: 30px;[^}]*padding: 0;/);
    expect(css).toMatch(/\.relative > button\.h-5\.w-5 svg \{[^}]*width: 15px;[^}]*max-width: none;/);
  });
});
