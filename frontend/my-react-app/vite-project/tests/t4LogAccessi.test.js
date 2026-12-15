// tests/t4LogAccessi.test.js  [palacan-t4logaccessi]
//
// T4-1 (metadati): nginx del sito registrava per ogni pagina IP, browser e percorso (anche i link d'invito /i/<token>)
// nei log di Fly. Il backend non lo fa da M4: ora nemmeno il sito. Gli errori restano, ma solo quelli gravi (gli altri
// scrivono l'IP di chi ha fatto la richiesta).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const conf = readFileSync('nginx/nginx.conf', 'utf8').replace(/\r\n/g, '\n');

function blocchiServer(testo) {
  const blocchi = [];
  let i = testo.indexOf('server {');
  while (i !== -1) {
    let livello = 0;
    let j = i;
    for (; j < testo.length; j += 1) {
      if (testo[j] === '{') livello += 1;
      else if (testo[j] === '}') { livello -= 1; if (livello === 0) break; }
    }
    blocchi.push(testo.slice(i, j + 1));
    i = testo.indexOf('server {', j);
  }
  return blocchi;
}

describe('T4-1 - niente log degli accessi sul sito', () => {
  it('ogni server di nginx spegne il log degli accessi e tiene solo gli errori gravi', () => {
    const blocchi = blocchiServer(conf);
    expect(blocchi).toHaveLength(2);
    for (const b of blocchi) {
      expect(b, 'un server registra ancora IP e percorso di ogni richiesta').toMatch(/^\s{4}access_log off;/m);
      expect(b, 'il log degli errori scrive ancora l\'IP dei client').toMatch(/^\s{4}error_log \/dev\/stderr crit;/m);
    }
  });

  it('nessun access_log acceso da qualche parte', () => {
    const accesi = conf.split('\n').filter((r) => /^\s*access_log\s+(?!off;)/.test(r));
    expect(accesi).toEqual([]);
  });
});
