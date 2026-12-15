// tests/disp1NomiDispositivi.test.jsx  [palacan-disp1]
// Nomi dei dispositivi cifrati nei dati personali (il server non li vede): automatici al primo accesso, rinominabili,
// uguali su tutti i propri dispositivi con la sincronia del backup.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { _usaArchivio, leggiDato } from '../src/utils/cronologiaLocale';
import { impostaUtenteNomi, dimenticaNomi } from '../src/utils/nomiStanze';
import {
  nomeAutomatico, unisciNomiDispositivi, assicuraNomeQuestoDispositivo, rinominaDispositivo, leggiNomiDispositivi, VOCE_NOMI_DISPOSITIVI, MAX_NOME,
} from '../src/utils/nomiDispositivi';
import { VOCI_DATI_PERSONALI, importaDatiPersonali } from '../src/utils/datiPersonali';
import { unisciBundle } from '../src/utils/backupUnito';

function archivio() {
  const utenti = new Map();
  return (u) => {
    if (!utenti.has(u)) utenti.set(u, { stanze: new Map(), chiavi: new Map() });
    const d = utenti.get(u);
    return { leggi: async (s, k) => d[s].get(k), scrivi: async (s, k, v) => { d[s].set(k, v); }, cancella: async () => true };
  };
}

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(async () => {
  _usaArchivio(archivio());
  dimenticaNomi();
  await impostaUtenteNomi('alice');
});

describe('disp1 - nome automatico', () => {
  it('riconosce sistema e browser', () => {
    expect(nomeAutomatico('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 5)).toBe('iPhone · Safari');
    expect(nomeAutomatico('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 5)).toBe('Android · Chrome');
    expect(nomeAutomatico('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0', 0)).toBe('Windows · Edge');
    expect(nomeAutomatico('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5)).toBe('iPad · Safari');
    expect(nomeAutomatico('Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:132.0) Gecko/20100101 Firefox/132.0', 0)).toBe('Mac · Firefox');
    expect(nomeAutomatico('', 0)).toBe('Computer');
  });
});

describe('disp1 - salvataggio cifrato e unione', () => {
  it('al primo accesso scrive il nome automatico una volta sola; un nome scelto vince sempre', async () => {
    expect(await assicuraNomeQuestoDispositivo('dev-a')).toBe(true);
    expect(await assicuraNomeQuestoDispositivo('dev-a')).toBe(false);
    expect((await rinominaDispositivo('dev-a', '  iPhone   di Vittorio  ', 'alice', 1000))).toBe('iPhone di Vittorio');
    expect((await leggiNomiDispositivi('alice'))['dev-a']).toEqual({ nome: 'iPhone di Vittorio', quando: 1000 });
    expect(await rinominaDispositivo('dev-a', '   ')).toBeNull();
    expect((await rinominaDispositivo('dev-b', 'x'.repeat(80), 'alice', 2000)).length).toBe(MAX_NOME);
  });

  it('tra due dispositivi vale il nome piu\' recente; il nome automatico non sovrascrive uno scelto', () => {
    const a = { d1: { nome: 'Vecchio', quando: 10 }, d2: { nome: 'Windows · Chrome', quando: 1 } };
    const b = { d1: { nome: 'Nuovo', quando: 20 }, d2: { nome: 'PC ufficio', quando: 5 } };
    expect(unisciNomiDispositivi(a, b)).toEqual({ d1: { nome: 'Nuovo', quando: 20 }, d2: { nome: 'PC ufficio', quando: 5 } });
    expect(unisciNomiDispositivi(b, a)).toEqual({ d1: { nome: 'Nuovo', quando: 20 }, d2: { nome: 'PC ufficio', quando: 5 } });
  });

  it('va nel backup cifrato e si unisce come si deve (ripristino, sincronia, caricamento)', async () => {
    expect(VOCI_DATI_PERSONALI).toContain(VOCE_NOMI_DISPOSITIVI);
    await rinominaDispositivo('d1', 'Telefono', 'alice', 50);
    await importaDatiPersonali('alice', { nomi_dispositivi: { d1: { nome: 'Vecchio dal backup', quando: 10 }, d9: { nome: 'Tablet', quando: 30 } } });
    expect(await leggiDato('alice', VOCE_NOMI_DISPOSITIVI)).toEqual({ d1: { nome: 'Telefono', quando: 50 }, d9: { nome: 'Tablet', quando: 30 } });
    const unito = unisciBundle(
      { datiPersonali: { nomi_dispositivi: { d1: { nome: 'Nuovo sul server', quando: 99 } } } },
      { datiPersonali: { nomi_dispositivi: { d1: { nome: 'Locale', quando: 50 } } } },
    );
    expect(unito.datiPersonali.nomi_dispositivi.d1.nome).toBe('Nuovo sul server');
  });
});

describe('disp1 - pannello', () => {
  it('mostra il nome scelto e si rinomina con la finestra dell\'app', async () => {
    vi.resetModules();
    vi.doMock('../src/apiService', () => ({
      getMyDevices: vi.fn().mockResolvedValue([{ id: 'r1', device_id: 'dev-x', revoked_at: null }]),
      revokeMyDevice: vi.fn(),
    }));
    vi.doMock('../src/olmService', () => ({ getOrCreateDeviceId: () => 'dev-io' }));
    const chiedi = vi.fn().mockResolvedValue('Portatile');
    vi.doMock('../src/components/DialogoApp', () => ({ chiediTesto: chiedi, chiediConferma: vi.fn() }));
    const nomi = await import('../src/utils/nomiStanze');
    const cron = await import('../src/utils/cronologiaLocale');
    cron._usaArchivio(archivio());
    await nomi.impostaUtenteNomi('alice');
    const disp = await import('../src/utils/nomiDispositivi');
    await disp.rinominaDispositivo('dev-x', 'Telefono di prova', 'alice', 5);
    const { default: Pannello } = await import('../src/components/DeviceManagementPanel.jsx');
    render(<Pannello token="tok" />);
    expect(await screen.findByText('Telefono di prova')).toBeTruthy();
    const matita = screen.getAllByRole('button').find((b) => b.getAttribute('data-rinomina') === 'si');
    await act(async () => { matita.click(); });
    await waitFor(() => expect(screen.getByText('Portatile')).toBeTruthy());
    expect(chiedi).toHaveBeenCalled();
    vi.doUnmock('../src/apiService');
    vi.doUnmock('../src/olmService');
    vi.doUnmock('../src/components/DialogoApp');
  });

  it('testi nelle 5 lingue', () => {
    for (const l of ['it', 'en', 'fr', 'es', 'de']) {
      const d = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8').replace(/^﻿/, '')).account;
      for (const k of ['devices_rename', 'devices_rename_title', 'devices_rename_label', 'devices_rename_save', 'devices_names_private']) {
        expect(typeof d[k], `${l}: ${k}`).toBe('string');
      }
    }
  });
});
