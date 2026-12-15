// tests/chiaviSenzaNumeri.test.js  [palacan-dic30]
//
// Le pagine pubbliche (Sicurezza, Tecnologia e le loro tavole) non danno piu' i numeri esatti del cambio delle chiavi:
// dicono che le chiavi di ogni chat cambiano spesso, e ogni volta che un dispositivo esce, e che anche le chiavi
// post-quantum vengono rinnovate regolarmente. I valori esatti restano nel codice e nei documenti tecnici, per chi vuole
// verificare. Il codice NON cambia: la rotazione resta quella di prima.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const leggi = (...p) => readFileSync(join(...p), 'utf8');
const PAGINE = leggi('src', 'public', 'testiPagine.js');
const SCENE = leggi('src', 'public', 'testiScene.js');

describe('pagine senza i numeri delle chiavi', () => {
  it('nessun numero di messaggi, ore o settimane per le chiavi, in nessuna lingua', () => {
    const vietati = [
      /\b50 (messages|messaggi|mensajes|Nachrichten)\b/,
      /\b24 ?(h|hours|ore|heures|horas|Stunden)\b/,
      /every week|ogni settimana|chaque semaine|cada semana|jede Woche/,
    ];
    for (const [nome, testo] of [['testiPagine', PAGINE], ['testiScene', SCENE]]) {
      for (const r of vietati) expect(testo, `${nome} ${r}`).not.toMatch(r);
    }
  });

  it('le frasi nuove ci sono in 5 lingue', () => {
    for (const frase of [
      'The keys of each chat change often, and whenever a device leaves the chat.',
      'Post-quantum encryption keys are also renewed regularly',
      'Le chiavi di ogni chat cambiano spesso, e ogni volta che un dispositivo esce dalla chat.',
      'Anche le chiavi per la cifratura post-quantum vengono rinnovate regolarmente',
      'quelle vecchie vengono rifiutate.',
      'Les clés de chaque discussion changent souvent',
      'sont elles aussi renouvelées régulièrement',
      'Las claves de cada chat cambian a menudo',
      'también se renuevan con regularidad',
      'Die Schlüssel jedes Chats wechseln häufig',
      'werden regelmäßig erneuert',
    ]) expect(PAGINE, frase).toContain(frase);
  });

  it('le tavole dicono "spesso" e "regolarmente" in 5 lingue', () => {
    for (const [quando, pq] of [['often', 'regularly'], ['spesso', 'regolarmente'], ['souvent', 'régulièrement'], ['a menudo', 'con regularidad'], ['häufig', 'regelmäßig']]) {
      expect(SCENE, quando).toContain(`chatKeyWhen: "${quando}"`);
      expect(SCENE, pq).toContain(`pqWhen: "${pq}"`);
    }
  });

  it('il codice non cambia: la rotazione resta 50 messaggi o 24 ore', () => {
    const app = leggi('src', 'App.jsx');
    expect(app).toContain('const ROOM_KEY_MAX_MESSAGES = 50;');
    expect(app).toContain('const ROOM_KEY_MAX_AGE_MS = 24 * 60 * 60 * 1000;');
  });
});
