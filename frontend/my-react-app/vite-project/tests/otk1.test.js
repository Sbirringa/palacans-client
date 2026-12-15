// tests/otk1.test.js  [palacan-otk1]
//
// Diagnostica sul dispositivo per le chiavi usa e getta sconosciute (OTK_MISMATCH del 10/12). Prima la prova che la
// prima ipotesi era sbagliata (un gruppo nuovo NON cancella le chiavi vecchie dall'account), poi la diagnostica.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import Olm from '../src/crypto/olm.js';
import {
  ricordaOtkPubblicate, chiaveDallErrore, esitoChiaveSconosciuta, GRUPPI_RICORDATI, _azzeraImpronteOtk,
} from '../src/utils/impronteOtk';
import { gestisciSessioneRotta } from '../src/utils/sessioniIncastrate';

beforeEach(() => {
  localStorage.clear();
  _azzeraImpronteOtk();
});

const errore = (chiave) => Object.assign(new Error(`OLM.BAD_MESSAGE_KEY_ID: sessione in entrata non creata: The pre-key message contained an unknown one-time key: ${chiave}`), { code: 'OTK_MISMATCH' });

describe('otk1 - la prima ipotesi era sbagliata (crittografia vera)', () => {
  it('dopo altri gruppi di chiavi usa e getta, quelle del primo gruppo aprono ancora una sessione', async () => {
    await Olm.init();
    const conto = new Olm.Account();
    conto.create();
    conto.generate_one_time_keys(50);
    const primo = Object.values(JSON.parse(conto.one_time_keys()).curve25519);
    conto.mark_keys_as_published();
    for (let i = 0; i < 3; i += 1) {
      conto.generate_one_time_keys(50);
      conto.mark_keys_as_published();
    }
    const altro = new Olm.Account();
    altro.create();
    const uscita = new Olm.Session();
    uscita.create_outbound(altro, JSON.parse(conto.identity_keys()).curve25519, primo[0]);
    const msg = uscita.encrypt('ciao');
    const entrata = new Olm.Session();
    expect(() => entrata.create_inbound_from(conto, JSON.parse(altro.identity_keys()).curve25519, msg.body)).not.toThrow();
  });
});

describe('otk1 - da dove veniva la chiave sconosciuta', () => {
  it('legge la chiave dall\'errore vero del 10/12', () => {
    expect(chiaveDallErrore(errore('qjrCNrbWO7Xk65DdxbOduhmUUSl3TRUeG2OKo1YAiBo'))).toBe('qjrCNrbWO7Xk65DdxbOduhmUUSl3TRUeG2OKo1YAiBo');
    expect(chiaveDallErrore(new Error('altro'))).toBeNull();
  });

  it('pubblicata qui (con il numero del gruppo) oppure mai pubblicata qui', () => {
    expect(ricordaOtkPubblicate({ a: 'AAAAAA111', b: 'BBBBBB222' })).toBe(1);
    expect(ricordaOtkPubblicate(['qjrCNrXYZ'])).toBe(2);
    expect(esitoChiaveSconosciuta(errore('qjrCNrbWO7Xk65'))).toEqual({ evento: 'chiave sconosciuta: era stata pubblicata qui, gruppo', numero: 2 });
    expect(esitoChiaveSconosciuta(errore('ZZZZZZ999999'))).toEqual({ evento: 'chiave sconosciuta: mai pubblicata qui, gruppi ricordati', numero: 2 });
  });

  it('ricorda solo gli ultimi gruppi e solo l\'inizio delle chiavi pubbliche', () => {
    for (let i = 0; i < GRUPPI_RICORDATI + 5; i += 1) ricordaOtkPubblicate([`K${String(i).padStart(5, '0')}resto-della-chiave`]);
    const salvato = JSON.parse(localStorage.getItem('palacan_otk_pubblicate'));
    expect(salvato).toHaveLength(GRUPPI_RICORDATI);
    expect(salvato[0].p[0]).toHaveLength(6);
    expect(JSON.stringify(salvato)).not.toContain('resto-della-chiave');
  });

  it('nel registro solo parole fisse e numeri, mai la chiave', async () => {
    ricordaOtkPubblicate(['qjrCNrXYZ']);
    const righe = [];
    await gestisciSessioneRotta({
      errore: errore('qjrCNrbWO7Xk65'), io: 'ada', mittente: 'bob', chiaveMittente: 'CURVA',
      registra: (e, n) => righe.push(`${e}${n == null ? '' : ` ${n}`}`),
    });
    expect(righe).toContain('chiave sconosciuta: era stata pubblicata qui, gruppo 1');
    expect(righe.join('|')).not.toContain('qjrC');
  });

  it('collegamento: ogni gruppo generato si ricorda (stessa riga, nessuna riga spostata in olmService)', () => {
    const olm = readFileSync('src/olmService.js', 'utf8');
    expect(olm).toContain("registraOlm('chiavi usa e getta generate', Object.keys(curve25519Keys).length); ricordaOtkPubblicate(curve25519Keys);");
  });
});

describe('otk2 - chiave gia\' usata qui (consegnata due volte)', () => {
  it('l\'inizio della chiave si legge dal messaggio pre-key vero del 10/12 (Awog + chiave)', async () => {
    const { chiaveDaPrekey } = await import('../src/utils/impronteOtk');
    expect(chiaveDaPrekey('AwogHw7NMAZE2vheb+RAwNdb1BCJG/8kTbCNgYPxuOnv3gASILWD')).toBe('Hw7NMA');
    expect(chiaveDaPrekey('AwogqjrCNrbWO7Xk65DdxbOduhmUUSl3TRUeG2OKo1YAiBoS')).toBe('qjrCNr');
    expect(chiaveDaPrekey('xyz')).toBeNull();
  });

  it('crittografia vera: la chiave nel messaggio pre-key e\' proprio quella presa dal destinatario', async () => {
    const { chiaveDaPrekey } = await import('../src/utils/impronteOtk');
    await Olm.init();
    const b = new Olm.Account();
    b.create();
    b.generate_one_time_keys(1);
    const otk = Object.values(JSON.parse(b.one_time_keys()).curve25519)[0];
    const a = new Olm.Account();
    a.create();
    const s = new Olm.Session();
    s.create_outbound(a, JSON.parse(b.identity_keys()).curve25519, otk);
    const m = s.encrypt('x');
    expect(m.type).toBe(0);
    expect(chiaveDaPrekey(m.body)).toBe(otk.slice(0, 6));
  });

  it('usata qui poi di nuovo sconosciuta: "gia\' usata qui, minuti fa N" (prima di "pubblicata qui")', async () => {
    const { ricordaOtkUsata, _usaOrologio } = await import('../src/utils/impronteOtk');
    ricordaOtkPubblicate(['Hw7NMAresto']);
    expect(ricordaOtkUsata('AwogHw7NMAZE2vheb', 1_000_000)).toBe(true);
    _usaOrologio(() => 1_000_000 + 7 * 60 * 1000);
    expect(esitoChiaveSconosciuta(errore('Hw7NMAZE2vheb+RAwNdb1BCJG'))).toEqual({ evento: 'chiave sconosciuta: gia\' usata qui, minuti fa', numero: 7 });
  });

  it('collegamento: ogni sessione in entrata da pre-key ricorda la chiave (stessa riga, nessuna riga spostata)', () => {
    const olm = readFileSync('src/olmService.js', 'utf8');
    expect(olm).toContain('newSession.create_inbound_from(accountForAttempt, senderIdentityKey, messageBody); ricordaOtkUsata(messageBody);');
    expect(olm).toContain('newSession.create_inbound(accountForAttempt, messageBody); ricordaOtkUsata(messageBody);');
  });
});
