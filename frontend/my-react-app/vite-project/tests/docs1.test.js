// tests/docs1.test.js  [palacan-docs1]
//
// I documenti pubblici (da cui nascono i PDF) dicono come funziona Palacans oggi: notifiche push facoltative (non
// "spente"), server a Francoforte, TURN Cloudflare, chiave principale v2 ed elenco firmato dei dispositivi, controlli
// in ricezione, buste per dispositivo con mittente autenticato, stato dei gruppi che non torna indietro, limite
// dichiarato della revoca. La Privacy dice cosa e' facoltativo invece di "tutto il resto".
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' } }) }));
import { TESTI_LEGALI } from '../src/public/testiLegali';

const RADICE = join(process.cwd(), '..', '..', '..');
const leggi = (p) => readFileSync(join(RADICE, p), 'utf8');

describe('[palacan-docs1] documenti allineati al codice', () => {
  it('ARCHITECTURE: push facoltative, Francoforte, TURN, dispositivi, nessun log del sito', () => {
    const a = leggi('docs/ARCHITECTURE.md');
    expect(a).not.toMatch(/Push notifications\*\* are turned off|accepts no push subscription/);
    expect(a).toMatch(/\*\*Push notifications\*\* are optional, per device/);
    expect(a).toContain('both in Frankfurt (Germany)');
    expect(a).toContain('our own machine on Fly.io');  // [palacan-inoltro1] era Cloudflare con Metered di riserva
    expect(a).not.toContain('Metered');
    expect(a).toContain('keeps no access log either');
    expect(a).toContain('push subscriptions, reports and the delivery mailbox');
    expect(a).toContain('counted from when they reached that device');
  });

  it('PROTOCOL: firma v2, elenco firmato, controlli in ricezione, buste per dispositivo, limiti', () => {
    const p = leggi('docs/PROTOCOL.md');
    for (const frase of ['**Signed device list.**', '**Checks on receipt**', '**Authenticated sender.**',
      '**One box per device.**', '**No fallback.**', 'Each device keeps the last valid state of every group',
      '**Revoking a device does not change the principal key.**', 'Google\'s public STUN servers are not used']) {
      expect(p, frase).toContain(frase);
    }
    expect(p).not.toContain('Otherwise the room key goes the');
  });

  it('THREAT_MODEL: nuove garanzie e nuovi limiti', () => {
    const t = leggi('docs/THREAT_MODEL.md');
    expect(t).toContain('Cannot add a device to a person');
    expect(t).toContain('Cannot replay a room key');
    expect(t).toContain('**Push notifications, if turned on.**');
  });

  it('SECURITY: anche la casella del progetto', () => {
    expect(leggi('SECURITY.md')).toContain('write to **info@palacans.com**');
  });

  it('Privacy: niente "tutto il resto e\' facoltativo", si dice cosa', () => {
    for (const l of ['en', 'it', 'fr', 'es', 'de']) {
      const r = TESTI_LEGALI[l].privacy.sections.find((s) => s.key === 'required').paragraphs.join(' ');
      expect(r, l).not.toMatch(/Everything else is optional|Tutto il resto|Tout le reste|Todo lo demás|Alles andere/);
      expect(r.split('.').length, l).toBeGreaterThan(3);
    }
  });
});
