// tests/disp2.test.jsx  [palacan-disp2]
//
// Dispositivo revocato che si accorge da solo di esserlo (come Signal e WhatsApp) e pannello dei dispositivi:
//   - 403 "dispositivo_revocato" da qualunque chiamata, avviso sul canale di presenza o controllo dello stato: UN solo
//     evento, una volta sola;
//   - App: uscita senza backup, via chiavi e dati dell'account dal dispositivo, identificativo nuovo, messaggio chiaro
//     sulla pagina d'accesso dopo la ricarica;
//   - pannello: "Collegato adesso", conferma piu' chiara prima di revocare un dispositivo in uso, elenco che si aggiorna
//     da solo, 5 tocchi sul titolo per il pannello di diagnostica.
// Nessuna richiesta di rete: fetch e apiService sono finti.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

import {
  CODICE_REVOCATO, EVENTO_DISPOSITIVO_REVOCATO, EVENTO_DISPOSITIVI_CAMBIATI, INTERVALLO_CONTROLLO_MS, PAUSA_SEGNALE_MS,
  eRevocato, erroreDispositivoRevocato, messaggioDispositivi, controllaDispositivo, segnalaDispositivoRevocato,
  ricordaAvvisoScollegato, prendiAvvisoScollegato, _azzeraStatoDispositivo,
} from '../src/utils/statoDispositivo';

const ERRORE = { status: 403, data: { detail: { code: CODICE_REVOCATO, message: 'scollegato' } } };

function ascolta(nome) {
  const ricevuti = [];
  const f = (e) => ricevuti.push(e.detail);
  window.addEventListener(nome, f);
  return { ricevuti, smetti: () => window.removeEventListener(nome, f) };
}

beforeEach(() => {
  _azzeraStatoDispositivo();
  sessionStorage.clear();
});

describe('statoDispositivo: riconoscere la revoca', () => {
  it('solo il 403 con il codice giusto vale come revoca', () => {
    expect(eRevocato(ERRORE)).toBe(true);
    expect(eRevocato({ status: 403, data: { detail: 'Dispositivo revocato' } })).toBe(false);
    expect(eRevocato({ status: 404, data: { detail: { code: CODICE_REVOCATO } } })).toBe(false);
    expect(eRevocato(null)).toBe(false);
  });

  it("l'evento parte una volta sola, anche con piu' risposte rifiutate", () => {
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    erroreDispositivoRevocato(ERRORE);
    erroreDispositivoRevocato(ERRORE);
    erroreDispositivoRevocato({ status: 403, data: { detail: 'altro' } });
    smetti();
    expect(ricevuti).toEqual([{ motivo: 'risposta' }]);
  });

  it('dopo la pausa il segnale puo\' ripartire (primo segnale arrivato durante l\'accesso)', () => {
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    expect(segnalaDispositivoRevocato('risposta', 1000)).toBe(true);
    expect(segnalaDispositivoRevocato('controllo', 1000 + PAUSA_SEGNALE_MS - 1)).toBe(false);
    expect(segnalaDispositivoRevocato('controllo', 1000 + PAUSA_SEGNALE_MS)).toBe(true);
    smetti();
    expect(ricevuti).toEqual([{ motivo: 'risposta' }, { motivo: 'controllo' }]);
  });

  it('canale di presenza: si scollega solo se il dispositivo revocato e\' questo; l\'elenco si aggiorna sempre', () => {
    const revoca = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    const elenco = ascolta(EVENTO_DISPOSITIVI_CAMBIATI);
    expect(messaggioDispositivi({ type: CODICE_REVOCATO, device_id: 'altro' }, 'mio')).toBe(true);
    expect(revoca.ricevuti).toEqual([]);
    expect(messaggioDispositivi({ type: CODICE_REVOCATO, device_id: 'mio' }, 'mio')).toBe(true);
    expect(revoca.ricevuti).toEqual([{ motivo: 'presenza' }]);
    expect(elenco.ricevuti).toEqual([{ device_id: 'altro' }, { device_id: 'mio' }]);
    expect(messaggioDispositivi({ type: 'pong' }, 'mio')).toBe(false);
    revoca.smetti();
    elenco.smetti();
  });

  it('controllo dello stato: al massimo uno al minuto, "revocato" fa partire l\'evento', async () => {
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    let t = 1_000_000;
    const api = { getStatoDispositivo: vi.fn(async () => ({ stato: 'attivo' })) };
    expect(await controllaDispositivo({ token: 'tk', deviceId: 'd1', api, ora: () => t })).toBe('attivo');
    t += 1000;
    expect(await controllaDispositivo({ token: 'tk', deviceId: 'd1', api, ora: () => t })).toBe(null);
    expect(api.getStatoDispositivo).toHaveBeenCalledTimes(1);
    t += INTERVALLO_CONTROLLO_MS;
    api.getStatoDispositivo.mockResolvedValueOnce({ stato: 'revocato' });
    expect(await controllaDispositivo({ token: 'tk', deviceId: 'd1', api, ora: () => t })).toBe('revocato');
    expect(api.getStatoDispositivo).toHaveBeenLastCalledWith('d1', 'tk');
    expect(ricevuti).toEqual([{ motivo: 'controllo' }]);
    smetti();
  });

  it('controllo dello stato: un 403 "dispositivo_revocato" vale come revoca; altri errori no', async () => {
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    const api = { getStatoDispositivo: vi.fn(async () => { throw Object.assign(new Error('rete'), { status: 503 }); }) };
    expect(await controllaDispositivo({ token: 'tk', deviceId: 'd1', api, forza: true })).toBe(null);
    expect(ricevuti).toEqual([]);
    api.getStatoDispositivo.mockRejectedValueOnce(Object.assign(new Error('no'), ERRORE));
    await controllaDispositivo({ token: 'tk', deviceId: 'd1', api, forza: true });
    expect(ricevuti).toEqual([{ motivo: 'risposta' }]);
    smetti();
  });

  it('senza token o identificativo non chiede niente', async () => {
    const api = { getStatoDispositivo: vi.fn() };
    expect(await controllaDispositivo({ token: null, deviceId: 'd1', api, forza: true })).toBe(null);
    expect(await controllaDispositivo({ token: 'tk', deviceId: '', api, forza: true })).toBe(null);
    expect(api.getStatoDispositivo).not.toHaveBeenCalled();
  });

  it('il messaggio per la pagina d\'accesso sopravvive alla ricarica e si mostra una volta sola', () => {
    expect(prendiAvvisoScollegato()).toBe(false);
    ricordaAvvisoScollegato();
    expect(prendiAvvisoScollegato()).toBe(true);
    expect(prendiAvvisoScollegato()).toBe(false);
  });
});

describe('apiService: ogni risposta "dispositivo_revocato" fa partire la revoca', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetchWithAuth riceve 403 con il codice: evento e, come prima, l\'errore al chiamante', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ detail: { code: CODICE_REVOCATO, message: 'scollegato' } }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    )));
    const { fetchWithAuth, getStatoDispositivo } = await import('../src/apiService');
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    await expect(fetchWithAuth('/keys/pq/count', 'tk', { method: 'GET' })).rejects.toMatchObject({ status: 403 });
    smetti();
    expect(ricevuti).toEqual([{ motivo: 'risposta' }]);
    expect(typeof getStatoDispositivo).toBe('function');
  });

  it('un 403 qualunque (permesso negato) non scollega il dispositivo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ detail: 'Accesso negato' }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    )));
    const { fetchWithAuth } = await import('../src/apiService');
    const { ricevuti, smetti } = ascolta(EVENTO_DISPOSITIVO_REVOCATO);
    await expect(fetchWithAuth('/rooms/x', 'tk', { method: 'GET' })).rejects.toMatchObject({ status: 403 });
    smetti();
    expect(ricevuti).toEqual([]);
  });
});

describe('olmService: identificativo nuovo dopo la revoca', () => {
  it('nuovoIdDispositivo cambia l\'identificativo di questo browser', async () => {
    const { getOrCreateDeviceId, nuovoIdDispositivo } = await import('../src/olmService');
    const prima = getOrCreateDeviceId();
    const dopo = nuovoIdDispositivo();
    expect(dopo).not.toBe(prima);
    expect(getOrCreateDeviceId()).toBe(dopo);
    expect(localStorage.getItem('palacan_device_id')).toBe(dopo);
  });
});

describe('collegamenti nel codice', () => {
  const app = readFileSync('src/App.jsx', 'utf8');

  it('App: uscita senza backup, via i dati dell\'account, identificativo nuovo, messaggio dopo la ricarica', () => {
    expect(app).toContain("const dispositivoRevocato = Boolean(opzioni && opzioni.dispositivoRevocato);");
    expect(app).toContain("if (dispositivoRevocato) backupPassphraseRef.current = null;");
    expect(app).toContain('if ((accountEliminato || dispositivoRevocato) && username)');
    expect(app).toContain('olmService.nuovoIdDispositivo()');
    expect(app).toContain('ricordaAvvisoScollegato()');
    expect(app).toContain("performLogout(true, null, { dispositivoRevocato: true })");
    expect(app).toContain('window.addEventListener(EVENTO_DISPOSITIVO_REVOCATO, suRevoca)');
    expect(app).toContain("setAuthError(i18n.t('account.device_unlinked'))");
    expect(app).toContain('controllaDispositivo({');
  });

  it('canale di presenza e risposte del server collegati', () => {
    expect(readFileSync('src/presenceClient.js', 'utf8')).toContain('if (messaggioDispositivi(data, dispositivoCorrente())) return;');
    expect(readFileSync('src/apiService.js', 'utf8')).toContain('if (response.status === 403) erroreDispositivoRevocato(error);');
  });

  it('i testi nuovi ci sono in tutte e 5 le lingue', () => {
    for (const lingua of ['it', 'en', 'fr', 'es', 'de']) {
      const testi = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8')).account;
      for (const chiave of ['devices_connected_badge', 'devices_revoke_confirm_connected', 'device_unlinked']) {
        expect(typeof testi[chiave], `${lingua}: ${chiave}`).toBe('string');
        expect(testi[chiave].length).toBeGreaterThan(5);
      }
    }
  });
});

vi.mock('react-i18next', () => {
  const tStabile = (key, fallback) => (typeof fallback === 'string' ? fallback : key);
  return { useTranslation: () => ({ t: tStabile }) };
});

describe('pannello "I miei dispositivi"', () => {
  async function pannello(dispositivi) {
    const api = await import('../src/apiService');
    const spia = vi.spyOn(api, 'getMyDevices').mockResolvedValue(dispositivi);
    const { getOrCreateDeviceId } = await import('../src/olmService');
    const mio = getOrCreateDeviceId();
    const { default: DeviceManagementPanel } = await import('../src/components/DeviceManagementPanel.jsx');
    render(<DeviceManagementPanel token="tk" />);
    return { spia, mio };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('palacan_debug');
  });

  it('"Collegato adesso" accanto agli altri dispositivi in uso e conferma piu\' chiara prima di revocarli', async () => {
    const { getOrCreateDeviceId } = await import('../src/olmService');
    await pannello([
      { id: 'r1', device_id: getOrCreateDeviceId(), display_name: 'Questo PC', revoked_at: null, collegato: true },
      { id: 'r2', device_id: 'tel-1', display_name: 'Telefono', revoked_at: null, collegato: true },
      { id: 'r3', device_id: 'vecchio-1', display_name: 'Vecchio', revoked_at: null, collegato: false },
    ]);
    await waitFor(() => expect(screen.getByText('Telefono')).toBeInTheDocument());
    expect(document.querySelectorAll('[data-collegato="si"]')).toHaveLength(1);
    expect(screen.getByText('Collegato adesso')).toBeInTheDocument();
    const revoche = screen.getAllByText('Revoca');
    fireEvent.click(revoche[0]);
    expect(screen.getByText(/collegato adesso\. Se lo revochi verrà scollegato subito/)).toBeInTheDocument();
  });

  it('l\'elenco si aggiorna da solo quando un dispositivo viene revocato', async () => {
    const { spia } = await pannello([{ id: 'r9', device_id: 'x-1', display_name: 'X', revoked_at: null }]);
    await waitFor(() => expect(spia).toHaveBeenCalledTimes(1));
    act(() => { window.dispatchEvent(new CustomEvent(EVENTO_DISPOSITIVI_CAMBIATI, { detail: { device_id: 'x-1' } })); });
    await waitFor(() => expect(spia).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Caricamento dispositivi...')).not.toBeInTheDocument();
  });

  it('5 tocchi rapidi sul titolo accendono il pannello di diagnostica', async () => {
    await pannello([]);
    const titolo = await screen.findByText('I miei dispositivi');
    for (let i = 0; i < 5; i += 1) fireEvent.click(titolo);
    expect(localStorage.getItem('palacan_debug')).toBe('1');
  });
});
