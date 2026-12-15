// tests/testi1.test.js  [palacan-testi1]
//
// I testi pubblici dicono come funziona Palacans oggi, in 5 lingue. Tornavano frasi false:
// - "compromettere un messaggio non compromette il successivo" (sbagliato per Megolm: una chiave copiata apre i
//   messaggi seguenti fino al cambio di chiave, non i precedenti);
// - "nessuna chiave privata condivisa nemmeno tra i tuoi dispositivi" (la chiave principale passa, chiusa, al
//   dispositivo che approvi; il backup porta le chiavi su un dispositivo nuovo);
// - "i messaggi restano finche' consegnati" (restano, cifrati, finche' non si eliminano o scadono);
// - il nome utente "conservato" senza dire come (cifrato, con un'impronta per trovarlo solo scritto esatto).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TESTI } from '../src/components/testiHome';
import { TESTI_PAGINE } from '../src/public/testiPagine';
import { TESTI_LEGALI } from '../src/public/testiLegali';
import { TESTI_SCENE } from '../src/public/testiScene';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const tutto = (o) => JSON.stringify(o);
const LOCALI = LINGUE.map((l) => readFileSync(join('src', 'locales', `${l}.json`), 'utf8')).join('\n');

describe('[palacan-testi1] niente frasi false', () => {
  it.each([
    'compromising one message does not compromise the next',
    'compromising one message never compromises the next',
    'compromettere un messaggio non compromette',
    'compromettre un message ne compromet',
    'comprometer un mensaje no compromete',
    'comprometer un mensaje nunca compromete',
    'ist die nächste trotzdem sicher',
    'gefährdet nie die nächste',
    'No private key is ever shared',
    'Nessuna chiave privata viene condivisa',
    "Aucune clé privée n'est partagée",
    'Ninguna clave privada se comparte',
    'Kein privater Schlüssel wird zwischen Geräten geteilt',
    'scattered fragments', 'frammenti sparsi', 'fragments épars', 'fragmentos dispersos', 'verstreute Fragmente',
    'Stretched to 256 bytes', 'Allungato a 256 byte',
    'nothing in your account leads back to you', "nel tuo account non c'è niente che porti a te",
  ])('"%s" non c\'e\' piu\'', (frase) => {
    const testi = tutto(TESTI) + tutto(TESTI_PAGINE) + tutto(TESTI_LEGALI) + tutto(TESTI_SCENE) + LOCALI;
    expect(testi.includes(frase)).toBe(false);
  });
});

describe('[palacan-testi1] i fatti, in 5 lingue', () => {
  it.each(LINGUE)('%s: la chiave di chat cambia anche alla risposta, nella home e in Sicurezza', (l) => {
    const risposta = /replies|risponde|répond|responde|antwortet/;
    expect(TESTI[l].keys.points[1]).toMatch(risposta);
    expect(TESTI_PAGINE[l].security.sections.find((s) => s.key === 'olm').paragraphs.join(' ')).toMatch(risposta);
  });

  it.each(LINGUE)('%s: i dispositivi nuovi entrano con il backup o con l\'approvazione', (l) => {
    expect(TESTI[l].devices.sub).toMatch(/backup|sauvegarde|copia de seguridad/i);
  });

  it.each(LINGUE)('%s: il nome utente e\' detto cifrato (Privacy, Tecnologia, FAQ)', (l) => {
    const cifrato = /encrypt|cifrat|chiffr|cifrad|verschlüssel/i;
    expect(TESTI_LEGALI[l].privacy.sections.find((s) => s.key === 'collect').items[0]).toMatch(cifrato);
    expect(TESTI_PAGINE[l].technology.sections.find((s) => s.key === 'auth').paragraphs.join(' ')).toMatch(cifrato);
    expect(TESTI_SCENE[l].faq.groups[0].items[2].a).toMatch(cifrato);
  });

  it.each(LINGUE)('%s: i messaggi restano fino all\'eliminazione, non "fino alla consegna"', (l) => {
    const consegna = /delivered or expire|consegnati o scadono|remise ou leur expiration|livraison ou leur expiration|entregan o caducan|zugestellt (sind|werden) oder ablaufen/;
    expect(tutto(TESTI_LEGALI[l])).not.toMatch(consegna);
    expect(tutto(TESTI_PAGINE[l])).not.toMatch(consegna);
  });

  it.each(LINGUE)('%s: i limiti dicono nome utente, notifiche e chiave copiata', (l) => {
    const limiti = TESTI_PAGINE[l].security.sections.find((s) => s.key === 'limits').items;
    expect(limiti).toHaveLength(7);
    expect(limiti.join(' ')).toMatch(/Apple, Google, Mozilla/);
  });

  it('il titolare resta "Palacans" finche\' la societa\' non esiste', () => {
    expect(readFileSync(join('src', 'public', 'testiLegali.js'), 'utf8')).toContain("export const TITOLARE = { nome: 'Palacans',");
  });
});
