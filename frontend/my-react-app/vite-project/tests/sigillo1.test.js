// tests/sigillo1.test.js  [palacan-sigillo1]
//
// Mittente AUTENTICATO nelle buste sigillate (inviti, ingressi, contatti, richieste della chiave di recapito): l'interno e'
// firmato dalla chiave principale di chi lo manda, sul testo che lega tipo, mittente, sua chiave d'identita', destinatario
// e contenuto. Crittografia vera (ed25519 + ML-DSA-65 dal modulo WASM), nessuna rete: il server e' finto.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import Olm from '../src/crypto/olm.js';
import { nuovaChiavePrincipale, firmaConPrincipale, testoAutofirma, CONTESTO_PRINCIPALE } from '../src/utils/chiavePrincipale';
import {
  CONTESTO_SIGILLO, TIPI_FIRMATI, canonico, testoSigillo, valutaSigillo, _azzeraSigilli,
} from '../src/utils/sigilloMittente';

let materiale = null;
let vista = null;

beforeAll(async () => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  await Olm.init();
  materiale = await nuovaChiavePrincipale();
  const auto = firmaConPrincipale(materiale, CONTESTO_PRINCIPALE, testoAutofirma('bob', materiale.ed, materiale.impronta));
  vista = { ed: materiale.ed, pq: materiale.pq, impronta: materiale.impronta, firma_ed: auto.fe, firma_pq: auto.fq, versione: 1 };
});

beforeEach(() => {
  _azzeraSigilli();
  localStorage.clear();
});

const conPrincipale = { getChiavePrincipale: async () => vista };
const senzaPrincipale = { getChiavePrincipale: async () => { throw Object.assign(new Error('Chiave principale non trovata'), { status: 404 }); } };

function invito(contenuto = { stanza: 's1', segreto: 'x'.repeat(64), nome: 'Gruppo' }) {
  return { v: 1, sender: 'bob', sender_key: 'C'.repeat(43), event_type: 'palacan.invito', content: contenuto, client_msg_id: 'k-1' };
}

function firmato(interno, destinatario = 'ada') {
  const { fe, fq } = firmaConPrincipale(materiale, CONTESTO_SIGILLO, testoSigillo(interno, destinatario));
  return { ...interno, firma_mittente: { impronta: materiale.impronta, firma_ed: fe, firma_pq: fq } };
}

describe('testo firmato', () => {
  it('JSON con le chiavi in ordine: lo stesso da entrambe le parti', () => {
    expect(canonico({ b: 1, a: { d: [1, 2], c: 'x' } })).toBe('{"a":{"c":"x","d":[1,2]},"b":1}');
    expect(canonico({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it('lega tipo, mittente, chiave, destinatario e contenuto, ma non il codice casuale', () => {
    const t = testoSigillo(invito(), 'ADA');
    expect(t.startsWith('palacans-sigillo-v1|palacan.invito|bob|')).toBe(true);
    expect(t).toContain('|ada|');
    expect(testoSigillo({ ...invito(), client_msg_id: 'altro' }, 'ada')).toBe(testoSigillo(invito(), 'ada'));
  });

  it('i tipi con il contenuto in chiaro sono tutti firmati', () => {
    // [palacan-chiaveaz2b] anche la chiave dell'azienda viaggia in chiaro dentro la busta: firmata come gli altri
    expect([...TIPI_FIRMATI].sort()).toEqual(['palacan.attivita_stato', 'palacan.chiave_azienda', 'palacan.contatto', 'palacan.ingresso', 'palacan.invito', 'palacan.recapito_richiesta']);  // [palacan-attivita1] anche il gettone di stato
  });
});

describe('chi apre la busta', () => {
  it('firma valida della chiave principale del mittente: firmata', async () => {
    expect(await valutaSigillo({ io: 'ada', interno: firmato(invito()), token: 'tk', api: conPrincipale })).toBe('firmata');
  });

  it('contenuto cambiato, diretta a un altro o altra chiave: rifiutata; senza firma: consegnata non autenticata', async () => {
    expect(await valutaSigillo({ io: 'ada', interno: invito(), token: 'tk', api: conPrincipale })).toBe('senza_firma');  // [palacan-sigillo2]
    const cambiato = { ...firmato(invito()), content: { stanza: 's1', segreto: 'y'.repeat(64), nome: 'Gruppo' } };
    expect(await valutaSigillo({ io: 'ada', interno: cambiato, token: 'tk', api: conPrincipale })).toBe('rifiutata');
    expect(await valutaSigillo({ io: 'cia', interno: firmato(invito(), 'ada'), token: 'tk', api: conPrincipale })).toBe('rifiutata');
    const altroMittente = { ...firmato(invito()), sender_key: 'D'.repeat(43) };
    expect(await valutaSigillo({ io: 'ada', interno: altroMittente, token: 'tk', api: conPrincipale })).toBe('rifiutata');
  });

  it('una chiave principale consegnata che non regge (autofirma rotta) non vale: senza firma utile', async () => {
    const rotta = { getChiavePrincipale: async () => ({ ...vista, firma_pq: vista.firma_pq.slice(0, -8) + 'AAAAAAAA' }) };
    expect(await valutaSigillo({ io: 'ada', interno: firmato(invito()), token: 'tk', api: rotta })).toBe('senza_principale');
  });

  it('mittente senza nessuna chiave principale (account di prima): senza_principale, si accetta senza fiducia', async () => {
    expect(await valutaSigillo({ io: 'ada', interno: invito(), token: 'tk', api: senzaPrincipale })).toBe('senza_principale');
  });
});

describe('collegamenti nel codice', () => {
  it('le buste si firmano alla partenza e si verificano all\'arrivo; niente accettazione automatica senza firma', () => {
    const buste = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(buste).toContain('const firma = await firmaSigilloQuandoPronta(mittente, interno, destinatario);');  // [palacan-sigillo2]
    expect(buste).toContain('const esito = await valutaSigillo({ io: username, interno, token, api: apiService });');
    expect(buste).toContain("if (esito === 'rifiutata') {");
    expect(buste).toContain('_firmata: firmata,');
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('if (data._firmata === true) accettaDirettaSeContatto(data.sender, data.content, token)');
  });
});

describe('sigillo1 - controlli dei dispositivi senza consumare chiavi usa e getta', () => {
  it('i soli controlli leggono /keys/{utente}/dispositivi; /device-bundles resta per aprire sessioni Olm', () => {
    const api = readFileSync('src/apiService.js', 'utf8');
    const lettura = api.slice(api.indexOf('export const getDispositiviDi'));
    expect(lettura).toContain('/dispositivi`');
    expect(lettura).toContain('dispositivi.principale =');
    expect(lettura.slice(0, lettura.indexOf('};'))).not.toContain('device-bundles');
    for (const file of ['src/utils/busteSigillate.js', 'src/utils/avvisoIdentita.js']) {
      const testo = readFileSync(file, 'utf8');
      expect(testo).not.toContain('getDeviceBundles');
      expect(testo).toContain('getDispositiviDi(');
    }
  });
});
