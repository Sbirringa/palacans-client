// tests/sonno2Timer.test.js  [palacan-sonno2]
//
// Costo di Neon (21/12: 18,54 $ a dicembre senza utenti): il database si spegne dopo 5 minuti senza richieste, ma alcuni
// giri dell'app chiedevano qualcosa al server anche con la scheda nascosta o dimenticata aperta: la consegna della chiave
// dell'azienda ogni 30 secondi (amministratore), il controllo della chiave dell'azienda ogni 10 minuti, le chiavi
// post-quantum ogni 30 minuti, il pannello degli ospiti ogni 30 secondi. Ora partono solo con la scheda visibile.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const leggi = (p) => readFileSync(p, 'utf8');
const VIS = "document.visibilityState === 'visible'";

describe('sonno2 - i giri a intervallo non svegliano il database a scheda nascosta', () => {
  it('App: chiave dell\'azienda (10 min) e chiavi post-quantum (30 min) solo a scheda visibile', () => {
    const app = leggi('src/App.jsx');
    expect(app).toContain(`setInterval(() => { if (${VIS}) giro(); }, 10 * 60 * 1000)`);
    expect(app).toContain(`setInterval(() => { if (${VIS}) controlla(); }, 30 * 60 * 1000)`);
    expect(app).not.toContain('setInterval(giro, 10 * 60 * 1000)');
    expect(app).not.toContain('setInterval(controlla, 30 * 60 * 1000)');
  });
  it('consegna della chiave dell\'azienda (30 s) e pannello degli ospiti (30 s) solo a scheda visibile', () => {
    expect(leggi('src/utils/nomiAziendaliApp.js')).toContain("document.visibilityState !== 'visible') return;");
    expect(leggi('src/admin/OspitiPanel.jsx')).toContain(`window.setInterval(() => { if (${VIS}) aggiorna(); }, AGGIORNA_MS)`);
  });
  it('nessun altro setInterval dell\'app chiama il server senza controllare la visibilita\' (elenco noto)', () => {
    const app = leggi('src/App.jsx');
    const giri = app.match(/setInterval\([^\n]*/g) || [];
    const senza = giri.filter((g) => !g.includes('visibilityState') && !/ritenta|giro, 20000|setInterval\(giro, 20000\)/.test(g));
    expect(senza, `giri senza controllo: ${senza.join(' | ')}`).toEqual([]);
  });
});
