// tests/grp4MaiPersiInSilenzio.test.js  [palacan-grp4]
// In un gruppo privato con i membri non noti (stato del gruppo non leggibile) il messaggio partiva lo stesso: cifrato con
// una chiave che nessuno aveva ricevuto, salvato sul server, illeggibile per tutti, senza avviso (gruppo "Weeeeee"). Ora
// prima di cifrare si controlla: senza membri noti il messaggio resta "non inviato" e compare l'avviso.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('[palacan-grp4] mai un messaggio perso in silenzio', () => {
  const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
  const inizio = app.indexOf('const handleSendMessage = async');
  const invio = app.slice(inizio, app.indexOf('/* ── Auth handlers', inizio));
  const cryptoFine = app.indexOf('CRYPTO LAYER END');

  it('il controllo sta in handleSendMessage, FUORI dal CRYPTO LAYER', () => {
    expect(inizio).toBeGreaterThan(cryptoFine);
    expect(invio).toContain("if (privata && currentRoomRef.current?.room_kind !== 'direct') {");
  });

  it('il controllo viene PRIMA della cifratura del messaggio', () => {
    const controllo = invio.indexOf('await apiService.getRoomUsers(roomId, token)');
    const cifratura = invio.indexOf('olmService.encryptGroupMessage(');
    expect(controllo).toBeGreaterThan(0);
    expect(controllo).toBeLessThan(cifratura);
  });

  it('senza membri noti: avviso "non inviato" (oltre alla coda di uscita di sempre)', () => {
    expect(invio).toContain("setSendRejectedEvent({ reason: 'membri_sconosciuti', clientMsgId: tempId, _receivedAt: Date.now() })");
    expect(invio).toContain("failed: true, failReason: 'offline'");
  });
});
