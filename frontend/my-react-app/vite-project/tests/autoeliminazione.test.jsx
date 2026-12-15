// tests/autoeliminazione.test.jsx  [palacan-autoelim]
//
// Autoeliminazione dei messaggi: "non si puo' cliccare e scegliere il tempo".
// Causa: dopo il salvataggio il pannello chiamava setRecentRooms, che in ChatLayout non esiste. Il server salvava il timer,
// poi l'errore (solo in console) lasciava il pannello aperto senza nessun segno e la spunta restava sul valore vecchio.
//   - salvaTimerStanza: salva e restituisce il valore che il server ha davvero salvato; un rifiuto si propaga;
//   - timerDellaStanza: mostra il valore appena salvato su questo dispositivo (anche "Mai");
//   - il pannello: spunta sul valore giusto, pulsanti fermi durante il salvataggio, errore visibile;
//   - Dashboard: niente setRecentRooms nel pannello, i testi nuovi in tutte e 5 le lingue.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('../src/i18n', () => ({ default: { t: (key) => key } }));
vi.mock('react-i18next', () => {
  const t = (key, opts) => (typeof opts === 'string' ? opts : key);
  const valore = { t };
  return { useTranslation: () => valore };
});

import { minutiTimer, salvaTimerStanza, timerDellaStanza } from '../src/utils/timerStanza';
import { AutoDeleteSettingsPanel } from '../src/pages/Dashboard.jsx';

const ID = '11111111-2222-3333-4444-555555555555';

describe('autoeliminazione - valori e salvataggio', () => {
  it('minutiTimer: interi positivi, tutto il resto e\' "Mai"', () => {
    expect(minutiTimer(5)).toBe(5);
    expect(minutiTimer('30')).toBe(30);
    for (const v of [null, undefined, '', 0, -5, 1.5, 'abc', NaN]) expect(minutiTimer(v)).toBeNull();
  });

  it('salvaTimerStanza: manda il valore pulito e restituisce quello salvato dal server', async () => {
    const api = { setAutoDeleteTimer: vi.fn(async () => ({ auto_delete_after_minutes: 30 })) };
    expect(await salvaTimerStanza(ID, 30, 't', api)).toBe(30);
    expect(api.setAutoDeleteTimer).toHaveBeenCalledWith(ID, 30, 't');
    api.setAutoDeleteTimer.mockResolvedValue({ auto_delete_after_minutes: null });
    expect(await salvaTimerStanza(ID, 0, 't', api)).toBeNull();
    expect(api.setAutoDeleteTimer).toHaveBeenLastCalledWith(ID, null, 't');
    // il server corregge il valore: vale il suo
    api.setAutoDeleteTimer.mockResolvedValue({ id: ID, auto_delete_after_minutes: 60 });
    expect(await salvaTimerStanza(ID, 30, 't', api)).toBe(60);
    // risposta senza il campo: vale quello chiesto
    api.setAutoDeleteTimer.mockResolvedValue({ ok: true });
    expect(await salvaTimerStanza(ID, 1440, 't', api)).toBe(1440);
  });

  it('salvaTimerStanza: un rifiuto del server si propaga (chi chiama lo mostra), senza stanza non si chiama niente', async () => {
    const api = { setAutoDeleteTimer: vi.fn(async () => { throw Object.assign(new Error('Non sei membro della stanza'), { status: 403 }); }) };
    await expect(salvaTimerStanza(ID, 5, 't', api)).rejects.toMatchObject({ status: 403 });
    await expect(salvaTimerStanza('', 5, 't', api)).rejects.toThrow();
    expect(api.setAutoDeleteTimer).toHaveBeenCalledTimes(1);
  });

  it('timerDellaStanza: vale quello appena salvato su questo dispositivo, anche "Mai"', () => {
    const stanza = { id: ID, auto_delete_after_minutes: 60 };
    expect(timerDellaStanza(stanza, {})).toBe(60);
    expect(timerDellaStanza({ id: ID, autoDeleteAfterMinutes: 5 }, {})).toBe(5);
    expect(timerDellaStanza(stanza, { [ID]: 30 })).toBe(30);
    expect(timerDellaStanza(stanza, { [ID]: null })).toBeNull();
    expect(timerDellaStanza(stanza, { altra: 30 })).toBe(60);
    expect(timerDellaStanza(null, {})).toBeNull();
  });
});

describe('autoeliminazione - pannello', () => {
  const opzioni = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));

  it('spunta sul valore da mostrare, un clic sceglie un altro tempo', () => {
    const scegli = vi.fn();
    render(<AutoDeleteSettingsPanel room={{ id: ID, auto_delete_after_minutes: null }} valore={30} onClose={() => {}} onSelect={scegli} />);
    const pulsanti = opzioni();
    expect(pulsanti).toHaveLength(6);
    expect(pulsanti.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent))
      .toEqual(['dashboard.auto_delete_panel.option_30_min']);
    fireEvent.click(screen.getByText('dashboard.auto_delete_panel.option_5_min'));
    expect(scegli).toHaveBeenCalledWith(5);
    fireEvent.click(screen.getByText('dashboard.auto_delete_panel.option_30_min'));  // gia' scelto: niente richiesta
    expect(scegli).toHaveBeenCalledTimes(1);
  });

  it('durante il salvataggio: pulsanti fermi e "Salvataggio…" sul tempo scelto (niente doppi invii)', () => {
    const scegli = vi.fn();
    render(<AutoDeleteSettingsPanel room={{ id: ID }} valore={null} inCorso={60} onClose={() => {}} onSelect={scegli} />);
    for (const b of opzioni()) expect(b).toBeDisabled();
    expect(screen.getByText('Salvataggio…')).toBeInTheDocument();
    fireEvent.click(screen.getByText('dashboard.auto_delete_panel.option_1_day'));
    expect(scegli).not.toHaveBeenCalled();
  });

  it('server che rifiuta: l\'errore si vede nel pannello', () => {
    render(<AutoDeleteSettingsPanel room={{ id: ID }} valore={null} errore="403" onClose={() => {}} onSelect={() => {}} />);
    expect(screen.getByTestId('errore-timer')).toHaveTextContent('Non è stato possibile salvare il timer');
    for (const b of opzioni()) expect(b).not.toBeDisabled();
  });
});

describe('autoeliminazione - collegamenti nel codice', () => {
  it('ChatLayout: niente setRecentRooms nel salvataggio del timer, valore e stato passati al pannello', () => {
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    const i = dash.indexOf('const handleSetAutoDelete = useCallback(');
    const blocco = dash.slice(i, dash.indexOf('}, [authToken, currentRoom]);', i));
    expect(i).toBeGreaterThan(0);
    expect(blocco).not.toContain('setRecentRooms');
    expect(blocco).toContain('salvaTimerStanza(roomId, minutes, authToken)');
    expect(dash).toContain('valore={timerDellaStanza({ ...currentRoom, id: normalizeRoomId(currentRoom.id) }, timerSalvati)}');
    expect(dash).toContain('inCorso={timerInCorso}');
    expect(dash).toContain('errore={timerErrore}');
  });

  it('testi nuovi del pannello in tutte e 5 le lingue', () => {
    for (const lingua of ['it', 'en', 'fr', 'es', 'de']) {
      const testi = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8'));
      const p = testi.dashboard.auto_delete_panel;
      expect(p.saving, lingua).toBeTruthy();
      expect(p.error, lingua).toBeTruthy();
      expect(p.option_1_week, lingua).toBeTruthy();
    }
  });
});
