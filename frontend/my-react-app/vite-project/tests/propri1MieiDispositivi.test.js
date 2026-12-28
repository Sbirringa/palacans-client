// tests/propri1MieiDispositivi.test.js  [palacan-propri1]
//
// La chiave di stanza dei miei messaggi va ai miei ALTRI dispositivi attivi e firmati dalla mia chiave principale, e da me
// si accetta solo da loro: mai da questo stesso dispositivo, mai da uno non firmato, mai da una chiave sconosciuta.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/apiService', () => ({ getDispositiviDi: vi.fn() }));
vi.mock('../src/utils/fiduciaContatti', () => ({ ammessoDaChiavePrincipale: vi.fn() }));
import * as apiService from '../src/apiService';
import { ammessoDaChiavePrincipale } from '../src/utils/fiduciaContatti';
import { mieiAltriDispositiviFirmati, eMioAltroDispositivo, _azzeraMieiDispositivi } from '../src/utils/mieiDispositivi';

const BUNDLES = [
  { device_id: 'pc', identity_key: 'CURVA_PC' },
  { device_id: 'tel', identity_key: 'CURVA_TEL' },
  { device_id: 'tablet', identity_key: 'CURVA_TABLET' },  // non firmato
  { device_id: 'senza-chiave' },
];
const QUI = { mio: 'pc', miaChiave: 'CURVA_PC' };
const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

beforeEach(() => {
  _azzeraMieiDispositivi();
  apiService.getDispositiviDi.mockReset();
  apiService.getDispositiviDi.mockResolvedValue(BUNDLES);
  ammessoDaChiavePrincipale.mockReset();
  ammessoDaChiavePrincipale.mockImplementation(async ({ bundle }) => bundle.device_id !== 'tablet');
});

describe('propri1 - i miei altri dispositivi firmati', () => {
  it('solo gli ALTRI, solo i firmati, ciascuno con la sua chiave', async () => {
    const m = await mieiAltriDispositiviFirmati('bob', 't', QUI);
    expect([...m.entries()]).toEqual([['tel', 'CURVA_TEL']]);
    expect(ammessoDaChiavePrincipale).toHaveBeenCalledWith(expect.objectContaining({ io: 'bob', utente: 'bob' }));
  });

  it('questo dispositivo resta fuori anche se il server lo desse con un altro id (stessa chiave)', async () => {
    const m = await mieiAltriDispositiviFirmati('bob', 't', { mio: 'x', miaChiave: 'CURVA_TEL' });
    expect([...m.keys()]).toEqual(['pc']);
  });

  it('server giu\', verifica che fallisce, "true" che non e\' true, dati mancanti: nessun dispositivo, mai un errore', async () => {
    apiService.getDispositiviDi.mockRejectedValueOnce(new Error('giu'));
    expect((await mieiAltriDispositiviFirmati('bob', 't', QUI)).size).toBe(0);
    ammessoDaChiavePrincipale.mockRejectedValue(new Error('rotta'));
    expect((await mieiAltriDispositiviFirmati('bob', 't', QUI)).size).toBe(0);
    _azzeraMieiDispositivi();
    ammessoDaChiavePrincipale.mockResolvedValue('true');
    expect((await mieiAltriDispositiviFirmati('bob', 't', QUI)).size).toBe(0);
    expect((await mieiAltriDispositiviFirmati('', 't', QUI)).size).toBe(0);
    expect((await mieiAltriDispositiviFirmati('bob', null, QUI)).size).toBe(0);
    apiService.getDispositiviDi.mockResolvedValue({ non: 'un elenco' });
    _azzeraMieiDispositivi();
    expect((await mieiAltriDispositiviFirmati('bob', 't', QUI)).size).toBe(0);
  });

  it('l\'elenco si ricorda 30 secondi, poi si rilegge', async () => {
    await mieiAltriDispositiviFirmati('bob', 't', { ...QUI, ora: 1000 });
    await mieiAltriDispositiviFirmati('bob', 't', { ...QUI, ora: 20000 });
    expect(apiService.getDispositiviDi).toHaveBeenCalledTimes(1);
    await mieiAltriDispositiviFirmati('bob', 't', { ...QUI, ora: 40000 });
    expect(apiService.getDispositiviDi).toHaveBeenCalledTimes(2);
  });

  it('eMioAltroDispositivo: un mio altro firmato si\'; la mia chiave, un non firmato, uno sconosciuto no', async () => {
    expect(await eMioAltroDispositivo('bob', 't', 'CURVA_TEL', QUI)).toBe(true);
    expect(await eMioAltroDispositivo('bob', 't', 'CURVA_PC', QUI)).toBe(false);
    expect(await eMioAltroDispositivo('bob', 't', 'CURVA_TABLET', QUI)).toBe(false);
    expect(await eMioAltroDispositivo('bob', 't', 'CURVA_DI_MALLORY', QUI)).toBe(false);
    expect(await eMioAltroDispositivo('bob', 't', null, QUI)).toBe(false);
  });

  it('un dispositivo appena aggiunto (non ancora nell\'elenco ricordato) si trova rileggendo una volta', async () => {
    await mieiAltriDispositiviFirmati('bob', 't', QUI);
    apiService.getDispositiviDi.mockResolvedValue([...BUNDLES, { device_id: 'nuovo', identity_key: 'CURVA_NUOVO' }]);
    expect(await eMioAltroDispositivo('bob', 't', 'CURVA_NUOVO', QUI)).toBe(true);
  });
});

describe('propri1 - collegamenti nel codice', () => {
  it('App: chiave ai miei altri dispositivi; da me solo la chiave di stanza, controllata PRIMA di decifrare', () => {
    const app = leggi('src/App.jsx');
    expect(app).toContain("if (!senderUsername || (senderUsername === username && eventType !== 'm.room_key')) return;");
    const ramo = app.indexOf('const daMioDispositivo = senderUsername === username;');
    const controllo = app.indexOf('if (daMioDispositivo && !(await eMioAltroDispositivo(', ramo);
    const decifra = app.indexOf('const result = await olmService.decryptOlmEvent({', ramo);
    expect(ramo).toBeGreaterThan(0);
    expect(controllo).toBeGreaterThan(ramo);
    expect(decifra).toBeGreaterThan(controllo);
    expect(app).toContain("verifica: daMioDispositivo ? 'propria' :");
    expect(app).toContain('dispositiviPropri: mieiAltri,');
    expect(app).toContain("type: verificaMittente.mittente === username ? 'self' : 'peer',");
    expect(app).not.toContain('if (!anonimo && (!senderUsername || senderUsername === username)) return;');
    // la condivisione verso di me sta PRIMA del giro sugli altri utenti
    expect(app.indexOf('dispositiviPropri: mieiAltri,')).toBeLessThan(app.indexOf('for (const peer of peers) {'));
  });

  it('olmService: verso di me solo l\'elenco firmato, mai il ripiego sul bundle singolo', () => {
    const olm = leggi('src/olmService.js');
    expect(olm).toContain('async function bundlesPropri(');
    expect(olm).toContain('if (versoMe && (!(dispositiviPropri instanceof Map) || dispositiviPropri.size === 0)) return [];');
    expect(olm).toContain("    if (!deviceBundles || deviceBundles.length === 0) return [];\n  } else if (deviceBundles && (deviceBundles.length > 0 || deviceBundles.principale)) {");  // [palacan-consumo1]
  });

  it('busteSigillate: "da me" anche chiavi di stanza e richieste gestite; inviti mai; nessuna chiave usa e getta consumata', () => {
    const buste = leggi('src/utils/busteSigillate.js');
    expect(buste).toContain("TIPI_DA_ME.add('m.room_key');");
    expect(buste).toContain("TIPI_DA_ME.add('palacan.contatto');");
    expect(buste).not.toMatch(/TIPI_DA_ME\.add\('palacan\.(invito|ingresso|sessione_rotta)'\)/);
    expect(buste).toContain('export async function inviaContattoAiMieiDispositivi(');
    expect(leggi('src/utils/mieiDispositivi.js')).not.toContain('getDeviceBundles');
  });
});
