// tests/sync2ChiaviGruppi.test.jsx  [palacan-sync2]
// Chiavi dei gruppi tra i propri dispositivi: la sincronia del backup (ogni 5 minuti) ora porta anche le chiavi per
// LEGGERE i messaggi dei gruppi, aggiungendo solo quelle che mancano: mai sostituite, mai tolte.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';

describe('sync2 - sincroniaBackup chiama l\'aggiunta delle chiavi', () => {
  it('con il bundle aperto aggiunge le chiavi dei gruppi e dice quante', async () => {
    const { sincronizzaDaBackup, _azzeraSincronia } = await import('../src/utils/sincroniaBackup');
    _azzeraSincronia();
    const bundle = { username: 'ada', datiPersonali: {}, inboundGroupSessions: '{}' };
    const aggiungi = vi.fn(() => 3);
    const esito = await sincronizzaDaBackup({
      username: 'ada', token: 't', chiave: 'k',
      olm: { decryptBackupBundle: vi.fn(async () => bundle), aggiungiChiaviGruppi: aggiungi },
      api: { downloadKeyBackup: vi.fn(async () => ({ kdf_iterations: 1 })) },
      importaDati: vi.fn(async () => 0), leggiDato: vi.fn(async () => ({})),
    });
    expect(esito.esito).toBe('sincronizzato');
    expect(esito.chiavi).toBe(3);
    expect(aggiungi).toHaveBeenCalledWith('ada', bundle);
  });

  it('se l\'aggiunta fallisce la sincronia dei dati personali resta valida', async () => {
    const { sincronizzaDaBackup, _azzeraSincronia } = await import('../src/utils/sincroniaBackup');
    _azzeraSincronia();
    const esito = await sincronizzaDaBackup({
      username: 'ada', token: 't', chiave: 'k',
      olm: { decryptBackupBundle: vi.fn(async () => ({ username: 'ada' })), aggiungiChiaviGruppi: () => { throw new Error('x'); } },
      api: { downloadKeyBackup: vi.fn(async () => ({ kdf_iterations: 1 })) },
      importaDati: vi.fn(async () => 0), leggiDato: vi.fn(async () => ({})),
    });
    expect(esito.esito).toBe('sincronizzato');
    expect(esito.chiavi).toBe(0);
  });
});

describe('sync2 - olmService.aggiungiChiaviGruppi', () => {
  let olm;
  let Olm;
  beforeAll(async () => {
    olm = await import('../src/olmService');
    Olm = (await import('../src/crypto/olm.js')).default;
  });
  beforeEach(async () => {
    localStorage.clear();
    await olm.initOlm();
  });

  const chiave = () => {
    const uscente = new Olm.OutboundGroupSession();
    uscente.create();
    const entrante = new Olm.InboundGroupSession();
    entrante.create(uscente.session_key());
    return { id: entrante.session_id(), sessione: entrante };
  };
  const salvate = () => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.includes('inbound'))) || '{}');

  it('aggiunge solo le chiavi che mancano, non tocca quelle esistenti, registra solo i creatori mancanti', () => {
    const io = 'ada';
    const a = chiave();
    const b = chiave();
    olm.saveInboundGroupSessions(io, { [a.id]: a.sessione, [b.id]: b.sessione });
    const backup = olm.buildBackupBundlePayload(io);  // nel backup: A e B
    olm.saveInboundGroupSessions(io, { [a.id]: a.sessione });  // sul dispositivo: solo A
    const primaA = salvate()[a.id];
    localStorage.setItem(`palacan_creatori_chiavi_${io}`, JSON.stringify({ [a.id]: { utente: 'bob', stanza: 'r1' } }));
    backup.creatoriChiavi = JSON.stringify({ [a.id]: { utente: 'mallory' }, [b.id]: { utente: 'carla', stanza: 'r2' } });

    expect(olm.aggiungiChiaviGruppi(io, backup)).toBe(1);
    expect(Object.keys(olm.loadInboundGroupSessions(io)).sort()).toEqual([a.id, b.id].sort());
    expect(salvate()[a.id]).toBe(primaA);  // quella che c'era non e' stata riscritta
    const creatori = JSON.parse(localStorage.getItem(`palacan_creatori_chiavi_${io}`));
    expect(creatori[a.id].utente).toBe('bob');  // mai cambiato un creatore gia' noto
    expect(creatori[b.id].utente).toBe('carla');
    expect(olm.aggiungiChiaviGruppi(io, backup)).toBe(0);  // la seconda volta niente di nuovo
    expect(olm.aggiungiChiaviGruppi('altro', backup)).toBe(0);  // backup di un altro utente: niente
    expect(olm.aggiungiChiaviGruppi(io, null)).toBe(0);
  });

  it('App: dopo chiavi nuove la memoria delle chiavi si aggiorna senza perdere quelle gia\' aperte', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('if (esito.esito === \'sincronizzato\' && esito.chiavi > 0) {');
    expect(app).toContain('inboundGroupSessionsRef.current = { ...dalDispositivo, ...(inboundGroupSessionsRef.current || {}) };');
  });
});
