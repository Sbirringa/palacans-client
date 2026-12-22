// tests/ospiti8NomiProve.test.js  [palacan-ospiti8]
// Dopo rospiti1 la chat con un ospite ha un nome per lato: le prove end-to-end la cercano con quei nomi, non piu'
// "Conversation"; e il dispositivo dell'ospite ridisegna l'elenco appena ha caricato chi l'ha invitato.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const leggi = (p) => readFileSync(p, 'utf8');

describe('ospiti8 - prove end-to-end con il nome per lato', () => {
  it("nessuna prova degli ospiti cerca piu' 'Conversation' per la chat con l'ospite", () => {
    for (const f of ['e2e/ospite-messaggi.e2e.js', 'e2e/ospite-dipendente.e2e.js']) {
      expect(leggi(f)).not.toMatch(/apriChatDallElenco\([^)]*\/Conversation\//);
      expect(leggi(f)).not.toContain('Conversation|');
    }
  });
  it("i nomi cercati sono quelli dei due lati", () => {
    expect(leggi('e2e/ospite-messaggi.e2e.js')).toContain('const chatAdmin = /·\\s*(guest|ospite)/i;');  // [palacan-ospiti10]
    expect(leggi('e2e/ospite-dipendente.e2e.js')).toContain('const chatDip = /·\\s*(guest|ospite)/i;');  // [palacan-ospiti10]
  });
  it("ospitiApp: caricate le chat da ospite, l'elenco si ridisegna", () => {
    expect(leggi('src/utils/ospitiApp.js')).toContain('if (stanze.size) avvisaElenco();');
  });
});
