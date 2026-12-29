// tests/provv1ChiavePronta.test.jsx  [palacan-provv1]
//
// Dipendente nuovo con nessun amministratore collegato: la chiave dell'azienda lo aspetta sul server, chiusa con la password
// provvisoria. Il giro intero con un server finto, e i modi in cui un server (o chi ne copia il database) potrebbe barare.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

const memoria = new Map();
vi.mock('../src/utils/cronologiaLocale', async (originale) => ({
  ...(await originale()),
  leggiDato: async (io, n) => memoria.get(`${io}|${n}`) ?? null,
  salvaDato: async (io, n, v) => { memoria.set(`${io}|${n}`, structuredClone(v)); return true; },
}));

import * as api from '../src/apiService';
import { resetUserPassword } from '../src/admin/adminApiService';
import { setSecureItem } from '../src/secureStorage';
import { nuovoCodicePersona, passwordProvvisoria, generataDallApp, ricavaAccesso, ricavaConBusta, ricordaPersona } from '../src/utils/accessoAzienda';
import { apriPerPersona, chiudiPerPersona } from '../src/utils/chiaveProvvisoria';
import { chiaveRecuperata } from '../src/utils/codiceRecupero';
import { generaChiave, improntaDi, cifraConChiave, assicuraChiaveAzienda, chiaveAziendaLocale, _usaDipendenzeChiave } from '../src/utils/chiaveAzienda';
import { _svuotaNomi } from '../src/utils/nomiPersone';
import PasswordDaConsegnare from '../src/components/PasswordDaConsegnare';
import { LINGUE_PROVVISORIA, testoProvvisoria } from '../src/components/testiProvvisoria';

const SALE = 'ab'.repeat(32);
const AZ = 'az-1';
let richieste; let risposte;
const risposta = (corpo, stato = 200) => ({
  ok: stato < 400, status: stato, headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => corpo, text: async () => JSON.stringify(corpo), clone() { return this; },
});
const corpoDi = (fine) => JSON.parse(richieste.filter((r) => r.url.endsWith(fine)).at(-1).body);

beforeEach(() => {
  localStorage.clear(); memoria.clear(); _svuotaNomi();
  richieste = []; risposte = {};
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, o = {}) => {
    richieste.push({ url: String(url), body: o.body || '' });
    const voce = Object.keys(risposte).find((k) => String(url).endsWith(k));
    return voce ? risposta(risposte[voce]()) : risposta({}, 404);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function collega(codice, nome) {
  await setSecureItem('username', codice);
  await setSecureItem('workspace_id', AZ);
  await ricordaPersona({ codice, nome, sale: SALE });
}
async function amministratore() {
  const io = nuovoCodicePersona();
  await collega(io, 'capo');
  const chiave = generaChiave();
  const impronta = await improntaDi(chiave);
  memoria.set(`${io}|chiave_azienda`, { [AZ]: { chiave, impronta } });
  risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: io, nome: null }] });
  risposte['/auth/azienda/persone/1/nome'] = () => ({});
  risposte['/auth/azienda/persone'] = () => ({ id: '2' });
  return { io, chiave, impronta };
}
const usaServer = (impronta) => _usaDipendenzeChiave({ dispositivo: () => 'disp', api: { impronta: async () => ({ impronta }), conferma: async () => ({}), registra: async () => ({}), mancanti: async () => [] } });

describe('[palacan-provv1] la chiave aspetta il dipendente', () => {
  it('giro intero: aggiunto, cambia la password, ha la chiave senza nessun amministratore; al server mai niente che la apra', async () => {
    const { chiave, impronta } = await amministratore();
    const pw = passwordProvvisoria();
    await api.createEmployee('Anna.Verdi', pw, 'IK', 9, 't', []);
    const creata = corpoDi('/auth/azienda/persone');
    expect(creata.chiave_provvisoria).toMatch(/^pp1:[A-Za-z0-9+/]{40,1000}={0,2}$/);
    const atteso = await ricavaAccesso('anna.verdi', pw, SALE);
    expect({ accesso: creata.accesso, prova: creata.prova }).toEqual(atteso);

    localStorage.clear(); memoria.clear();  // un altro dispositivo
    await collega(creata.codice, 'anna.verdi');
    risposte['/auth/azienda/cambia-password'] = () => ({ message: 'ok', force_password_change: false, chiave_provvisoria: creata.chiave_provvisoria });
    expect(await api.changePassword(pw, 'Nuova-Password1!', 't')).toEqual({ message: 'ok', force_password_change: false });
    usaServer(impronta);
    expect(await assicuraChiaveAzienda({ io: creata.codice, token: 't', azienda: AZ })).toBe('pronta');
    expect((await chiaveAziendaLocale(creata.codice, AZ)).chiave).toBe(chiave);
    expect(await chiaveRecuperata(creata.codice, AZ)).toBeNull();
    const tutto = richieste.map((r) => `${r.url} ${r.body}`).join('\n');
    for (const segreto of [pw, chiave, 'anna', 'Nuova-Password1!']) expect(tutto).not.toContain(segreto);
  }, 60000);

  it('password scritta a mano: nessuna copia della chiave (si potrebbe indovinare)', async () => {
    await amministratore();
    expect(generataDallApp('Password-Lunga1!')).toBe(false);
    await api.createEmployee('luca', 'Password-Lunga1!', 'IK', 9, 't', []);
    expect(corpoDi('/auth/azienda/persone')).not.toHaveProperty('chiave_provvisoria');
  }, 30000);

  it('password reimpostata: anche li\' la chiave e\' pronta, per quella persona', async () => {
    const { io, chiave } = await amministratore();
    const persona = nuovoCodicePersona();
    const nome = await cifraConChiave(chiave, AZ, `persona:${persona}`, 'sara.blu');
    risposte['/auth/azienda/nomi'] = () => ({ persone: [{ id: '1', codice: io, nome: null }, { id: '7', codice: persona, nome }] });
    risposte['/auth/azienda/persone/7/accesso'] = () => ({});
    const { temporary_password: pw } = await resetUserPassword('7', 't');
    const { busta } = await ricavaConBusta('sara.blu', pw, SALE);
    const copia = corpoDi('/persone/7/accesso').chiave_provvisoria;
    expect(await apriPerPersona(busta, AZ, persona, copia)).toBe(chiave);
    expect(await apriPerPersona(busta, AZ, io, copia)).toBeNull();
    expect(await apriPerPersona(busta, 'az-2', persona, copia)).toBeNull();
  }, 30000);

  it('copia di un\'altra password, alterata o inventata: niente chiave, ma la password cambia lo stesso', async () => {
    const codice = nuovoCodicePersona();
    await collega(codice, 'anna');
    const giusta = (await ricavaConBusta('anna', 'Vecchia-Password1!', SALE)).busta;
    const altra = (await ricavaConBusta('anna', 'Altra-Password1!', SALE)).busta;
    const buona = await chiudiPerPersona(giusta, AZ, codice, generaChiave());
    for (const copia of [await chiudiPerPersona(altra, AZ, codice, generaChiave()), `${buona.slice(0, 20)}${buona[20] === 'A' ? 'B' : 'A'}${buona.slice(21)}`, 'pp1:x']) {
      risposte['/auth/azienda/cambia-password'] = () => ({ force_password_change: false, chiave_provvisoria: copia });
      expect((await api.changePassword('Vecchia-Password1!', 'Nuova-Password1!', 't')).force_password_change).toBe(false);
      expect(await chiaveRecuperata(codice, AZ)).toBeNull();
    }
  }, 60000);

  it('una chiave che non e\' quella registrata non si adotta', async () => {
    const codice = nuovoCodicePersona();
    await collega(codice, 'anna');
    const { busta } = await ricavaConBusta('anna', 'Vecchia-Password1!', SALE);
    const copia = await chiudiPerPersona(busta, AZ, codice, generaChiave());
    risposte['/auth/azienda/cambia-password'] = () => ({ force_password_change: false, chiave_provvisoria: copia });
    await api.changePassword('Vecchia-Password1!', 'Nuova-Password1!', 't');
    usaServer(await improntaDi(generaChiave()));
    expect(await assicuraChiaveAzienda({ io: codice, token: 't', azienda: AZ })).toBe('in_attesa');
    expect(await chiaveAziendaLocale(codice, AZ)).toBeNull();
  }, 30000);

  it('la password si vede una volta, si copia e si chiude; testi in 5 lingue', async () => {
    const scrivi = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: scrivi }, configurable: true });
    const fatto = vi.fn();
    render(<PasswordDaConsegnare nome="anna" password="Abc-123" onFatto={fatto} />);
    expect(screen.getByTestId('password-provvisoria').textContent).toBe('Abc-123');
    await act(async () => { fireEvent.click(screen.getAllByRole('button')[0]); });
    expect(scrivi).toHaveBeenCalledWith('Abc-123');
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(fatto).toHaveBeenCalledTimes(1);
    expect(LINGUE_PROVVISORIA.sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const chiavi = Object.keys(testoProvvisoria('en')).sort();
    for (const l of LINGUE_PROVVISORIA) expect(Object.keys(testoProvvisoria(l)).sort()).toEqual(chiavi);
  });
});
