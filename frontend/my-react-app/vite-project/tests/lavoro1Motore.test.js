// tests/lavoro1Motore.test.js  [palacan-lavoro1]
//
// Lavoro dei reparti con Megolm e firme ed25519 VERI e un server finto che si comporta come backend/routes/lavoro.py.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import Olm from '../src/crypto/olm.js';

const server = vi.hoisted(() => ({ righe: [], chiavi: [], versione: 1, membri: new Set(), chi: null, chieste: 0 }));
vi.mock('../src/apiService', () => {
  const no = (status) => Object.assign(new Error(String(status)), { status });
  const dentro = () => { if (!server.membri.has(server.chi)) throw no(404); };
  return {
    getRoomUsers: async () => { dentro(); return [...server.membri].map((username) => ({ username })); },
    leggiLavoro: async (s, { dopo, chiaviDopo }) => {
      dentro(); server.chieste += 1;
      return { versione: server.versione, responsabile: false, righe: server.righe.filter((r) => r.seq > dopo), altre: false, gruppi: dopo ? [...new Set(server.righe.map((r) => r.gruppo))] : null, chiavi: server.chiavi.filter((c) => c.ordine > chiaviDopo) };
    },
    scriviLavoro: async (s, r) => { dentro(); if (!server.righe.some((x) => x.id === r.id)) server.righe.push({ ...r, seq: (server.righe.at(-1)?.seq || 0) + 1 }); return {}; },
    scriviChiaviLavoro: async (s, c) => { dentro(); if (c.versione !== server.versione) throw no(409); server.chiavi.push({ ...c, ordine: server.chiavi.length + 1 }); return {}; },
    eliminaLavoro: async (s, g, t, segreto) => { dentro(); server.segreto = segreto; server.righe = server.righe.filter((r) => r.gruppo !== g); },
  };
});
const gettoni = vi.hoisted(() => new Map());
vi.mock('../src/utils/gettoniAttivita', () => ({
  nuovoGettone: () => 'G'.repeat(43), improntaGettone: async () => 'f'.repeat(64),
  conservaGettoniAttivita: async (io, id, { modifica }) => { gettoni.set(`${io}|${id}`, modifica); return true; },
  gettoneAttivita: async ({ id }, uso, io) => gettoni.get(`${io}|${id}`) || null,
}));
const { aggiornaReparto, scriviFatto, eliminaDelTutto, impostaPonteLavoro, azzeraLavoro, apriRiga, chiudiRiga, leggiFatto, decidiMazzo, ATTESE } = await import('../src/utils/lavoro');
const { impostaFirmatario, imparaDaPayloadOlm, _azzeraFirmaAutore } = await import('../src/utils/firmaAutore');
const { registraCreatore } = await import('../src/utils/creatoriChiavi');

const S = '11111111-1111-4111-8111-111111111111';
const gente = {};
function persona(nome) {
  const conto = new Olm.Account(); conto.create();
  const k = JSON.parse(conto.identity_keys());
  gente[nome] = { nome, conto, ed: k.ed25519, curva: k.curve25519, sessioni: {}, fuori: null, versione: 0 };
  return gente[nome];
}
// La chiave della chat arriva solo ai membri di adesso, e cambia quando cambiano (come nell'app)
function chiudi(p) {
  if (!p.fuori || p.versione !== server.versione) {
    p.fuori = new Olm.OutboundGroupSession(); p.fuori.create(); p.versione = server.versione;
    p.iniziale = p.fuori.session_key();
  }
  for (const n of server.membri) {  // anche a un telefono nuovo, con la chiave iniziale: come ensureRoomKeyShared
    if (!gente[n].sessioni[p.fuori.session_id()]) {
      const e = new Olm.InboundGroupSession(); e.create(p.iniziale);
      gente[n].sessioni[p.fuori.session_id()] = e;
      registraCreatore(n, p.fuori.session_id(), { utente: p.nome, stanza: S, verifica: n === p.nome ? 'propria' : 'coerente' });
      if (n !== p.nome) imparaDaPayloadOlm(n, p.nome, p.curva, JSON.stringify({ chiavi_mittente: { utente: p.nome, curve25519: p.curva, ed25519: p.ed } }));
    }
  }
  return (contenuto) => p.fuori.encrypt(JSON.stringify(contenuto));
}
function come(nome) {
  const p = gente[nome]; server.chi = nome;
  impostaFirmatario({ io: nome, chiave: p.ed, curva: p.curva, firma: (t) => p.conto.sign(t) });
  impostaPonteLavoro({ chiudi: async (s, c) => chiudi(p)(c), sessioni: () => p.sessioni });
  return { io: nome, stanza: S, token: 't' };
}
const apri = (nome) => aggiornaReparto(come(nome));
const insisti = async (nome) => { let v; for (let i = 0; i <= ATTESE.length; i += 1) v = await apri(nome); return v; };
const scrivi = async (nome, t, d, gruppo = null) => { await apri(nome); return scriviFatto({ ...come(nome), gruppo, t, d }); };

beforeEach(() => {
  localStorage.clear(); _azzeraFirmaAutore(); azzeraLavoro(); gettoni.clear();
  Object.assign(server, { righe: [], chiavi: [], versione: 1, membri: new Set(['anna', 'marco']), chi: null });
  for (const n of ['anna', 'marco', 'giulia', 'luca']) persona(n);
});

describe('[palacan-lavoro1] chiavi e righe', () => {
  it('anna crea, marco legge: autore firmato, e al server non resta scritto niente di leggibile', async () => {
    const { gruppo } = await scrivi('anna', 'nuova', { titolo: 'Listino segreto', chi: ['marco'] });
    const v = await apri('marco');
    expect(v.fatti).toHaveLength(1);
    expect(v.fatti[0]).toMatchObject({ gruppo, da: 'anna', t: 'nuova', sicuro: true, d: { titolo: 'Listino segreto', chi: ['marco'] } });
    const visto = JSON.stringify([server.righe, server.chiavi]);
    for (const parola of ['Listino', 'anna', 'marco', 'nuova', 'titolo']) expect(visto).not.toContain(parola);
    expect(Object.keys(server.righe[0]).sort()).toEqual(['corpo', 'elimina', 'gruppo', 'id', 'seq']);
  });

  it('la lunghezza non racconta cosa c\'e\' scritto', async () => {
    const a = await scrivi('anna', 'nuova', { titolo: 'a' });
    await scrivi('anna', 'fatta', {}, a.gruppo);
    expect(server.righe[0].corpo.length).toBe(server.righe[1].corpo.length);
  });

  it('chi entra dopo legge anche quello di prima, appena un collega apre l\'app', async () => {
    await scrivi('anna', 'nuova', { titolo: 'Prima di Giulia' });
    server.membri.add('giulia'); server.versione += 1;
    const sola = await apri('giulia');
    expect(sola).toMatchObject({ pronto: false, illeggibili: 1 });
    await apri('marco');
    const v = await apri('giulia');
    expect(v.fatti.map((f) => f.d.titolo)).toEqual(['Prima di Giulia']);
    expect(v.pronto).toBe(true);
  });

  it('chi esce non apre niente di nuovo, nemmeno con tutto quello che aveva sul telefono', async () => {
    await scrivi('anna', 'nuova', { titolo: 'vecchia' });
    await apri('marco');
    server.membri.delete('marco'); server.versione += 1;
    await scrivi('anna', 'nuova', { titolo: 'nuova e riservata' });
    await expect(apri('marco')).rejects.toMatchObject({ status: 404 });
    const ultima = server.chiavi.at(-1);
    for (const s of Object.values(gente.marco.sessioni)) expect(() => s.decrypt(ultima.corpo)).toThrow();
    expect(server.righe[1].corpo.split('.')[1]).not.toBe(server.righe[0].corpo.split('.')[1]);
    expect((await apri('anna')).fatti).toHaveLength(2);
  });

  it('telefono nuovo senza copia: aspetta, poi chiede, e i colleghi gli ridanno tutto', async () => {
    await scrivi('anna', 'nuova', { titolo: 'vecchia' });
    gente.marco.sessioni = {};
    expect((await apri('marco')).pronto).toBe(false);
    expect(server.chiavi).toHaveLength(1);  // non subito: la chiave poteva essere in arrivo
    expect(await insisti('marco')).toMatchObject({ pronto: true, illeggibili: 1, fatti: [] });
    const scritta = await scrivi('marco', 'nuova', { titolo: 'dal telefono nuovo' });
    expect(scritta.fatti).toHaveLength(1);
    expect((await apri('anna')).fatti).toHaveLength(2);
    expect((await apri('marco')).fatti.map((f) => f.d.titolo)).toEqual(['vecchia', 'dal telefono nuovo']);
    const quanti = server.chiavi.length;
    for (const n of ['anna', 'marco', 'anna']) await apri(n);
    expect(server.chiavi).toHaveLength(quanti);  // a posto: nessuno manda piu' niente
  });

  it('reparto senza attivita\': aprire l\'app non manda nessuna chiave', async () => {
    expect(await apri('anna')).toMatchObject({ pronto: true, fatti: [] });
    expect(server.chiavi).toHaveLength(0);
  });

  it('due insieme con una chiave a testa: si mettono d\'accordo e tutti leggono tutto', async () => {
    const a = { i: 'a'.repeat(16), k: 'A'.repeat(44) }; const b = { i: 'b'.repeat(16), k: 'B'.repeat(44) };
    const mazzi = [{ ordine: 1, versione: 1, chiavi: [a] }, { ordine: 2, versione: 1, chiavi: [b] }];
    const mie = new Map([[a.i, a.k], [b.i, b.k]]);
    expect(decidiMazzo({ mazzi, chiusi: [], versione: 1, mie })).toEqual({ fai: 'usa', attiva: b });
    const vecchia = new Map([...mie, ['c'.repeat(16), 'C'.repeat(44)]]);
    expect(decidiMazzo({ mazzi, chiusi: [], versione: 1, mie: vecchia })).toMatchObject({ fai: 'manda', nuova: false, attiva: b });
    expect(decidiMazzo({ mazzi, chiusi: [], versione: 2, mie })).toMatchObject({ fai: 'manda', nuova: true, chiedo: false });
    expect(decidiMazzo({ mazzi: [...mazzi, { ordine: 3, versione: 1, chiavi: [b], chiedo: true }], chiusi: [], versione: 1, mie })).toMatchObject({ fai: 'manda', attiva: b });
  });
});

describe('[palacan-lavoro1] nessuno firma per un altro', () => {
  const falsa = async (chi, cambia) => {
    await apri(chi);
    const nascosta = server.righe.length;
    const { gruppo } = await scriviFatto({ ...come(chi), t: 'nuova', d: { titolo: 'vera' } });
    const riga = server.righe[nascosta];
    const mazzo = [...Object.values(gente[chi].sessioni)].map((s) => { try { return JSON.parse(s.decrypt(server.chiavi[0].corpo).plaintext); } catch (_) { return null; } }).find(Boolean);
    const chiave = mazzo.chiavi.at(-1);
    const contenuto = await apriRiga({ chiavi: new Map([[chiave.i, chiave.k]]), stanza: S, riga });
    return { ...(await cambia({ contenuto, chiave, riga, gruppo })), stanza: S };
  };

  it('avere la chiave di lavoro non basta: "fatta da Anna" scritta da Marco si scarta', async () => {
    const { riga, contenuto } = await falsa('marco', ({ riga: r, contenuto: c }) => ({ riga: r, contenuto: { ...c, m: c.m.replace('"u":"marco"', '"u":"anna"') } }));
    expect(contenuto.m).toContain('"u":"anna"');
    expect(leggiFatto({ stanza: S, riga, contenuto })).toBeNull();
  });

  it('firmata con la propria chiave ma col nome di Anna: l\'autore resta "non confermato"', async () => {
    await scrivi('anna', 'nuova', { titolo: 'prima' });
    const { riga } = await falsa('marco', async ({ contenuto, chiave, gruppo }) => {
      const m = contenuto.m.replace('"u":"marco"', '"u":"anna"').replace(/"i":"[^"]+"/, '"i":"22222222-2222-4222-8222-222222222222"');
      const r = { id: '22222222-2222-4222-8222-222222222222', gruppo };
      r.corpo = await chiudiRiga({ chiave, stanza: S, ...r, contenuto: { m, k: gente.marco.ed, f: gente.marco.conto.sign(`palacan-lavoro-v1|${m}`) } });
      return { riga: r };
    });
    server.righe.push({ ...riga, seq: 9 });
    azzeraLavoro();
    const v = await apri('marco');
    expect(v.fatti.find((f) => f.id === riga.id)).toMatchObject({ da: 'anna', sicuro: false });
    expect(v.fatti.filter((f) => f.id !== riga.id).every((f) => f.sicuro)).toBe(true);
  });

  it('una riga spostata su un\'altra attivita\', in un altro reparto o con un altro numero non si apre', async () => {
    await falsa('anna', async ({ riga, chiave }) => {
      const chiavi = new Map([[chiave.i, chiave.k]]);
      expect(await apriRiga({ chiavi, stanza: S, riga })).toBeTruthy();
      expect(await apriRiga({ chiavi, stanza: S, riga: { ...riga, gruppo: 'e'.repeat(32) } })).toBeNull();
      expect(await apriRiga({ chiavi, stanza: 'altro', riga })).toBeNull();
      expect(await apriRiga({ chiavi, stanza: S, riga: { ...riga, id: '33333333-3333-4333-8333-333333333333' } })).toBeNull();
      expect(await apriRiga({ chiavi: new Map(), stanza: S, riga })).toBe('manca');
      return {};
    });
  });

  it('un mazzo "di adesso" firmato da chi e\' gia\' uscito non si usa', async () => {
    await scrivi('anna', 'nuova', { titolo: 'x' });
    const corpo = chiudi(gente.marco)({ tipo: 'lavoro_chiavi', v: 1, stanza: S, versione: 2, chiavi: [{ i: 'd'.repeat(16), k: `${'D'.repeat(43)}=` }] });
    server.membri.delete('marco'); server.versione = 2;
    server.chiavi.push({ ordine: 2, versione: 2, corpo });
    await insisti('anna');
    await scriviFatto({ ...come('anna'), t: 'nuova', d: { titolo: 'y' } });
    expect(server.righe.at(-1).corpo.split('.')[1]).not.toBe('d'.repeat(16));
  });
});

describe('[palacan-lavoro1] tutto il resto', () => {
  it('eliminata da chi l\'ha creata: sparisce anche dove era gia\' stata letta', async () => {
    const { gruppo } = await scrivi('anna', 'nuova', { titolo: 'via' });
    await scrivi('anna', 'nuova', { titolo: 'resta' });
    await eliminaDelTutto({ ...come('anna'), gruppo });
    expect(server.segreto).toBe('G'.repeat(43));
    expect((await apri('anna')).fatti.map((f) => f.d.titolo)).toEqual(['resta']);
  });

  it('cambiando account in memoria non resta niente, e niente va mai salvato sul dispositivo', async () => {
    await scrivi('anna', 'nuova', { titolo: 'riservata' });
    expect(JSON.stringify({ ...localStorage })).not.toContain('riservata');
    const codice = readFileSync('src/utils/lavoro.js', 'utf8');
    expect(codice).not.toMatch(/localStorage\.|salvaDato|indexedDB/);
  });

  it('App: il ponte sta fuori dal CRYPTO LAYER e usa la sessione condivisa con i membri di adesso', () => {
    const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');
    expect(app.indexOf('impostaPonteLavoro(!currentUsername')).toBeGreaterThan(app.indexOf('CRYPTO LAYER END\n'));
    const ponte = app.slice(app.indexOf('impostaPonteLavoro(!currentUsername'), app.indexOf('azzeraLavoro(); };'));
    expect(ponte).toMatch(/await sessioneCondivisaPerInviare\(stanza\);\n\s+const sessione = [^\n]+\n\s+const cifrato = [^\n]+\n\s+olmService\.saveOutboundGroupSession/);
    expect(app.split("data?.type === 'lavoro_cambiato'")).toHaveLength(3);
  });
});
