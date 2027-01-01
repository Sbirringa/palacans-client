// tests/allegati1Cifratura.test.js  [palacan-allegati1]
//
// Cifratura dei file: vera, con gli attacchi di un server disonesto o di chi manda allegati falsi.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { Blob as BlobNode } from 'node:buffer';
import * as A from '../src/utils/allegatiCifrati';
import * as M from '../src/utils/allegatiMessaggio';
import * as svc from '../src/olmService';
import Olm from '../src/crypto/olm.js';

beforeAll(async () => {
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  globalThis.Blob = BlobNode;
  await svc.initOlm();
});

const casuali = (n) => {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) webcrypto.getRandomValues(b.subarray(i, Math.min(i + 65536, n)));
  return b;
};
async function manda(byte) {
  const f = await A.preparaFile(new Blob([byte]));
  const pezzi = [];
  for (let i = 0; i < f.pezzi; i += 1) pezzi.push(await f.cifra(i));
  return { f, pezzi, radice: await f.radice() };
}
const apri = ({ f, pezzi, radice }, byte, altro = {}) => A.apriFile({ chiave: f.chiave, byte, radice, prendi: async (i) => pezzi[i], ...altro });
const uguali = async (blob, byte) => Buffer.compare(Buffer.from(await blob.arrayBuffer()), Buffer.from(byte)) === 0;

describe('[palacan-allegati1] cifratura', () => {
  it('andata e ritorno: 1 byte, al confine del pezzo e 9 MB', async () => {
    for (const n of [1, 65536, 65537, A.PEZZO - 1, A.PEZZO, A.PEZZO + 1, 9 * 1024 * 1024 + 7]) {
      const byte = casuali(n);
      const inviato = await manda(byte);
      expect(inviato.pezzi.every((p) => p.length <= A.PEZZO_CIFRATO)).toBe(true);
      expect(await uguali(await apri(inviato, n), byte)).toBe(true);
    }
  }, 60000);

  it('un bit cambiato, pezzi scambiati, ripetuti, tolti o di un altro file: non si apre', async () => {
    const n = 2 * A.PEZZO + 10;
    const buono = await manda(casuali(n));
    const altro = await manda(casuali(n));
    const p = buono.pezzi;
    const rotto = p[1].slice(); rotto[500] ^= 1;
    for (const pezzi of [[p[0], rotto, p[2]], [p[1], p[0], p[2]], [p[0], p[0], p[2]], [p[0], p[1]], [p[0], altro.pezzi[1], p[2]], [p[0], p[1], p[2].slice(0, -1)]]) {
      await expect(apri({ ...buono, pezzi }, n)).rejects.toBeInstanceOf(A.FileNonIntegro);
    }
    // spostato o ripetuto: lo ferma gia' il pezzo, non solo la radice alla fine
    for (const pezzi of [[p[1], p[0], p[2]], [p[0], p[0], p[2]]]) await expect(apri({ ...buono, pezzi }, n)).rejects.toThrow('un pezzo non si apre');
    await expect(apri({ ...buono, f: { chiave: A.nuovaChiave() } }, n)).rejects.toBeInstanceOf(A.FileNonIntegro);
  }, 60000);

  it('chi conosce la chiave non puo\' dare un file diverso da quello del messaggio (radice)', async () => {
    const f = await A.preparaFile(new Blob([casuali(100)]));
    await f.cifra(0);
    const radice = await f.radice();
    const falso = await A.preparaFile(new Blob([casuali(100)]), f.chiave);
    const pezzi = [await falso.cifra(0)];
    await expect(apri({ f, pezzi, radice }, 100)).rejects.toThrow('non e\' il file del messaggio');
  });

  it('riprovare un pezzo: nonce sempre nuovo, e vale l\'ultima versione', async () => {
    const byte = casuali(1000);
    const f = await A.preparaFile(new Blob([byte]));
    const primo = await f.cifra(0);
    const secondo = await f.cifra(0);
    expect(Buffer.from(primo.subarray(0, 12)).equals(Buffer.from(secondo.subarray(0, 12)))).toBe(false);
    const radice = await f.radice();
    expect(await uguali(await apri({ f, pezzi: [secondo], radice }, 1000), byte)).toBe(true);
    await expect(apri({ f, pezzi: [primo], radice }, 1000)).rejects.toBeInstanceOf(A.FileNonIntegro);
  });

  it('la grandezza vera non si vede: arrotondata, al massimo il 12% in piu\'', async () => {
    expect((await manda(casuali(10))).pezzi[0].length).toBe((await manda(casuali(60000))).pezzi[0].length);
    for (let n = 65537; n < 200 * 1024 * 1024; n = Math.floor(n * 1.37) + 1) {
      const g = A.grandezzaArrotondata(n);
      expect(g >= n && g <= n * 1.12).toBe(true);
      expect(A.grandezzaArrotondata(g)).toBe(g);
    }
    expect(A.grandezzaArrotondata(1000003)).toBe(A.grandezzaArrotondata(1000900));
    expect(A.grandezzaArrotondata(1000003)).toBeGreaterThan(1000900);
    for (const n of [0, -1, 1.5, NaN, undefined]) expect(() => A.grandezzaArrotondata(n)).toThrow();
  });
});

describe('[palacan-allegati1] dentro il messaggio', () => {
  const voce = (altro = {}) => ({ id: 'a'.repeat(64), k: A.inBase64(new Uint8Array(32).fill(7)), h: A.inBase64(new Uint8Array(32).fill(9)), byte: 5000, nome: 'foto.jpg', tipo: 'image/jpeg', ...altro });
  const leggi = (v, dida = '') => M.allegatiDelMessaggio({ text: 'x', allegati: { v: 1, dida, voci: [v] } })?.voci[0];

  it('viaggia con Megolm vero e torna uguale; senza allegati il contenuto e\' quello di prima', () => {
    const uscita = svc.getOrCreateOutboundGroupSession('anna_file', 'stanza-file');
    const s = uscita?.session || uscita;
    const allegati = M.allegatiDelMessaggio({ allegati: { v: 1, dida: 'Ecco', voci: [voce({ larga: 800, alta: 600 })] } });
    const chiave = s.session_key();
    const cifrato = svc.encryptGroupMessage(s, M.contenutoMessaggio({ text: M.testoAllegati(allegati), allegati }));
    expect(String(cifrato)).not.toContain('foto');
    const dentro = new Olm.InboundGroupSession();
    dentro.create(chiave);
    const letto = svc.safeParseOlmPayload(svc.decryptGroupMessage(dentro, cifrato).plaintext);
    expect(letto.text).toBe('📷 foto.jpg\nEcco');
    expect(M.allegatiDelMessaggio(letto)).toEqual(allegati);
    expect(M.contenutoMessaggio({ text: 'ciao' })).toEqual({ text: 'ciao' });
    expect(M.contenutoMessaggio({ text: 'ciao', replyTo: { id: 1 } })).toEqual({ text: 'ciao', replyTo: { id: 1 } });
  });

  it('dati falsi: scartati, senza rompere il messaggio', () => {
    for (const v of [null, 'x', [], voce({ id: '../../etc' }), voce({ k: 'corta' }), voce({ h: null }), voce({ byte: -1 }), voce({ byte: 1e12 }), voce({ byte: '5000' })]) expect(leggi(v)).toBeUndefined();
    for (const c of [null, 'ciao', {}, { allegati: 1 }, { allegati: { v: 2, voci: [voce()] } }, { allegati: { v: 1, voci: {} } }]) expect(M.allegatiDelMessaggio(c)).toBeUndefined();
    expect(M.allegatiDelMessaggio({ allegati: { v: 1, voci: Array(50).fill(voce()) } }).voci).toHaveLength(M.MAX_VOCI);
    expect(leggi(voce({ pezzi: 999, trucco: 1 }))).toMatchObject({ pezzi: 1 });
    expect(leggi(voce({ trucco: 1 })).trucco).toBeUndefined();
  });

  it('SVG e HTML non si aprono mai nella pagina, nemmeno se dicono di essere immagini', () => {
    for (const tipo of ['image/svg+xml', 'text/html', 'application/xhtml+xml', 'image/jpeg2', '']) expect(leggi(voce({ tipo }))).toMatchObject({ genere: 'file', tipo: 'application/octet-stream' });
    expect(leggi(voce({ mini: 'PHN2Zz4=' })).mini).toBeUndefined();
    expect(leggi(voce({ tipo: 'audio/webm;codecs=opus', secondi: 42.31, voce: true }))).toMatchObject({ genere: 'audio', secondi: 42.3, voce: true });
  });

  it('nomi ingannevoli ripuliti', () => {
    expect(M.nomePulito('fattura\u202efdp.exe')).toBe('fatturafdp.exe');
    expect(M.nomePulito('../../a\\b:c.txt')).toBe('_.._a_b_c.txt');
    expect(M.nomePulito('  \u200b ')).toBe('file');
    const lungo = M.nomePulito(`${'a'.repeat(300)}.pdf`);
    expect(lungo.length).toBe(120);
    expect(lungo.endsWith('.pdf')).toBe(true);
  });
});

describe('[palacan-allegati1] App.jsx', () => {
  const app = readFileSync('src/App.jsx', 'utf8').replace(/\r/g, '');
  it('ogni punto che ricostruisce un messaggio tiene gli allegati, sempre ricontrollati', () => {
    expect(app.match(/allegatiDelMessaggio\(/g)).toHaveLength(5);
    expect(app).not.toMatch(/allegati: (parsed|salvato|cachedEntry)/);
  });
  it('senza rete una risposta in coda non perde la citazione', () => {
    const pezzo = app.slice(app.indexOf('[palacan-chat-offline] server non raggiungibile'), app.indexOf('return aggiunti.length'));
    expect(pezzo).toContain('replyTo: salvato');
  });
});
