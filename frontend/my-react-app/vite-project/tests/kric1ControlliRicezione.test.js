// tests/kric1ControlliRicezione.test.js  [palacan-kric1]
//
// Revisione del crypto layer (R1): K1 inoltri dai propri dispositivi, K4 stanza della chiave, K6 replay, K5 nome del
// gruppo dentro la chiave. Ogni prova e' un attacco del server (o di un membro) che prima passava.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { creatori, stati } = vi.hoisted(() => ({ creatori: new Map(), stati: new Map() }));
vi.mock('../src/crypto/olm.js', () => ({
  default: {
    InboundGroupSession: class {
      import_session(k) { if (!String(k).includes(':')) throw new Error('BAD_SESSION_KEY'); this.id = String(k).split(':')[0]; }
      session_id() { return this.id; }
      free() {}
    },
  },
}));
vi.mock('../src/apiService', () => ({ getDispositiviDi: vi.fn() }));
vi.mock('../src/utils/fiduciaContatti', () => ({ ammessoDaChiavePrincipale: vi.fn(async ({ bundle }) => bundle.firmato === true) }));
vi.mock('../src/utils/creatoriChiavi', () => ({ leggiCreatore: (io, sid) => creatori.get(sid) || null }));
vi.mock('../src/utils/statoGruppo', () => ({ statoConosciuto: (s) => stati.get(s) || null }));
import * as apiService from '../src/apiService';
import {
  segnaRichiestaPropria, inoltroProprioAccettabile, messaggioDiGruppoAmmesso, nomeDaChiaveAmmesso,
  segnaMembriLetti, segnaMembriNonLetti, membriNonLetti,
  VALIDITA_RICHIESTA_PROPRIA_MS, _azzeraControlliRicezione,
} from '../src/utils/controlliRicezione';

const ID1 = '11111111-1111-1111-1111-111111111111';
const ID2 = '22222222-2222-2222-2222-222222222222';
const miei = Object.assign([
  { device_id: 'TEL', identity_key: 'curva-telefono', firmato: true },
  { device_id: 'VECCHIO', identity_key: 'curva-non-firmata', firmato: false },
], { principale: { ed: 'x' } });
const base = { io: 'bob', sessionId: 'S1', sessionKey: 'S1:chiave', curva: 'curva-telefono', token: 't' };

beforeEach(() => {
  _azzeraControlliRicezione();
  creatori.clear();
  stati.clear();
  apiService.getDispositiviDi.mockReset();
  apiService.getDispositiviDi.mockResolvedValue(miei);
});

describe('K1 - chiave inoltrata "da un mio dispositivo"', () => {
  it('mai chiesta: rifiutata (prima il server poteva farne entrare una sua)', async () => {
    expect(await inoltroProprioAccettabile(base)).toBe(false);
  });
  it('chiesta, ma da una chiave che non e\' un mio dispositivo attivo: rifiutata', async () => {
    segnaRichiestaPropria('S1');
    expect(await inoltroProprioAccettabile({ ...base, curva: 'curva-del-server' })).toBe(false);
  });
  it('chiesta, da un mio dispositivo NON firmato dalla chiave principale: rifiutata', async () => {
    segnaRichiestaPropria('S1');
    expect(await inoltroProprioAccettabile({ ...base, curva: 'curva-non-firmata' })).toBe(false);
  });
  it('identificativo dichiarato diverso da quello vero: rifiutata', async () => {
    segnaRichiestaPropria('S1');
    expect(await inoltroProprioAccettabile({ ...base, sessionKey: 'S9:chiave' })).toBe(false);
    expect(await inoltroProprioAccettabile({ ...base, sessionKey: 'rotta' })).toBe(false);
  });
  it('chiesta da poco, da un mio dispositivo firmato, identificativo giusto: accettata', async () => {
    const ora = 1_000_000;
    segnaRichiestaPropria('S1', ora);
    expect(await inoltroProprioAccettabile({ ...base, ora: ora + 1000 })).toBe(true);
    expect(apiService.getDispositiviDi).toHaveBeenCalledWith('bob', 't');
    expect(await inoltroProprioAccettabile({ ...base, ora: ora + VALIDITA_RICHIESTA_PROPRIA_MS + 1 })).toBe(false);
  });
  it('elenco dei dispositivi non leggibile: rifiutata (mai alla cieca)', async () => {
    segnaRichiestaPropria('S1');
    apiService.getDispositiviDi.mockRejectedValue(new Error('rete'));
    expect(await inoltroProprioAccettabile(base)).toBe(false);
  });
});

describe('K4 - stanza della chiave, K6 - replay', () => {
  it('chiave nata nella stanza A, messaggio presentato nella stanza B: rifiutato', () => {
    creatori.set('S1', { utente: 'alice', stanza: 'A' });
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'B', messageId: ID1, indice: 0 })).toBe(false);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID1, indice: 0 })).toBe(true);
  });
  it('chiave senza stanza registrata (registro vecchio): come prima', () => {
    creatori.set('S1', { utente: 'alice' });
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'B', messageId: ID1, indice: 0 })).toBe(true);
  });
  it('stesso indice con un altro id: replay rifiutato; stesso id (cronologia riletta): accettato', () => {
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID1, indice: 3 })).toBe(true);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID1, indice: 3 })).toBe(true);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID2, indice: 3 })).toBe(false);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID2, indice: 4 })).toBe(true);
  });
  it('id provvisorio (non del server) o indice assente: nessun controllo di replay', () => {
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: 'temp-1', indice: 5 })).toBe(true);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID1, indice: 5 })).toBe(true);
    expect(messaggioDiGruppoAmmesso({ io: 'bob', sessionId: 'S1', stanza: 'A', messageId: ID2, indice: null })).toBe(true);
  });
});

describe('K5 - nome del gruppo dentro la chiave di stanza', () => {
  it('solo dal creatore dello stato firmato', () => {
    stati.set('G', { creatore: 'alice', membri: ['alice', 'bob', 'mallory'] });
    expect(nomeDaChiaveAmmesso('G', 'alice')).toBe(true);
    expect(nomeDaChiaveAmmesso('G', 'mallory')).toBe(false);
    expect(nomeDaChiaveAmmesso('SCONOSCIUTA', 'alice')).toBe(false);
  });
});

describe('K7 - membri non letti', () => {
  it('lettura fallita: segnata finche\' una lettura non riesce', () => {
    expect(membriNonLetti('A')).toBe(false);
    segnaMembriNonLetti('A');
    expect(membriNonLetti('A')).toBe(true);
    expect(membriNonLetti('B')).toBe(false);
    segnaMembriLetti('A');
    expect(membriNonLetti('A')).toBe(false);
  });
});

describe('collegamenti nel crypto layer (eccezioni mirate approvate)', () => {
  const app = readFileSync('src/App.jsx', 'utf8');
  const tra = (dopo, prima) => app.slice(app.indexOf(dopo), app.indexOf(prima, app.indexOf(dopo)));
  it('K1: richiesta segnata prima di partire; inoltro controllato prima di importarlo', () => {
    expect(tra('roomKeyRequestTimers[sessionId] = setTimeout(', "eventType: 'm.room_key_request',")).toContain('segnaRichiestaPropria(sessionId);');
    expect(tra("if (eventType === 'm.forwarded_room_key') {", 'olmService.receiveForwardedRoomKey({')).toContain('await inoltroProprioAccettabile({');
  });
  it('K4/K6: subito dopo la decifratura, prima di mostrare', () => {
    expect(tra('const decrypted = olmService.decryptGroupMessage(inboundSession, cipherBody);', 'confermaAutoreFirmato(')).toContain('messaggioDiGruppoAmmesso({');
  });
  it('K7: lettura dei membri segnata; senza membri letti la sessione per inviare non si usa', () => {
    expect(tra('const ensureRoomKeyShared = useCallback(', 'ensureRoomKeyShared: DOPO getRoomUsers')).toContain('segnaMembriNonLetti(normalizedRoom);');
    expect(tra('const ensureRoomKeyShared = useCallback(', 'ensureRoomKeyShared: DOPO getRoomUsers')).toContain('segnaMembriLetti(normalizedRoom);');
    expect(tra('const sessioneCondivisaPerInviare = useCallback(', 'sessione = olmService.getOrCreateOutboundGroupSession(utente, stanzaDaUsare);')).toContain("if (membriNonLetti(stanzaNormalizzata)) throw new Error('membri_non_letti');");
  });
  it('K5: il nome dalla chiave passa dal controllo', () => {
    expect(app).toContain('if (roomKeyContent?.room_name && nomeDaChiaveAmmesso(');
  });
});
