// tests/antep1Anteprime.test.jsx  [palacan-antep1]
// Anteprima dell'ultimo messaggio nell'elenco chat: cifrata sul dispositivo, scade con l'auto-eliminazione,
// "N messaggi nuovi" quando ci sono messaggi non ancora aperti, sparisce con la chat lasciata.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { _usaArchivio, leggiDato } from '../src/utils/cronologiaLocale';
import { impostaUtenteNomi, dimenticaNomi } from '../src/utils/nomiStanze';
import {
  ricordaAnteprima, anteprimaDi, testoAnteprima, dimenticaAnteprima, prontoAnteprime, _azzeraAnteprime, VOCE_ANTEPRIME, MAX_TESTO,
} from '../src/utils/anteprimeChat';
import { VOCI_DATI_PERSONALI } from '../src/utils/datiPersonali';
import { applicaElenco, dimenticaStanza, dimenticaElenco } from '../src/utils/elencoStanze';

function archivio() {
  const utenti = new Map();
  return (u) => {
    if (!utenti.has(u)) utenti.set(u, { stanze: new Map(), chiavi: new Map() });
    const d = utenti.get(u);
    return { leggi: async (s, k) => d[s].get(k), scrivi: async (s, k, v) => { d[s].set(k, v); }, cancella: async () => true };
  };
}
const R = '11111111-1111-4111-8111-111111111111';

beforeAll(() => {
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});
beforeEach(async () => {
  _usaArchivio(archivio());
  _azzeraAnteprime();
  dimenticaElenco();
  dimenticaNomi();
  await impostaUtenteNomi('alice');
});

describe('antep1 - testo', () => {
  it('una riga sola, accorciata, mai vuota', () => {
    expect(testoAnteprima({ text: '  ciao\n\ncome   va?  ' })).toBe('ciao come va?');
    expect(testoAnteprima({ text: 'x'.repeat(200) })).toHaveLength(MAX_TESTO);
    expect(testoAnteprima({ text: '   ' })).toBeNull();
    expect(testoAnteprima({})).toBeNull();
    expect(testoAnteprima({ text: '📞 Chiamata vocale persa' }, () => '📞 Missed voice call')).toBe('📞 Missed voice call');
  });
});

describe('antep1 - ricordare e scadere', () => {
  it('ricorda l\'ultima riga, la aggiorna, la toglie se la chat resta vuota', async () => {
    await ricordaAnteprima(R, { id: 'm1', text: 'primo' }, { ora: 1000 });
    expect(anteprimaDi(R, 1000)).toMatchObject({ id: 'm1', testo: 'primo', mio: false });
    await ricordaAnteprima(R, { id: 'm2', text: 'secondo' }, { mio: true, ora: 2000 });
    expect(anteprimaDi(R, 2000)).toMatchObject({ testo: 'secondo', mio: true });
    await ricordaAnteprima(R, null);
    expect(anteprimaDi(R)).toBeNull();
  });

  it('con l\'auto-eliminazione l\'anteprima scade insieme al messaggio', async () => {
    await ricordaAnteprima(R, { id: 'm1', text: 'a tempo' }, { minuti: 5, ora: 10_000 });
    expect(anteprimaDi(R, 10_000 + 4 * 60_000)).not.toBeNull();
    expect(anteprimaDi(R, 10_000 + 5 * 60_000)).toBeNull();
    // lo stesso messaggio rivisto non allunga la scadenza
    await ricordaAnteprima(R, { id: 'm1', text: 'a tempo' }, { minuti: 5, ora: 10_000 + 3 * 60_000 });
    expect(anteprimaDi(R, 10_000 + 5 * 60_000)).toBeNull();
  });

  it('cifrata nella cronologia del dispositivo, ma NON nel backup', async () => {
    await ricordaAnteprima(R, { id: 'm1', text: 'segreto' }, { ora: 1 });
    await new Promise((r) => setTimeout(r, 450));
    expect((await leggiDato('alice', VOCE_ANTEPRIME))[R].testo).toBe('segreto');
    expect(VOCI_DATI_PERSONALI).not.toContain(VOCE_ANTEPRIME);
    _azzeraAnteprime();
    await prontoAnteprime();
    expect(anteprimaDi(R)).toMatchObject({ testo: 'segreto' });  // dopo una ricarica
  });

  it('chat lasciata: l\'anteprima sparisce', async () => {
    await applicaElenco([{ id: R, room_kind: 'consumer', workspace_id: null, is_corporate: false }]);
    await ricordaAnteprima(R, { id: 'm1', text: 'ciao' });
    await dimenticaStanza(R);
    expect(anteprimaDi(R)).toBeNull();
    dimenticaAnteprima('altra');  // nessun errore
  });
});

describe('antep1 - collegamenti', () => {
  const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
  it('la Dashboard ricorda l\'ultima riga della chat aperta e l\'elenco la mostra', () => {
    expect(dash).toContain('ricordaAnteprima(currentRoom.id, ultimo, {');
    expect(dash).toContain("t('dashboard.list_item.new_messages', { count: unread })");
    expect(dash).toContain('const anteprimaDi = usaAnteprime();');
  });

  it('testi nelle 5 lingue', () => {
    for (const l of ['it', 'en', 'fr', 'es', 'de']) {
      const d = JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8').replace(/^﻿/, '')).dashboard.list_item;
      for (const k of ['new_messages_one', 'new_messages_other', 'you_prefix']) expect(typeof d[k], `${l}: ${k}`).toBe('string');
      expect(d.new_messages_other).toContain('{{count}}');
    }
  });
});
