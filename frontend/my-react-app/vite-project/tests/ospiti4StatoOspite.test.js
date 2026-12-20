// tests/ospiti4StatoOspite.test.js  [palacan-ospiti4]
//
// Prova 3 sugli ospiti: l'ospite entrava, il dipendente lo metteva nello stato firmato del gruppo, poi la sincronizzazione
// del creatore lo TOGLIEVA (non e' tra i partecipanti del server: per progetto non lo sara' mai) e provava a cambiare il
// segreto (403). Risultato: "Membri della chat privata non ancora noti", messaggi mai partiti.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { segnaChatOspite, eChatOspite, _dimenticaChatOspite } from '../src/utils/chatOspiteNote.js';
import { formaOspite } from '../src/utils/linkOspite.js';

const STANZA = '0958aaaa-1111-4222-8333-444455556666';

describe('ospiti4 - chat con ospite note al dispositivo', () => {
  beforeEach(() => _dimenticaChatOspite());
  it('segna e riconosce (spazi e numeri compresi), niente per le altre', () => {
    expect(eChatOspite(STANZA)).toBe(false);
    segnaChatOspite(` ${STANZA} `);
    expect(eChatOspite(STANZA)).toBe(true);
    expect(eChatOspite('altra')).toBe(false);
    segnaChatOspite('');
    expect(eChatOspite('')).toBe(false);
  });
  it("l'elenco delle chat segna le chat con ospite (anche finite o senza segreto), non le altre", () => {
    formaOspite({ id: STANZA, room_kind: 'ospite' }, () => null);
    expect(eChatOspite(STANZA)).toBe(true);
    formaOspite({ id: 'b1', room_kind: 'department' }, () => 'segreto');
    expect(eChatOspite('b1')).toBe(false);
  });
});

describe('ospiti4 - collegamenti', () => {
  it("il creatore non toglie dallo stato chi il server non elenca, se la chat e' con ospite", () => {
    const s = readFileSync('src/utils/statoGruppo.js', 'utf8');
    expect(s).toContain('if (io === contenuto.creatore && !eChatOspite(roomId)) membri = membri.filter((m) => presenti.includes(m) || m === io);');
    expect(s).not.toContain('    if (io === contenuto.creatore) membri = membri.filter(');
  });
  it("l'ospite fuori dallo stato rimanda la busta d'ingresso; il dipendente segna la chat quando lo ammette", () => {
    const a = readFileSync('src/apiService.js', 'utf8');
    expect(a).toContain('ripetiIngressoOspite(id, token).catch(() => false);');
    const o = readFileSync('src/utils/ospitiApp.js', 'utf8');
    expect(o).toContain('export async function ripetiIngressoOspite(');
    expect(o).toContain('    segnaChatOspite(stanza);');
  });
});
