// tests/a2fase1Preferenze.test.js  [palacan-a2fase1]
//
// Blocco A, passo A2 (fase 1): l'app non manda piu' al server preferiti, notifiche spente e "letto fino a", nemmeno
// per una chat che il dispositivo non conosce ancora (prima c'era un ripiego verso il server). Suoni, stellina e
// campanella usano i valori del dispositivo (applicaElenco li mette al posto di quelli del server).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const api = readFileSync('src/apiService.js', 'utf8');
const elenco = readFileSync('src/utils/elencoStanze.js', 'utf8');

describe('A2 fase 1 - preferenze solo sul dispositivo', () => {
  it('nessuna chiamata al server per preferiti, notifiche spente e letto fino a', () => {
    // [palacan-a2fase1b] solo i percorsi delle chat: /notifications/{id}/read (markNotificationRead) e' un'altra cosa
    for (const percorso of ['mute-notifications', 'unmute-notifications', 'favorite', 'unfavorite', 'read']) {
      expect(api).not.toContain('/rooms/${encodeURIComponent(safeRoomId)}/' + percorso + '`');
    }
    const i = api.indexOf('export const markRoomRead');
    const corpo = api.slice(i, api.indexOf('\n};', i));
    expect(corpo).toContain("return { ok: true };  // [palacan-a2fase1] mai piu' al server");
  });

  it("l'elenco mette i valori del dispositivo al posto di quelli del server (Free e aziendali)", () => {
    expect(elenco).toContain('is_favorite: Boolean(voceAz.preferita), isFavorite: Boolean(voceAz.preferita),');
    expect(elenco).toContain('notifications_muted: Boolean(voce.silenziata), notificationsMuted: Boolean(voce.silenziata),');
  });
});
