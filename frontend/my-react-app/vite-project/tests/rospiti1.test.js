// tests/rospiti1.test.js  [palacan-rospiti1]
//
// Prove di dicembre: la chat con un ospite si chiamava "Conversation" da tutti e due i lati. Causa (dal codice):
// ammettiOspite scriveva il nome nello stato del gruppo SENZA firmatore e aggiornaNomeStatoGruppo usciva subito; e quel
// nome unico ("<azienda> · <chi invita>") per il dipendente sarebbe stato comunque sbagliato. Ora il nome e' per lato.
// Nello stesso blocco: niente 403 di /users/blocked per le aziende, niente 401 ripetuti sulle letture delle chiavi.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { nomeChatOspite } from '../src/utils/nomeChatOspite';
import { salvaOspitePendente, leggiOspitePendente, segnaRitornoOspite, prendiRitornoOspite, dimenticaOspitePendente } from '../src/utils/linkOspite';
import { imparaNomeStanza, nomeLocale, nomeDaCondividere, dimenticaNomi } from '../src/utils/nomiStanze';
import { segnaChatOspite, _dimenticaChatOspite } from '../src/utils/chatOspiteNote';

const leggi = (p) => readFileSync(p, 'utf8');
const STANZA = '11111111-2222-4333-8444-555555555555';
const dip = (x = {}) => ({ invitoDi: () => null, conChi: () => null, stato: () => null, io: () => 'mario', ...x });

describe('rospiti1 - nome della chat con ospite, per lato', () => {
  it("ospite: '<azienda> · <chi ha invitato>', senza azienda solo chi ha invitato", () => {
    const r = { id: STANZA, room_kind: 'consumer' };
    expect(nomeChatOspite(r, 'it', dip({ invitoDi: () => ({ invitante: 'mario', azienda: 'Rossi Srl' }) }))).toBe('Rossi Srl · mario');
    expect(nomeChatOspite(r, 'it', dip({ invitoDi: () => ({ invitante: 'mario', azienda: null }) }))).toBe('mario');
  });
  it("dipendente che ha ammesso: '<ospite> · ospite' nelle 5 lingue", () => {
    const r = { id: STANZA, ospite: true };
    const d = dip({ conChi: () => 'maradona' });
    expect(nomeChatOspite(r, 'it', d)).toBe('maradona · ospite');
    expect(nomeChatOspite(r, 'en', d)).toBe('maradona · guest');
    expect(nomeChatOspite(r, 'fr', d)).toBe('maradona · invité');
    expect(nomeChatOspite(r, 'es', d)).toBe('maradona · invitado');
    expect(nomeChatOspite(r, 'de', d)).toBe('maradona · Gast');
  });
  it("collega aggiunto dopo: l'ospite dallo stato firmato se e' certo, altrimenti 'Conversazione con ospite'", () => {
    const r = { id: STANZA, ospite: true };
    expect(nomeChatOspite(r, 'it', dip({ io: () => 'luca', stato: () => ({ creatore: 'mario', membri: ['mario', 'maradona', 'luca'] }) })))
      .toBe('maradona · ospite');
    expect(nomeChatOspite(r, 'it', dip({ io: () => 'luca', stato: () => ({ creatore: 'mario', membri: ['mario', 'maradona', 'luca', 'anna'] }) })))
      .toBe('Conversazione con ospite');
    expect(nomeChatOspite(r, 'en', dip({ io: () => 'luca' }))).toBe('Conversation with a guest');
  });
  it('le altre chat non cambiano nome (null: vale il nome di sempre); mai un errore', () => {
    expect(nomeChatOspite({ id: STANZA, room_kind: 'consumer' }, 'it', dip())).toBeNull();
    expect(nomeChatOspite(null, 'it', dip())).toBeNull();
    expect(nomeChatOspite({ id: STANZA, ospite: true }, 'it', dip({ conChi: () => { throw new Error('x'); } }))).toBeNull();
  });
  it("nessun nome viaggia nella chiave di una chat con ospite; gli altri gruppi come prima", () => {
    _dimenticaChatOspite();
    dimenticaNomi();
    imparaNomeStanza('g-ospite', 'Interno');
    imparaNomeStanza('g-amici', 'Amici');
    segnaChatOspite('g-ospite');
    expect(nomeDaCondividere('g-ospite')).toBeNull();
    expect(nomeLocale('g-ospite')).toBe('Interno');
    expect(nomeDaCondividere('g-amici')).toBe('Amici');
    _dimenticaChatOspite();
    dimenticaNomi();
  });
});

describe("rospiti1 - l'azienda resta con l'invito in sospeso", () => {
  // il vero localStorage/sessionStorage dell'ambiente di prova (jsdom), svuotato prima e dopo
  beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
  afterEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
  it('salvata pulita (max 100, senza caratteri di controllo); senza azienda come prima', () => {
    const voce = { token: 'A'.repeat(32), segreto: 's'.repeat(40), invitante: 'mario' };
    salvaOspitePendente({ ...voce, azienda: ' Rossi\u0007 Srl ' });
    expect(leggiOspitePendente()).toEqual({ ...voce, azienda: 'Rossi Srl' });
    salvaOspitePendente(voce);
    expect(leggiOspitePendente()).toEqual(voce);
    segnaRitornoOspite({ ...voce, azienda: 'Z'.repeat(150) });
    expect(prendiRitornoOspite().azienda).toHaveLength(100);
    dimenticaOspitePendente();
  });
});

describe('rospiti1 - pagine d\'invito e pannello Ospiti', () => {
  it("nessun suggerimento sulle lettere nelle due pagine d'invito; la home lo tiene", () => {
    expect(leggi('src/components/InviteLandingPage.jsx')).toContain('suggerimento={null}');
    expect(leggi('src/components/OspiteLandingPage.jsx')).toContain('suggerimento={null}');
    expect(leggi('src/components/HomeExperience.jsx')).toContain('suggerimento={t.hero.hint}');
    const b = leggi('src/components/palacanBrand.jsx');
    expect(b).toContain('{suggerimento ? <p className="m-0 text-[10.5px]"');
    expect(b).toContain('{suggerimento ? (');
  });
  it("titolo 'Ospiti' una volta sola nel riquadro della Dashboard; nell'Amministrazione come prima", () => {
    const p = leggi('src/admin/OspitiPanel.jsx');
    expect(p).toContain('senzaTitolo = false');
    expect(p).toContain('{senzaTitolo ? <span /> : <h2');
    expect(leggi('src/pages/Dashboard.jsx')).toContain('<OspitiPanel authToken={authToken} senzaTitolo />');
    expect(leggi('src/admin/AdminApp.jsx')).toContain("<OspitiPanel authToken={authToken} showToast={showToast} senzaTitolo />");
  });
});

describe('rospiti1 - collegamenti nel codice', () => {
  it("ammettiOspite non scrive piu' il nome nello stato comune; usaInvito conserva l'azienda", () => {
    const o = leggi('src/utils/ospitiApp.js');
    expect(o).not.toContain('aggiornaNomeStatoGruppo');
    expect(o).not.toContain("getSecureItem('workspace_name')");
    expect(o).toContain('await ricorda(stanza, voce.invitante, voce.azienda);');
    expect(o).toContain('export function invitoOspiteDi(roomId) {');
    expect(leggi('src/components/OspiteLandingPage.jsx')).toContain('salvaOspitePendente({ ...pendente, azienda: dati.azienda });');
  });
  it("Dashboard: elenco, intestazione e informazioni usano il nome per lato", () => {
    const d = leggi('src/pages/Dashboard.jsx');
    expect(d.match(/nomeChatOspite\((stanza|room), linguaOspiti\(i18n\)\)/g)).toHaveLength(3);
  });
  it('apiService: niente /users/blocked per le aziende; 401 ricordato per persona, mai con il gettone dell\'ospite', () => {
    const a = leggi('src/apiService.js');
    expect(a).toContain("if (await getSecureItem('workspace_id').catch(() => null)) return [];");
    expect(a).toContain('if (risposta.status === 401 && persona && !conGettone) soloConAccesso.set(persona');
    expect(a).toContain('&& !conGettone && (soloConAccesso.get(persona) || 0) > Date.now()) return fetchWithAuth(endpoint, token, options);');
  });
});
