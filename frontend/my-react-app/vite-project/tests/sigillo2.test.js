// tests/sigillo2.test.js  [palacan-sigillo2]
//
// Dimostrato dalla CI del 10/12 (f75c8d3): subito dopo l'accesso l'invito della chat diretta partiva ~2 s PRIMA che la
// chiave principale fosse pubblicata, quindi senza firma: l'altro non lo accettava da solo e la chat non si apriva.
//   - chi manda aspetta che la chiave principale di questo dispositivo sia decisa (con un limite, una volta sola);
//   - chi riceve, se la busta e' firmata ma la chiave principale del mittente risultava assente (letta prima che la
//     pubblicasse), la rilegge subito;
//   - senza firma ma con una chiave principale: consegnata NON autenticata (mai accettata da sola), non persa;
//     una firma che non regge resta una busta alterata: scartata.
// Crittografia vera (ed25519 + ML-DSA-65 dal modulo WASM), nessuna rete.
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

import Olm from '../src/crypto/olm.js';
import { nuovaChiavePrincipale, firmaConPrincipale, testoAutofirma, CONTESTO_PRINCIPALE } from '../src/utils/chiavePrincipale';
import {
  attendiPrincipalePrimaDiFirmare, firmaSigilloQuandoPronta, valutaSigillo, PASSO_ATTESA_MS, _azzeraSigilli,
} from '../src/utils/sigilloMittente';

let materiale = null;
let vista = null;
// stato della chiave principale di QUESTO dispositivo, come lo vedrebbe chiavePrincipale.js
const chiavePrincipalePerBackup = vi.fn(() => null);
const statoQuestoDispositivo = vi.fn(() => null);
const dip = (attendi) => ({ attendi, materiale: chiavePrincipalePerBackup, stato: statoQuestoDispositivo });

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
  chiavePrincipalePerBackup.mockReset().mockReturnValue(null);
  statoQuestoDispositivo.mockReset().mockReturnValue(null);
});

const invito = () => ({ v: 1, sender: 'bob', sender_key: 'C'.repeat(43), event_type: 'palacan.invito',
  content: { stanza: 's1', segreto: 'x'.repeat(64) }, client_msg_id: 'k-1' });

describe('chi manda: aspetta la chiave principale appena dopo l\'accesso', () => {
  it('senza attesa impostata non aspetta (e senza chiave non firma)', async () => {
    const attendi = vi.fn(async () => {});
    expect(await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip(attendi))).toBeNull();
    expect(attendi).not.toHaveBeenCalled();
  });

  it('la chiave arriva dopo ~2 s (come nella CI): la busta parte FIRMATA', async () => {
    attendiPrincipalePrimaDiFirmare(20000);
    let passi = 0;
    const attendi = vi.fn(async () => {
      passi += 1;
      if (passi === 8) chiavePrincipalePerBackup.mockReturnValue(materiale);
    });
    const firma = await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip(attendi));
    expect(attendi).toHaveBeenCalledTimes(8);
    expect(firma && firma.impronta).toBe(materiale.impronta);
    const interno = { ...invito(), firma_mittente: firma };
    expect(await valutaSigillo({ io: 'ada', interno, token: 'tk', api: { getChiavePrincipale: async () => vista } })).toBe('firmata');
  });

  it('dispositivo da approvare (nessuna chiave su questo dispositivo): non aspetta', async () => {
    attendiPrincipalePrimaDiFirmare(20000);
    statoQuestoDispositivo.mockReturnValue({ io: 'bob', stato: 'da_approvare' });
    const attendi = vi.fn(async () => {});
    expect(await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip(attendi))).toBeNull();
    expect(attendi).not.toHaveBeenCalled();
  });

  it('la chiave non arriva: aspetta al massimo il limite, e le buste dopo non aspettano piu\'', async () => {
    attendiPrincipalePrimaDiFirmare(2000);
    const attendi = vi.fn(async () => {});
    expect(await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip(attendi))).toBeNull();
    expect(attendi).toHaveBeenCalledTimes(2000 / PASSO_ATTESA_MS);
    attendi.mockClear();
    expect(await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip(attendi))).toBeNull();
    expect(attendi).not.toHaveBeenCalled();
  });
});

describe('chi riceve', () => {
  it('chiave principale letta "assente" prima che il mittente la pubblicasse: con la busta firmata si rilegge subito', async () => {
    let pubblicata = false;
    const api = { getChiavePrincipale: vi.fn(async () => {
      if (!pubblicata) throw Object.assign(new Error('Chiave principale non trovata'), { status: 404 });
      return vista;
    }) };
    expect(await valutaSigillo({ io: 'ada', interno: invito(), token: 'tk', api })).toBe('senza_principale');
    pubblicata = true;
    chiavePrincipalePerBackup.mockReturnValue(materiale);
    const firma = await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip());
    expect(await valutaSigillo({ io: 'ada', interno: { ...invito(), firma_mittente: firma }, token: 'tk', api })).toBe('firmata');
    expect(api.getChiavePrincipale).toHaveBeenCalledTimes(2);
  });

  it('senza firma ma con chiave principale: consegnata non autenticata; firma alterata: scartata', async () => {
    const api = { getChiavePrincipale: async () => vista };
    expect(await valutaSigillo({ io: 'ada', interno: invito(), token: 'tk', api })).toBe('senza_firma');
    chiavePrincipalePerBackup.mockReturnValue(materiale);
    const firma = await firmaSigilloQuandoPronta('bob', invito(), 'ada', dip());
    const alterata = { ...invito(), content: { stanza: 's1', segreto: 'y'.repeat(64) }, firma_mittente: firma };
    expect(await valutaSigillo({ io: 'ada', interno: alterata, token: 'tk', api })).toBe('rifiutata');
  });
});

describe('collegamenti nel codice', () => {
  it('l\'app imposta l\'attesa; la busta senza firma di chi ha una chiave principale si scarta (F5b)', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app).toContain('attendiPrincipalePrimaDiFirmare(20000);');
    expect(app).toContain('if (data._firmata === true) accettaDirettaSeContatto(data.sender, data.content, token)');
    const buste = readFileSync('src/utils/busteSigillate.js', 'utf8');
    expect(buste).toContain("if (esito === 'senza_firma') {");
    expect(buste).toContain("firmata = esito === 'firmata';");
  });
});
