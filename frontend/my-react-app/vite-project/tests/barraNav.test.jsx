// tests/barraNav.test.jsx  [palacan-dic25]
//
// In alto, sempre, tutte le voci del sito (Chi siamo per prima, poi Home, le altre pagine, Privacy, Termini), su computer e su telefono: niente
// menu da aprire. Se non ci stanno, la barra scorre di lato e sfuma ai bordi dove ci sono altre voci. La voce della
// pagina aperta e' evidenziata (Home solo sulla home).
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('framer-motion', () => ({ motion: { span: (p) => <span className={p.className} /> } }));

import BarraNav, { vociNav, mascheraBordi } from '../src/components/BarraNav.jsx';
import { TESTI } from '../src/components/testiHome';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const home = readFileSync(join('src', 'components', 'LandingPage.jsx'), 'utf8');
const pagine = readFileSync(join('src', 'public', 'PublicLayout.jsx'), 'utf8');

function apri(percorso, lingua = 'it') {
  render(<MemoryRouter initialEntries={[percorso]}><BarraNav voci={vociNav(TESTI[lingua])} /></MemoryRouter>);
}

describe('barra delle voci', () => {
  it.each(LINGUE)('%s: 10 voci tradotte, Home e poi Chi siamo', (l) => {
    const voci = vociNav(TESTI[l]);
    expect(voci.map((v) => v.href)).toEqual(['/', '/chi-siamo', '/sicurezza', '/tecnologia', '/open-source', '/documenti', '/ecosistema', '/faq', '/privacy', '/termini']);
    for (const v of voci) expect(typeof v.label === 'string' && v.label.length > 0, `${l} ${v.href}`).toBe(true);
  });

  it('tutte le voci sono nella barra, e la pagina aperta e\' evidenziata (Home solo sulla home)', () => {
    apri('/termini');
    const link = screen.getAllByRole('link');
    expect(link).toHaveLength(10);
    expect(screen.getByRole('link', { name: 'Termini' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('sulla home e\' evidenziata Home', () => {
    apri('/');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('sfumature ai bordi solo dove ci sono altre voci', () => {
    expect(mascheraBordi(false, false)).toBe('none');
    expect(mascheraBordi(false, true)).toMatch(/^linear-gradient\(to right, #000 0, .*transparent 100%\)$/);
    expect(mascheraBordi(true, false)).toMatch(/^linear-gradient\(to right, transparent 0, .*#000 100%\)$/);
  });
});

describe('testate della home e delle pagine', () => {
  it.each([['home', home], ['pagine', pagine]])('%s: barra sempre visibile, nessun menu da aprire', (_, file) => {
    expect(file).toContain('<BarraNav voci={vociNav(t)}');
    expect(file).not.toContain('aria-controls="menu-mobile"');
    expect(file).not.toContain('aria-controls="pl-menu-mobile"');
    expect(file).not.toMatch(/\b(lg|xl):hidden\b/);
    expect(file).toContain('xl:grid-cols-[auto_1fr_auto]');
  });

  it('home: Accedi e Inizia visibili anche sul telefono', () => {
    expect(home).toContain('className="whitespace-nowrap rounded-full px-2 py-2 text-[13px] outline-none');
    expect(home).toContain('className="inline-flex whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium');
  });
});

describe('Chi siamo per prima anche nei piedi di pagina', () => {
  it.each([['home', home], ['pagine', pagine]])('%s', (_, file) => {
    expect(file).toMatch(/principale: \[\r?\n\s*\{ label: t\.nav\.about, href: '\/chi-siamo' \},/);  // \r?: sul PC le righe finiscono con CRLF
  });
});
