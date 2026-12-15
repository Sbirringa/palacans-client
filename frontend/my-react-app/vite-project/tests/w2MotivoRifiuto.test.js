// tests/w2MotivoRifiuto.test.js  [palacan-w2]
// Diagnostica: PERCHE' lo stato firmato di un gruppo viene rifiutato (PC 4 chat su 8, iPhone 3 su 8). Solo parole fisse.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-w2] motivo del rifiuto dello stato del gruppo', () => {
  const testo = readFileSync(resolve(process.cwd(), 'src/utils/statoGruppo.js'), 'utf8');
  it('ripete i controlli di statoValido e dice quale non regge', () => {
    for (const m of ['versione_diversa', 'firma_ed25519', 'chiave_autore_sconosciuta', 'pq_chiave_non_scaricata', 'pq_firma_non_valida', 'pq_mancante_in_stanza_ibrida', 'transizione_non_valida']) {
      expect(testo).toContain(`'${m}'`);
    }
    expect(testo).toContain('errore=${(e && e.name)');
  });
  it('lo stato rifiutato resta rifiutato (la DIAG non cambia il risultato)', () => {
    expect(testo).toContain("contenuto: valido ? contenuto : null, rifiutato: !valido");
    expect(testo).toContain('return (esito && esito.contenuto) || null;');
  });
});
