// tests/bundle1Pacchetti.test.js  [palacan-bundle1]
// Sito piu' leggero: Dashboard e pagine pubbliche si scaricano solo quando servono; la pagina iniziale non cambia.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.jsx', 'utf8');

describe('bundle1 - caricamento quando serve', () => {
  it('Dashboard e pagine pubbliche con lazy(); niente import statici rimasti', () => {
    expect(app).toContain("const Dashboard = conRicarica(() => import('./pages/Dashboard'));");
    expect(app).toContain('const conRicarica = (carica) => lazy(');
    expect(app).not.toMatch(/^import Dashboard from/m);
    for (const p of ['AboutPage', 'EcosistemaPage', 'SecurityPage', 'PrivacyPage', 'TermsPage', 'TechnologyPage', 'OpenSourcePage', 'DocumentsPage', 'FaqPage']) {
      expect(app, p).toContain(`const ${p} = conRicarica(() => import('./public/${p}.jsx'));`);
      expect(app, p).not.toMatch(new RegExp(`^import ${p} from`, 'm'));
    }
  });

  it('la pagina iniziale resta importata come prima (non si tocca)', () => {
    expect(app).toContain("import LandingPage from './components/LandingPage.jsx';");
  });

  it('entrambi gli alberi di pagine sono dentro <Suspense> con il fondo del tema', () => {
    expect((app.match(/<Suspense fallback=\{caricamentoPagina\}>/g) || []).length).toBe(2);
    expect((app.match(/<\/Suspense>/g) || []).length).toBe(2);
    expect(app).toContain("background: '#07080E'");
  });

  it('vite.config: librerie in file separati', () => {
    const v = readFileSync('vite.config.js', 'utf8');
    for (const nome of ['librerie-react', 'librerie-animazioni', 'librerie-lingue', 'librerie-icone']) expect(v).toContain(`'${nome}'`);
  });
});
