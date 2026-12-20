// tests/scadenza1Licenza.test.js  [palacan-scadenza1]
//
// Licenza scaduta o revocata: l'app riconosce il 403 del server, mostra la schermata ferma (solo "Esci", nessun dato
// cancellato); l'amministratore vede fino a quando vale la licenza e l'avviso quando mancano 30 giorni o meno.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { bloccoLicenza, segnalaLicenzaBloccata, EVENTO_LICENZA_BLOCCATA } from '../src/utils/statoLicenza';

describe('scadenza1 - licenza scaduta', () => {
  afterEach(() => vi.restoreAllMocks());

  it('riconosce solo il 403 della licenza (non il dispositivo revocato ne\' la password provvisoria)', () => {
    const errore = (status, detail) => ({ status, data: { detail } });
    expect(bloccoLicenza(errore(403, { code: 'licenza_scaduta', scadenza: '2027-12-19', fuso: 'Europe/Rome' }))).toMatchObject({ scadenza: '2027-12-19' });
    expect(bloccoLicenza(errore(403, { code: 'licenza_revocata' }))).toMatchObject({ code: 'licenza_revocata' });
    expect(bloccoLicenza(errore(403, { code: 'dispositivo_revocato' }))).toBeNull();
    expect(bloccoLicenza(errore(403, { code: 'cambio_password_obbligatorio' }))).toBeNull();
    expect(bloccoLicenza(errore(401, { code: 'licenza_scaduta' }))).toBeNull();
    expect(bloccoLicenza(errore(403, 'Licenza scaduta'))).toBeNull();
    expect(bloccoLicenza(null)).toBeNull();
  });

  it("l'evento parte una volta per ogni 403 della licenza", () => {
    const visti = [];
    const ascolta = (e) => visti.push(e.detail);
    window.addEventListener(EVENTO_LICENZA_BLOCCATA, ascolta);
    segnalaLicenzaBloccata({ status: 403, data: { detail: { code: 'licenza_scaduta', scadenza: '2027-12-19' } } });
    segnalaLicenzaBloccata({ status: 403, data: { detail: { code: 'dispositivo_revocato' } } });
    window.removeEventListener(EVENTO_LICENZA_BLOCCATA, ascolta);
    expect(visti).toEqual([{ code: 'licenza_scaduta', scadenza: '2027-12-19' }]);
  });

  it('collegamenti: apiService, App (schermata ferma, esce senza cancellare), Amministrazione', () => {
    expect(readFileSync('src/apiService.js', 'utf8')).toContain('segnalaLicenzaBloccata(error);');
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('if (authToken && licenzaBloccata) {');
    expect(app).toContain('<LicenzaScadutaScreen blocco={licenzaBloccata} onLogout={() => performLogout(false)} />');
    const admin = readFileSync('src/admin/AdminApp.jsx', 'utf8');
    expect(admin).toContain("t('dashboard.admin_panel.license_expires', { data: dataScadenza, fuso: posti.fuso })");
  });

  it('testi in tutte e 5 le lingue', () => {
    for (const lingua of ['en', 'it', 'fr', 'es', 'de']) {
      const l = JSON.parse(readFileSync(`src/locales/${lingua}.json`, 'utf8')).dashboard.admin_panel;
      for (const k of ['license_expires', 'license_expiring_soon', 'license_last_day', 'license_expired_title', 'license_expired_body',
        'license_revoked_title', 'license_revoked_body', 'license_sign_out']) {
        expect(l[k], `${lingua} ${k}`).toBeTruthy();
      }
      expect(l.license_expires, lingua).toContain('23:59');
      expect(l.license_expired_body, lingua).toContain('{{data}}');
    }
  });
});
