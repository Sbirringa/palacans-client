// tests/aziendaux1Colleghi.test.js  [palacan-aziendaux1]
//
// Azienda: in alto i pulsanti giusti per ruolo (Colleghi al posto della rubrica privata, Amministrazione per chi
// amministra, richieste e campanella solo se c'e' qualcosa in attesa); rubrica Colleghi che apre la chat diretta
// nella stessa azienda; niente colonna a destra per il dipendente; testi in 5 lingue. L'app privata resta com'era.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const dash = () => readFileSync('src/pages/Dashboard.jsx', 'utf8');

describe('aziendaux1 - azienda organizzata per ruolo', () => {
  it('in alto: Colleghi in azienda, rubrica privata fuori; Amministrazione per chi amministra', () => {
    const d = dash();
    // [palacan-azienda58] in azienda Colleghi e Gestione sono sezioni della barra
    expect(d).toContain("if (sezione === 'colleghi') return <PaginaColleghi authToken={authToken} onOpen={apriChatCollega} Volto={Volto} />;");
    expect(d).toContain('amministra={isAdmin && Boolean(onOpenAdminApp)}');
    expect(d).toContain('{!isEnterprise && (  /* [palacan-azienda58] in azienda i colleghi hanno la loro sezione */');
  });

  it('richieste di contatto e campanella: sempre nell\'app privata, in azienda solo se c\'e\' qualcosa in attesa', () => {
    const d = dash();
    expect(d).toContain('{(!isEnterprise || (Array.isArray(pendingContactRequests) && pendingContactRequests.length > 0)) && (');
    expect(d).toContain('{(!isEnterprise || (Array.isArray(pendingInvites) && pendingInvites.length > 0)) && (');
  });

  it('Colleghi: rubrica della stessa azienda, senza se stessi ne\' gli account bloccati; un tocco apre la chat', () => {
    const d = dash();
    const casa = readFileSync('src/components/ImpiantoAzienda.jsx', 'utf8');  // [palacan-azienda58]
    expect(casa).toContain('getWorkspaceColleagues(authToken)');
    expect(casa).toContain('.filter((c) => c && c.username && !c.is_me && c.is_active !== false)');
    expect(d).toContain('const creata = await apiService.creaDirettaAziendale(username, authToken);');
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).toContain("fetchWithAuth('/rooms/direct', token, {");
    expect(api).toContain("body: JSON.stringify({ target_usernames: [String(username || '').trim()] }),");
  });

  it('niente colonna a destra per il dipendente', () => {
    const d = dash();
    expect(d).toContain('const adminPanelForEmployee = null;');
    expect(d).not.toContain('const adminPanelForEmployee = isEmployee && isEnterprise ? (');
  });

  it('testi in tutte e 5 le lingue', () => {
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      const l = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8'));
      for (const k of ['colleagues_aria', 'colleagues_title', 'colleagues_subtitle', 'colleagues_search', 'colleagues_empty',
        'colleagues_admin_badge', 'colleagues_error', 'admin_aria']) {
        expect(l.dashboard.chat_layout[k], `${lingua} ${k}`).toBeTruthy();
      }
    }
  });
});
