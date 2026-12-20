// tests/guida1.test.js  [palacan-guida1]
// Guida dell'Amministrazione: 5 lingue con gli stessi argomenti; ogni nome di scheda o pulsante citato esiste davvero
// nei testi dell'app in tutte le lingue. Ruolo assegnabile dalla scheda Persone. Informativa: la sezione sugli ospiti.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SEZIONI, testiGuida, pezziGuida, LINGUE_GUIDA } from '../src/admin/testiGuida';
import { TESTI_LEGALI } from '../src/public/testiLegali';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const valore = (oggetto, percorso) => percorso.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), oggetto);

describe('Guida dell\'Amministrazione', () => {
  it('5 lingue, stessi argomenti, ognuno con dei passi', () => {
    expect([...LINGUE_GUIDA].sort()).toEqual([...LINGUE].sort());
    for (const lingua of LINGUE) {
      const g = testiGuida(lingua);
      expect(Object.keys(g.sezioni), lingua).toEqual(SEZIONI);
      for (const s of Object.values(g.sezioni)) expect(s.passi.length, lingua).toBeGreaterThan(0);
    }
  });
  it('ogni scheda o pulsante citato esiste nei testi dell\'app, in tutte le lingue', () => {
    const chiavi = new Set();
    for (const lingua of LINGUE) {
      for (const s of Object.values(testiGuida(lingua).sezioni)) {
        for (const frase of [...s.passi, s.nota || '']) for (const p of pezziGuida(frase)) if (p.chiave) chiavi.add(p.chiave);
      }
    }
    expect(chiavi.size).toBeGreaterThan(20);
    for (const lingua of LINGUE) {
      const testi = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8'));
      for (const k of chiavi) expect(typeof valore(testi, k), `${lingua}: ${k}`).toBe('string');
      expect(testi.admin.app.tabs.guide, lingua).toBeTruthy();
    }
  });
  it('la scheda Guida e il ruolo nella scheda Persone', () => {
    const a = readFileSync('src/admin/AdminApp.jsx', 'utf8');
    expect(a).toContain("{ key: 'guide', label: 'Guida', icon: BookOpen },");
    expect(a).toContain("{activeTab === 'guide' && <GuidaPanel />}");
    const u = readFileSync('src/admin/UsersTable.jsx', 'utf8');
    expect(u).toContain('<RuoloPersona authToken={authToken} utente={selectedUser} notify={notify} />');
    expect(readFileSync('src/admin/adminApiService.js', 'utf8')).toContain("fetchWithAuth('/ruoli-persone/', token, { method: 'GET' });");
  });
});

describe('informativa: ospiti delle aziende', () => {
  it('una sezione dopo quella sulle aziende, in tutte le lingue', () => {
    for (const lingua of LINGUE) {
      const sezioni = TESTI_LEGALI[lingua].privacy.sections;
      const i = sezioni.findIndex((s) => s.key === 'company');
      expect(i, lingua).toBeGreaterThanOrEqual(0);
      expect(sezioni[i + 1].key, lingua).toBe('guests');
      expect(sezioni[i + 1].paragraphs.length, lingua).toBe(2);
      expect(sezioni.filter((s) => s.key === 'guests').length, lingua).toBe(1);
    }
  });
});
