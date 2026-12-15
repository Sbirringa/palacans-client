// tests/doppioni1Regole.test.js  [palacan-doppioni1]
//
// Doppioni dei messaggi da dispositivo a dispositivo (registro del 14/12): un messaggio Olm gia' aperto che torna una
// seconda volta veniva preso per una sessione rotta (sostituzione di tutte le chiavi usa e getta, segnale di sblocco).
// Qui le regole, senza crittografia: impronte, doppione = solo conferma, chiave "gia' usata qui" = niente sostituzione.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  improntaMessaggioOlm, messaggioGiaAperto, segnaMessaggioAperto, erroreDoppione, eDoppione, MASSIMO, _azzeraPerProve,
} from '../src/utils/olmMessaggiAperti';
import { gestisciSessioneRotta, _azzeraFreni } from '../src/utils/sessioniIncastrate';
import { ricordaOtkUsata, _azzeraImpronteOtk } from '../src/utils/impronteOtk';

// stessa regola di isRoomKeyResendTrigger in App.jsx (codice e parole), per provarla senza caricare App
const isRoomKeyResendTriggerFinto = (e) => {
  const code = e?.code || null;
  const message = String(e?.message || e || '');
  return code === 'OTK_MISMATCH' || message.includes('BAD_MESSAGE_KEY_ID') || message.includes('OTK_MISMATCH') || message.includes('non è pre-key');
};

beforeEach(() => {
  localStorage.clear();
  _azzeraFreni();
  _azzeraImpronteOtk();
  _azzeraPerProve('anna');
});

describe('impronte dei messaggi gia\' aperti', () => {
  it('stessa chiave, tipo e messaggio = stessa impronta; basta un carattere diverso per cambiarla', async () => {
    const a = await improntaMessaggioOlm('chiaveBob', 0, 'AwogCORPO');
    expect(a).toMatch(/^[A-Za-z0-9+/=]{24}$/);
    expect(await improntaMessaggioOlm('chiaveBob', 0, 'AwogCORPO')).toBe(a);
    expect(await improntaMessaggioOlm('chiaveBob', 0, 'AwogCORPx')).not.toBe(a);
    expect(await improntaMessaggioOlm('chiaveEva', 0, 'AwogCORPO')).not.toBe(a);
    expect(await improntaMessaggioOlm('chiaveBob', 1, 'AwogCORPO')).not.toBe(a);
    expect(await improntaMessaggioOlm('chiaveBob', 0, null)).toBeNull();
  });

  it('ricordate per utente, mai il messaggio in chiaro, al massimo MASSIMO', async () => {
    const i = await improntaMessaggioOlm('k', 0, 'messaggio-segreto-cifrato');
    expect(messaggioGiaAperto('anna', i)).toBe(false);
    segnaMessaggioAperto('anna', i);
    expect(messaggioGiaAperto('anna', i)).toBe(true);
    expect(messaggioGiaAperto('bruno', i)).toBe(false);
    expect(JSON.stringify(localStorage)).not.toContain('messaggio-segreto-cifrato');
    for (let n = 0; n < MASSIMO + 50; n += 1) segnaMessaggioAperto('anna', `x${n}`);
    expect(JSON.parse(localStorage.getItem('palacan_olm_aperti_anna')).length).toBe(MASSIMO);
    expect(messaggioGiaAperto('anna', i)).toBe(false);  // la piu' vecchia esce
    expect(messaggioGiaAperto('anna', `x${MASSIMO + 49}`)).toBe(true);
  });

  it('l\'errore del doppione non contiene nessuna parola che fa partire riparazioni o session_reset', () => {
    const e = erroreDoppione();
    expect(eDoppione(e)).toBe(true);
    expect(eDoppione(new Error('unknown one-time key: AAAA'))).toBe(false);
    for (const parola of ['unknown one-time key', 'OTK_MISMATCH', 'BAD_MESSAGE_KEY_ID', 'non è pre-key', 'not pre-key']) {
      expect(e.message).not.toContain(parola);
    }
    expect(e.code).not.toBe('OTK_MISMATCH');
    expect(isRoomKeyResendTriggerFinto(e)).toBe(false);
  });
});

function attrezzi() {
  return {
    ripara: vi.fn(async () => {}),
    mandaSegnale: vi.fn(async () => true),
    conferma: vi.fn(),
    registra: vi.fn(),
  };
}

describe('gestisciSessioneRotta', () => {
  it('doppione: solo conferma, niente sostituzione delle chiavi, niente segnale', async () => {
    const a = attrezzi();
    const esito = await gestisciSessioneRotta({ errore: erroreDoppione(), io: 'anna', mittente: 'bruno', chiaveMittente: 'kB', ...a });
    expect(esito).toMatchObject({ gestito: true, doppione: true, riparato: false, segnale: false, confermato: true });
    expect(a.ripara).not.toHaveBeenCalled();
    expect(a.mandaSegnale).not.toHaveBeenCalled();
    expect(a.conferma).toHaveBeenCalledTimes(1);
    expect(a.registra).toHaveBeenCalledWith('doppione: messaggio gia\' aperto qui, scartato');
  });

  it('chiave "gia\' usata qui": le nostre chiavi sul server sono buone, niente sostituzione; il segnale resta', async () => {
    ricordaOtkUsata('AwogQUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo');
    const a = attrezzi();
    const esito = await gestisciSessioneRotta({
      errore: new Error('unknown one-time key: QUJDREVGR0hJSktM'), io: 'anna', mittente: 'bruno', chiaveMittente: 'kB', ...a,
    });
    expect(a.registra).toHaveBeenCalledWith('chiave sconosciuta: gia\' usata qui, minuti fa', expect.any(Number));
    expect(a.ripara).not.toHaveBeenCalled();
    expect(esito.riparato).toBe(false);
    expect(a.mandaSegnale).toHaveBeenCalledTimes(1);
    expect(a.conferma).toHaveBeenCalledTimes(1);
  });

  it('chiave mai pubblicata qui: come prima, le chiavi sul server si sostituiscono', async () => {
    const a = attrezzi();
    const esito = await gestisciSessioneRotta({
      errore: new Error('unknown one-time key: Wlp6enp6enp6'), io: 'anna', mittente: 'bruno', chiaveMittente: 'kB', ...a,
    });
    expect(a.ripara).toHaveBeenCalledTimes(1);
    expect(esito.riparato).toBe(true);
    expect(a.mandaSegnale).toHaveBeenCalledTimes(1);
  });
});
