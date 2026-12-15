// tests/grp4bCodaUscita.test.js  [palacan-grp4b]
// Il messaggio "non inviato" di grp4 (gruppo con i membri non noti) veniva ritentato dalla coda di uscita SENZA il
// controllo dei membri: partiva cifrato con una chiave che nessuno aveva e la bolla diventava "inviato" (gruppo "Weeeeee").
// Ora anche la coda controlla i membri prima di cifrare e inviare. Tutto FUORI dal CRYPTO LAYER.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-grp4b] la coda di uscita non manda nei gruppi con i membri non noti', () => {
  const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  const inizio = app.indexOf('ritentaUscitaRef.current = async (soloId = null) => {');
  const coda = app.slice(inizio, app.indexOf('catch (erroreUscita)', inizio));

  it('sta FUORI dal CRYPTO LAYER', () => {
    expect(inizio).toBeGreaterThan(app.indexOf('CRYPTO LAYER END'));
  });

  it('il controllo dei membri viene PRIMA di ritentaVoce (che cifra e invia)', () => {
    const controllo = coda.indexOf('await apiService.getRoomUsers(voce.roomId, token)');
    const invio = coda.indexOf('const esito = await ritentaVoce(voce, {');
    expect(controllo).toBeGreaterThan(0);
    expect(controllo).toBeLessThan(invio);
    expect(coda).toContain("if (voce.canale !== 'stanza') {");
  });
});
