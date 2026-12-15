// tests/grp4cRegistroChiamate.test.js  [palacan-grp4c]
// Come grp4 e grp4b: il registro di una chiamata in un gruppo privato con i membri non noti partiva illeggibile per tutti.
// Ora prima di inviarlo si controllano i membri. FUORI dal CRYPTO LAYER.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-grp4c] registro delle chiamate nei gruppi con i membri non noti', () => {
  const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  const punto = app.indexOf('[palacan-grp4c] come grp4');
  it('sta FUORI dal CRYPTO LAYER', () => {
    expect(punto).toBeGreaterThan(app.indexOf('CRYPTO LAYER END'));
  });
  it('il controllo dei membri viene prima dell\'invio del registro', () => {
    const dopo = app.slice(punto, punto + 1200);
    const controllo = dopo.indexOf('await apiService.getRoomUsers(roomId, authTokenRef.current)');
    const invio = dopo.indexOf('await inviaAnonimoConTentativi({ roomId, token: authTokenRef.current, username, cipherBody: encryptedPayload, clientMsgId: tempId })');
    expect(controllo).toBeGreaterThan(0);
    expect(controllo).toBeLessThan(invio);
  });
});
