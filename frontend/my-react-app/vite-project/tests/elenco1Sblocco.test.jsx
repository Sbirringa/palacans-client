// tests/elenco1Sblocco.test.jsx  [palacan-elenco1]
//
// Dopo il blocco dei 30 minuti si riparte dall'elenco delle chat: al blocco la chat aperta si chiude (dietro la
// schermata di blocco non resta nessuna conversazione, nemmeno nella pagina), per gli account personali e aziendali.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('elenco1 - al blocco si torna all\'elenco delle chat', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  const effetto = app.slice(app.indexOf('if (!schermoBloccato || !authTokenRef.current) return;'));

  it('la chat aperta si chiude appena scatta il blocco, prima di ogni altra cosa', () => {
    const chiudi = effetto.indexOf("setCurrentRoom({ id: null, name: '' });");
    expect(chiudi).toBeGreaterThan(-1);
    expect(chiudi).toBeLessThan(effetto.indexOf('if (!currentWorkspaceId) {'));
    expect(effetto.indexOf('setMessages([]);')).toBeLessThan(effetto.indexOf('if (!currentWorkspaceId) {'));
  });

  it('vale sia per gli account personali sia per quelli aziendali (prima del ramo "solo sul dispositivo")', () => {
    const personale = effetto.slice(0, effetto.indexOf('if (!currentWorkspaceId) {'));
    expect(personale).toContain('setMessagesLoading(false);');
  });
});
