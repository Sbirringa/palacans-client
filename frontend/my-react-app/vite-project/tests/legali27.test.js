// tests/legali27.test.js  [palacan-legali27]
// Privacy, Termini e documenti tecnici dicono le cose vere sui file, sulle modifiche, sulle eliminazioni e sulla chiave in due
// meta': stesse voci nelle 5 lingue, numeri uguali a quelli del codice, nessuna promessa assoluta.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import { ORE_MODIFICA } from '../src/utils/modifiche';
import { SENZA_SERVER_MS } from '../src/utils/sigilloStanze';
import { DATA_TESTI_LEGALI, TESTI_LEGALI } from '../src/public/testiLegali';
import { AGGIUNTE, GIORNI_FILE_AZIENDA, GIORNI_FILE_FREE, ORE_MODIFICA_DETTE } from '../src/public/testiLegaliFile';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const RADICE = resolve(process.cwd(), '../../..');
const leggi = (p) => readFileSync(join(RADICE, p), 'utf8');
const sezione = (l, dove, key) => TESTI_LEGALI[l][dove].sections.find((s) => s.key === key);
const forma = (v) => (Array.isArray(v) ? v.map(forma) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'key' ? x : forma(x)])) : typeof v);

describe('[palacan-legali27] testi legali e documenti', () => {
  it('stesse aggiunte in tutte le lingue, una volta sola, al loro posto', () => {
    expect(DATA_TESTI_LEGALI >= '2027-01-01').toBe(true);
    for (const l of LINGUE) {
      expect(forma(AGGIUNTE[l]), l).toEqual(forma(AGGIUNTE.en));
      const chiavi = TESTI_LEGALI[l].privacy.sections.map((s) => s.key);
      expect(chiavi.filter((k) => k === 'files'), l).toHaveLength(1);
      expect(chiavi.indexOf('files'), l).toBe(chiavi.indexOf('company') - 1);
      const t = TESTI_LEGALI[l].terms.sections.map((s) => s.key);
      expect(t.indexOf('files'), l).toBe(t.indexOf('content') + 1);
      const insieme = JSON.stringify(TESTI_LEGALI[l]);
      expect(insieme.split(JSON.stringify(AGGIUNTE[l].collect)), l).toHaveLength(2);
      expect(sezione(l, 'privacy', 'retention').items.at(-1).endsWith(AGGIUNTE[l].account), l).toBe(true);
    }
  });

  it('i numeri dei testi sono quelli del codice', () => {
    expect(ORE_MODIFICA_DETTE).toBe(ORE_MODIFICA);
    expect(SENZA_SERVER_MS).toBe(5 * 60 * 1000);
    for (const l of LINGUE) {
      const durate = AGGIUNTE[l].retention;
      expect(durate[0], l).toContain(String(GIORNI_FILE_FREE));
      expect(durate[1], l).toContain(String(GIORNI_FILE_AZIENDA));
      expect(durate[3], l).toContain(String(ORE_MODIFICA));
      expect(AGGIUNTE[l].termsFiles.paragraphs[1], l).toContain(String(GIORNI_FILE_FREE));
      expect(AGGIUNTE[l].termsCompany, l).toContain(String(GIORNI_FILE_AZIENDA));
    }
    const limiti = join(RADICE, 'backend/utils/limiti_file.py');
    if (existsSync(limiti)) {  // nella copia pubblica il server non c'e'
      expect(readFileSync(limiti, 'utf8')).toContain(`"free_giorni": (${GIORNI_FILE_FREE},`);
      expect(leggi('backend/utils/file_cifrati.py')).toContain(`GIORNI_DOPO_LA_SCADENZA = ${GIORNI_FILE_AZIENDA}`);
    }
  });

  it('chi tratta i dati e i limiti sono detti in ogni lingua, senza promesse assolute', () => {
    for (const l of LINGUE) {
      expect(AGGIUNTE[l].where, l).toMatch(/Cloudflare.*R2.*Fly\.io.*(Data Privacy Framework|Marco de Privacidad de Datos)/);
      expect(JSON.stringify(TESTI_LEGALI[l]), l).not.toContain('Metered');  // [palacan-inoltro1] le chiamate passano dal nostro inoltro
      expect(AGGIUNTE[l].company[1], l).toMatch(/modified app|app modificata|application modifiée|aplicación modificada|veränderten App/);
      expect(JSON.stringify(AGGIUNTE[l]), l).not.toMatch(/100 ?%|impossib|inviolab|unhackable|unbreakable|unknackbar|militar/i);
    }
  });

  it('documenti tecnici: file, chiave in due meta\' e i loro limiti', () => {
    if (!existsSync(join(RADICE, 'docs'))) return;
    const [a, p, t] = ['ARCHITECTURE', 'PROTOCOL', 'THREAT_MODEL'].map((n) => leggi(`docs/${n}.md`));
    for (const frase of ['### 3.6 Files', 'Cloudflare R2, European Union jurisdiction', '**What it sees in transit.**']) expect(a, frase).toContain(frase);
    for (const frase of ['### 5.1 Edits and deletions', '### 5.2 Files', '### 11.1 Company chats: the two-part key', 'palacans-file-v1', 'palacans-sigillo-v1', 'palacans-elimina-v1']) expect(p, frase).toContain(frase);
    for (const frase of ['**Removing a person does not erase what they took.**', '**The server\'s half can be lost.**', 'does not scan files for malware']) expect(t, frase).toContain(frase);
  });
});
