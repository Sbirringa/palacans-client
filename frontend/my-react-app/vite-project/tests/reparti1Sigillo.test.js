// tests/reparti1Sigillo.test.js  [palacan-reparti1]
// @vitest-environment jsdom
//
// Chat aziendali chiuse con una chiave in due meta', con Olm vero. La prova piu' importante: senza internet una chiave e'
// CHIUSA, non rovinata, e torna leggibile com'era. La seconda: tolta la meta' del server, non si apre piu' niente.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/apiService.js', () => ({}));
const { _usaArchivio, preparaChiaveDispositivo } = await import('../src/utils/chiaveDispositivo');
const cronologia = await import('../src/utils/cronologiaLocale');
const sigillo = await import('../src/utils/sigilloStanze');
const olm = await import('../src/olmService');
const { registraCreatore } = await import('../src/utils/creatoriChiavi');
const { unisciBundle } = await import('../src/utils/backupUnito');
const dati = await import('../src/utils/datiLocaliCifrati');
const { pulisciStanza } = await import('../src/utils/pulisciStanza');
const { pulisciIniziali } = await import('../src/utils/chiaviSigillate');

const IO = 'd-anna';
const A = 'aaaaaaaa-1111-4111-8111-111111111111';
const B = 'bbbbbbbb-2222-4222-8222-222222222222';
const meta = (n) => btoa(String.fromCharCode(...new Uint8Array(32).fill(n)));
const server = (...voci) => async () => ({ stanze: voci.map(([room_id, n, x]) => ({ room_id, meta: meta(n), storico: false, ...x })) });
const memoria = () => {
  const dentro = new Map();
  return { dentro, fabbrica: () => ({ leggi: async (s, k) => dentro.get(`${s}|${k}`), scrivi: async (s, k, v) => { dentro.set(`${s}|${k}`, v); }, cancella: async () => { dentro.clear(); return true; } }) };
};
let disco;

const chiaveArchivio = `megolm_inbound_${IO}`;
/** Una chiave di stanza vera, ricevuta come nell'app. Restituisce { id, cifrato }. */
function riceve(stanza, testo, mappa) {
  const uscita = olm.getOrCreateOutboundGroupSession('altro', stanza);
  const contenuto = olm.createRoomKeyEventContent(stanza, uscita, 'altro');
  olm.receiveRoomKeyEvent({ username: IO, roomKeyContent: contenuto, inboundGroupSessions: mappa });
  registraCreatore(IO, contenuto.session_id, { utente: 'altro', stanza });
  return { id: contenuto.session_id, cifrato: uscita.encrypt(testo) };
}
const legge = (mappa, m) => mappa[m.id].decrypt(m.cifrato).plaintext;

beforeAll(async () => {
  const record = new Map();
  _usaArchivio(() => ({ leggi: async (v) => record.get(v), prendiOCrea: async (v, n) => { if (!record.has(v)) record.set(v, n); return record.get(v); } }));
  expect(await preparaChiaveDispositivo()).toBe('dispositivo');
  await olm.initOlm();
});
beforeEach(() => {
  localStorage.clear();
  sigillo.spegniSigillo();
  dati._azzera();
  disco = memoria();
  cronologia._usaArchivio(disco.fabbrica);
});

describe('chiavi Megolm', () => {
  it('senza internet sono chiuse e non rovinate: salvare e rileggere non ne perde nessuna, e dopo si leggono', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const mappa = {};
    const a = riceve(A, 'ciao A', mappa);
    const b = riceve(B, 'ciao B', mappa);
    const prima = localStorage.getItem(chiaveArchivio);
    expect(JSON.parse(prima)[a.id].startsWith(`s1.${A}.`)).toBe(true);

    sigillo.chiudiTutte();
    expect(olm.loadInboundGroupSessions(IO)).toEqual({});
    expect(localStorage.getItem(chiaveArchivio)).toBe(prima); // nemmeno la lettura le tocca
    olm.saveInboundGroupSessions(IO, {});
    expect(JSON.parse(localStorage.getItem(chiaveArchivio))).toEqual(JSON.parse(prima));

    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const dopo = olm.loadInboundGroupSessions(IO);
    expect([legge(dopo, a), legge(dopo, b)]).toEqual(['ciao A', 'ciao B']);
  });

  it('distrutta la meta\' di un reparto, quello non si apre piu\' (nemmeno con la chiave del dispositivo) e gli altri si', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const mappa = {};
    const a = riceve(A, 'segreto', mappa);
    const b = riceve(B, 'ciao', mappa);
    expect((await sigillo.caricaMeta(server([B, 2]))).distrutte).toEqual([A]);
    const dopo = olm.loadInboundGroupSessions(IO);
    expect(dopo[a.id]).toBeUndefined();
    expect(legge(dopo, b)).toBe('ciao');
    await sigillo.caricaMeta(server([A, 9], [B, 2])); // rimesso nel reparto: la meta' e' un'altra
    expect(olm.loadInboundGroupSessions(IO)[a.id]).toBeUndefined();
  });

  it('una chiave arrivata prima della sua meta\' non si perde, e si chiude appena arriva', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([B, 2]));
    const mappa = {};
    const a = riceve(A, 'nuovo reparto', mappa);
    expect(JSON.parse(localStorage.getItem(chiaveArchivio))[a.id].startsWith('s1.')).toBe(false);
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const dopo = olm.loadInboundGroupSessions(IO); // la lettura la riscrive chiusa
    expect(legge(dopo, a)).toBe('nuovo reparto');
    expect(JSON.parse(localStorage.getItem(chiaveArchivio))[a.id].startsWith(`s1.${A}.`)).toBe(true);
  });

  it('la sessione con cui si scrive e la sua chiave iniziale: chiuse, e chi entra dopo legge dal primo messaggio', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    const uscita = olm.getOrCreateOutboundGroupSession(IO, A);
    const iniziale = uscita.session_key();
    const primo = uscita.encrypt('primo');
    olm.saveOutboundGroupSession(IO, A, uscita);
    const tutto = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('\n');
    expect(tutto).not.toContain(iniziale);
    const contenuto = olm.createRoomKeyEventContent(A, olm.loadOutboundGroupSession(IO, A), IO);
    const altrove = {};
    olm.receiveRoomKeyEvent({ username: 'luca', roomKeyContent: contenuto, inboundGroupSessions: altrove });
    expect(altrove[contenuto.session_id].decrypt(primo).plaintext).toBe('primo');
    const salvata = localStorage.getItem(`megolm_outbound_${IO}_${A}`);
    sigillo.chiudiTutte();
    expect(olm.loadOutboundGroupSession(IO, A)).toBeNull();
    expect(localStorage.getItem(`megolm_outbound_${IO}_${A}`)).toBe(salvata);
  });

  it('account personali: stessa forma di prima, ma la chiave iniziale non e\' piu\' in chiaro; quelle vecchie se ne vanno', () => {
    const uscita = olm.getOrCreateOutboundGroupSession('free', A);
    const iniziale = uscita.session_key();
    const primo = uscita.encrypt('primo');
    olm.saveOutboundGroupSession('free', A, uscita);
    expect(localStorage.getItem(`megolm_outbound_free_${A}`).startsWith('s1.')).toBe(false);
    const voci = `palacan_initial_room_key_snapshot_free`;
    expect(localStorage.getItem(voci)).not.toContain(iniziale);
    const mappa = {};
    olm.receiveRoomKeyEvent({ username: 'x', roomKeyContent: olm.createRoomKeyEventContent(A, uscita, 'free'), inboundGroupSessions: mappa });
    expect(Object.values(mappa)[0].decrypt(primo).plaintext).toBe('primo');
    const mia = JSON.parse(localStorage.getItem(voci));
    localStorage.setItem(voci, JSON.stringify({ ...mia, vecchia: { room_id: B, session_key: 'IN-CHIARO', created_at: Date.now() - 25 * 3600e3 }, oggi: { room_id: B, session_key: 'ANCORA-IN-USO', created_at: Date.now() } }));
    pulisciIniziali('free');
    expect(Object.keys(JSON.parse(localStorage.getItem(voci))).sort()).toEqual([uscita.session_id(), 'oggi'].sort());
  });
});

describe('backup', () => {
  it('le chiavi dei reparti nel backup sono chiuse anche li\': su un browser nuovo si aprono solo se il server da\' la meta\'', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const mappa = {};
    const a = riceve(A, 'del reparto tolto', mappa);
    const b = riceve(B, 'dell\'altro', mappa);
    const bundle = olm.buildBackupBundlePayload(IO);
    expect(JSON.parse(bundle.inboundGroupSessions)[a.id].startsWith(`s1.${A}.`)).toBe(true);

    localStorage.clear();
    sigillo.spegniSigillo();
    sigillo.attivaSigillo(IO, 'w1');
    olm.restoreBackupBundleToLocalStorage(bundle); // al ripristino la meta' puo' non esserci ancora
    await sigillo.caricaMeta(server([B, 2]));
    const nuovo = olm.loadInboundGroupSessions(IO);
    expect(legge(nuovo, b)).toBe('dell\'altro');
    expect(nuovo[a.id]).toBeUndefined();
    await sigillo.caricaMeta(server([A, 1], [B, 2])); // stesso backup, persona ancora nel reparto
    expect(legge(olm.loadInboundGroupSessions(IO), a)).toBe('del reparto tolto');
  });

  it('un caricamento fatto con le chat chiuse non toglie dal backup del server le chiavi che non sa aprire', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    const a = riceve(A, 'x', {});
    const remoto = olm.buildBackupBundlePayload(IO);
    sigillo.chiudiTutte();
    const locale = olm.buildBackupBundlePayload(IO);
    expect(JSON.parse(locale.inboundGroupSessions)[a.id]).toBeUndefined();
    expect(JSON.parse(unisciBundle(remoto, locale).inboundGroupSessions)[a.id]).toBe(JSON.parse(remoto.inboundGroupSessions)[a.id]);
  });
});

describe('messaggi e testi sul dispositivo', () => {
  const messaggi = [{ id: '00000001-1111-4111-8111-111111111111', text: 'riservato' }];
  it('messaggi, modifiche e reazioni: chiusi non si leggono e non si sovrascrivono; riaperti tornano', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    expect(await cronologia.salvaStanza(IO, A, messaggi)).toBe(true);
    expect(await cronologia.salvaDato(IO, `modifiche:${A}`, { m: 1 })).toBe(true);
    sigillo.chiudiTutte();
    expect(await cronologia.leggiStanza(IO, A)).toBeNull();
    expect(await cronologia.leggiDato(IO, `modifiche:${A}`)).toBeNull();
    expect(await cronologia.salvaStanza(IO, A, [], { ancheVuota: true })).toBe(false);
    await sigillo.caricaMeta(server([A, 1]));
    expect(await cronologia.leggiStanza(IO, A)).toEqual(messaggi);
    expect(await cronologia.leggiDato(IO, `modifiche:${A}`)).toEqual({ m: 1 });
  });

  it('salvati prima di questa versione: si leggono e si richiudono da soli', async () => {
    await cronologia.salvaStanza(IO, A, messaggi);
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    expect(await cronologia.leggiStanza(IO, A)).toEqual(messaggi);
    await vi.waitFor(async () => {
      sigillo.chiudiTutte();
      const chiusa = await cronologia.leggiStanza(IO, A);
      await sigillo.caricaMeta(server([A, 1]));
      expect(chiusa).toBeNull();
    });
    expect(await cronologia.leggiStanza(IO, A)).toEqual(messaggi);
  });

  it('testi inviati e bozze: ogni chat nel suo pacchetto, quelle chiuse restano quando si salva', async () => {
    const inviati = `sent_msg_cache_${IO}`;
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    await dati.preparaDatiLocali(IO);
    await dati.salvaLocale(inviati, { x: { text: 'in A', stanza: A }, y: { text: 'in B', stanza: B }, z: { text: 'di chi?' } });
    await dati.salvaLocale(`chat_drafts_${IO}`, { [A]: 'bozza' });
    dati._azzera();
    sigillo.chiudiTutte();
    await sigillo.caricaMeta(server([B, 2]));
    await dati.preparaDatiLocali(IO);
    expect(dati.leggiLocale(inviati)).toEqual({ y: { text: 'in B', stanza: B } });
    await dati.salvaLocale(inviati, { w: { text: 'nuovo', stanza: B } });
    dati._azzera();
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    await dati.preparaDatiLocali(IO);
    expect(dati.leggiLocale(inviati)).toEqual({ x: { text: 'in A', stanza: A }, w: { text: 'nuovo', stanza: B } });
    expect(dati.leggiLocale(`chat_drafts_${IO}`)).toEqual({ [A]: 'bozza' });
  });
});

describe('tolti da un reparto', () => {
  it('via dal dispositivo tutto di quella chat, niente delle altre', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1], [B, 2]));
    const mappa = {};
    const a = riceve(A, 'a', mappa);
    const b = riceve(B, 'b', mappa);
    olm.getOrCreateOutboundGroupSession(IO, A);
    await cronologia.salvaStanza(IO, A, [{ id: '00000001-1111-4111-8111-111111111111', text: 'a' }]);
    await cronologia.salvaStanza(IO, B, [{ id: '00000002-1111-4111-8111-111111111111', text: 'b' }]);
    await dati.preparaDatiLocali(IO);
    await dati.salvaLocale(`sent_msg_cache_${IO}`, { x: { text: 'a', stanza: A }, y: { text: 'b', stanza: B } });
    const tolte = [];
    await pulisciStanza(IO, A, (ids) => tolte.push(...ids));
    expect(tolte).toEqual([a.id]);
    expect(Object.keys(JSON.parse(localStorage.getItem(chiaveArchivio)))).toEqual([b.id]);
    expect(localStorage.getItem(`megolm_outbound_${IO}_${A}`)).toBeNull();
    expect(disco.dentro.get(`stanze|${A}`)).toBeNull();
    expect(await cronologia.leggiStanza(IO, B)).toHaveLength(1);
    expect(dati.leggiLocale(`sent_msg_cache_${IO}`)).toEqual({ y: { text: 'b', stanza: B } });
    expect((await sigillo.caricaMeta(server([B, 2]))).distrutte).toEqual([]); // gia' pulita: non si ricomincia
  });

  it('con lo storico: sola lettura nell\'elenco, e i messaggi restano leggibili', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    await cronologia.salvaStanza(IO, A, [{ id: '00000001-1111-4111-8111-111111111111', text: 'a' }]);
    expect((await sigillo.caricaMeta(server([A, 1, { storico: true, nome: 'Marketing', fino_a: 7 }]))).distrutte).toEqual([]);
    expect(sigillo.stanzeStoriche()).toMatchObject([{ id: A, name: 'Marketing', chiusa: true, storico: true, workspace_id: 'w1' }]);
    expect(await cronologia.leggiStanza(IO, A)).toHaveLength(1);
  });
});

describe('meta\' solo in memoria', () => {
  it('non finiscono in nessun archivio, e una risposta sbagliata del server non cambia niente', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    riceve(A, 'x', {});
    await cronologia.salvaStanza(IO, A, [{ id: '00000001-1111-4111-8111-111111111111', text: 'a' }]);
    expect(JSON.stringify({ ...localStorage })).not.toContain(meta(1));
    expect(JSON.stringify([...disco.dentro])).not.toContain(meta(1));
    for (const rotta of [null, {}, { stanze: [{ room_id: A, meta: 'corta' }] }, { stanze: [{ room_id: 'x', meta: meta(1) }] }]) {
      await expect(sigillo.caricaMeta(async () => rotta)).rejects.toThrow();
      expect(sigillo.stanzaAperta(A)).toBe(true);
    }
  });

  it('dopo 5 minuti senza server si dimenticano', async () => {
    sigillo.attivaSigillo(IO, 'w1');
    await sigillo.caricaMeta(server([A, 1]));
    expect(sigillo.troppoSenzaServer(Date.now() + 4 * 60e3)).toBe(false);
    expect(sigillo.troppoSenzaServer(Date.now() + 6 * 60e3)).toBe(true);
    const avviso = vi.fn();
    window.addEventListener(sigillo.EVENTO_CHIUSE, avviso);
    expect(sigillo.chiudiTutte()).toBe(true);
    expect(sigillo.chiudiTutte()).toBe(false);
    expect(avviso).toHaveBeenCalledTimes(1);
    window.removeEventListener(sigillo.EVENTO_CHIUSE, avviso);
  });
});
