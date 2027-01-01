// tests/aziendaux2Amministrazione.test.js  [palacan-aziendaux2]
//
// Amministratore: niente colonna stretta a destra; Nuovo reparto e Nuova persona sono in cima alle sezioni Reparti e
// Persone dell'Amministrazione; l'esito (riuscito o errore) si vede sotto il pulsante; "Reparti" al posto di "Stanze";
// le prove end-to-end passano dall'Amministrazione.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(p, 'utf8');

describe('aziendaux2 - tutto nell\'Amministrazione', () => {
  it('niente colonna a destra; i due moduli vanno all\'Amministrazione', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).not.toContain('const WorkspaceAdminPanel = (');
    expect(d).toContain('const adminPanelForAdmin = null;');
    expect(d).toContain('const NuovoRepartoForm = (');
    expect(d).toContain('const NuovaPersonaForm = (');
    expect(d).toContain('nuovoReparto={moduloNuovoReparto}');
    expect(d).toContain('nuovaPersona={moduloNuovaPersona}');
    const a = leggi('src/admin/AdminApp.jsx');
    expect(a).toContain("{activeTab === 'rooms' ? nuovoReparto : nuovaPersona}");  // [palacan-azienda58]
    expect(a).toContain('key={`persone-${versionePersone}`}');
  });

  it('esito visibile: creato o errore, sotto il pulsante', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d).toContain("setEsitoPersona({ testo: err?.message || t('dashboard.admin_panel.error_creating_person'), errore: true });");
    expect(d).toContain("setEsitoReparto({ testo: e?.message || t('dashboard.admin_panel.error_creating_department'), errore: true });");
    expect(d.match(/<EsitoModulo esito=\{esito\} \/>/g)).toHaveLength(2);
    expect(d).toContain("<p role={esito.errore ? 'alert' : 'status'}");
  });

  it('la Nuova persona tiene casella visibile e avviso senza reparto', () => {
    const d = leggi('src/pages/Dashboard.jsx');
    const inizio = d.indexOf('const NuovaPersonaForm = (');
    const corpo = d.slice(inizio, d.indexOf('\n};', inizio));
    expect(corpo).toContain("style={{ appearance: 'auto', WebkitAppearance: 'checkbox', opacity: 1, colorScheme: 'dark' }}");
    expect(corpo).toContain("{t('dashboard.admin_panel.no_room_selected_hint')}");
    expect(corpo).toContain('<CampoSegreto');
  });

  it('dal dettaglio si torna all\'elenco con un nome diverso da quello della sezione', () => {  // [palacan-azienda58]
    expect(leggi('src/admin/Indietro.jsx')).toContain('aria-label={`${testoCasa(i18n?.language).indietroA}: ${a}`}');
    for (const f of ['UsersTable', 'RoomDetailPanel', 'SessionsPanel', 'RolesPanel']) expect(leggi(`src/admin/${f}.jsx`), f).toContain('<Indietro a={');
  });

  it('"Reparti" al posto di "Stanze" e messaggi di esito, in 5 lingue', () => {
    const attesi = { en: 'Departments', it: 'Reparti', fr: 'Services', es: 'Departamentos', de: 'Abteilungen' };
    for (const [lingua, reparti] of Object.entries(attesi)) {
      const l = JSON.parse(leggi(`src/locales/${lingua}.json`));
      expect(l.admin.app.tabs.rooms, lingua).toBe(reparti);
      expect(l.dashboard.admin_panel.rooms_to_associate_label, lingua).toBe(reparti);
      for (const k of ['person_created_suffix', 'error_creating_person', 'department_created', 'error_creating_department']) {
        expect(l.dashboard.admin_panel[k], `${lingua} ${k}`).toBeTruthy();
      }
    }
  });

  it('prove end-to-end: dall\'Amministrazione, e la si chiude prima di tornare alla chat', () => {
    const e = leggi('e2e/aiuti-azienda.js');
    expect(e).not.toContain('Open workspace panel');
    expect(e).toContain("page.getByRole('button', { name: 'Administration', exact: true })");
    expect(e).toContain("await page.getByPlaceholder('Department name', { exact: true }).fill(nome);");
    expect(e.match(/await chiudiPannello\(page\);/g)).toHaveLength(4);  // [palacan-reparti1] + togliDalReparto [palacan-sposta1] + spostaDiReparto
  });
});
