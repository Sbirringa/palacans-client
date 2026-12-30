// tests/colore3Chiuso.test.js  [palacan-colore3]
//
// Il colore scelto dall'azienda arriva al server solo chiuso con la chiave dell'azienda (cifratura vera, server finto).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const s = vi.hoisted(() => ({ dati: {}, colore: null, chiuso: null, inviati: [] }));
vi.mock('../src/secureStorage', async (originale) => {
  const vero = await originale().catch(() => ({}));
  return { ...vero, getSecureItem: async (k) => s.dati[k] ?? null, setSecureItem: async (k, v) => { s.dati[k] = v; } };
});
import * as api from '../src/apiService';
import * as C from '../src/utils/chiaveAzienda';
import { coloreAzienda, useColoreAzienda, _azzeraColore } from '../src/utils/coloreAzienda';

const archivio = new Map();
const chiave = C.generaChiave();
const daiChiave = async (io = 'd-1', az = 'az1', k = chiave) => archivio.set(io, { [az]: { chiave: k, impronta: await C.improntaDi(k) } });

beforeEach(() => {
  localStorage.clear(); _azzeraColore(); archivio.clear();
  Object.assign(s, { dati: { username: 'd-1', workspace_id: 'az1' }, colore: 'pesca', chiuso: null, inviati: [] });
  C._usaDipendenzeChiave({ archivio: { leggiDato: async (io) => archivio.get(io) || null, salvaDato: async () => true } });
  vi.stubGlobal('fetch', async (u, o = {}) => {
    if (o.method === 'PUT') {
      const corpo = JSON.parse(o.body); s.inviati.push(corpo);
      if (!(corpo.solo_se_manca && s.chiuso)) s.chiuso = corpo.colore_chiuso;
      s.colore = null;
    }
    return new Response(JSON.stringify({ colore: s.chiuso ? null : s.colore, colore_chiuso: s.chiuso }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('[palacan-colore3] colore chiuso', () => {
  it('al server non arriva mai in chiaro, e la lunghezza e\' sempre la stessa', async () => {
    await daiChiave();
    for (const c of ['lime', 'glicine', '#CC1F5E']) {
      await api.impostaColoreAzienda(c, 't');
      expect(await api.getColoreAzienda('t')).toEqual({ colore: c });
    }
    expect(JSON.stringify(s.inviati)).not.toMatch(/lime|glicine|CC1F5E/i);
    expect(new Set(s.inviati.map((x) => x.colore_chiuso.length)).size).toBe(1);
    expect(s.inviati.every((x) => C.eNomeCifrato(x.colore_chiuso))).toBe(true);
  });

  it('senza la chiave non si salva niente e non si inventa niente', async () => {
    await expect(api.impostaColoreAzienda('lime', 't')).rejects.toThrow('chiave_azienda_mancante');
    expect(s.inviati).toEqual([]);
    expect(await api.getColoreAzienda('t')).toEqual({ colore: 'pesca' });  // quello di partenza
    await daiChiave(); await api.impostaColoreAzienda('lime', 't'); archivio.clear();
    expect(await api.getColoreAzienda('t')).toEqual({ daAprire: true });
    await daiChiave('d-1', 'az1', C.generaChiave());  // chiave di un'altra azienda
    expect(await api.getColoreAzienda('t')).toEqual({ daAprire: true });
  });

  it('il colore ancora in chiaro si chiude una volta sola e non copre una scelta gia\' fatta', async () => {
    await daiChiave();
    await api.chiudiColoreInChiaro('t');
    expect(s.colore).toBeNull();
    expect(await api.getColoreAzienda('t')).toEqual({ colore: 'pesca' });
    await api.chiudiColoreInChiaro('t');
    expect(s.inviati).toHaveLength(1);
    expect(s.inviati[0].solo_se_manca).toBe(true);
  });

  it('dipendente nuovo: appena arriva la chiave il colore si apre, senza aspettare', async () => {
    await daiChiave(); await api.impostaColoreAzienda('#8B3FD9', 't'); archivio.clear();
    await act(async () => { renderHook(() => useColoreAzienda('t', api.getColoreAzienda)); await new Promise((r) => setTimeout(r, 60)); });
    expect(coloreAzienda()).toBe('acqua');
    await daiChiave();
    await act(async () => { window.dispatchEvent(new CustomEvent('palacan:colore-leggibile')); await new Promise((r) => setTimeout(r, 60)); });
    expect(coloreAzienda()).toBe('#8B3FD9');
  });
});
