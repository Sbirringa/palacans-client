// tests/ospiti11PrimaDellOspite.test.js  [palacan-ospiti11]
//
// CI del 28/12 (commit 8b87ff1, ospite-dipendente, due volte): il dipendente scriveva e l'ospite non leggeva mai ("con 0 peer").
// L'elenco si era ricaricato dopo la creazione del link e PRIMA dell'ingresso dell'ospite: la chat, ancora senza segreto, veniva
// salvata sul dispositivo come aziendale e l'ammissione non la rendeva piu' privata. Da li' i membri si chiedevano al server, che
// l'ospite non lo conosce: nessuna chiave per lui.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const memoria = new Map();
vi.mock('../src/utils/cronologiaLocale', async (originale) => ({
  ...(await originale()),
  leggiDato: async (io, n) => memoria.get(`${io}|${n}`) ?? null,
  salvaDato: async (io, n, v) => { memoria.set(`${io}|${n}`, structuredClone(v)); return true; },
}));

import { applicaElenco, privataNota, aziendaleNota, segnaCon, conChi, dimenticaElenco, voceElenco, _salvaSubito } from '../src/utils/elencoStanze';
import { impostaUtenteNomi } from '../src/utils/nomiStanze';
import { formaOspite } from '../src/utils/linkOspite';
import { readFileSync } from 'node:fs';

const ID = '11111111-1111-4111-8111-111111111111';
const dalServer = (altro = {}) => ({ id: ID, room_kind: 'ospite', workspace_id: 'az', is_corporate: true, ultimo_numero: 0, unread_count: 0, ...altro });
const ammissione = () => applicaElenco([{ id: ID, room_kind: 'consumer', workspace_id: null, is_corporate: false }], { rientro: true });

beforeEach(() => { memoria.clear(); dimenticaElenco(); impostaUtenteNomi('d-dip'); });

describe('[palacan-ospiti11] chat con ospite vista prima che l\'ospite entri', () => {
  it('elenco ricaricato prima dell\'ingresso: dopo l\'ammissione e\' privata e si sa con chi', async () => {
    await applicaElenco([formaOspite(dalServer(), () => null)]);
    expect(voceElenco(ID), 'una chat nascosta non si registra').toBeNull();
    await ammissione();
    expect(await privataNota(ID)).toBe(true);
    expect(segnaCon(ID, 'ospite')).toBe(true);
    expect(conChi(ID)).toBe('ospite');
  });

  it('dispositivo con la voce gia\' sbagliata (versioni di prima): si ripara all\'ammissione o al primo elenco con il segreto', async () => {
    for (const ripara of [ammissione, () => applicaElenco([formaOspite(dalServer(), () => 'segreto')])]) {
      memoria.clear(); dimenticaElenco();
      memoria.set('d-dip|elenco_stanze', { [ID]: { aziendale: true, preferita: true, silenziata: false, letto: 4, ultimo: 7 } });
      await ripara();
      expect(await privataNota(ID)).toBe(true);
      expect(await aziendaleNota(ID)).toBe(false);
      expect(voceElenco(ID)).toMatchObject({ preferita: true, letto: 4 });
      await _salvaSubito();
      expect(memoria.get('d-dip|elenco_stanze')[ID].aziendale).toBeUndefined();
    }
  });

  it('il server non puo\' trasformare un reparto in una chat privata', async () => {
    await applicaElenco([{ id: ID, workspace_id: 'az', is_corporate: true, room_kind: 'department' }]);
    await applicaElenco([{ id: ID, workspace_id: null, is_corporate: false, room_kind: 'consumer' }]);
    expect(await privataNota(ID)).toBe(false);
  });

  it('Dashboard: avvisi e pannelli dello stesso AnimatePresence, mai due con la stessa key', () => {
    const d = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    const i = d.indexOf('{showJoinPanel && (');
    const gruppo = d.slice(i, d.indexOf('</AnimatePresence>', i));
    const chiavi = [];
    for (const m of gruppo.matchAll(/^ {6,10}<(SlideOver|[A-Z][A-Za-z]*(?:Panel|Modal|Sheet|Recupero|Approvare)|div)\b(.*)$/gm)) {
      if (m[1] === 'OspitiPanel' || m[2].startsWith(' className=')) continue;  // dentro un pannello, non figli diretti
      chiavi.push((m[2].match(/ key="([^"]+)"/) || [])[1]);
    }
    expect(chiavi).toHaveLength(9);  // [palacan-azienda58] i colleghi ora sono una sezione, non un pannello
    expect(new Set(chiavi).size, 'al massimo uno senza key').toBe(9);
  });
});
