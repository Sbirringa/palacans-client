// tests/testiAziendaA1.test.js  [palacan-testiaz1]
//
// Blocco A, passo A1.3: i testi dicono il vero sulle aziende dopo la chiave dell'azienda, per un pubblico mondiale.
//   - il mittente dei messaggi aziendali NON e' sigillato per l'amministratore: il server non lo conserva affatto;
//   - l'amministratore legge solo le chat di cui fa parte (come chiunque);
//   - nomi di reparti, chat e ruoli cifrati con la chiave dell'azienda;
//   - autorita' di controllo: quella del proprio Paese, capofila il Garante; diritti in piu' altrove (California, Brasile);
//   - SECURITY.md non dice in che lingue scrivere; README pubblico: passphrase, aziende vere.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' } }) }));
import { TESTI_LEGALI } from '../src/public/testiLegali';
import { TESTI_SCENE } from '../src/public/testiScene';
import { TESTI_PAGINE } from '../src/public/testiPagine';

const LINGUE = ['en', 'it', 'fr', 'es', 'de'];
const RADICE = join(process.cwd(), '..', '..', '..');
const leggi = (p) => readFileSync(join(RADICE, p), 'utf8');
const tutto = (x) => JSON.stringify(x);
// [palacan-testiaz1b] in tedesco 'versiegelt' da solo e' anche la consegna sigillata (vera): si cerca solo la frase vecchia
const VECCHIE = /sealed with the company key|sigillato con la chiave dell'azienda|scellé avec la clé|sellado con la clave|mit dem Schlüssel des Unternehmens versiegelt|see who sends each message|vede chi invia ogni messaggio|voit qui envoie chaque message|ve quién envía cada mensaje|sieht, wer jede Nachricht|can see who sent each message|vede chi ha scritto ogni messaggio|Vede chi ha inviato ogni messaggio|voit qui a envoyé chaque message|ve quién envió cada mensaje|sieht, wer jede Nachricht gesendet/i;

describe('A1.3 - testi sulle aziende e per un pubblico mondiale', () => {
  it.each(LINGUE)('%s: niente mittente sigillato ne\' amministratore che vede chi scrive', (l) => {
    expect(tutto(TESTI_LEGALI[l])).not.toMatch(VECCHIE);
    expect(tutto(TESTI_SCENE[l])).not.toMatch(VECCHIE);
    expect(tutto(TESTI_PAGINE[l])).not.toMatch(VECCHIE);
  });

  it.each(LINGUE)('%s: Privacy con la chiave dell\'azienda, Garante capofila e diritti ovunque', (l) => {
    const p = tutto(TESTI_LEGALI[l].privacy);
    expect(p).toMatch(/Garante per la protezione dei dati personali/);
    expect(p).toMatch(/California|Californie|Kalifornien/);
    expect(p).not.toMatch(/en France, c'est la CNIL|en España es la AEPD|in Italy this is the Garante|in Italia è il Garante|in Italien ist das der Garante/);
  });

  it('documenti e repository pubblico', () => {
    expect(leggi('SECURITY.md')).not.toMatch(/English or Italian/);
    const arch = leggi('docs/ARCHITECTURE.md');
    expect(arch).toContain('**names are encrypted.**');
    expect(arch).not.toMatch(/stores the sender only sealed/);
    expect(leggi('docs/THREAT_MODEL.md')).toContain('themselves included');
    expect(leggi('docs/THREAT_MODEL.md')).not.toMatch(/admin can see who sent each message/);
    expect(leggi('formale/README.md')).not.toMatch(/sigillato per la chiave dell'azienda, che l'amministratore può aprire/);
    const esporta = leggi('strumenti/esporta_pubblico.py');
    expect(esporta).toContain('protected by a passphrase you choose');
    expect(esporta).not.toMatch(/sealed to the company's key for the admin/);
  });
});
