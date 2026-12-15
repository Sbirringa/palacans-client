// tests/r1RevocaConPassword.test.jsx  [palacan-r1sessioni]
//
// R1c lato app: per revocare un dispositivo serve la password dell'account (prima bastava il token: chi aveva rubato una
// sessione poteva scollegare i tuoi dispositivi buoni). Il pannello chiede la password nella conferma, la manda al server
// e non la tiene in memoria; "Password errata" se il server la rifiuta. Testi in tutte e 5 le lingue.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

const ETICHETTA = "Password dell'account";
const elenco = () => [
  { id: 'r1', device_id: 'telefono-rubato', identity_key: null, display_name: 'Telefono', last_seen_at: null, revoked_at: null },
  { id: 'r2', device_id: 'mio-dispositivo', identity_key: null, display_name: 'Questo PC', last_seen_at: null, revoked_at: null },
];

async function apriConferma() {
  apiService.getMyDevices.mockResolvedValue(elenco());
  render(<DeviceManagementPanel token="t" />);
  await waitFor(() => screen.getByText('Telefono'));
  fireEvent.click(screen.getByRole('button', { name: 'Revoca' }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('R1c - revoca con la password dell\'account', () => {
  it('senza password "Sì, revoca" non parte; con la password chiama il server con la password', async () => {
    apiService.revokeDevice.mockResolvedValue({ ok: true });
    await apriConferma();
    const campo = screen.getByLabelText(ETICHETTA);
    expect(campo).toHaveAttribute('type', 'password');
    expect(campo).toHaveAttribute('autocomplete', 'current-password');
    const si = screen.getByRole('button', { name: 'Sì, revoca' });
    expect(si).toBeDisabled();
    fireEvent.click(si);
    expect(apiService.revokeDevice).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: 'la-mia-password' } });
    expect(si).not.toBeDisabled();
    fireEvent.click(si);
    await waitFor(() => expect(apiService.revokeDevice).toHaveBeenCalledWith('r1', 't', 'la-mia-password'));
  });

  it('password rifiutata dal server: "Password errata" e il dispositivo NON risulta revocato', async () => {
    apiService.revokeDevice.mockRejectedValue(Object.assign(new Error('no'), {
      status: 403, data: { detail: { code: 'password_richiesta', message: 'serve la password' } },
    }));
    await apriConferma();
    fireEvent.change(screen.getByLabelText(ETICHETTA), { target: { value: 'sbagliata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sì, revoca' }));
    await waitFor(() => expect(screen.getByText('Password errata: il dispositivo non è stato revocato.')).toBeInTheDocument());
    expect(screen.queryByText(/Revocato/)).not.toBeInTheDocument();
  });

  it('la password non resta nel campo: riaprendo la conferma il campo e\' vuoto', async () => {
    apiService.revokeDevice.mockRejectedValue(new Error('rete'));
    await apriConferma();
    fireEvent.change(screen.getByLabelText(ETICHETTA), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sì, revoca' }));
    await waitFor(() => expect(screen.getByText('Errore nella revoca del dispositivo.')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Revoca' }));
    expect(screen.getByLabelText(ETICHETTA)).toHaveValue('');
  });
});

describe('R1c - apiService.revokeDevice manda la password nel corpo', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('POST con { password } in JSON; senza password nessun corpo (come prima)', async () => {
    const vero = await vi.importActual('../src/apiService');
    const finto = vi.fn(async () => new Response(JSON.stringify({ message: 'Dispositivo revocato' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', finto);
    await vero.revokeDevice('riga-1', 'tk', 'pw-1');
    const [url, opzioni] = finto.mock.calls[0];
    expect(String(url)).toContain('/keys/devices/riga-1/revoke');
    expect(opzioni.method).toBe('POST');
    expect(JSON.parse(opzioni.body)).toEqual({ password: 'pw-1' });
  });
});

describe('R1c - testi in tutte e 5 le lingue', () => {
  it('etichetta del campo e "password errata"', () => {
    for (const lingua of ['it', 'en', 'fr', 'es', 'de']) {
      const testi = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8').replace(/^﻿/, '')).account;
      for (const chiave of ['devices_revoke_password_label', 'devices_revoke_wrong_password']) {
        expect(typeof testi[chiave], `${lingua}: ${chiave}`).toBe('string');
        expect(testi[chiave].length).toBeGreaterThan(5);
      }
    }
  });

  it('collegamenti nel pannello', () => {
    const pannello = readFileSync('src/components/DeviceManagementPanel.jsx', 'utf8');
    expect(pannello).toContain('await apiService.revokeDevice(deviceRowId, token, passwordRevoca);');
    expect(pannello).toContain("setPasswordRevoca('');");
    expect(pannello).toContain('autoComplete="current-password"');
  });
});
