// tests/pushPrivacy.test.jsx  [palacan-pushprivacy]
//
// Le notifiche push esistono: facoltative, una sveglia cifrata senza contenuto (public/sw.js mostra un testo fisso).
// Nessun testo deve piu' dire che sono spente, l'elenco dei dati trattati cita l'iscrizione push in ogni lingua e la
// Privacy mostra il contatto del titolare (info@palacans.com).
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import PaginaLegale from '../src/public/PaginaLegale';
import { TESTI_LEGALI, TITOLARE } from '../src/public/testiLegali';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const SPENTE = /push notifications are (turned )?off|notifiche push (sono disattivate|spente)|push (sont )?désactivées|push (están )?desactivadas|Push-Benachrichtigungen sind (ausgeschaltet|aus)\b/i;

describe('[palacan-pushprivacy] notifiche push descritte come sono', () => {
  it('nessuna lingua dice che le push sono spente, ognuna le descrive', () => {
    for (const l of LINGUE) {
      const testo = JSON.stringify(TESTI_LEGALI[l]);
      expect(testo, l).not.toMatch(SPENTE);
      expect(testo, l).toMatch(/Google, Apple, Mozilla/);
    }
  });

  it("l'iscrizione push e' nell'elenco dei dati trattati, in ogni lingua", () => {
    const quanti = (l) => TESTI_LEGALI[l].privacy.sections.find((s) => s.key === 'collect').items;
    for (const l of LINGUE) {
      expect(quanti(l).length, l).toBe(quanti('en').length);
      expect(quanti(l).some((v) => /push/i.test(v)), l).toBe(true);
    }
  });

  it('la home non dice piu\' "push spente"', () => {
    const home = readFileSync(join('src', 'components', 'testiHome.js'), 'utf8');
    expect(home).not.toMatch(SPENTE);
    expect((home.match(/\[palacan-pushprivacy\]/g) || []).length).toBe(5);
  });

  it('la Privacy mostra il contatto del titolare', () => {
    render(<PaginaLegale testi={TESTI_LEGALI.it} pagina="privacy" lingua="it" />);
    const link = screen.getByRole('link', { name: TITOLARE.email });
    expect(link.getAttribute('href')).toBe(`mailto:${TITOLARE.email}`);
    expect(screen.queryByText(TESTI_LEGALI.it.contactPending)).toBeNull();
    const pagina = readFileSync(join('src', 'public', 'PrivacyPage.jsx'), 'utf8');
    expect(pagina).not.toContain('conContatto={false}');
  });
});
