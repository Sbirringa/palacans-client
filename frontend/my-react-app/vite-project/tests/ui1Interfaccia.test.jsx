// tests/ui1Interfaccia.test.jsx  [palacan-ui1]
//
// Interfaccia moderna (solo aspetto + azioni della bolla con un tocco sul telefono), con i colori del marchio.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { toccoApreAzioni } from '../src/utils/azioniBolla';

const leggi = (f) => readFileSync(f, 'utf8');
const bersaglio = (html) => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.querySelector('[data-t]');
};

describe('ui1 - azioni della bolla con un tocco', () => {
  it('un tocco sul testo della bolla apre/chiude le azioni', () => {
    expect(toccoApreAzioni({ target: bersaglio('<div><p data-t>ciao</p></div>') })).toBe(true);
  });
  it('un tocco su un pulsante, un link o un campo fa solo il suo lavoro', () => {
    expect(toccoApreAzioni({ target: bersaglio('<button><svg data-t></svg></button>') })).toBe(false);
    expect(toccoApreAzioni({ target: bersaglio('<a href="#"><span data-t>x</span></a>') })).toBe(false);
    expect(toccoApreAzioni({ target: bersaglio('<div role="button"><span data-t>x</span></div>') })).toBe(false);
  });
  it('senza bersaglio leggibile si apre (mai un errore)', () => {
    expect(toccoApreAzioni(null)).toBe(true);
    expect(toccoApreAzioni({ target: {} })).toBe(true);
  });
  it('la bolla collega tocco, chiusura toccando fuori e stato delle azioni', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    // [palacan-ui2] il tocco semplice non apre piu' le azioni: c'e' il menu tenendo premuto (tests/ui2Gesti.test.jsx)
    expect(d).toContain("import { usaGestiBolla } from '../utils/gestiBolla';");
    expect(d).toContain("data-menu={menuAperto ? 'aperto' : undefined}");
    expect(d).not.toContain('if (toccoApreAzioni(e)) setAzioniAperte((v) => !v);');
    expect(d).toContain("document.addEventListener('pointerdown', fuori);");
  });
});

describe('ui1 - elenco delle chat', () => {
  it('le righe hanno i segni per il tema (attiva, non letti, ora, contatore)', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain('className={`pa-riga-chat w-full rounded-2xl border p-3 text-left');
    expect(d).toContain("data-attiva={active ? 'si' : undefined}");
    expect(d).toContain("data-non-letti={unread > 0 ? 'si' : undefined}");
    expect(d).toContain('pa-riga-ora');
    expect(d).toContain('pa-badge inline-flex');
  });
});

describe('ui1 - tema', () => {
  const css = leggi('src/styles/palacan-tema.css');
  it('solo i colori del marchio nelle regole nuove (i nomi delle classi non contano)', () => {
    const blocco = css.slice(css.indexOf('[palacan-ui1] INTERFACCIA MODERNA'));
    const colori = new Set((blocco.match(/(?<!\\)#[0-9A-Fa-f]{6}\b/g) || []).map((c) => c.toUpperCase()));
    const ammessi = new Set(['#07080E', '#F3F1EC', '#9DB4FF', '#FFC58A', '#E5484D', '#C9D5FF', '#F8F6F1', '#ECE8DF', '#1B1E2B', '#151722', '#0E1018']);
    for (const c of colori) expect(ammessi.has(c), c).toBe(true);
  });
  it('sul telefono le azioni della bolla sono nascoste finche\' non si tocca la bolla', () => {
    expect(css).toMatch(/@media \(hover: none\) \{\s*html\.palacan-app \.max-w-\\\[88\\%\\\]\.group \.mt-0\\\.5\.gap-2 \{ display: none; \}/);
    expect(css).toContain('[data-azioni="aperte"] .mt-0\\.5.gap-2');
    expect(css).toContain(':has(.bg-black\\/20) .mt-0\\.5.gap-2');  // conferma di eliminazione sempre visibile
  });
  it('righe dell\'elenco senza riquadri, finestre come fogli dal basso sul telefono, movimento ridotto rispettato', () => {
    expect(css).toMatch(/\.pa-riga-chat \{[^}]*border-color: transparent !important;/);
    expect(css).toContain('border-radius: 26px 26px 0 0;');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*html\.palacan-app \.max-w-\\\[88\\%\\\]\.group,/);
  });
});
