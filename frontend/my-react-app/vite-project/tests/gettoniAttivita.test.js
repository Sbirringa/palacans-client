// tests/gettoniAttivita.test.js  [palacan-attivita1]
//
// Blocco A, passo A3b: gettoni delle attivita'. Impronte come quelle del server, gettone di stato solo da una busta
// firmata di un altro utente, scelta del gettone giusto, e i collegamenti in App, Dashboard, apiService e buste.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

vi.mock('../src/utils/cronologiaLocale', () => ({ leggiDato: vi.fn(async () => null), salvaDato: vi.fn(async () => true) }));
vi.mock('../src/utils/busteSigillate', () => ({ inviaGettoneAttivitaSigillato: vi.fn(async () => true) }));

import * as G from '../src/utils/gettoniAttivita';

function archivioFinto() {
  const disco = new Map();
  return {
    disco,
    leggiDato: async (u, n) => disco.get(`${u}|${n}`) ?? null,
    salvaDato: async (u, n, v) => { disco.set(`${u}|${n}`, JSON.parse(JSON.stringify(v))); return true; },
  };
}

describe('gettoni delle attivita (A3b)', () => {
  it('gettoni casuali da 32 byte e impronta uguale a quella del server (SHA-256 esadecimale)', async () => {
    const g = await G.preparaGettoniAttivita({ conAssegnatario: true });
    expect(g.modifica).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(g.stato).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(g.modifica).not.toBe(g.stato);
    expect(g.improntaModifica).toBe(createHash('sha256').update(g.modifica).digest('hex'));
    expect(g.improntaStato).toBe(createHash('sha256').update(g.stato).digest('hex'));
    const senza = await G.preparaGettoniAttivita();
    expect(senza.stato).toBeNull();
    expect(senza.improntaStato).toBeNull();
  });

  it('il gettone di stato si accetta solo firmato e da un altro utente', async () => {
    const a = archivioFinto();
    G._usaDipendenzeAttivita({ archivio: a });
    const busta = (x) => ({ event_type: G.TIPO_BUSTA_STATO, sender: 'anna', _firmata: true, content: { attivita: 't-1', gettone: 'S'.repeat(43) }, ...x });
    expect(await G.riceviGettoneStato('bruno', busta({ _firmata: false }))).toBe('rifiutato');
    expect(await G.riceviGettoneStato('bruno', busta({ sender: 'bruno' }))).toBe('rifiutato');
    expect(await G.riceviGettoneStato('bruno', busta({ content: { attivita: 't-1', gettone: 'corto' } }))).toBe('rifiutato');
    expect(await G.riceviGettoneStato('bruno', busta({ content: { attivita: '../x', gettone: 'S'.repeat(43) } }))).toBe('rifiutato');
    expect(await G.riceviGettoneStato('bruno', busta())).toBe('conservato');
    expect(await G.riceviGettoneStato('bruno', busta({ sender: 'mallory', content: { attivita: 't-1', gettone: 'F'.repeat(43) } }))).toBe('conservato');
    // si presenta per primo quello del creatore indicato nel contenuto cifrato
    expect(await G.gettoneAttivita({ id: 't-1', creatore: 'anna' }, 'stato', 'bruno')).toBe('S'.repeat(43));
    expect(await G.gettoneAttivita({ id: 't-1' }, 'stato', 'bruno')).toBe('F'.repeat(43));
    // il gettone di stato non serve per modificare o cancellare
    expect(await G.gettoneAttivita({ id: 't-1', creatore: 'anna' }, 'modifica', 'bruno')).toBeNull();
    for (let i = 0; i < 5; i += 1) {
      await G.riceviGettoneStato('bruno', busta({ sender: `u${i}`, content: { attivita: 't-1', gettone: String(i).repeat(43) } }));
    }
    expect(a.disco.get('bruno|gettoni_attivita')['t-1'].s).toHaveLength(3);
  });

  it('il creatore tiene il gettone di modifica, che vale anche per lo stato', async () => {
    const a = archivioFinto();
    G._usaDipendenzeAttivita({ archivio: a });
    expect(await G.gettoneAttivita({ id: 't-2' }, 'stato', 'anna')).toBeNull();
    expect(await G.conservaGettoniAttivita('anna', 't-2', { modifica: 'M'.repeat(43) })).toBe(true);
    expect(await G.conservaGettoniAttivita('anna', 't-3', { modifica: 'corto' })).toBe(false);
    G.impostaUtenteGettoni('anna');
    expect(await G.gettoneAttivita({ id: 't-2' }, 'modifica')).toBe('M'.repeat(43));
    expect(await G.gettoneAttivita({ id: 't-2' }, 'stato')).toBe('M'.repeat(43));
  });

  it('il gettone di stato parte in busta solo verso un altro utente', async () => {
    const invia = vi.fn(async () => true);
    G._usaDipendenzeAttivita({ archivio: archivioFinto(), invia });
    const base = { io: 'anna', token: 't', attivita: 't-4', stanza: 'r1', gettone: 'S'.repeat(43) };
    expect(await G.consegnaGettoneStato({ ...base, destinatario: 'anna' })).toBe(false);
    expect(await G.consegnaGettoneStato({ ...base, destinatario: 'bruno', gettone: 'corto' })).toBe(false);
    expect(await G.consegnaGettoneStato({ ...base, destinatario: 'bruno' })).toBe(true);
    expect(invia).toHaveBeenCalledWith('anna', 't', { destinatario: 'bruno', contenuto: { attivita: 't-4', stanza: 'r1', gettone: 'S'.repeat(43) } });
  });

  it('collegamenti: App, Dashboard, apiService, buste firmate e backup', () => {
    const app = readFileSync('src/App.jsx', 'utf8');
    const i = app.indexOf('const handleCreateTask');
    const crea = app.slice(i, app.indexOf('const decryptTaskList', i));
    expect(crea).toContain('due_date: dueDate || null,  // [palacan-m3b]');
    expect(crea).toContain("assigned_to_user_id: null,  // [palacan-attivita1] l'assegnatario e' solo nel contenuto cifrato");
    expect(crea).toContain('edit_token_hash: gettoni.improntaModifica,');
    expect(crea).toContain('assegnato,  // [palacan-attivita1]');
    expect(crea).toContain('await consegnaGettoneStato({');
    expect(crea).not.toContain('assigned_to_user_id: assignedToUserId');
    expect(app).toContain("if ((data.event_type || data.eventType) === 'palacan.attivita_stato') {");
    expect(app).toContain('await riceviGettoneStato(username, data);');
    const dash = readFileSync('src/pages/Dashboard.jsx', 'utf8');
    expect(dash).toContain("await apiService.updateTaskStatus(task.id, nextStatus, authToken, await gettoneAttivita(task, 'stato'));");
    expect(dash).toContain("await apiService.deleteTask(task.id, authToken, await gettoneAttivita(task, 'modifica'));");
    const api = readFileSync('src/apiService.js', 'utf8');
    expect(api).toContain("const conGettoneAttivita = (gettone) => (gettone ? { headers: { 'X-Palacan-Task-Token': gettone } } : {});");
    expect(readFileSync('src/utils/busteSigillate.js', 'utf8')).toContain("TIPI_SIGILLATI.add('palacan.attivita_stato');");
    expect(readFileSync('src/utils/sigilloMittente.js', 'utf8')).toContain("'palacan.chiave_azienda', 'palacan.attivita_stato']");
    expect(readFileSync('src/utils/datiPersonali.js', 'utf8')).toContain("VOCI_DATI_PERSONALI.push('gettoni_attivita');");
  });
});
