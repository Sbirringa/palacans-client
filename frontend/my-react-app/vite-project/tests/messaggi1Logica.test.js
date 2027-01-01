// tests/messaggi1Logica.test.js  [palacan-messaggi1] [palacan-allegati1]
//
// Modifica ed eliminazione dei messaggi; invio, scarico e registrazione degli allegati. Cifratura vera, server e microfono finti.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { Blob as BlobNode } from 'node:buffer';

const archivio = new Map();
vi.mock('../src/utils/cronologiaLocale', () => ({
  leggiDato: async (io, voce) => archivio.get(`${io}|${voce}`) ?? null,
  salvaDato: async (io, voce, v) => { archivio.set(`${io}|${voce}`, structuredClone(v)); return true; },
}));
vi.mock('../src/apiService', () => ({
  API_URL: 'https://api.prova',
  fetchWithAuth: vi.fn(),
  testataFile: async () => ({ stanza: 's1', testa: { 'X-Palacan-Room-Token': 'g' }, conAccesso: false }),
}));

const S = await import('../src/utils/segretoElimina');
const M = await import('../src/utils/modifiche');
const F = await import('../src/utils/invioFile');
const V = await import('../src/utils/registraVoce');
const P = await import('../src/utils/preparaAllegati');
const D = await import('../src/utils/datiPersonali');

beforeAll(() => {
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(() => { archivio.clear(); M.dimenticaModifiche(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('segreto per eliminare', () => {
  it('sempre lo stesso per lo stesso messaggio, diverso per ognuno; anche con due richieste insieme', async () => {
    const [a, b] = await Promise.all([S.segretoPer('anna', 'm1'), S.segretoPer('anna', 'm1')]);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toBe(a);
    expect(await S.segretoPer('anna', 'm2')).not.toBe(a);
    expect(await S.segretoPer('bruno', 'm1')).not.toBe(a);
  });
  it('dal PC si elimina cio\' che ha scritto il telefono: il segreto passa dal backup, senza perdere quello che c\'era', async () => {
    const telefono = await S.segretoPer('anna', 'dal-telefono');
    const backup = await D.esportaDatiPersonali('anna');
    archivio.clear();
    const pc = await S.segretoPer('anna', 'dal-pc');  // il PC ne aveva gia' creato uno suo
    expect(await S.segretiPossibili('anna', 'dal-telefono')).not.toContain(telefono);
    await D.importaDatiPersonali('anna', backup);
    expect(await S.segretiPossibili('anna', 'dal-telefono')).toContain(telefono);
    expect(await S.segretiPossibili('anna', 'dal-pc')).toContain(pc);
  });
});

describe('modifiche', () => {
  const nato = Date.parse('2026-12-31T10:00:00Z');
  const msg = (altro = {}) => ({ id: 'm1', client_msg_id: 'c1', sender: 'anna', type: 'self', text: 'ciaoo', created_at: new Date(nato).toISOString(), ...altro });
  const cambia = (altro = {}) => M.applicaModifica({ roomId: 's', bersaglio: 'm1', autore: 'anna', nuovo: 'ciao', ordine: nato + 60000, ...altro });

  it('l\'autore corregge; vince l\'ultima, anche se arriva prima', () => {
    cambia({ nuovo: 'terza', ordine: nato + 3000 });
    cambia({ nuovo: 'seconda', ordine: nato + 2000 });
    const [m] = M.conModifiche('s', [msg()]);
    expect(m).toMatchObject({ text: 'terza', modificato: true });
  });
  it('un altro non puo\' cambiare le parole di qualcuno', () => {
    cambia({ autore: 'mallory', nuovo: 'ti devo 1000 euro' });
    const uno = [msg()];
    expect(M.conModifiche('s', uno)).toBe(uno);
  });
  it('dopo 24 ore non vale, nemmeno con un\'app modificata; ne\' con un\'ora di prima del messaggio', () => {
    for (const ordine of [nato + 25 * 3600e3, nato - 3600e3, NaN]) {
      M.dimenticaModifiche();
      cambia({ ordine });
      expect(M.conModifiche('s', [msg()])[0].text).toBe('ciaoo');
    }
    expect(M.modificabile(msg(), nato + 23 * 3600e3)).toBe(true);
    expect(M.modificabile(msg(), nato + 25 * 3600e3)).toBe(false);
  });
  it('non si modificano: messaggi di altri, vocali, chiamate, eliminati; un testo non diventa vuoto', () => {
    const ora = nato + 1000;
    for (const m of [msg({ type: 'peer' }), msg({ failed: true }), msg({ eliminato: true }), msg({ text: '📞 Chiamata' }), msg({ allegati: { voci: [{ voce: true }] } })]) expect(M.modificabile(m, ora)).toBe(false);
    cambia({ nuovo: '   ' });
    expect(M.conModifiche('s', [msg()])[0].text).toBe('ciaoo');
  });
  it('con una foto cambia la didascalia, non la foto', () => {
    cambia({ nuovo: 'nuova' });
    const allegati = { v: 1, dida: 'vecchia', voci: [{ id: 'x' }] };
    expect(M.conModifiche('s', [msg({ allegati })])[0].allegati).toEqual({ ...allegati, dida: 'nuova' });
  });
  it('si salvano e si ritrovano; un messaggio scaduto o eliminato porta via anche le sue modifiche', () => {
    cambia();
    const dati = structuredClone(M.esportaModifiche('s'));
    M.dimenticaModifiche();
    expect(M.importaModifiche('s', dati)).toBe(1);
    expect(M.conModifiche('s', [msg()])[0].text).toBe('ciao');
    expect(M.togliModificheDi('s', ['m1'])).toBe(1);
    expect(JSON.stringify(M.esportaModifiche('s'))).toBe('{}');
  });
});

describe('invio dei file', () => {
  let server;
  beforeEach(() => {
    server = { pezzi: new Map(), prenotato: null, guasti: 0, eliminati: 0 };
    vi.stubGlobal('Blob', BlobNode);
    vi.stubGlobal('fetch', vi.fn(async (url, o = {}) => {
      if (o.method === 'POST') { server.prenotato = JSON.parse(o.body); return { ok: true, status: 201 }; }
      if (o.method === 'DELETE') { server.eliminati += 1; return { ok: true, status: 200 }; }
      const b = server.pezzi.get(Number(/pezzi\/(\d+)/.exec(url)[1]));
      return b ? { ok: true, status: 200, arrayBuffer: async () => b.slice().buffer } : { ok: false, status: 404, json: async () => ({}) };
    }));
    vi.stubGlobal('XMLHttpRequest', class {
      upload = {};
      open(m, url) { this.i = Number(/pezzi\/(\d+)/.exec(url)[1]); }
      setRequestHeader() {}
      abort() { this.fermo = true; this.onabort(); }
      send(b) {
        this.upload.onprogress({ loaded: b.length / 2 });
        setTimeout(() => {
          if (this.fermo) return;
          if (server.guasti > 0) { server.guasti -= 1; server.ultimo = b; this.onerror(); return; }
          if (server.ultimo) { server.uguale = server.ultimo === b; server.ultimo = null; }
          server.pezzi.set(this.i, b); this.status = 200; this.onload();
        }, 5);
      }
    });
  });
  const byte = (n) => new Uint8Array(n).map((_, i) => (i * 31) % 251);

  it('andata e ritorno con percentuale che sale fino a 1; al server mai il codice', async () => {
    const dati = byte(5 * 1024 * 1024);
    const passi = [];
    const v = await F.inviaFile({ blob: new Blob([dati]), roomId: 's', token: 't', io: 'anna', avanza: (p) => passi.push(p) });
    expect(passi.every((p, i) => i === 0 || p >= passi[i - 1])).toBe(true);
    expect(passi.at(-1)).toBe(1);
    expect(passi.length).toBeGreaterThan(3);
    expect(JSON.stringify(server.prenotato)).not.toContain(v.id);
    expect(server.prenotato.byte).toBe([...server.pezzi.values()].reduce((n, p) => n + p.length, 0));
    const b = await F.scaricaFile({ voce: { ...v, tipo: 'image/jpeg' }, roomId: 's', token: 't' });
    expect(Buffer.compare(Buffer.from(await b.arrayBuffer()), Buffer.from(dati))).toBe(0);
  });
  it('la rete cade: ripete lo stesso identico pezzo e arriva in fondo', async () => {
    server.guasti = 2;
    const v = await F.inviaFile({ blob: new Blob([byte(1000)]), roomId: 's', token: 't', io: 'anna', attese: [1, 1, 1] });
    expect(server.uguale).toBe(true);
    await expect(F.scaricaFile({ voce: v, roomId: 's', token: 't' })).resolves.toBeTruthy();
  });
  it('annullato a meta\': si ferma e non lascia resti', async () => {
    const c = new AbortController();
    const lavoro = F.inviaFile({ blob: new Blob([byte(1000)]), roomId: 's', token: 't', io: 'anna', segnale: c.signal, avanza: () => c.abort() });
    await expect(lavoro).rejects.toMatchObject({ codice: 'annullato' });
    expect(server.eliminati).toBe(1);
  });
  it('un file alterato dal server non si apre e non si riprova all\'infinito', async () => {
    const v = await F.inviaFile({ blob: new Blob([byte(1000)]), roomId: 's', token: 't', io: 'anna' });
    server.pezzi.get(0)[100] ^= 1;
    await expect(F.scaricaFile({ voce: v, roomId: 's', token: 't' })).rejects.toMatchObject({ name: 'FileNonIntegro' });
  });
});

describe('scelta dei file', () => {
  const f = (name, type, mb) => ({ name, type, size: mb * P.MB });
  it('limiti: 25 e 50 MB nei Free, 100 nelle aziende, al massimo 10 alla volta', () => {
    const files = [f('a.jpg', 'image/jpeg', 24), f('b.pdf', 'application/pdf', 26), f('c.mp4', 'video/mp4', 49), f('d.mp4', 'video/mp4', 51), f('e', '', 0)];
    const free = P.scegli(files);
    expect(free.buoni.map((x) => x.name)).toEqual(['a.jpg', 'c.mp4']);
    expect(free.scartati.map((x) => [x.nome, x.motivo, x.limiteMb])).toEqual([['b.pdf', 'grande', 25], ['d.mp4', 'grande', 50], ['e', 'vuoto', undefined]]);
    expect(P.scegli(files, { azienda: true }).buoni).toHaveLength(4);
    expect(P.scegli(Array(12).fill(files[0])).scartati).toHaveLength(2);
    expect(P.dentro(4000, 3000, 2048)).toEqual({ larga: 2048, alta: 1536 });
    expect(P.dentro(100, 50, 2048)).toEqual({ larga: 100, alta: 50 });
  });
});

describe('messaggio vocale', () => {
  let reg; let spenta;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    spenta = 0;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { spenta += 1; } }], getAudioTracks: () => [] }) } });
    vi.stubGlobal('MediaRecorder', class {
      static isTypeSupported = (t) => t.startsWith('audio/mp4');
      constructor(_, o) { this.mimeType = o.mimeType; this.state = 'inactive'; reg = this; }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; this.ondataavailable({ data: new BlobNode(['x']) }); this.onstop(); }
    });
    vi.stubGlobal('Blob', BlobNode);
  });
  it('a 60 secondi si ferma e parte da solo, una volta sola', async () => {
    const finito = vi.fn();
    const secondi = vi.fn();
    await V.registraVoce({ finito, secondi });
    vi.advanceTimersByTime(61000);
    expect(finito).toHaveBeenCalledTimes(1);
    expect(finito.mock.calls[0][0]).toMatchObject({ secondi: 60 });
    expect(finito.mock.calls[0][0].blob.type).toBe('audio/mp4');
    expect(spenta).toBe(1);
  });
  it('cestino, tocco per errore o microfono tolto da una chiamata: non parte niente', async () => {
    for (const fine of [(r) => { vi.advanceTimersByTime(5000); r.annulla(); }, (r) => { vi.advanceTimersByTime(300); r.invia(); }, () => { vi.advanceTimersByTime(5000); reg.stop(); }]) {
      const finito = vi.fn();
      fine(await V.registraVoce({ finito }));
      expect(finito).toHaveBeenCalledTimes(1);
      expect(finito).toHaveBeenCalledWith(null);
    }
    expect(spenta).toBe(3);
  });
});

describe('App.jsx', () => {
  const app = readFileSync('src/App.jsx', 'utf8').replace(/\r/g, '');
  it('una modifica si accetta solo con l\'autore verificato dalla chiave, dopo tutti i controlli', () => {
    const i = app.indexOf("parsed.tipo === 'modifica') {");
    expect(app.slice(i, i + 400)).toContain('autore: verificaMittente.mittente');
    expect(i).toBeGreaterThan(app.indexOf('await mittenteGarantito({'));
  });
  it('nelle aziende il messaggio parte con l\'impronta per eliminarlo; un errore non resta muto', () => {
    expect(app.match(/improntaElimina: segreto/g)).toHaveLength(2);
    expect(app).toContain("motivo = 'elimina_spenta'");
  });
});
