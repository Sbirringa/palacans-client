// tests/w1StatoGruppoDiag.test.js  [palacan-w1]
// Diagnostica: perche' i membri di una chat privata non si conoscono (gruppo "Weeeeee": il PC scrive e nessuno riceve).
// Solo ultime 4 cifre e numeri, niente nomi. Da togliere prima del lancio insieme alle altre righe [DIAG].
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-w1] diagnostica dello stato del gruppo', () => {
  const testo = readFileSync(resolve(process.cwd(), 'src/utils/statoGruppo.js'), 'utf8');
  it('leggiStatoGruppo scrive perche' + "'" + ' lo stato non da' + "'" + ' i membri (senza nomi)', () => {
    expect(testo).toContain('[DIAG] stato del gruppo ...${id.slice(-4)}: ${riga}');
    expect(testo).toContain("diagnosticaStato(roomId, io, esito, esito && esito.rifiutato ? await motivoRifiuto(");  // [palacan-w2allinea] da w2: con il motivo
    expect(testo).toContain("'senza_segreto'");
  });
  it('lo stato letto resta quello di prima per chi lo usa', async () => {
    const { leggiStatoGruppo } = await import('../src/utils/statoGruppo');
    expect(await leggiStatoGruppo('stanza-senza-segreto', 'io')).toBeNull();
  });
});
