// tests/busta1NonApribile.test.js  [palacan-busta1]
//
// Una busta ricevuta che non si apre non sparisce piu' in silenzio: una riga in console (al massimo ogni 10 minuti per
// motivo, nessun contenuto) e, se non si apre con la chiave locale, la busta di questo dispositivo si ripubblica (una
// volta ogni 10 minuti): se il server ne aveva una diversa da quella in archivio, chi scrive torna a raggiungerci.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

import { apriBustaRicevuta, _azzeraAvvisiBusta, _impostaRipubblicazioneBusta } from '../src/utils/busteSigillate';

const ripubblicaBusta = vi.fn(async () => true);

const nonApribile = { type: 'to_device', event_type: 'm.sealed', content: { busta: 'AAAA' } };
const leggi = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

describe('busta1 - buste che non si aprono', () => {
  let avvisi;
  beforeEach(() => {
    _azzeraAvvisiBusta();
    ripubblicaBusta.mockClear();
    _impostaRipubblicazioneBusta(ripubblicaBusta);
    avvisi = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('non si apre: null, una riga in console senza contenuto, la propria busta si ripubblica una volta', async () => {
    expect(await apriBustaRicevuta('bob', 't', nonApribile)).toBeNull();
    expect(await apriBustaRicevuta('bob', 't', nonApribile)).toBeNull();
    const righe = avvisi.mock.calls.map((c) => String(c[0])).filter((r) => r.includes('[busta1]'));
    expect(righe).toHaveLength(1);
    expect(righe[0]).toContain('non_apribile');
    expect(righe[0]).not.toContain('AAAA');
    await vi.waitFor(() => expect(ripubblicaBusta).toHaveBeenCalledTimes(1));
  });

  it('dopo l\'azzeramento (o 10 minuti) di nuovo una riga e una ripubblicazione', async () => {
    await apriBustaRicevuta('bob', 't', nonApribile);
    _azzeraAvvisiBusta();
    await apriBustaRicevuta('bob', 't', nonApribile);
    await vi.waitFor(() => expect(ripubblicaBusta).toHaveBeenCalledTimes(2));
  });

  it('senza busta o senza utente: null come prima, nessuna riga e nessuna ripubblicazione', async () => {
    expect(await apriBustaRicevuta('bob', 't', { content: {} })).toBeNull();
    expect(await apriBustaRicevuta('', 't', nonApribile)).toBeNull();
    expect(avvisi.mock.calls.filter((c) => String(c[0]).includes('[busta1]'))).toHaveLength(0);
    expect(ripubblicaBusta).not.toHaveBeenCalled();
  });

  it('collegamenti: niente piu\' catch muti in apriBustaRicevuta; ripubblicaBusta azzera lo stato di pubblicazione', () => {
    const buste = leggi('src/utils/busteSigillate.js');
    const corpo = buste.split('export async function apriBustaRicevuta(')[1].split('\n}\n')[0];
    expect(corpo).not.toContain('catch (_)');
    expect(corpo).toContain("segnalaNonAperta('non_apribile', erroreApertura)");
    const busta = leggi('src/utils/busta.js');
    expect(busta).toContain('export async function ripubblicaBusta()');
    expect(busta).toContain('pubblicate.delete(nome);');
    expect(buste).toContain('let ripubblicaPropria = () => ripubblicaBusta();');
  });
});
