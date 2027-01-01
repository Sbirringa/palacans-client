// tests/rifiniture1.test.jsx  [palacan-rifiniture1]
//
// Registro chiamate nella lingua di chi legge, cronologia chiamate nuova, chiavi di traduzione mai usate tolte.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import i18n from '../src/i18n';
import { leggiVoceChiamata, testoVoceChiamata, durataVoce } from '../src/utils/registroChiamate';
import RegistroChiamate, { senzaDoppioni } from '../src/components/RegistroChiamate';

const LINGUE = ['it', 'en', 'fr', 'es', 'de'];
const locale = (l) => JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8').replace(/^﻿/, ''));

describe('rifiniture1 - voci del registro chiamate', () => {
  it('riconosce esattamente il formato che manda l\'app (anche le versioni gia\' installate)', () => {
    expect(leggiVoceChiamata('📞 Chiamata vocale · 3:24')).toEqual({ video: false, esito: 'risposta', durata: 204 });
    expect(leggiVoceChiamata('📹 Videochiamata persa')).toEqual({ video: true, esito: 'persa', durata: 0 });
    expect(leggiVoceChiamata('📞 Chiamata vocale rifiutata')).toEqual({ video: false, esito: 'rifiutata', durata: 0 });
    expect(leggiVoceChiamata('📞 Chiamata vocale persa, richiamami')).toBeNull();
    expect(leggiVoceChiamata('📹 Chiamata vocale persa')).toBeNull();
    expect(leggiVoceChiamata('ciao')).toBeNull();
    expect(leggiVoceChiamata(null)).toBeNull();
    expect(durataVoce(204)).toBe('3:24');
  });

  it('lo stesso messaggio si legge nella lingua di chi lo riceve', async () => {
    await i18n.changeLanguage('en');
    expect(testoVoceChiamata('📞 Chiamata vocale persa', i18n.t)).toBe('📞 Missed voice call');
    expect(testoVoceChiamata('📹 Videochiamata · 1:05', i18n.t)).toBe('📹 Video call · 1:05');
    await i18n.changeLanguage('de');
    expect(testoVoceChiamata('📹 Videochiamata rifiutata', i18n.t)).toBe('📹 Abgelehnter Videoanruf');
    await i18n.changeLanguage('it');
    expect(testoVoceChiamata('📞 Chiamata vocale · 0:42', i18n.t)).toBe('📞 Chiamata vocale · 0:42');
    expect(testoVoceChiamata('un messaggio normale', i18n.t)).toBeNull();
  });

  it('i testi esistono nelle 5 lingue', () => {
    const chiavi = ['title', 'filter_all', 'filter_missed', 'voice_answered', 'voice_missed', 'voice_rejected', 'video_answered', 'video_missed', 'video_rejected'];
    for (const l of LINGUE) {
      const d = locale(l).dashboard.call_log;
      for (const k of chiavi) expect(typeof d[k], `${l}: ${k}`).toBe('string');
      expect(d.voice_answered).toContain('{{durata}}');
    }
  });

  it('la bolla del messaggio usa la traduzione', () => {
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain("{msg?.allegati?.dida || testoVoceChiamata(msg?.text, t) || msg?.text || msg?.body || t('dashboard.chat_bubble.unreadable')}");
    expect(dash).toContain('const CallHistoryScreen = (props) => <RegistroChiamate {...props} />;');
  });
});

describe('rifiniture1 - cronologia chiamate', () => {
  beforeEach(async () => { await i18n.changeLanguage('it'); });

  const voci = [
    { id: '1', roomId: 'r1', otherUsername: 'anna', isVideo: false, text: '📞 Chiamata vocale persa', createdAt: '2026-12-09T10:00:00Z' },
    { id: '2', roomId: 'r1', otherUsername: 'anna', isVideo: false, text: '📞 Chiamata vocale persa', createdAt: '2026-12-09T10:00:30Z' },
    { id: '3', roomId: 'r2', otherUsername: 'bruno', isVideo: true, text: '📹 Videochiamata · 2:05', createdAt: '2026-12-09T09:00:00Z' },
  ];

  it('le voci doppie delle versioni precedenti si vedono una volta sola', () => {
    expect(senzaDoppioni(voci).map((v) => v.id)).toEqual(['1', '3']);
    const lontane = [voci[0], { ...voci[1], createdAt: '2026-12-09T11:00:00Z' }];
    expect(senzaDoppioni(lontane)).toHaveLength(2);
  });

  it('mostra titolo, esiti tradotti e filtra le perse', async () => {
    const carica = vi.fn().mockResolvedValue(voci);
    render(<RegistroChiamate open onClose={() => {}} loadCallHistory={carica} />);
    expect(await screen.findByText('bruno')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Chiamate' })).toBeTruthy();
    expect(screen.getByText('Videochiamata · 2:05')).toBeTruthy();
    expect(screen.getAllByText('anna')).toHaveLength(1);
    act(() => { screen.getByRole('tab', { name: 'Perse' }).click(); });
    expect(screen.queryByText('bruno')).toBeNull();
    expect(screen.getByText('anna')).toBeTruthy();
  });

  it('in inglese: titolo e testi in inglese', async () => {
    await i18n.changeLanguage('en');
    render(<RegistroChiamate open onClose={() => {}} loadCallHistory={vi.fn().mockResolvedValue(voci)} />);
    expect(await screen.findByText('Missed voice call')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Calls' })).toBeTruthy();
    await i18n.changeLanguage('it');
  });

  it('chiusa non mostra niente', () => {
    const { container } = render(<RegistroChiamate open={false} onClose={() => {}} loadCallHistory={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('rifiniture1 - chiavi mai usate', () => {
  it('landing.free_features e landing.business_features non ci sono piu\' (e nessun codice le usa)', () => {
    for (const l of LINGUE) {
      const d = locale(l);
      expect(d.landing.free_features, l).toBeUndefined();
      expect(d.landing.business_features, l).toBeUndefined();
      expect(d.landing.personal_plan, l).toBeDefined();
    }
  });
});
