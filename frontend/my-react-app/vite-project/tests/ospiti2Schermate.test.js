// tests/ospiti2Schermate.test.js  [palacan-ospiti2]
// Schermate degli ospiti: scheda nell'Amministrazione, pulsante per chi ha il permesso, sola lettura della conversazione
// finita, testi in 5 lingue.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { testiOspitiAdmin, testoMinuti, LINGUE_OSPITI_ADMIN } from '../src/admin/testiOspitiAdmin';

describe('testi della sezione Ospiti', () => {
  it('5 lingue con le stesse voci', () => {
    expect([...LINGUE_OSPITI_ADMIN].sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const voci = Object.keys(testiOspitiAdmin('en')).sort();
    for (const lingua of LINGUE_OSPITI_ADMIN) {
      const t = testiOspitiAdmin(lingua);
      expect(Object.keys(t).sort(), lingua).toEqual(voci);
      expect(Object.keys(t.stati).sort(), lingua).toEqual(['attiva', 'chiusa', 'ferma', 'in_attesa', 'sospeso']);
      expect(t.regole(2, 5), lingua).toContain('5');
      expect(t.collegaAggiunto('maria'), lingua).toContain('maria');
    }
  });
  it('durate leggibili', () => {
    const t = testiOspitiAdmin('it');
    expect(testoMinuti(t, 5)).toBe('5 minuti');
    expect(testoMinuti(t, 60)).toBe('1 ora');
    expect(testoMinuti(t, 10080)).toBe('7 giorni');
  });
});

describe('agganci', () => {
  it('Amministrazione: scheda Ospiti, etichetta in 5 lingue', () => {
    const a = readFileSync('src/admin/AdminApp.jsx', 'utf8');
    expect(a).toContain("{ key: 'guests', label: 'Ospiti', icon: UserPlus },");
    expect(a).toContain("{activeTab === 'guests' && <OspitiPanel authToken={authToken} showToast={showToast} senzaTitolo />}");
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      const l = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8'));
      expect(l.admin.app.tabs.guests, lingua).toBeTruthy();
    }
  });
  it('Dashboard: pulsante per chi ha il permesso, sola lettura della conversazione finita', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(d).toContain('{isEnterprise && !isAdmin && puoInvitareOspiti && (');
    expect(d).toContain('<OspitiPanel authToken={authToken} senzaTitolo />');  // [palacan-rospiti1]
    expect(d).toContain('currentRoom.chiusa ? testiOspitiAdmin(linguaOspiti(i18n)).chiusaSolaLettura');
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("if (currentRoomRef.current?.chiusa) throw new Error('Conversazione terminata: sola lettura');");
  });
});
