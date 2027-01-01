// tests/app70SpazioFinito.test.js  [palacan-app70]
// Spazio finito o archivio spento: si dice subito, senza riprovare. Un guasto passeggero invece si riprova.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/apiService', () => ({ API_URL: 'http://prova', fetchWithAuth: vi.fn(), testataFile: async () => ({ stanza: 'r1', testa: { 'X-Palacan-Room-Token': 'g' }, conAccesso: false }) }));
vi.mock('../src/utils/segretoElimina', () => ({ improntaSegreto: async (x) => `h${x}`, segretiPossibili: async () => [], segretoPer: async () => 's' }));
vi.mock('../src/utils/archivioFile', () => ({ leggiPezzo: async () => null, salvaPezzo: async () => true, togliPezzi: async () => true }));
const { inviaFile } = await import('../src/utils/invioFile');

const rispondi = (stato, code) => vi.fn(async () => new Response(JSON.stringify({ detail: { code } }), { status: stato }));
const manda = () => inviaFile({ blob: new Blob([new Uint8Array(100)]), roomId: 'r1', token: 't', io: 'anna', attese: [1, 1, 1] });
afterEach(() => vi.unstubAllGlobals());

describe('invio di un file rifiutato', () => {
  it.each([[507, 'spazio_finito'], [507, 'spazio_azienda_finito'], [503, 'file_spenti'], [413, 'file_troppo_grande']])('%i %s: una sola richiesta, motivo chiaro', async (stato, code) => {
    const f = rispondi(stato, code);
    vi.stubGlobal('fetch', f);
    await expect(manda()).rejects.toMatchObject({ codice: code, stato });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('503 passeggero: riprova', async () => {
    const f = rispondi(503);
    vi.stubGlobal('fetch', f);
    await expect(manda()).rejects.toMatchObject({ stato: 503 });
    expect(f).toHaveBeenCalledTimes(4);
  });
});
