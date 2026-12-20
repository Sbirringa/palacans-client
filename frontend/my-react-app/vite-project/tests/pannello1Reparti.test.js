// tests/pannello1Reparti.test.js  [palacan-pannello1]
//
// Pannello dell'amministratore: casella del reparto sempre visibile e avviso senza reparto ("Nuova persona"); nella
// scheda del reparto si aggiunge un dipendente gia' creato; il cambio password obbligatorio torna anche dopo una
// ricarica della pagina; i testi nuovi esistono in tutte e 5 le lingue.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(p, 'utf8');

describe('pannello1 - reparti e cambio password', () => {
  it("Nuova persona: casella sempre visibile, spunta e avviso senza reparto", () => {
    const dash = leggi('src/pages/Dashboard.jsx');
    expect(dash).toContain("style={{ appearance: 'auto', WebkitAppearance: 'checkbox', opacity: 1, colorScheme: 'dark' }}");
    expect(dash).toContain("{checked && <Check size={14}");
    expect(dash).toContain("{t('dashboard.admin_panel.no_room_selected_hint')}");
    expect(dash).not.toContain('className={`h-4 w-4 shrink-0 rounded border-[#1E2029] accent-[#14B8A6]`}');
  });

  it("scheda del reparto: si sceglie tra i dipendenti attivi non ancora dentro e si aggiunge", () => {
    const api = leggi('src/admin/adminApiService.js');
    expect(api).toContain('export const addEmployeeToDepartment = async (roomId, username, token) =>');
    expect(api).toContain('fetchWithAuth(`/rooms/${encode(roomId)}/admin/members`, token, {');
    expect(api).toContain("fetchWithAuth('/auth/admin/employees', token, { method: 'GET' });");
    const panel = leggi('src/admin/RoomDetailPanel.jsx');
    expect(panel).toContain("e.is_active !== false && e.username && !dentro.has(String(e.id))");
    expect(panel).toContain('await addEmployeeToDepartment(selectedRoomId, toAdd, authToken);');
    expect(panel).toContain('await loadRoomDetail(selectedRoomId);');
    expect(panel).toContain("{t('admin.room_detail.add_member_button')}");
  });

  it("cambio password obbligatorio: chiesto al server a sessione ripristinata, solo per accenderlo", () => {
    const app = leggi('src/App.jsx');
    expect(app).toContain('if (!authToken || isRestoringSession) return undefined;');
    expect(app).toContain('.then((obbligo) => { if (!fermo && obbligo === true) setForcePasswordChange(true); })');
    expect(app).toContain('}, [authToken, isRestoringSession]);');

    const api = leggi('src/apiService.js');
    expect(api).toContain("const io = await fetchWithAuth('/auth/me', token, { method: 'GET' });");
    expect(api).toContain('return Boolean(io && io.force_password_change === true);');
  });

  it('testi nuovi in tutte e 5 le lingue', () => {
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      const l = JSON.parse(leggi(`src/locales/${lingua}.json`));
      expect(l.dashboard.admin_panel.no_room_selected_hint, lingua).toBeTruthy();
      for (const k of ['add_member_placeholder', 'add_member_button', 'member_added_suffix', 'error_adding_member', 'no_candidates']) {
        expect(l.admin.room_detail[k], `${lingua} ${k}`).toBeTruthy();
      }
    }
  });
});
