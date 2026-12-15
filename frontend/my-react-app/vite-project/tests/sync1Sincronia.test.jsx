// tests/sync1Sincronia.test.jsx  [palacan-sync1]
//
// L'elenco delle chat si sincronizza tra i dispositivi tramite il backup cifrato (prima arrivava solo al ripristino).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';

const salvataggio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({
  salvaDato: vi.fn(async (utente, voce, dati) => { salvataggio.set(`${utente}:${voce}`, JSON.parse(JSON.stringify(dati))); }),
  leggiDato: vi.fn(async (utente, voce) => salvataggio.get(`${utente}:${voce}`) ?? null),
}));
vi.mock('../src/apiService', () => ({ getMyDevices: vi.fn(), revokeDevice: vi.fn() }));
vi.mock('../src/olmService', async (originale) => ({ ...(await originale()), getOrCreateDeviceId: () => 'mio' }));
const tStabile = (key, fallback) => fallback || key;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: tStabile }) }));

const { sincronizzaDaBackup, _azzeraSincronia, INTERVALLO_MINIMO_MS } = await import('../src/utils/sincroniaBackup');
const { importaDatiPersonali } = await import('../src/utils/datiPersonali');
const { leggiDato } = await import('../src/utils/cronologiaLocale');
const { codiceDispositivo, default: DeviceManagementPanel } = await import('../src/components/DeviceManagementPanel.jsx');
const apiPannello = await import('../src/apiService');

const CHIAVE = { salt: 's', key: 'k' };
const backup = (dati, extra = {}) => ({
  api: { downloadKeyBackup: vi.fn(async () => ({ salt: 's', kdf_iterations: 3, ciphertext: 'x', ...extra })) },
  olm: { decryptBackupBundle: vi.fn(async () => ({ username: 'prova_y', datiPersonali: dati })) },
});
const base = (o) => ({ username: 'prova_y', token: 't', chiave: CHIAVE, importaDati: importaDatiPersonali, leggiDato, ...o });

describe('sync1 - elenco delle chat dal backup', () => {
  beforeEach(() => { salvataggio.clear(); _azzeraSincronia(); });

  it('il caso del 9 dicembre: 5 chat nel backup, 0 sul telefono -> arrivano tutte', async () => {
    const elenco = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((id) => [id, { privata: true }]));
    const r = await sincronizzaDaBackup(base(backup({ elenco_stanze: elenco, segreti_stanze: { a: { segreto: 'x', confermato: true } } })));
    expect(r.esito).toBe('sincronizzato');
    expect(r.nuove).toBe(5);
    expect(Object.keys(await leggiDato('prova_y', 'elenco_stanze'))).toHaveLength(5);
    expect(r.riassunto).toContain('chat=5');
  });

  it('unisce, non toglie: le chat del dispositivo restano e a parita\' vince il dispositivo', async () => {
    salvataggio.set('prova_y:elenco_stanze', { mia: { privata: true, preferita: true }, a: { privata: true, preferita: true } });
    const r = await sincronizzaDaBackup(base(backup({ elenco_stanze: { a: { privata: true, preferita: false }, b: { privata: true } } })));
    expect(r.nuove).toBe(1);
    const dopo = await leggiDato('prova_y', 'elenco_stanze');
    expect(Object.keys(dopo).sort()).toEqual(['a', 'b', 'mia']);
    expect(dopo.a.preferita).toBe(true);
  });

  it('senza chiave del backup non scarica niente', async () => {
    const b = backup({});
    expect((await sincronizzaDaBackup(base({ ...b, chiave: null }))).esito).toBe('nessuna_chiave');
    expect(b.api.downloadKeyBackup).not.toHaveBeenCalled();
  });

  it('al massimo una volta al minuto (il server ne permette 10 ogni 5 minuti)', async () => {
    const b = backup({});
    await sincronizzaDaBackup(base({ ...b, adesso: 1_000_000 }));
    expect((await sincronizzaDaBackup(base({ ...b, adesso: 1_000_000 + 1000 }))).esito).toBe('presto');
    expect((await sincronizzaDaBackup(base({ ...b, adesso: 1_000_000 + INTERVALLO_MINIMO_MS }))).esito).toBe('sincronizzato');
    expect(b.api.downloadKeyBackup).toHaveBeenCalledTimes(2);
  });

  it('backup di un altro utente, formato vecchio, assente o illeggibile: niente importato, mai un errore', async () => {
    const altro = backup({ elenco_stanze: { z: {} } });
    altro.olm.decryptBackupBundle = vi.fn(async () => ({ username: 'qualcun_altro', datiPersonali: { elenco_stanze: { z: {} } } }));
    expect((await sincronizzaDaBackup(base(altro))).esito).toBe('utente');
    _azzeraSincronia();
    expect((await sincronizzaDaBackup(base(backup({}, { kdf_iterations: 100000 })))).esito).toBe('vecchio_formato');
    _azzeraSincronia();
    expect((await sincronizzaDaBackup(base({ api: { downloadKeyBackup: async () => null }, olm: {} }))).esito).toBe('nessun_backup');
    _azzeraSincronia();
    const rotto = backup({});
    rotto.olm.decryptBackupBundle = vi.fn(async () => { throw new Error('no'); });
    expect((await sincronizzaDaBackup(base(rotto))).esito).toBe('errore');
    expect(salvataggio.has('prova_y:elenco_stanze')).toBe(false);
  });

  it('App: sincronizza all\'avvio, ogni 5 minuti e quando l\'app torna in primo piano; poi rilegge elenco, nomi e segreti', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain("import { sincronizzaDaBackup } from './utils/sincroniaBackup';");
    expect(app).toContain('const esito = await sincronizzaDaBackup({');
    expect(app).toContain("setInterval(() => { if (document.visibilityState === 'visible') sincronizza(); }, 5 * 60 * 1000)");  // [palacan-d3sonno] solo con l'app visibile
    expect(app).toContain("document.addEventListener('visibilitychange', suVisibile);");
    expect(app).toContain("diagnostica(`[DIAG] sincronizzazione dal backup:");
  });
});

describe('sync1 - codice diverso per ogni dispositivo', () => {
  it('dal suo identificativo (i dispositivi ripristinati hanno la stessa chiave: l\'impronta era uguale per tutti)', () => {
    expect(codiceDispositivo('3f9a21c0-1111-4111-8111-111111111111')).toBe('3F9A 21C0');
    expect(codiceDispositivo('d905cee7-2222-4222-8222-222222222222')).toBe('D905 CEE7');
    expect(codiceDispositivo('')).toBeNull();
  });

  it('il pannello mostra "Codice" e due dispositivi con la stessa chiave hanno codici diversi', async () => {
    apiPannello.getMyDevices.mockResolvedValue([
      { id: 'r1', device_id: '3f9a21c0-1111-4111-8111-111111111111', identity_key: 'stessa', display_name: null, revoked_at: null },
      { id: 'r2', device_id: 'aa11bb22-1111-4111-8111-111111111111', identity_key: 'stessa', display_name: null, revoked_at: null },
    ]);
    render(<DeviceManagementPanel token="t" />);
    await waitFor(() => screen.getByText('Codice 3F9A 21C0'));
    expect(screen.getByText('Codice AA11 BB22')).toBeInTheDocument();
  });
});
