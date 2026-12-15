// tests/suoni1Suoni.test.jsx  [palacan-suoni1]
// Suoni e vibrazione dei messaggi nel browser: quando suonare, chat silenziate, preferenze, interruttori, testi.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import i18n from '../src/i18n';
import { sceltaSuono, suonaMessaggio, leggiPreferenze, salvaPreferenze, _azzeraSuoni } from '../src/utils/suoniMessaggi';
import ImpostazioniSuoni from '../src/components/ImpostazioniSuoni';
import { tocco, toccoDisponibile } from '../src/utils/tocco';

const ORA = Date.parse('2026-12-09T12:00:00Z');
const msg = (id, extra = {}) => ({ id, sender: 'anna', type: 'other', created_at: '2026-12-09T11:59:50Z', ...extra });
const stato = (aperta, ultimo, nonLetti = {}) => ({ stanzaAperta: aperta, ultimo, nonLetti });

beforeEach(() => {
  localStorage.clear();
  _azzeraSuoni();
});

describe('suoni1 - quando suonare', () => {
  const stanze = [{ id: 'r1' }, { id: 'r2' }, { id: 'r3', notifications_muted: true }];

  it('messaggio nuovo nella chat aperta: nota morbida; con la scheda nascosta: suono pieno', () => {
    const p = stato('r1', msg('a'));
    const d = stato('r1', msg('b'));
    expect(sceltaSuono(p, d, { io: 'io', stanze, ora: ORA })).toBe('arrivo_aperta');
    expect(sceltaSuono(p, d, { io: 'io', stanze, ora: ORA, nascosta: true })).toBe('arrivo');
  });

  it('messaggio mio appena partito: tic', () => {
    expect(sceltaSuono(stato('r1', msg('a')), stato('r1', msg('b', { type: 'self', sender: 'io' })), { io: 'io', stanze, ora: ORA })).toBe('inviato');
  });

  it('chat appena aperta o storia vecchia: niente suono', () => {
    expect(sceltaSuono(null, stato('r1', msg('b')), { stanze, ora: ORA })).toBeNull();
    expect(sceltaSuono(stato('r1', undefined), stato('r1', msg('b')), { stanze, ora: ORA })).toBeNull();
    const vecchio = msg('b', { created_at: '2026-12-08T10:00:00Z' });
    expect(sceltaSuono(stato('r1', msg('a')), stato('r1', vecchio), { stanze, ora: ORA })).toBeNull();
  });

  it('non letti che crescono in un\'altra chat: suono; mai nelle chat silenziate', () => {
    const p = stato('r1', msg('a'), { r2: 0, r3: 0 });
    expect(sceltaSuono(p, stato('r1', msg('a'), { r2: 1, r3: 0 }), { stanze: [{ id: 'r2', unread_count: 1 }, { id: 'r3' }], ora: ORA })).toBe('arrivo');
    expect(sceltaSuono(p, stato('r1', msg('a'), { r3: 1 }), { stanze: [{ id: 'r3', unread_count: 1, notifications_muted: true }], ora: ORA })).toBeNull();
    const silenziataAperta = [{ id: 'r1', notifications_muted: true }];
    expect(sceltaSuono(stato('r1', msg('a')), stato('r1', msg('b')), { io: 'io', stanze: silenziataAperta, ora: ORA })).toBeNull();
  });
});

describe('suoni1 - preferenze e vibrazione', () => {
  it('di serie accesi; si salvano sul dispositivo', () => {
    expect(leggiPreferenze()).toEqual({ suoni: true, vibrazione: true });
    salvaPreferenze({ suoni: false });
    expect(leggiPreferenze()).toEqual({ suoni: false, vibrazione: true });
  });

  it('vibrazione breve all\'arrivo (dove esiste), niente con l\'interruttore spento, al massimo uno ogni 1,2 s', () => {
    const vibra = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibra, configurable: true });
    expect(suonaMessaggio('arrivo', { ora: 10_000, preferenze: { suoni: false, vibrazione: true } })).toBe(true);
    expect(vibra).toHaveBeenCalledWith([70]);
    expect(suonaMessaggio('arrivo', { ora: 10_500, preferenze: { suoni: false, vibrazione: true } })).toBe(false);
    expect(suonaMessaggio('arrivo', { ora: 20_000, preferenze: { suoni: false, vibrazione: false } })).toBe(false);
    delete navigator.vibrate;
  });
});

describe('suoni1 - interruttori nel menu', () => {
  it('mostra i due interruttori tradotti e li cambia', async () => {
    await i18n.changeLanguage('it');
    delete navigator.vibrate;
    render(<ImpostazioniSuoni />);
    const suoni = screen.getByRole('switch', { name: /Suoni dei messaggi/ });
    expect(suoni.getAttribute('aria-checked')).toBe('true');
    act(() => { suoni.click(); });
    expect(screen.getByRole('switch', { name: /Suoni dei messaggi/ }).getAttribute('aria-checked')).toBe('false');
    expect(leggiPreferenze().suoni).toBe(false);
    // jsdom non ha la vibrazione: interruttore spento e disattivato, con la spiegazione
    const vib = screen.getByRole('switch', { name: /Vibrazione/ });
    expect(vib.disabled).toBe(true);
  });

  it('testi nelle 5 lingue, menu e Dashboard collegati, ruolo tradotto', () => {
    for (const l of ['it', 'en', 'fr', 'es', 'de']) {
      const d = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8').replace(/^﻿/, '')).dashboard.account_menu;
      for (const k of ['sounds_title', 'sounds_messages', 'sounds_hint', 'vibration', 'vibration_unsupported', 'role_personal', 'role_admin', 'role_workspace']) {
        expect(typeof d[k], `${l}: ${k}`).toBe('string');
      }
    }
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain('usaSuoniMessaggi({ stanze: recentRooms, messaggi: messages, stanzaAperta: currentRoom?.id, io: currentUsername });');
    expect(dash).toContain('<ImpostazioniSuoni />');
    expect(dash).not.toContain("userRole === 'consumer' ? 'Area personale'");
  });
});

describe('suoni1 - tocco anche su iPhone', () => {
  it('Android: navigator.vibrate', () => {
    const vibra = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibra, configurable: true });
    expect(toccoDisponibile()).toBe(true);
    expect(tocco(10)).toBe(true);
    expect(vibra).toHaveBeenCalledWith(10);
    delete navigator.vibrate;
  });

  it('iPhone: interruttore nativo nascosto (<input type="checkbox" switch>) che cambia stato', () => {
    delete navigator.vibrate;
    expect(toccoDisponibile()).toBe(false);  // computer / jsdom: niente
    Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: false, configurable: true, writable: true });
    try {
      expect(toccoDisponibile()).toBe(true);
      expect(tocco()).toBe(true);
      const input = document.querySelector('input[type="checkbox"][switch]');
      expect(input).not.toBeNull();
      expect(input.closest('label').getAttribute('aria-hidden')).toBe('true');
      const prima = input.checked;
      tocco();
      expect(input.checked).toBe(!prima);
    } finally {
      delete HTMLInputElement.prototype.switch;
    }
  });

  it('i gesti sulla bolla fanno il tocco (pressione lunga, risposta, doppio tocco)', () => {
    const gesti = readFileSync('src/utils/gestiBolla.js', 'utf8');
    expect(gesti).toContain("import { tocco } from './tocco';");
    expect((gesti.match(/tocco\(\d+\)/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(gesti).not.toContain('navigator.vibrate(10)');
  });
});
