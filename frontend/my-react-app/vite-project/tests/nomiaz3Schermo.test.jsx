// tests/nomiaz3Schermo.test.jsx  [palacan-nomiaz3]
//
// Sullo schermo i nomi, mai i codici: il componente Nome, gli avvisi composti, gli ospiti, la ricerca dei colleghi e un
// controllo su TUTTE le schermate (nessuna scrive un nome utente senza passare da Nome).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const memoria = new Map();
vi.mock('../src/utils/cronologiaLocale', async (originale) => ({
  ...(await originale()),
  leggiDato: async (io, n) => memoria.get(`${io}|${n}`) ?? null,
  salvaDato: async (io, n, v) => { memoria.set(`${io}|${n}`, structuredClone(v)); return true; },
}));

import Nome from '../src/components/Nome';
import * as api from '../src/apiService';
import { setSecureItem } from '../src/secureStorage';
import { nuovoCodicePersona, ricordaPersona } from '../src/utils/accessoAzienda';
import { impara, testoConNomi, codiceDi, perNome, preparaNomi, nomeDi, _svuotaNomi } from '../src/utils/nomiPersone';
import { linkOspite, leggiFrammentoOspite, salvaOspitePendente, leggiOspitePendente } from '../src/utils/linkOspite';

const SALE = 'ab'.repeat(32);
let io;
beforeEach(async () => {
  localStorage.clear(); sessionStorage.clear(); memoria.clear(); _svuotaNomi();
  io = nuovoCodicePersona();
  await setSecureItem('username', io);
  await setSecureItem('workspace_id', 'az');
  await ricordaPersona({ codice: io, nome: 'capo', sale: SALE });
  await preparaNomi(io);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('[palacan-nomiaz3] dal codice al nome', () => {
  it('nome singolo, elenco, avviso intero; il proprio si sa subito; gli altri testi restano com\'erano', async () => {
    const [anna, ignoto] = [nuovoCodicePersona(), nuovoCodicePersona()];
    await impara(anna, 'anna');
    expect(testoConNomi(io)).toBe('capo');
    expect(testoConNomi(`${anna}, ${io}`)).toBe('anna, capo');
    expect(testoConNomi(`${anna} si è unito alla chat`)).toBe('anna si è unito alla chat');
    expect(testoConNomi(ignoto)).toMatch(/^(Colleague|Collega)$/);
    for (const x of [null, undefined, '', 'mario', 'd-corto', 'ladd-in']) expect(testoConNomi(x)).toBe(x);
    expect(codiceDi(' ANNA ')).toBe(anna);
    expect(codiceDi('mario')).toBe('mario');
    expect(perNome([{ username: io }, { username: anna }]).map((p) => p.username)).toEqual([anna, io]);
  });

  it('un nome che arriva dopo cambia lo schermo da solo, e alla riapertura si vede senza server', async () => {
    const anna = nuovoCodicePersona();
    await act(async () => { render(<p data-testid="x"><Nome di={anna} /></p>); });
    expect(screen.getByTestId('x')).toHaveTextContent(/^(Colleague|Collega)$/);
    await act(async () => { await impara(anna, 'anna'); });
    expect(screen.getByTestId('x')).toHaveTextContent('anna');
    _svuotaNomi();
    await preparaNomi(io);
    expect(nomeDi(anna)).toBe('anna');
  });

  it('un altro utente sullo stesso dispositivo non eredita i nomi', async () => {
    const anna = nuovoCodicePersona();
    await impara(anna, 'anna');
    await setSecureItem('username', 'mario');
    await preparaNomi();
    expect(nomeDi(anna)).toBeNull();
  });

  it('ricerca dei colleghi: per nome, sul dispositivo, senza mandare al server cosa si cerca', async () => {
    const [anna, ugo] = [nuovoCodicePersona(), nuovoCodicePersona()];
    await impara(anna, 'anna.verdi');
    await impara(ugo, 'ugo');
    const chiamate = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      chiamate.push(String(url));
      const corpo = [{ id: '1', username: ugo }, { id: '2', username: anna }, { id: '3', username: io, is_me: true }];
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => corpo, text: async () => JSON.stringify(corpo) };
    });
    expect((await api.searchContacts('Verdi', 't')).map((p) => p.username)).toEqual([anna]);
    expect(await api.searchContacts('capo', 't')).toEqual([]);
    expect(chiamate.join(' ').toLowerCase()).not.toContain('verdi');
  });
});

describe('[palacan-nomiaz3] ospiti', () => {
  it('il nome di chi invita viaggia dopo il #, e i link di prima valgono ancora', () => {
    const segreto = 's'.repeat(43);
    const token = 'T'.repeat(32);
    const link = linkOspite('https://x', token, segreto, io, 'Anna Verdi');
    expect(link.split('#')[0]).toBe(`https://x/o/${token}`);
    const voce = leggiFrammentoOspite(link.split('#')[1]);
    expect(voce).toEqual({ segreto, invitante: io, nome: 'Anna Verdi' });
    salvaOspitePendente({ token, ...voce, azienda: 'Vezio' });
    expect(leggiOspitePendente()).toEqual({ token, segreto, invitante: io, nome: 'Anna Verdi', azienda: 'Vezio' });
    expect(leggiFrammentoOspite(linkOspite('https://x', token, segreto, 'mario').split('#')[1])).toEqual({ segreto, invitante: 'mario' });
  });
});

describe('[palacan-nomiaz3] nessuna schermata scrive un codice', () => {
  const file = (cartella) => readdirSync(cartella).flatMap((n) => {
    const p = join(cartella, n);
    return statSync(p).isDirectory() ? file(p) : p.endsWith('.jsx') ? [p] : [];
  });
  // solo account personali: qui il nome utente e' gia' il nome
  const PERSONALI = ['ContactSearch.jsx', 'EliminaAccountModal.jsx', 'PendingInvites.jsx', 'InviteLandingPage.jsx'];  // [palacan-export1]

  it('ogni {...username} o {...sender} dentro la pagina passa da Nome, n(), nomi() o testoConNomi()', () => {
    const trovati = [];
    for (const p of file('src')) {
      if (PERSONALI.some((x) => p.endsWith(x))) continue;
      readFileSync(p, 'utf8').split('\n').forEach((riga, i) => {
        // testo della pagina: {espressione} dopo ">" o da sola sulla riga
        const espressioni = [...riga.matchAll(/(?:>|^\s*|\s)\{([^{}]*(?:[uU]sername|\.sender)\b[^{}]*)\}\s*(?=<|$)/g)].map((m) => m[1]);
        for (const e of espressioni) if (!/<Nome|\bn\(|\bnomi\(|testoConNomi\(|nomeVisibileStanza\(|=>|===|\?\s*\($/.test(e)) trovati.push(`${p}:${i + 1} ${e}`);
      });
    }
    expect(trovati).toEqual([]);
  });
});
