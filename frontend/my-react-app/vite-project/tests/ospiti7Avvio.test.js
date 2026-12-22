// tests/ospiti7Avvio.test.js  [palacan-ospiti7]
//
// CI del 21/12 (commit 6cffd19, ospite-messaggi, due volte): dopo un ricaricamento l'amministratore non ritrovava piu' la
// chat con l'ospite. Diagnostica: prima "nel_dispositivo=1", dopo "nel_dispositivo=0". Causa (dal codice): all'avvio il
// primo elenco arriva PRIMA che i segreti siano caricati; formaOspite la rende "nascosta" e aziendale; applicaElenco
// sovrascriveva la voce privata del dispositivo con una aziendale e la salvava; caricati i segreti, niente ricaricava
// l'elenco (solo ogni 5 minuti). Vale per tutte le aziende con ospiti, non solo per la prova.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { formaOspite, ospiteNascostaOraConSegreto } from '../src/utils/linkOspite';

const leggi = (p) => readFileSync(p, 'utf8');

describe("ospiti7 - chat ospite dopo un ricaricamento", () => {
  it("nascosta senza segreto, poi segnalata una volta sola quando il segreto c'e'", () => {
    ospiteNascostaOraConSegreto(() => 's');  // svuota da prove precedenti
    const r = formaOspite({ id: 'o7-1', room_kind: 'ospite', is_corporate: true }, () => null);
    expect(r).toMatchObject({ ospite: true, nascosta: true });
    expect(ospiteNascostaOraConSegreto(() => null)).toBe(false);
    expect(ospiteNascostaOraConSegreto((id) => (id === 'o7-1' ? 'segreto' : null))).toBe(true);
    expect(ospiteNascostaOraConSegreto(() => 'segreto')).toBe(false);
  });
  it('con il segreto non e\' nascosta e non viene segnalata', () => {
    ospiteNascostaOraConSegreto(() => 's');
    const r = formaOspite({ id: 'o7-2', room_kind: 'ospite', is_corporate: true }, () => 'segreto');
    expect(r.nascosta).toBeUndefined();
    expect(ospiteNascostaOraConSegreto(() => 'segreto')).toBe(false);
  });
  it("elencoStanze: una chat nascosta non sovrascrive la voce privata del dispositivo; finita (chiusa) si', come prima", () => {
    const e = leggi('src/utils/elencoStanze.js');
    expect(e).toContain('if (primaAz && primaAz.privata && stanza.nascosta) return stanza;');
  });
  it("App: caricati i segreti, l'elenco si ricarica se una chat ospite ora si puo' mostrare", () => {
    const a = leggi('src/App.jsx');
    expect(a).toContain("if (ospiteNascostaOraConSegreto(segretoConfermatoOspiti7)) window.dispatchEvent(new CustomEvent('palacan:stanze-cambiate'));");
  });
});
