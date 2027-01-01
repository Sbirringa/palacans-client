// tests/vocevideo1Schermata.test.jsx  [palacan-vocevideo1]
// La schermata dice com'e' davvero cifrata la chiamata, in 5 lingue.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
import SchermataChiamata from '../src/components/SchermataChiamata.jsx';

const mostra = (protezione) => render(<SchermataChiamata callManager={{ callState: 'connected', peerName: 'anna', protezione, connectedAt: Date.now() }} />);

describe('[palacan-vocevideo1] schermata della chiamata', () => {
  it('forte, base, o ancora non si sa', () => {
    for (const [valore, voce] of [['forte', 'encrypted_strong'], ['base', 'encrypted_base'], [null, 'encrypted']]) {
      mostra(valore);
      expect(screen.getByText(`dashboard.call_screen.${voce}`)).toBeInTheDocument();
      cleanup();
    }
  });
  it('testi in tutte le lingue', () => {
    for (const l of ['en', 'it', 'fr', 'es', 'de']) {
      const c = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')).dashboard.call_screen;
      expect(c.encrypted_strong, l).toMatch(/quant|cuánt/i);
      expect(c.encrypted_base, l).toMatch(/quant|cuánt/i);
    }
  });
});
