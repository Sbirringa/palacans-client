// tests/recupero1Codice.test.jsx  [palacan-recupero1]
//
// L'amministratore perde tutti i dispositivi: con il codice riprende accesso e chiave dell'azienda, e al server non e' mai
// arrivato niente che la apra.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';

const memoria = new Map();
vi.mock('../src/utils/cronologiaLocale', async (originale) => ({
  ...(await originale()),
  leggiDato: async (io, n) => memoria.get(`${io}|${n}`) ?? null,
  salvaDato: async (io, n, v) => { memoria.set(`${io}|${n}`, structuredClone(v)); return true; },
}));

import * as api from '../src/apiService';
import { setSecureItem } from '../src/secureStorage';
import { nuovoCodicePersona, ricordaPersona } from '../src/utils/accessoAzienda';
import {
  nuovoCodiceRecupero, ricercaDaCodice, chiudiChiave, apriChiave, chiaveRecuperata, segnaCodiceMancante, codiceMancante,
} from '../src/utils/codiceRecupero';
import { generaChiave, improntaDi, assicuraChiaveAzienda, chiaveAziendaLocale, _usaDipendenzeChiave } from '../src/utils/chiaveAzienda';
import AvvisoCodiceRecupero from '../src/components/AvvisoCodiceRecupero';
import { testoRecupero, LINGUE_RECUPERO } from '../src/components/testiRecupero';

const SALE = 'ab'.repeat(32);
const AZ = 'az-1';
let richieste;
let server;
const risposta = (corpo, stato = 200) => ({
  ok: stato < 400, status: stato, headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => corpo, text: async () => JSON.stringify(corpo), clone() { return this; },
});

beforeEach(() => {
  localStorage.clear(); memoria.clear(); segnaCodiceMancante(false);
  richieste = []; server = {};
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, o = {}) => {
    const u = String(url);
    richieste.push(`${u} ${o.body || ''}`);
    if (u.endsWith('/sale')) return risposta({ sale: SALE });
    if (u.endsWith('/codice-recupero')) { server.codice = JSON.parse(o.body); return risposta({ attivo: true }); }
    if (u.endsWith('/recupera')) {
      if (JSON.parse(o.body).ricerca !== server.codice.ricerca) return risposta({ detail: 'no' }, 401);
      return risposta({ codice: server.io, azienda: AZ, chiave_cifrata: server.copia ?? server.codice.chiave_cifrata });
    }
    return risposta({}, 404);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); _usaDipendenzeChiave({ api: null }); });

async function amministratore() {
  const io = nuovoCodicePersona();
  const chiave = generaChiave();
  const impronta = await improntaDi(chiave);
  await setSecureItem('username', io);
  await setSecureItem('workspace_id', AZ);
  await ricordaPersona({ codice: io, nome: 'capo', sale: SALE });
  memoria.set(`${io}|chiave_azienda`, { [AZ]: { chiave, impronta } });
  server.io = io;
  _usaDipendenzeChiave({ api: { impronta: async () => ({ impronta }), conferma: async () => ({}) }, dispositivo: () => 'd1' });
  return { io, chiave, impronta };
}

describe('[palacan-recupero1] codice di recupero', () => {
  it('stesso calcolo del server; maiuscole e trattini non contano; codici casuali', async () => {
    // lo stesso valore e' in backend tests/security/test_nomiaz1_accesso.py
    expect(await ricercaDaCodice('ABCD-EFGH-JKLM-NPQR-STUV')).toBe('f436dd92f0aec71a87b90766b95a0b2565211b91f426c09840f968691ac1a331');
    expect(await ricercaDaCodice(' abcdefgh jklmnpqrstuv')).toBe('f436dd92f0aec71a87b90766b95a0b2565211b91f426c09840f968691ac1a331');
    const tanti = Array.from({ length: 300 }, nuovoCodiceRecupero);
    expect(new Set(tanti).size).toBe(300);
    expect(tanti.every((c) => /^([A-HJ-NP-Z2-9]{4}-){4}[A-HJ-NP-Z2-9]{4}$/.test(c))).toBe(true);
  });

  it('la copia si apre solo con quel codice, quella azienda e quella persona', async () => {
    const [c, io, chiave] = [nuovoCodiceRecupero(), nuovoCodicePersona(), generaChiave()];
    const copia = await chiudiChiave(c, AZ, io, chiave);
    expect(copia).toMatch(/^rk1:[A-Za-z0-9+/]{40,1000}={0,2}$/);
    expect(await apriChiave(c.toLowerCase(), AZ, io, copia)).toBe(chiave);
    expect(await apriChiave(nuovoCodiceRecupero(), AZ, io, copia)).toBeNull();
    expect(await apriChiave(c, 'az-2', io, copia)).toBeNull();
    expect(await apriChiave(c, AZ, nuovoCodicePersona(), copia)).toBeNull();
    expect(await apriChiave(c, AZ, io, `${copia.slice(0, -6)}AAAAAA`)).toBeNull();
    expect(await apriChiave(c, AZ, io, null)).toBeNull();
  });

  it('persi tutti i dispositivi: accesso e chiave tornano, il server non ha mai visto ne\' codice ne\' chiave', async () => {
    const { io, chiave } = await amministratore();
    segnaCodiceMancante(true);
    const { recovery_code: codice } = await api.generateRecoveryCode('Password-Lunga1!', 't');
    expect(codiceMancante()).toBe(false);
    localStorage.clear(); memoria.clear(); // dispositivo nuovo
    expect(await assicuraChiaveAzienda({ io, token: 't', azienda: AZ, amministratore: true })).toBe('in_attesa');
    await expect(api.resetPasswordWithRecoveryCode('capo', nuovoCodiceRecupero(), 'Nuova-Lunga1!', 'Vezio')).rejects.toBeTruthy();
    await api.resetPasswordWithRecoveryCode('capo', codice, 'Nuova-Lunga1!', 'Vezio');
    expect(await chiaveRecuperata(nuovoCodicePersona(), AZ)).toBeNull();
    expect(await assicuraChiaveAzienda({ io, token: 't', azienda: AZ, amministratore: true })).toBe('pronta');
    expect((await chiaveAziendaLocale(io, AZ)).chiave).toBe(chiave);
    expect(await chiaveRecuperata(io, AZ)).toBeNull();
    const tutto = richieste.join('\n');
    for (const segreto of [codice, codice.replaceAll('-', ''), chiave, 'capo']) expect(tutto).not.toContain(segreto);
  }, 60000);

  it('un server che bara: copia alterata, o chiave che non e\' quella registrata, non si adottano', async () => {
    const { io } = await amministratore();
    const { recovery_code: codice } = await api.generateRecoveryCode('Password-Lunga1!', 't');
    memoria.clear();
    server.copia = `rk1:${'Q'.repeat(96)}`;
    await api.resetPasswordWithRecoveryCode('capo', codice, 'Nuova-Lunga1!', 'Vezio');
    expect(await assicuraChiaveAzienda({ io, token: 't', azienda: AZ })).toBe('in_attesa');
    server.copia = await chiudiChiave(codice, AZ, io, generaChiave());
    await api.resetPasswordWithRecoveryCode('capo', codice, 'Nuova-Lunga1!', 'Vezio');
    expect(await assicuraChiaveAzienda({ io, token: 't', azienda: AZ })).toBe('in_attesa');
    expect(await chiaveAziendaLocale(io, AZ)).toBeNull();
  }, 60000);

  it('avviso: compare solo quando manca, apre la finestra, "dopo" lo nasconde; testi in 5 lingue', () => {
    const apri = vi.fn();
    render(<AvvisoCodiceRecupero onApri={apri} />);
    expect(screen.queryByTestId('avviso-codice-recupero')).toBeNull();
    act(() => segnaCodiceMancante(true));
    const pulsanti = screen.getByTestId('avviso-codice-recupero').querySelectorAll('button');
    fireEvent.click(pulsanti[0]);
    expect(apri).toHaveBeenCalledTimes(1);
    fireEvent.click(pulsanti[1]);
    expect(screen.queryByTestId('avviso-codice-recupero')).toBeNull();
    expect(LINGUE_RECUPERO.sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    for (const l of LINGUE_RECUPERO) for (const k of ['titolo', 'corpo', 'crea', 'dopo', 'serve', 'ora', 'annulla', 'fatto']) expect(testoRecupero(k, l)).toBeTruthy();
  });
});
