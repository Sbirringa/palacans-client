// tests/p6BusteDispositivo.test.js  [palacan-p6]
// Ogni copia di una busta dice per quale dispositivo del destinatario e' sigillata (solo se l'app lo sa), anche quando
// parte anonima: il server toglie le copie dei dispositivi revocati invece di tenerle in attesa per sempre.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spedisciAnonima } from '../src/utils/consegnaAnonima';

const aspetta = () => new Promise((ok) => setTimeout(ok, 0));
const busta = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=';
const messaggio = (altro = {}) => ({
  type: 'to_device', event_type: 'm.sealed', target_username: 'bea', content: { busta }, ...altro,
});

describe('[palacan-p6] dispositivo destinatario delle buste', () => {
  it('la busta anonima porta il dispositivo quando c\'e\'', async () => {
    const manda = vi.fn(async () => ({ ok: true }));
    const opzioni = { chiaveDi: () => 'a'.repeat(64), api: { mandaBustaAnonima: manda, leggiRicevuta: async () => true } };
    expect(spedisciAnonima(messaggio({ dispositivo: 'bea-telefono' }), () => {}, opzioni)).toBe(true);
    await aspetta();
    expect(manda).toHaveBeenCalledWith('bea', 'a'.repeat(64), busta, 'bea-telefono');
  });

  it('senza dispositivo la chiamata resta quella di prima', async () => {
    const manda = vi.fn(async () => ({ ok: true }));
    const opzioni = { chiaveDi: () => 'a'.repeat(64), api: { mandaBustaAnonima: manda, leggiRicevuta: async () => true } };
    spedisciAnonima(messaggio(), () => {}, opzioni);
    await aspetta();
    expect(manda).toHaveBeenCalledWith('bea', 'a'.repeat(64), busta);
    expect(manda.mock.calls[0]).toHaveLength(3);
  });

  it('chiavi di stanza e inviti indicano il dispositivo di ogni copia', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/utils/busteSigillate.js'), 'utf8');
    const volte = testo.split('...(chiavi.device_id ? { dispositivo: String(chiavi.device_id) } : {})').length - 1;
    expect(volte).toBe(2);
    const api = readFileSync(resolve(process.cwd(), 'src/apiService.js'), 'utf8');
    expect(api).toContain('export const mandaBustaAnonima = async (destinatario, chiave, busta, dispositivo = null) => {');
  });
});
