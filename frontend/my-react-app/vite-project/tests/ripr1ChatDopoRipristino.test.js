// tests/ripr1ChatDopoRipristino.test.js  [palacan-ripr1]
//
// Chat private dopo il ripristino dal backup. Il server non elenca le chat private: le conosce solo il dispositivo
// (elenco_stanze) e ci si entra con il gettone ricavato dal segreto di stanza CONFERMATO. Un segreto ripristinato ma non
// ancora confermato non lo confermava piu' nessuno (il verificatore arrivava solo dall'elenco del server): la chat
// restava nascosta per sempre. Ora si conferma con la scheda. In piu': l'elenco in memoria si rilegge dopo il
// ripristino, e la diagnostica (?debug=1) dice quante chat ci sono e perche' una manca, senza id, nomi o segreti.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';

const finti = vi.hoisted(() => ({ letto: null }));
vi.mock('../src/utils/statoGruppo', async (originale) => ({
  ...(await originale()),
  statoConosciuto: () => null,
  leggiStatoGruppo: async () => finti.letto,
}));

import { _usaArchivio } from '../src/utils/cronologiaLocale';
import { impostaUtenteNomi, dimenticaNomi } from '../src/utils/nomiStanze';
import { dimenticaElenco, stanzePrivateNote } from '../src/utils/elencoStanze';
import {
  impostaUtenteSegreti, dimenticaSegreti, verificatoreDa, gettoneDa, nuovoSegretoStanza, segretoConfermato, statoSegreto,
} from '../src/utils/segretiStanze';
import { importaDatiPersonali, riassuntoRipristino } from '../src/utils/datiPersonali';
import * as api from '../src/apiService';

function archivioPerUtente() {
  const utenti = new Map();
  return (u) => {
    if (!utenti.has(u)) utenti.set(u, { stanze: new Map(), chiavi: new Map() });
    const d = utenti.get(u);
    return { leggi: async (s, k) => d[s].get(k), scrivi: async (s, k, v) => { d[s].set(k, v); }, cancella: async () => true };
  };
}

const risposta = (dati, stato = 200) => new Response(JSON.stringify(dati), { status: stato, headers: { 'Content-Type': 'application/json' } });
const ID = '77777777-7777-7777-7777-777777777777';
let segreto;
let gettone;
let verificatore;
let accetta;
let righe;

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

beforeEach(async () => {
  _usaArchivio(archivioPerUtente());
  dimenticaElenco();
  dimenticaNomi();
  dimenticaSegreti();
  segreto = nuovoSegretoStanza();
  gettone = await gettoneDa(segreto);
  verificatore = await verificatoreDa(segreto);
  accetta = true;
  finti.letto = { membri: ['alice', 'bob'] };
  righe = [];
  vi.spyOn(console, 'log').mockImplementation((...a) => { righe.push(a.join(' ')); });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opzioni = {}) => {
    const percorso = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const intestazioni = opzioni.headers || {};
    if (percorso === '/rooms/') return risposta([]);  // il server non elenca le chat private
    if (percorso === `/rooms/${ID}/scheda`) {
      if (!accetta || intestazioni['X-Palacan-Room-Token'] !== gettone) return risposta({ detail: 'Forbidden' }, 403);
      return risposta({ id: ID, room_kind: 'consumer', is_private: true, is_corporate: false, workspace_id: null, verificatore_accesso: verificatore, ultimo_numero: 3, stato_versione: 1 });
    }
    return risposta({ ok: true });
  });
});
afterEach(() => vi.restoreAllMocks());

// il ripristino come in App.jsx: dati personali, memoria di nomi e segreti, elenco riletto
async function ripristina(dati) {
  await importaDatiPersonali('alice', dati);
  await Promise.all([impostaUtenteNomi('alice'), impostaUtenteSegreti('alice')]);
  dimenticaElenco();
}

describe('ripr1 - chat private dopo il ripristino dal backup', () => {
  it('segreto ripristinato NON confermato: la chat torna (prima restava nascosta per sempre)', async () => {
    await ripristina({ elenco_stanze: { [ID]: { privata: true, tipo: 'consumer' } }, segreti_stanze: { [ID]: { segreto, confermato: false } } });
    expect(statoSegreto(ID)).toBe('da_confermare');
    const elenco = await api.getRooms('t');
    expect(elenco.map((s) => String(s.id))).toContain(ID);
    expect(segretoConfermato(ID)).toBe(segreto);
    expect(statoSegreto(ID)).toBe('confermato');
  });

  it('segreto ripristinato confermato: la chat c\'e\' (come prima)', async () => {
    await ripristina({ elenco_stanze: { [ID]: { privata: true, tipo: 'consumer' } }, segreti_stanze: { [ID]: { segreto, confermato: true } } });
    const elenco = await api.getRooms('t');
    expect(elenco.map((s) => String(s.id))).toContain(ID);
  });

  it('segreto non piu\' valido (cambiato dopo il backup): niente chat e niente errore, la diagnostica lo dice', async () => {
    accetta = false;
    await ripristina({ elenco_stanze: { [ID]: { privata: true, tipo: 'consumer' } }, segreti_stanze: { [ID]: { segreto, confermato: true } } });
    const elenco = await api.getRooms('t');
    expect(elenco.map((s) => String(s.id))).not.toContain(ID);
    const diag = righe.filter((r) => r.includes('[DIAG] chat private del dispositivo'));
    expect(diag.at(-1)).toContain('rifiutate=1');
  });

  it('chat nell\'elenco ma senza segreto: la diagnostica la conta, senza id', async () => {
    await ripristina({ elenco_stanze: { [ID]: { privata: true, tipo: 'consumer' } } });
    await api.getRooms('t');
    const diag = righe.filter((r) => r.includes('[DIAG] chat private del dispositivo'));
    expect(diag.at(-1)).toContain('nel_dispositivo=1');
    expect(diag.at(-1)).toContain('senza_segreto=1');
    expect(diag.join('\n')).not.toContain(ID);
  });

  it('la diagnostica si scrive solo quando cambia', async () => {
    await ripristina({ elenco_stanze: { [ID]: { privata: true, tipo: 'consumer' } }, segreti_stanze: { [ID]: { segreto, confermato: true } } });
    await api.getRooms('t');
    await api.getRooms('t');
    const diag = righe.filter((r) => r.includes('[DIAG] chat private del dispositivo'));
    expect(diag.length).toBeLessThanOrEqual(1);
  });

  it('elenco gia\' in memoria prima del ripristino: senza rileggerlo le chat ripristinate non si vedono (il difetto), rilette si', async () => {
    await impostaUtenteNomi('alice');
    expect(await stanzePrivateNote()).toEqual([]);
    await importaDatiPersonali('alice', { elenco_stanze: { [ID]: { privata: true } } });
    expect(await stanzePrivateNote()).toEqual([]);
    dimenticaElenco();
    expect(await stanzePrivateNote()).toEqual([ID]);
  });

  it('riassunto del ripristino: solo quanti, mai id, nomi o segreti', () => {
    const r = riassuntoRipristino({
      inboundGroupSessions: JSON.stringify({ a: 1, b: 2, c: 3 }),
      datiPersonali: {
        elenco_stanze: { [ID]: { privata: true }, altra: { privata: true } },
        segreti_stanze: { [ID]: { segreto: 'SEGRETO-DA-NON-MOSTRARE', confermato: true }, altra: { segreto: 'x', confermato: false } },
        nomi_stanze: { [ID]: { nome: 'Calcetto' } },
      },
    });
    expect(r).toContain('chat=2');
    expect(r).toContain('segreti=2 (confermati 1)');
    expect(r).toContain('nomi=1');
    expect(r).toContain('chiavi_gruppi=3');
    expect(r).not.toContain(ID);
    expect(r).not.toContain('SEGRETO');
    expect(r).not.toContain('Calcetto');
    expect(riassuntoRipristino(null)).toContain('chat=0');
  });

  it('App: dopo ogni ripristino si rilegge l\'elenco e si scrive il riassunto', () => {
    const righeApp = readFileSync('src/App.jsx', 'utf8').split(/\r?\n/);
    const punti = righeApp.map((r, i) => (r.includes('await importaDatiPersonali(bundle.username, bundle.datiPersonali);') ? i : -1)).filter((i) => i >= 0);
    expect(punti.length).toBe(2);
    for (const i of punti) {
      expect(righeApp[i + 1]).toContain('impostaUtenteNomi(bundle.username)');
      expect(righeApp[i + 2]).toContain('dimenticaElenco();');
      expect(righeApp[i + 3]).toContain('[DIAG] ripristino dal backup: ${riassuntoRipristino(bundle)}');
    }
  });
});
