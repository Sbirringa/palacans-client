// tests/ospiti2App.test.js  [palacan-ospiti2]
// Ospiti lato app: il segreto solo nel link (dopo il #), la chat ospite come gruppo privato quando il segreto c'e',
// testi in 5 lingue, e i punti dove l'app si aggancia (fuori dal layer crypto).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { linkOspite, leggiFrammentoOspite, formaOspite, scomponiDurata, tokenValido } from '../src/utils/linkOspite';
import { testiOspite, testoDurata, LINGUE_OSPITE } from '../src/components/testiOspite';

const SEGRETO = 'Ab+/cDeFgHiJkLmNoPqRsTuVwXyZ0123456789+/abc=';
const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';

describe('link d\'invito per un ospite', () => {
  it('il segreto e chi invita stanno solo dopo il # e si rileggono uguali', () => {
    const link = linkOspite('https://esempio.test/', TOKEN, SEGRETO, 'maria.rossi');
    const url = new URL(link);
    expect(url.pathname).toBe(`/o/${TOKEN}`);
    expect(url.search).toBe('');
    expect(link.split('#')[0]).not.toContain(encodeURIComponent(SEGRETO));
    expect(leggiFrammentoOspite(url.hash)).toEqual({ segreto: SEGRETO, invitante: 'maria.rossi' });
  });
  it('frammenti non validi: nessun invito', () => {
    expect(leggiFrammentoOspite('')).toBeNull();
    expect(leggiFrammentoOspite('#s=corto&e=maria')).toBeNull();
    expect(leggiFrammentoOspite(`#s=${encodeURIComponent(SEGRETO)}`)).toBeNull();
    expect(leggiFrammentoOspite('#s=%E0%A4%A&e=x')).toBeNull();
    expect(tokenValido(TOKEN)).toBe(true);
    expect(tokenValido('../../keys')).toBe(false);
  });
});

describe('chat ospite nell\'elenco del dipendente', () => {
  const dalServer = { id: '11111111-2222-3333-4444-555555555555', room_kind: 'ospite', is_corporate: true, workspace_id: 'w1', name: '' };
  it('le altre chat non cambiano', () => {
    const r = { id: 'x', room_kind: 'department', is_corporate: true };
    expect(formaOspite(r, () => 'segreto')).toBe(r);
  });
  it('con il segreto sul dispositivo e\' un gruppo privato (canale anonimo con il gettone)', () => {
    const r = formaOspite(dalServer, () => 'segreto');
    expect(r).toMatchObject({ ospite: true, room_kind: 'consumer', is_corporate: false, workspace_id: null });
  });
  it('senza segreto (ospite non ancora entrato) non si mostra; finita resta aziendale in sola lettura', () => {
    expect(formaOspite(dalServer, () => null)).toMatchObject({ ospite: true, nascosta: true, is_corporate: true });
    expect(formaOspite({ ...dalServer, chiusa: true }, () => 'segreto')).toMatchObject({ ospite: true, chiusa: true, is_corporate: true, room_kind: 'ospite' });
  });
});

describe('testi della pagina del link', () => {
  it('durata nella forma piu\' semplice', () => {
    expect(scomponiDurata(5)).toEqual({ quanti: 5, unita: 'minuti' });
    expect(scomponiDurata(90)).toEqual({ quanti: 90, unita: 'minuti' });
    expect(scomponiDurata(120)).toEqual({ quanti: 2, unita: 'ore' });
    expect(scomponiDurata(2880)).toEqual({ quanti: 2, unita: 'giorni' });
    expect(testoDurata(testiOspite('it'), 5)).toBe('5 minuti');
    expect(testoDurata(testiOspite('en'), 60)).toBe('1 hour');
    expect(testoDurata(testiOspite('de'), 1440)).toBe('1 Tag');
  });
  it('5 lingue con le stesse voci', () => {
    expect(LINGUE_OSPITE.sort()).toEqual(['de', 'en', 'es', 'fr', 'it']);
    const voci = Object.keys(testiOspite('en')).sort();
    for (const lingua of LINGUE_OSPITE) {
      const t = testiOspite(lingua);
      expect(Object.keys(t).sort(), lingua).toEqual(voci);
      expect(t.titolo('Acme'), lingua).toContain('Acme');
      expect(t.spiegazione.length, lingua).toBeGreaterThan(10);
      expect(t.privacy.length, lingua).toBeGreaterThan(3);
      for (const u of ['minuti', 'ore', 'giorni']) expect(t.unita[u](3), lingua).toContain('3');
    }
    expect(testiOspite('xx')).toBe(testiOspite('en'));
  });
});

describe('agganci nell\'app (fuori dal layer crypto)', () => {
  const api = readFileSync('src/apiService.js', 'utf8');
  it('chiavi dei dipendenti con il gettone della chat ospite, mai con l\'accesso dell\'ospite', () => {
    expect(api).toContain('...(await intestazioniOspite(endpoint)),');
    const usa = api.slice(api.indexOf('export const usaLinkOspite'), api.indexOf('export const usaLinkOspite') + 700);
    expect(usa).toContain("credentials: 'omit'");
    expect(usa).not.toContain('Authorization');
    const app = readFileSync('src/utils/ospitiApp.js', 'utf8');
    expect(app).toContain('persone.delete(utente);');
  });
  it('elenco, ingresso, busta, Dashboard e rotte', () => {
    expect(api).toContain('room = formaOspite(room, segretoConfermato);');
    expect(readFileSync('src/utils/invitiPrivati.js', 'utf8')).toContain('if (contenuto && contenuto.ospite === true)');
    expect(readFileSync('src/utils/busteSigillate.js', 'utf8')).toContain('export async function inviaIngressoOspite(');
    expect(readFileSync('src/pages/Dashboard.jsx', 'utf8')).toContain('const visibili = safeRooms.filter((r) => !r?.nascosta);');
    const app = readFileSync('src/App.jsx', 'utf8');
    expect(app.split('path="/o/:token"').length - 1).toBe(2);
    const inizio = app.indexOf('CRYPTO LAYER START — NON MODIFICARE');
    const fine = app.indexOf('CRYPTO LAYER END', inizio);
    expect(inizio).toBeGreaterThan(0);
    expect(app.slice(inizio, fine)).not.toContain('ospiti2');
  });
});
