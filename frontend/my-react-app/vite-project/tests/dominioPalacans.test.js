// tests/dominioPalacans.test.js  [palacan-dic27]
//
// Il sito e' https://palacans.com e il backend https://api.palacans.com. Si prova che:
//   - la build usa api.palacans.com (la CSP e i WebSocket lo prendono da qui);
//   - nginx porta il vecchio indirizzo fly.dev e www.palacans.com su https://palacans.com, stesso percorso;
//   - l'estensione Palacans Verifica, la verifica del sito e security.txt guardano palacans.com;
//   - il repository pubblico e' palacans-client;
//   - la protezione "mai test sulla produzione" riconosce anche il dominio (ma non le email @palacans.com).
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { SITO_PREDEFINITO } from '../scripts/preparaEstensione.mjs';
import { eProduzione } from './integrazione/backendDiProva.js';
import { REPOSITORY_PUBBLICO } from '../src/public/testiPagine';

const SITO = 'https://' + 'palacans.com';
const API = 'https://' + 'api.palacans.com';
const leggi = (...p) => readFileSync(join(...p), 'utf8');

describe('dominio palacans.com', () => {
  it('la build parla con api.palacans.com', () => {
    expect(JSON.parse(leggi('sicurezza', 'configurazione-pubblica.json')).valori.VITE_API_URL).toBe(API);
  });

  it('nginx: fly.dev e www portano su palacans.com, palacans.com e\' il sito', () => {
    const conf = leggi('nginx', 'nginx.conf');
    expect(conf).toContain('server_name my-chat-frontend-app-vittorio.fly.dev www.palacans.com;');
    expect(conf).toContain(`return 301 ${SITO}$request_uri;`);
    expect(conf).toContain('listen 8080 default_server;');
    expect(conf.match(/listen [^;]*default_server;/g)).toHaveLength(2);
  });

  it('estensione, verifica del sito e security.txt guardano palacans.com', () => {
    expect(SITO_PREDEFINITO).toBe(SITO);
    const m = JSON.parse(leggi('estensione', 'manifest.json'));
    expect(m.host_permissions).toEqual([`${SITO}/*`]);
    expect(m.content_scripts[0].matches).toEqual([`${SITO}/*`]);
    expect(leggi('scripts', 'verificaSito.mjs')).toContain(`argomento('--sito', '${SITO}')`);
    const sec = leggi('public', '.well-known', 'security.txt');
    expect(sec).toContain(`Canonical: ${SITO}/.well-known/security.txt`);
    expect(sec).not.toMatch(/fly\.dev|palacan-client/);
  });

  it('repository pubblico palacans-client', () => {
    expect(REPOSITORY_PUBBLICO).toBe('https://github.com/Sbirringa/palacans-client');
    const strumenti = join('..', '..', '..', 'strumenti');
    if (existsSync(join(strumenti, 'esporta_pubblico.py'))) {  // nella copia pubblica strumenti/ non c'e'
      expect(leggi(strumenti, 'esporta_pubblico.py')).toContain('"https://github.com/Sbirringa/palacans-client.git"');
      expect(leggi(strumenti, 'pubblica_frontend.py')).toContain(`SITO = "${SITO}"`);
    }
  });

  it('mai test sulla produzione: il dominio e\' produzione, le email no', () => {
    for (const u of [SITO, `${SITO}/`, API, 'wss://api.palacans.com/ws', 'https://www.palacans.com']) expect(eProduzione(u), u).toBe(true);
    for (const u of ['mailto:privacy@palacans.com', 'http://localhost:8000', 'https://palacans.community.example']) expect(eProduzione(u), u).toBe(false);
  });
});
