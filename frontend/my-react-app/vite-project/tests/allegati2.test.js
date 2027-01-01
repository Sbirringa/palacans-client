// tests/allegati2.test.js  [palacan-allegati2]  Invii in sottofondo e testi nelle 5 lingue.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/utils/invioFile', () => ({ inviaFile: vi.fn(), eliminaFile: vi.fn(async () => true) }));
const { inviaFile } = await import('../src/utils/invioFile');
const { avviaInvio, annullaInvio, fermaInvii, inviiInCorso, riprovaInvio } = await import('../src/utils/inviiInCorso');
const { LINGUE_ALLEGATI, testoAllegato } = await import('../src/components/testiAllegati');

const vocale = () => ({ vocale: true, nome: 'v.webm', secondi: 5, blob: new Blob([new Uint8Array(500)], { type: 'audio/webm' }) });
const buono = { id: 'a'.repeat(64), k: btoa('k'.repeat(32)), h: btoa('h'.repeat(32)), byte: 500 };
const dati = (altro = {}) => ({ stanza: { id: 'r1' }, files: [vocale()], azienda: false, token: 't', io: 'anna', manda: vi.fn(), ...altro });
beforeEach(() => { fermaInvii(); inviaFile.mockReset(); });

describe('invii in corso', () => {
  it('rete caduta: resta in elenco, "Riprova" lo rimanda, il messaggio parte una volta sola', async () => {
    inviaFile.mockRejectedValueOnce(Object.assign(new Error('x'), { codice: 'rete' })).mockResolvedValueOnce(buono);
    const d = dati();
    const k = avviaInvio(d);
    await vi.waitFor(() => expect(inviiInCorso()[0].stato).toBe('errore'));
    expect(inviiInCorso()[0].motivo).toBe('rete');
    expect(d.manda).not.toHaveBeenCalled();
    riprovaInvio(k);
    await vi.waitFor(() => expect(d.manda).toHaveBeenCalledTimes(1));
    expect(inviiInCorso()).toEqual([]);
    expect(d.manda.mock.calls[0][3]).toEqual({ id: 'r1' });  // la stanza di partenza, non quella aperta ora
    expect(d.manda.mock.calls[0][2].voci[0].voce).toBe(true);
  });
  it('una descrizione non valida non fa sparire l\'invio in silenzio', async () => {
    inviaFile.mockResolvedValueOnce({ ...buono, id: 'rotto' });
    const d = dati();
    avviaInvio(d);
    await vi.waitFor(() => expect(inviiInCorso()[0].motivo).toBe('altro'));
    expect(d.manda).not.toHaveBeenCalled();
  });
  it('la chiave del contatto cambia mentre il file sale: le chiavi del file non partono', async () => {
    let cambiata = false;
    inviaFile.mockImplementation(async () => { cambiata = true; return buono; });
    const d = dati({ bloccato: () => cambiata });
    const k = avviaInvio(d);
    await vi.waitFor(() => expect(inviiInCorso()[0].motivo).toBe('identita'));
    expect(d.manda).not.toHaveBeenCalled();
    inviaFile.mockImplementation(async () => buono);
    cambiata = false;  // confermata nel banner rosso
    riprovaInvio(k);
    await vi.waitFor(() => expect(d.manda).toHaveBeenCalledTimes(1));
  });
  it('annullato mentre carica (o uscita dall\'account): il messaggio non parte mai', async () => {
    for (const ferma of [annullaInvio, () => fermaInvii()]) {
      let finisci;
      inviaFile.mockImplementationOnce(() => new Promise((ok) => { finisci = ok; }));
      const d = dati();
      const k = avviaInvio(d);
      await vi.waitFor(() => expect(finisci).toBeTypeOf('function'));
      ferma(k);
      finisci(buono);
      await new Promise((ok) => setTimeout(ok, 10));
      expect(d.manda).not.toHaveBeenCalled();
      expect(inviiInCorso()).toEqual([]);
    }
  });
});

describe('testi', () => {
  it('le 5 lingue hanno le stesse voci', () => {
    const chiavi = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? chiavi(v, `${p}${k}.`) : [p + k]));
    const it5 = chiavi(testoAllegato('it'));
    expect(LINGUE_ALLEGATI).toHaveLength(5);
    for (const l of LINGUE_ALLEGATI) expect(chiavi(testoAllegato(l)), l).toEqual(it5);
  });
});
