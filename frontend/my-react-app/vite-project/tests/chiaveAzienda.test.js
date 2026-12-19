// tests/chiaveAzienda.test.js  [palacan-chiaveaz2]
//
// Blocco A, passo A1.2a: chiave dell'azienda. Cifratura dei nomi (formato accettato dal server, legata ad azienda e
// tipo), impronta, generazione e registrazione solo da un amministratore (vince la prima), consegna in busta ai
// dispositivi che non l'hanno, ricezione (firmata, stessa azienda, impronta registrata, chiave fissata alla prima),
// ricifratura dei nomi di prima. Collegamenti: tipo sigillato e firmato, voce nel backup.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('../src/utils/busteSigillate', () => ({ inviaChiaveAziendaSigillata: vi.fn(async () => true) }));
vi.mock('../src/utils/busta', () => ({ deviceIdLocale: () => 'dev1' }));

import * as C from '../src/utils/chiaveAzienda';

describe('chiave dell\'azienda (A1.2a)', () => {
  let esiti;
  beforeAll(async () => {
    esiti = [];
    const ok = (c, m) => esiti.push([Boolean(c), m]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const disco = new Map();
    const archivio = { leggiDato: async (u, n) => disco.get(`${u}|${n}`) ?? null, salvaDato: async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; } };
    const srv = { impronta: null, conferme: [], registrazioni: 0, mancanti: [] };
    const api = {
      impronta: async () => ({ impronta: srv.impronta }),
      registra: async (imp) => { srv.registrazioni++; if (srv.impronta && srv.impronta !== imp) throw new Error('409'); srv.impronta = imp; return {}; },
      conferma: async (id, imp) => { srv.conferme.push([id, imp]); return { ok: true }; },
      mancanti: async () => srv.mancanti,
    };
    const inviate = [];
    C._usaDipendenzeChiave({ archivio, api, invia: async (io, t, x) => { inviate.push([io, x]); return true; }, dispositivo: () => 'dev1' });

    const k = C.generaChiave();
    const imp = await C.improntaDi(k);
    ok(/^[0-9a-f]{64}$/.test(imp), 'impronta esadecimale');
    const c = await C.cifraConChiave(k, 'az1', 'stanza', 'Amministrazione');
    ok(/^pn1:[0-9a-f]{16}:[A-Za-z0-9+/]{20,}={0,2}$/.test(c), 'formato accettato dal server ' + c.slice(0, 30));
    ok(c.slice(4, 20) === imp.slice(0, 16), 'impronta corta');
    ok(await C.decifraConChiave(k, 'az1', 'stanza', c) === 'Amministrazione', 'si apre');
    ok(await C.decifraConChiave(k, 'az2', 'stanza', c) === null, 'altra azienda no');
    ok(await C.decifraConChiave(k, 'az1', 'ruolo.nome', c) === null, 'altro tipo no');
    ok(await C.decifraConChiave(C.generaChiave(), 'az1', 'stanza', c) === null, 'altra chiave no');
    ok(await C.cifraConChiave(k, 'az1', 'stanza', 'x') !== await C.cifraConChiave(k, 'az1', 'stanza', 'x'), 'nonce diverso');

    // amministratore: genera e registra
    ok(await C.assicuraChiaveAzienda({ io: 'admin', token: 't', azienda: 'az1', amministratore: false }) === 'nessuna', 'dipendente non genera');
    ok(await C.assicuraChiaveAzienda({ io: 'admin', token: 't', azienda: 'az1', amministratore: true }) === 'pronta', 'admin genera e registra');
    const tenuta = await C.chiaveAziendaLocale('admin', 'az1');
    ok(tenuta && tenuta.impronta === srv.impronta, 'conservata = registrata');
    ok(srv.conferme.length === 1 && srv.conferme[0][0] === 'dev1', 'dispositivo confermato');
    ok(await C.assicuraChiaveAzienda({ io: 'admin', token: 't', azienda: 'az1', amministratore: true }) === 'pronta', 'secondo giro: pronta, stessa chiave');
    ok(srv.registrazioni === 1, 'nessuna seconda registrazione');
    // secondo amministratore arriva dopo: non genera una sua chiave
    ok(await C.assicuraChiaveAzienda({ io: 'admin2', token: 't', azienda: 'az1', amministratore: true }) === 'in_attesa', 'altro admin aspetta la consegna');
    ok(await C.chiaveAziendaLocale('admin2', 'az1') === null, 'altro admin non ha generato niente');

    // cifra / mostra
    const nomeC = await C.cifraNomeAziendale('admin', 'az1', 'stanza', '  Vendite  ');
    ok(await C.nomeAziendaleInChiaro('admin', 'az1', 'stanza', nomeC) === 'Vendite', 'nome aziendale in chiaro');
    ok(await C.nomeAziendaleInChiaro('admin', 'az1', 'stanza', 'Vecchio') === 'Vecchio', 'nome di prima resta');
    let errore = null; try { await C.cifraNomeAziendale('dip', 'az1', 'stanza', 'x'); } catch (e) { errore = e.message; }
    ok(errore === 'chiave_azienda_mancante', 'senza chiave non si cifra');
    const elenco = await C.stanzeInChiaro('admin', [{ id: 1, workspace_id: 'az1', name: nomeC }, { id: 2, workspace_id: null, name: 'Calcetto' }, { id: 3, workspace_id: 'az1', name: 'pn1:' + 'f'.repeat(16) + ':' + 'A'.repeat(40) }]);
    ok(elenco[0].name === 'Vendite' && elenco[0].room_name === 'Vendite', 'elenco decifrato');
    ok(elenco[1].name === 'Calcetto', 'chat privata intatta');
    ok(elenco[2].name === '' && elenco[2].nome_illeggibile === true, 'non apribile: vuoto');

    // ruoli
    const mandato = await C.ruoloDaMandare('admin', 'az1', { name: 'Capo reparto', description: 'Gestisce', color: '#14B8A6', priority: 3 });
    ok(C.eNomeCifrato(mandato.name) && C.eNomeCifrato(mandato.description) && C.eNomeCifrato(mandato.color) && mandato.priority === 3, 'ruolo cifrato');
    const letto = await C.ruoloInChiaro('admin', 'az1', { ...mandato, workspace_id: 'az1' });
    ok(letto.name === 'Capo reparto' && letto.description === 'Gestisce' && letto.color === '#14B8A6', 'ruolo in chiaro');
    const sistema = await C.ruoloInChiaro('admin', 'az1', { name: 'Owner', workspace_id: null, is_system: true });
    ok(sistema.name === 'Owner', 'ruolo di sistema intatto');

    // consegna
    srv.mancanti = [{ username: 'mario', device_id: 'tel' }, { username: 'mario', device_id: 'pc' }, { username: 'luigi', device_id: 'x' }];
    ok(await C.consegnaChiaveMancante({ io: 'admin', token: 't', azienda: 'az1', adesso: 1000 }) === 2, 'consegna a 2 utenti');
    ok(inviate.length === 2 && inviate[0][1].contenuto.impronta === srv.impronta && inviate[0][1].contenuto.azienda === 'az1', 'contenuto busta');
    ok(await C.consegnaChiaveMancante({ io: 'admin', token: 't', azienda: 'az1', adesso: 2000 }) === 0, 'non si ripete subito');
    ok(await C.consegnaChiaveMancante({ io: 'admin', token: 't', azienda: 'az1', adesso: 1000 + C.PAUSA_CONSEGNA_MS + 1 }) === 2, 'dopo la pausa si riprova');

    // ricezione
    const busta = inviate[0][1].contenuto;
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: false, content: busta }, { azienda: 'az1', token: 't' }) === 'rifiutata', 'non firmata: rifiutata');
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: true, content: busta }, { azienda: 'az2', token: 't' }) === 'rifiutata', 'altra azienda: rifiutata');
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: true, content: { ...busta, impronta: 'a'.repeat(64) } }, { azienda: 'az1', token: 't' }) === 'rifiutata', 'impronta falsa: rifiutata');
    const altra = C.generaChiave();
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: true, content: { azienda: 'az1', chiave: altra, impronta: await C.improntaDi(altra) } }, { azienda: 'az1', token: 't' }) === 'rifiutata', 'chiave non registrata: rifiutata');
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: true, content: busta }, { azienda: 'az1', token: 't' }) === 'adottata', 'adottata');
    ok(await C.nomeAziendaleInChiaro('mario', 'az1', 'stanza', nomeC) === 'Vendite', 'il dipendente legge i nomi');
    ok(await C.riceviChiaveAzienda('mario', { sender: 'admin', _firmata: true, content: busta }, { azienda: 'az1', token: 't' }) === 'gia_nota', 'seconda volta: gia nota');
    // server che cambia impronta: chi ha gia' la chiave non adotta l'altra
    srv.impronta = await C.improntaDi(altra);
    ok(await C.riceviChiaveAzienda('mario', { sender: 'evil', _firmata: true, content: { azienda: 'az1', chiave: altra, impronta: srv.impronta } }, { azienda: 'az1', token: 't' }) === 'rifiutata', 'chiave fissata alla prima');
    ok(await C.assicuraChiaveAzienda({ io: 'admin', token: 't', azienda: 'az1', amministratore: true }) === 'diversa', 'admin si accorge del cambio');
    srv.impronta = tenuta.impronta;
    // da un mio altro dispositivo (senza firma ma verificato come mio da busteSigillate)
    ok(await C.riceviChiaveAzienda('admin2', { sender: 'admin2', _firmata: false, content: busta }, { azienda: 'az1', token: 't' }) === 'adottata', 'da un mio dispositivo');

    // ricifratura dei nomi di prima
    const rinominate = [], aggiornati = [];
    const n = await C.ricifraNomiAziendali({
      io: 'admin', azienda: 'az1',
      stanze: [{ id: 's1', workspace_id: 'az1', name: 'Magazzino' }, { id: 's2', workspace_id: 'az1', name: nomeC }, { id: 's3', workspace_id: 'az1', name: '', room_kind: 'direct' }, { id: 's4', workspace_id: 'altra', name: 'Fuori' }],
      ruoli: [{ id: 'r1', workspace_id: 'az1', name: 'Responsabile', description: '', color: '#fff' }, { id: 'r2', workspace_id: null, is_system: true, name: 'Owner' }, { id: 'r3', workspace_id: 'az1', name: mandato.name }],
      rinomina: async (id, nome) => rinominate.push([id, nome]),
      aggiornaRuolo: async (id, p) => aggiornati.push([id, p]),
    });
    ok(n === 2 && rinominate.length === 1 && rinominate[0][0] === 's1' && C.eNomeCifrato(rinominate[0][1]), 'ricifra solo la stanza in chiaro');
    ok(aggiornati.length === 1 && aggiornati[0][0] === 'r1' && C.eNomeCifrato(aggiornati[0][1].name) && C.eNomeCifrato(aggiornati[0][1].color) && aggiornati[0][1].description === undefined, 'ricifra solo il ruolo in chiaro');
  });

  it('tutti i controlli passano', () => {
    const falliti = esiti.filter(([passato]) => !passato).map(([, m]) => m);
    expect(falliti).toEqual([]);
    expect(esiti.length).toBeGreaterThan(40);
  });

  it('collegamenti: busta sigillata e firmata, anche dai propri dispositivi; voce nel backup', () => {
    const buste = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(buste).toContain("TIPI_SIGILLATI.add('palacan.chiave_azienda');");
    expect(buste).toContain("TIPI_DA_ME.add('palacan.chiave_azienda');");
    expect(buste).toContain("event_type: 'palacan.chiave_azienda',");
    const sigillo = readFileSync('src/utils/sigilloMittente.js', 'utf8');
    expect(sigillo).toMatch(/TIPI_FIRMATI = Object\.freeze\(\[[^\]]*'palacan\.chiave_azienda'/);
    const dati = readFileSync('src/utils/datiPersonali.js', 'utf8');
    expect(dati).toContain("VOCI_DATI_PERSONALI.push('chiave_azienda');");
  });
});
