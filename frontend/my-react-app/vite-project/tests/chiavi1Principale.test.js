// tests/chiavi1Principale.test.js  [palacan-chiavi1]
//
// Guasto del 21/12: un dispositivo ripristinato quando il backup non aveva ancora la chiave principale restava "da
// approvare" in silenzio (nessun altro gli mandava le chiavi delle chat). Ora la chiave arriva anche dalla
// sincronizzazione del backup, il dispositivo la ricerca nel backup a intervalli crescenti e lo scrive in console,
// e chi crea la chiave principale carica subito il backup. In piu' le OTK si caricano solo dopo aver registrato il
// dispositivo (niente piu' OTK senza dispositivo dall'attivazione).
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { sincronizzaDaBackup, _azzeraSincronia } from '../src/utils/sincroniaBackup';

const principale = { ed: 'E', pq: 'P', impronta: 'I', seme: 'S', pickle: 'K', chiavePickle: 'C' };
const sincronia = (bundle) => sincronizzaDaBackup({
  username: 'bob', token: 't', chiave: 'passphrase',
  api: { downloadKeyBackup: async () => ({ kdf_iterations: 3 }) },
  olm: { decryptBackupBundle: async () => bundle },
  importaDati: async () => {}, leggiDato: async () => ({}),
});

describe('chiavi1 - chiave principale dalla sincronizzazione del backup', () => {
  beforeEach(() => _azzeraSincronia());

  it('la sincronizzazione restituisce la chiave principale del backup', async () => {
    const esito = await sincronia({ username: 'bob', datiPersonali: {}, chiavePrincipale: principale });
    expect(esito.esito).toBe('sincronizzato');
    expect(esito.principale).toEqual(principale);
  });

  it('backup senza chiave principale: nessun campo in piu\'', async () => {
    const esito = await sincronia({ username: 'bob', datiPersonali: {} });
    expect(esito.esito).toBe('sincronizzato');
    expect('principale' in esito).toBe(false);
  });

  it('collegamenti in App.jsx: adozione dalla sincronia, nuovi tentativi, backup dopo la firma, dispositivo prima delle OTK', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('esito.principale && !improntaPrincipale(currentUsername)');
    expect(app).toContain('const ATTESE_PRINCIPALE_MS = [15000, 30000, 60000, 120000, 300000];');
    expect(app).toContain('questo dispositivo aspetta la chiave principale');
    expect(app).toContain('backupDopoFirma = true;');
    const otk = app.indexOf('const otks = olmService.generateAndGetOTKs(account, username, 50);');
    const prima = app.lastIndexOf('await apiService.uploadIdentityKey(olmService.getCurve25519Key(account), token, olmService.getOrCreateDeviceId());', otk);
    expect(otk).toBeGreaterThan(-1);
    expect(prima).toBeGreaterThan(app.indexOf('const uploadInitialOTKs = async'));
  });
});
