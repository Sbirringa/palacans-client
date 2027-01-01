// tests/primo1PrimoAccesso.test.js  [palacan-primo1]
//
// 29/12, azienda nuova in produzione: al dipendente il reparto compariva dopo circa 30 secondi, come "Conversazione", e con il
// nome vero dopo un paio di minuti; all'amministratore dopo il recupero solo ricaricando la pagina.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

const finti = vi.hoisted(() => ({ locale: null, stato: 'pronta' }));
vi.mock('../src/utils/chiaveAzienda', async (originale) => ({
  ...(await originale()),
  chiaveAziendaLocale: async () => finti.locale,
  assicuraChiaveAzienda: async () => { if (finti.stato === 'pronta') finti.locale = { chiave: 'k', impronta: 'i' }; return finti.stato; },
}));
vi.mock('../src/utils/nomiPersone', () => ({ aggiornaNomi: async () => false, personaVerificata: () => true, preparaNomi: async () => null }));
import { avviaChiaveAzienda } from '../src/utils/nomiAziendaliApp';

const App = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
const Dash = readFileSync('src/pages/Dashboard.jsx', 'utf8').replace(/\r\n/g, '\n');

describe('[palacan-primo1] primo accesso e recupero', () => {
  let avvisi;
  const conta = () => { avvisi += 1; };
  beforeEach(() => { avvisi = 0; finti.locale = null; finti.stato = 'pronta'; window.addEventListener('palacan:stanze-cambiate', conta); });
  afterEach(() => window.removeEventListener('palacan:stanze-cambiate', conta));

  it('chiave arrivata al primo giro (recupero): l\'elenco si ricarica da solo, una volta', async () => {
    await avviaChiaveAzienda({ io: 'd-uno', token: 't', azienda: 'a' });
    expect(avvisi).toBe(1);
    await avviaChiaveAzienda({ io: 'd-uno', token: 't', azienda: 'a' });
    expect(avvisi).toBe(1);
  });

  it('chiave gia\' sul dispositivo, o non ancora arrivata: nessun ricaricamento inutile', async () => {
    finti.locale = { chiave: 'k', impronta: 'i' };
    await avviaChiaveAzienda({ io: 'd-due', token: 't', azienda: 'a' });
    finti.locale = null; finti.stato = 'in_attesa';
    await avviaChiaveAzienda({ io: 'd-tre', token: 't', azienda: 'a' });
    expect(avvisi).toBe(0);
  });

  it('App: cambiata la password provvisoria si richiedono elenco, chiave e canale in tempo reale', () => {
    const riuscita = App.slice(App.indexOf('<ForcedPasswordChangeScreen\n'), App.indexOf('onLogout', App.indexOf('<ForcedPasswordChangeScreen\n')));
    for (const x of ['setForcePasswordChange(false)', "'palacan:stanze-cambiate'", 'avviaChiaveAzienda(']) expect(riuscita).toContain(x);
    const canale = App.slice(App.indexOf('if (!authToken || !currentUsername || forcePasswordChange) return;'));
    expect(canale.trimStart().startsWith('if')).toBe(true);
    expect(canale.indexOf('[authToken, currentUsername, forcePasswordChange, sigilloPronto]')).toBeGreaterThan(canale.indexOf('disconnectPresence();'));
  });

  it('Dashboard: le finestre a tutto schermo del menu account non stanno piu\' dentro la colonna', () => {
    for (const x of ['showRecoveryCodeModal && (', 'showEliminaAccount && (']) {
      const i = Dash.indexOf(`{${x}`);
      expect(Dash.slice(i - 80, i)).toContain('createPortal(');
    }
  });
});
