// tests/nomiaz2Accesso.test.js  [palacan-nomiaz2]
//
// Aziende senza nomi: cosa parte davvero verso il server. Con un server finto si fa il giro intero (attivazione, accesso,
// dipendente nuovo, cambio password, recupero, sblocco) e in NESSUNA richiesta compaiono il nome o la password.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const memoria = new Map();
vi.mock('../src/utils/cronologiaLocale', async (originale) => ({
  ...(await originale()),
  leggiDato: async (io, n) => memoria.get(`${io}|${n}`) ?? null,
  salvaDato: async (io, n, v) => { memoria.set(`${io}|${n}`, structuredClone(v)); return true; },
}));

import * as api from '../src/apiService';
import { resetUserPassword } from '../src/admin/adminApiService';
import { setSecureItem } from '../src/secureStorage';
import {
  ricavaAccesso, nuovoCodicePersona, eCodicePersona, passwordProvvisoria, personaLocale, ricordaPersona, dimenticaPersona,
} from '../src/utils/accessoAzienda';
import { aggiornaNomi, nomeDi, personaVerificata, _svuotaNomi } from '../src/utils/nomiPersone';
import { ricercaDaCodice } from '../src/utils/codiceRecupero';
import { generaChiave, improntaDi, cifraConChiave, decifraConChiave, consegnaChiaveMancante, _usaDipendenzeChiave } from '../src/utils/chiaveAzienda';
import { verificaPassword, dimenticaBlocco } from '../src/utils/bloccoInattivita';
import { isPasswordValid } from '../src/components/PasswordRequirementsChecklist';

const SALE = 'ab'.repeat(32);
const ALTRO_SALE = 'cd'.repeat(32);
const PW = 'Password-Lunga1!';
const AZ = 'az-1';
let richieste;
let risposte;
const risposta = (corpo, stato = 200) => ({
  ok: stato < 400, status: stato, headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => corpo, text: async () => JSON.stringify(corpo), clone() { return this; },
});
const corpoDi = (pezzo) => JSON.parse(richieste.filter((r) => r.url.includes(pezzo)).at(-1).body);

beforeEach(() => {
  localStorage.clear(); memoria.clear(); _svuotaNomi();
  richieste = [];
  risposte = { '/auth/azienda/sale': () => ({ sale: SALE }) };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, o = {}) => {
    richieste.push({ url: String(url), metodo: o.method || 'GET', body: o.body || '' });
    const voce = Object.keys(risposte).find((k) => String(url).endsWith(k));
    return voce ? risposta(risposte[voce](o)) : risposta({}, 404);
  });
});
afterEach(() => vi.restoreAllMocks());

const nienteInChiaro = (...parole) => {
  const tutto = richieste.map((r) => `${r.url} ${r.body}`).join('\n').toLowerCase();
  for (const p of parole) expect(tutto).not.toContain(p.toLowerCase());
};

async function collegato(nome = 'capo') {
  const io = nuovoCodicePersona();
  await setSecureItem('username', io);
  await setSecureItem('workspace_id', AZ);
  await ricordaPersona({ codice: io, nome, sale: SALE });
  const chiave = generaChiave();
  const impronta = await improntaDi(chiave);
  memoria.set(`${io}|chiave_azienda`, { [AZ]: { chiave, impronta } });
  return { io, chiave, impronta };
}

describe('[palacan-nomiaz2] i due valori al posto di nome e password', () => {
  it('stessa persona, stessi valori; cambia una cosa qualunque, cambiano entrambi', async () => {
    const a = await ricavaAccesso('mario.rossi', PW, SALE);
    expect(await ricavaAccesso(' Mario.Rossi ', PW, SALE)).toEqual(a);
    const tutti = [a.accesso, a.prova];
    for (const x of [['luca.bianchi', PW, SALE], ['mario.rossi', `${PW}x`, SALE], ['mario.rossi', PW, ALTRO_SALE]]) {
      const r = await ricavaAccesso(...x);
      tutti.push(r.accesso, r.prova);
    }
    expect(new Set(tutti).size).toBe(8);
    tutti.forEach((v) => expect(v).toMatch(/^[0-9a-f]{64}$/));
  }, 30000);

  it("il confine tra nome e password e' certo, e senza dati non si ricava niente", async () => {
    expect((await ricavaAccesso('abc', 'dxyz', SALE)).accesso).not.toBe((await ricavaAccesso('abcd', 'xyz', SALE)).accesso);
    await expect(ricavaAccesso('', PW, SALE)).rejects.toThrow('accesso_incompleto');
    await expect(ricavaAccesso('mario', PW, 'corto')).rejects.toThrow('sale_non_valido');
  }, 30000);

  it('codici e password provvisorie: casuali, con la forma giusta', () => {
    const codici = Array.from({ length: 300 }, nuovoCodicePersona);
    expect(new Set(codici).size).toBe(300);
    expect(codici.every((c) => eCodicePersona(c) && /^[a-z0-9][a-z0-9._-]{2,49}$/.test(c))).toBe(true);
    expect(eCodicePersona('mario.rossi')).toBe(false);
    const provvisorie = Array.from({ length: 200 }, () => passwordProvvisoria());
    expect(new Set(provvisorie).size).toBe(200);
    expect(provvisorie.every((p) => p.length === 16 && isPasswordValid(p) && !/[0O1lI]/.test(p))).toBe(true);
  });
});

describe('[palacan-nomiaz2] cosa parte verso il server', () => {
  it('attivazione e accesso: ne\' nome ne\' password; il nome resta solo su questo dispositivo', async () => {
    const codice = nuovoCodicePersona();
    const res = () => ({ access_token: 't', user: { username: codice } });
    risposte['/auth/azienda/attiva'] = res;
    risposte['/auth/azienda/accedi'] = res;
    await setSecureItem('username', codice);
    await api.activateWorkspace('LIC', 'Vezio', 'Mario.Rossi', PW, 'IK', 5, codice);
    const attiva = corpoDi('/attiva');
    expect(attiva).toMatchObject({ licenza: 'LIC', azienda: 'Vezio', codice, identity_key: 'IK', registration_id: 5 });
    expect(attiva.sale).toMatch(/^[0-9a-f]{64}$/);
    expect(await personaLocale()).toEqual({ codice, nome: 'mario.rossi', sale: attiva.sale });
    await api.loginEnterprise('Vezio', 'mario.rossi', PW);
    const atteso = await ricavaAccesso('mario.rossi', PW, SALE);
    expect(corpoDi('/accedi')).toEqual({ azienda: 'Vezio', ...atteso });
    nienteInChiaro('mario', 'rossi', PW);
    expect(JSON.stringify({ ...localStorage })).not.toContain('mario');
  }, 30000);

  it('dipendente nuovo: codice, nome cifrato che si apre solo con quel codice, password mai inviata', async () => {
    const { io, chiave, impronta } = await collegato();
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: io, nome: null }] });
    risposte['/auth/azienda/persone/1/nome'] = () => ({});
    risposte['/auth/azienda/persone'] = () => ({ id: '2' });
    await api.createEmployee('Anna.Verdi', PW, 'IK', 9, 't', ['r1']);
    const corpo = corpoDi('/auth/azienda/persone');
    expect(eCodicePersona(corpo.codice)).toBe(true);
    expect(corpo.room_ids).toEqual(['r1']);
    expect(corpo.nome).toMatch(new RegExp(`^pn1:${impronta.slice(0, 16)}:[A-Za-z0-9+/]{20,900}={0,2}$`));
    expect(await decifraConChiave(chiave, AZ, `persona:${corpo.codice}`, corpo.nome)).toBe('anna.verdi');
    expect(await decifraConChiave(chiave, AZ, `persona:${nuovoCodicePersona()}`, corpo.nome)).toBeNull();
    expect(nomeDi(corpo.codice)).toBe('anna.verdi');
    // l'amministratore appena attivato mette anche il proprio nome, cifrato
    expect(await decifraConChiave(chiave, AZ, `persona:${io}`, corpoDi('/persone/1/nome').nome)).toBe('capo');
    nienteInChiaro('anna', 'verdi', 'capo', PW);
    await expect(api.createEmployee(' ANNA.verdi', PW, 'IK', 9, 't')).rejects.toMatchObject({ motivo: 'doppio' });
  }, 30000);

  it('cambio password, codice di recupero, recupero, password reimpostata e sblocco: solo valori ricavati', async () => {
    const { io, chiave } = await collegato('ugo.neri');
    const persona = nuovoCodicePersona();
    risposte['/auth/azienda/cambia-password'] = () => ({ force_password_change: false });
    risposte['/auth/azienda/codice-recupero'] = () => ({ attivo: true });
    risposte['/auth/azienda/recupera'] = () => ({});
    risposte['/auth/azienda/accedi'] = () => ({ access_token: 'nuovo', refresh_token: 'r' });
    risposte['/auth/azienda/persone/7/accesso'] = () => ({});
    const nome = await cifraConChiave(chiave, AZ, `persona:${persona}`, 'sara.blu');
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '7', codice: persona, nome }] });
    const vecchia = await ricavaAccesso('ugo.neri', PW, SALE);
    const nuova = await ricavaAccesso('ugo.neri', `${PW}2`, SALE);
    await api.changePassword(PW, `${PW}2`, 't');
    expect(corpoDi('cambia-password')).toEqual({ prova_attuale: vecchia.prova, ...nuova });
    const { recovery_code: codiceR } = await api.generateRecoveryCode(PW, 't');
    expect(corpoDi('codice-recupero')).toMatchObject({ prova: vecchia.prova, ricerca: await ricercaDaCodice(codiceR) });
    await api.resetPasswordWithRecoveryCode('Ugo.Neri', codiceR, `${PW}2`, 'Vezio');
    expect(corpoDi('/recupera')).toEqual({ ricerca: await ricercaDaCodice(codiceR), ...nuova });
    const { temporary_password: provvisoria } = await resetUserPassword('7', 't');
    expect(corpoDi('/persone/7/accesso')).toEqual({ ...(await ricavaAccesso('sara.blu', provvisoria, SALE)), chiave_provvisoria: expect.stringMatching(/^pp1:/) });  // [palacan-provv1]
    const sbloccato = await verificaPassword({ apiUrl: 'https://api', utente: io, azienda: 'Vezio', password: PW, tieniSessione: true });
    expect(sbloccato.access_token).toBe('nuovo');
    expect(corpoDi('/accedi')).toEqual({ azienda: 'Vezio', ...vecchia });
    nienteInChiaro('ugo', 'neri', 'sara', PW, provvisoria, codiceR);
    dimenticaBlocco();
    expect(await personaLocale()).toBeNull();
  }, 60000);

  it('account personali: tutto come prima', async () => {
    await setSecureItem('username', 'mario');
    risposte['/auth/change-password'] = () => ({});
    risposte['/recovery-code/reset-password'] = () => ({});
    await api.changePassword('a', 'b', 't');
    expect(corpoDi('/auth/change-password')).toEqual({ current_password: 'a', new_password: 'b' });
    await api.resetPasswordWithRecoveryCode('mario', 'CODE', 'b');
    expect(corpoDi('/recovery-code/reset-password')).toEqual({ username: 'mario', recovery_code: 'CODE', new_password: 'b' });
    expect(nomeDi('mario')).toBe('mario');
  });
});

describe('[palacan-nomiaz2] un server che bara', () => {
  it('nomi scambiati tra due persone, o inventati, non si aprono', async () => {
    const { io, chiave } = await collegato();
    const [a, b, falsa] = [nuovoCodicePersona(), nuovoCodicePersona(), nuovoCodicePersona()];
    const nomeA = await cifraConChiave(chiave, AZ, `persona:${a}`, 'anna');
    const nomeB = await cifraConChiave(chiave, AZ, `persona:${b}`, 'bruno');
    const nomeFalso = await cifraConChiave(generaChiave(), AZ, `persona:${falsa}`, 'capo');
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: a, nome: nomeB }, { id: '2', codice: b, nome: nomeA }, { id: '3', codice: falsa, nome: nomeFalso }] });
    await aggiornaNomi({ io, azienda: AZ, token: 't' });
    expect([nomeDi(a), nomeDi(b), nomeDi(falsa)]).toEqual([null, null, null]);
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: a, nome: nomeA }, { id: '2', codice: b, nome: nomeB }] });
    await aggiornaNomi({ io, azienda: AZ, token: 't' });
    expect([nomeDi(a), nomeDi(b)]).toEqual(['anna', 'bruno']);
    // un nome che sparisce o si rovina non toglie quello gia' verificato
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: a, nome: null }] });
    await aggiornaNomi({ io, azienda: AZ, token: 't' });
    expect(nomeDi(a)).toBe('anna');
  });

  it("la chiave dell'azienda non si consegna a una persona inventata dal server", async () => {
    const { io, chiave } = await collegato();
    const [vera, falsa] = [nuovoCodicePersona(), nuovoCodicePersona()];
    const nomeVera = await cifraConChiave(chiave, AZ, `persona:${vera}`, 'vera');
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: vera, nome: nomeVera }, { id: '2', codice: falsa, nome: null }] });
    await aggiornaNomi({ io, azienda: AZ, token: 't' });
    const consegnate = [];
    _usaDipendenzeChiave({
      api: { mancanti: async () => [{ username: vera, device_id: 'd1' }, { username: falsa, device_id: 'd2' }, { username: io, device_id: 'd3' }] },
      invia: async (_io, _t, { destinatario }) => { consegnate.push(destinatario); return true; },
    });
    await consegnaChiaveMancante({ io, token: 't', azienda: AZ, ammesso: personaVerificata });
    _usaDipendenzeChiave({ api: null });
    expect(consegnate).toEqual([vera, io]);
  });
});
