// tests/cambioTurno.test.js  [palacan-turno1]
//
// Conversazioni a due: chiave di chat nuova quando l'altra persona risponde (al massimo ogni 15 minuti).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';  // [palacan-turno1b] beforeAll: vodozemac va avviato
import { readFileSync } from 'node:fs';
import * as olmService from '../src/olmService.js';
import {
  TURNO_MIN_MS,
  segnaRispostaRicevuta,
  rispostaRicevuta,
  dimenticaRisposta,
  turnoDaRinnovare,
} from '../src/utils/cambioTurno.js';

// [palacan-turno1b] il test con le chiavi vere usa vodozemac: si avvia una volta, come negli altri test di olmService
beforeAll(async () => {
  await olmService.initOlm();
});

beforeEach(() => {
  localStorage.clear();
});

describe('cambio di turno: il segno sul dispositivo', () => {
  it('si segna solo quando scrive un altro, non io ne\' i miei altri dispositivi', () => {
    expect(segnaRispostaRicevuta('alice', 'stanza1', 'Alice')).toBe(false);
    expect(rispostaRicevuta('alice', 'stanza1')).toBe(false);
    expect(segnaRispostaRicevuta('alice', 'stanza1', 'bob')).toBe(true);
    expect(rispostaRicevuta('alice', 'stanza1')).toBe(true);
    expect(rispostaRicevuta('alice', 'stanza2')).toBe(false);
  });

  it('dati mancanti: niente segno, mai un\'eccezione', () => {
    expect(segnaRispostaRicevuta('', 'stanza1', 'bob')).toBe(false);
    expect(segnaRispostaRicevuta('alice', '', 'bob')).toBe(false);
    expect(segnaRispostaRicevuta('alice', 'stanza1', null)).toBe(false);
  });

  it('dimenticaRisposta toglie il segno', () => {
    segnaRispostaRicevuta('alice', 'stanza1', 'bob');
    dimenticaRisposta('alice', 'stanza1');
    expect(rispostaRicevuta('alice', 'stanza1')).toBe(false);
  });

  it('si ruota solo in una chat a due, dopo una risposta, con la chiave abbastanza vecchia', () => {
    const base = { io: 'alice', stanza: 'stanza1', altri: [{ username: 'bob' }], sessioneVecchia: true };
    expect(turnoDaRinnovare(base)).toBe(false);  // nessuna risposta ancora
    segnaRispostaRicevuta('alice', 'stanza1', 'bob');
    expect(turnoDaRinnovare(base)).toBe(true);
    expect(turnoDaRinnovare({ ...base, sessioneVecchia: false })).toBe(false);  // tetto: chiave troppo giovane
    expect(turnoDaRinnovare({ ...base, altri: [{ username: 'bob' }, { username: 'carla' }] })).toBe(false);  // gruppo
    expect(turnoDaRinnovare({ ...base, altri: [] })).toBe(false);
    expect(turnoDaRinnovare()).toBe(false);
  });

  it('il tetto e\' di 15 minuti', () => {
    expect(TURNO_MIN_MS).toBe(15 * 60 * 1000);
  });
});

describe('cambio di turno con le chiavi vere (vodozemac)', () => {
  it('dopo la risposta la chiave di invio cambia, e la sessione nuova non va di nuovo ruotata', () => {
    const io = 'alice_turno';
    const stanza = 'stanza_turno';
    const vecchia = olmService.getOrCreateOutboundGroupSession(io, stanza);
    olmService.saveOutboundGroupSession(io, stanza, vecchia);
    const idVecchia = vecchia.session_id();

    // chiave appena nata: col tetto vero non si ruota
    segnaRispostaRicevuta(io, stanza, 'bob_turno');
    expect(turnoDaRinnovare({ io, stanza, altri: [{ username: 'bob_turno' }],
      sessioneVecchia: olmService.shouldRotateOutboundSessionByAge(io, stanza, TURNO_MIN_MS) })).toBe(false);

    // chiave "vecchia" (soglia sotto zero): si ruota, con lo stesso meccanismo di App.jsx
    const ruota = turnoDaRinnovare({ io, stanza, altri: [{ username: 'bob_turno' }],
      sessioneVecchia: olmService.shouldRotateOutboundSessionByAge(io, stanza, -1) });
    expect(ruota).toBe(true);
    olmService.clearOutboundGroupSession(io, stanza);
    dimenticaRisposta(io, stanza);
    const nuova = olmService.getOrCreateOutboundGroupSession(io, stanza);
    expect(nuova.session_id()).not.toBe(idVecchia);
    expect(rispostaRicevuta(io, stanza)).toBe(false);
    expect(turnoDaRinnovare({ io, stanza, altri: [{ username: 'bob_turno' }], sessioneVecchia: true })).toBe(false);
  });
});

describe('App.jsx usa il cambio di turno (ECCEZIONE MIRATA)', () => {
  const app = readFileSync('src/App.jsx', 'utf8');

  it('ensureRoomKeyShared ruota dopo una risposta, insieme alle altre rotazioni', () => {
    const inizio = app.indexOf('const ensureRoomKeyShared = useCallback(');
    const fine = app.indexOf('await olmService.withAccountLock(', inizio);
    expect(inizio).toBeGreaterThan(-1);
    const tratto = app.slice(inizio, fine);
    expect(tratto).toContain('turnoDaRinnovare({ io: username, stanza: normalizedRoom, altri: peers, sessioneVecchia: olmService.shouldRotateOutboundSessionByAge(username, normalizedRoom, TURNO_MIN_MS) })');
    expect(tratto).toContain('dimenticaRisposta(username, normalizedRoom);');
  });

  it('un messaggio verificato di un altro segna la risposta', () => {
    expect(app).toContain('segnaRispostaRicevuta(username, normalizedRoom, verificaMittente.mittente);');
    const verifica = app.indexOf('if (!verificaMittente.mittente) return null;');
    const segno = app.indexOf('segnaRispostaRicevuta(username, normalizedRoom, verificaMittente.mittente);');
    expect(segno).toBeGreaterThan(verifica);  // solo dopo che l'autore e' verificato
  });
});
