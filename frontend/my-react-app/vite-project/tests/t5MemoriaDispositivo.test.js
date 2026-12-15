// tests/t5MemoriaDispositivo.test.js  [palacan-t5dispositivo]
//
// Tipo 5 (memoria del dispositivo):
//   T5-1  "last_read_<utente>_<chat>": a ogni apertura di una chat si scriveva in chiaro l'ora esatta, per sempre (anche
//         dopo l'uscita). Nessuno la leggeva piu' (il letto-fino-a e' sul server come numero d'ordine, palacan-nonletti):
//         ora non si scrive e quelle vecchie si tolgono.
//   T5-2  "palacan_ultima_attivita_<utente>": ora dell'ultimo messaggio di ogni chat, in chiaro. Restava dopo l'uscita,
//         quando la cronologia del dispositivo si cancella: ora si toglie anche lei all'uscita.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.jsx', 'utf8').replace(/\r\n/g, '\n');

describe('T5 - niente orari in chiaro sul dispositivo', () => {
  it('T5-1: aprire una chat non scrive piu\' l\'ora in chiaro (e toglie quella vecchia)', () => {
    expect(app).not.toMatch(/localStorage\.setItem\(getLastReadKey\(/);
    expect(app).toContain('localStorage.removeItem(getLastReadKey(username, roomId));');
    expect(app, 'le ore vecchie restano sul dispositivo').toContain("chiave.startsWith(`last_read_${username}_`)");
  });

  it('T5-2: all\'uscita (token che passa da presente ad assente) si toglie l\'ordine delle chat con gli orari', () => {
    expect(app).toContain('tokenPrimaT5Ref');
    expect(app).toContain('localStorage.removeItem(`palacan_ultima_attivita_${username}`)');
    expect(app, 'si cancellerebbe anche a ogni ricarica della pagina').toMatch(/if \(!prima \|\| authToken\) return;/);
  });

  it('simulazione: solo il passaggio da accesso a uscita cancella', () => {
    // stessa regola dell'effetto in App: prima presente, ora assente
    const cancella = (prima, ora) => Boolean(prima) && !ora;
    expect(cancella(null, null)).toBe(false);   // avvio della pagina
    expect(cancella(null, 'tok')).toBe(false);  // accesso
    expect(cancella('a', 'b')).toBe(false);     // rinnovo del token
    expect(cancella('tok', null)).toBe(true);   // uscita
  });
});
