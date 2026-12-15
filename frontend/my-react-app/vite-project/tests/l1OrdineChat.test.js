// tests/l1OrdineChat.test.js  [palacan-l1]
// La chat dove ho scritto (o dove e' arrivato un messaggio) sale in cima alla lista, subito: vale l'ora piu' recente
// e un'ora nuova avvisa l'app, che riordina senza chiedere niente al server.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { impostaUtenteAttivita, segnaAttivita, ordinaStanze, ultimaAttivita } from '../src/utils/ultimaAttivita';

const BASE = Date.now() - 60 * 60000;  // un'ora fa: le ore nel futuro sono scartate
const ora = (minuti) => new Date(BASE + minuti * 60000).toISOString();

describe('[palacan-l1] ordine delle chat', () => {
  beforeEach(() => {
    localStorage.clear();
    impostaUtenteAttivita('prova_l1');
  });

  it("vale l'ora piu' recente: quella vecchia scritta nella chat non copre quella nuova del dispositivo", () => {
    let elenco = ordinaStanze([{ id: 'gruppo' }, { id: 'amica' }]);
    segnaAttivita('amica', ora(10));
    segnaAttivita('gruppo', ora(5));
    elenco = ordinaStanze(elenco);
    expect(elenco.map((s) => s.id)).toEqual(['amica', 'gruppo']);
    expect(elenco[1].last_message_at).toBe(ora(5));  // ora scritta nella chat (come prima)
    segnaAttivita('gruppo', ora(20));  // scrivo io nel gruppo
    elenco = ordinaStanze(elenco);  // il gruppo porta ancora l'ora vecchia scritta prima: non deve vincere
    expect(elenco.map((s) => s.id)).toEqual(['gruppo', 'amica']);
    expect(elenco[0].last_message_at).toBe(ora(20));
  });

  it("un'ora del server piu' recente vince e la chat resta quella ricevuta", () => {
    segnaAttivita('a', ora(5));
    const dalServer = { id: 'a', last_message_at: ora(30) };
    const [pronta] = ordinaStanze([dalServer]);
    expect(pronta).toBe(dalServer);
  });

  it("un'ora nuova avvisa l'app una volta; una vecchia (cronologia) non avvisa e non sposta niente", () => {
    const avvisi = [];
    const ascolta = (e) => avvisi.push(e.detail && e.detail.stanza);
    window.addEventListener('palacan:attivita', ascolta);
    try {
      segnaAttivita('c', ora(10));
      segnaAttivita('c', ora(2));
      segnaAttivita('c', ora(10));
      expect(avvisi).toEqual(['c']);
      expect(ultimaAttivita('c')).toBe(Date.parse(ora(10)));
    } finally {
      window.removeEventListener('palacan:attivita', ascolta);
    }
  });

  it('App: aggancio e riordino stanno FUORI dal CRYPTO LAYER', () => {
    const testo = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
    const fine = testo.indexOf('CRYPTO LAYER END');
    expect(fine).toBeGreaterThan(0);
    const aggancio = testo.indexOf('segnaAttivita(stanzaAperta, ultimo.created_at);');
    const riordino = testo.indexOf("window.addEventListener('palacan:attivita', suAttivita);");
    expect(aggancio).toBeGreaterThan(fine);
    expect(riordino).toBeGreaterThan(fine);
    expect(testo).toContain("removeEventListener('palacan:attivita', suAttivita)");
  });
});
