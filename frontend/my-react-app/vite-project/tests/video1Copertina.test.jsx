// tests/video1Copertina.test.jsx  [palacan-video1]  Video: copertina nel messaggio, un tocco solo, verso, invio visibile, elenco delle chat.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { allegatiDelMessaggio } from '../src/utils/allegatiMessaggio';
import { senzaCopertine } from '../src/utils/copertina';
import { giraIndice } from '../src/utils/ruotaMedia';
import { riassuntoAllegati } from '../src/components/testiAllegati';
import { AllegatiBolla, InvioInCorso } from '../src/components/Allegati.jsx';
import { dimenticaAperti, ricordaAperto } from '../src/utils/fileAperti';
import { saveSentMessagesCache } from '../src/App.jsx';
import * as locali from '../src/utils/datiLocaliCifrati';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));

const chiave = btoa(String.fromCharCode(...new Uint8Array(32)));
const voce = (n, piu = {}) => ({ id: String(n).repeat(64), k: chiave, h: chiave, byte: 1000, nome: 'Palacans 2027-01-01 20.14.59.mp4', tipo: 'video/mp4', larga: 720, alta: 1280, secondi: 11, mini: '/9j/mini', copertina: '/9j/copertina', ...piu });
const leggi = (voci, dida = '') => allegatiDelMessaggio({ allegati: { v: 1, dida, voci } });

beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:video'); URL.revokeObjectURL = vi.fn(); });
afterEach(() => { cleanup(); dimenticaAperti(); vi.restoreAllMocks(); });

describe('[palacan-video1] copertina nel messaggio', () => {
  it('solo JPEG, solo nei video, non troppo grande, al massimo tre', () => {
    expect(leggi([voce(1)]).voci[0].copertina).toBe('/9j/copertina');
    expect(leggi([voce(1, { copertina: 'PHN2Zz4=' })]).voci[0].copertina).toBe(undefined);
    expect(leggi([voce(1, { copertina: `/9j/${'A'.repeat(24000)}` })]).voci[0].copertina).toBe(undefined);
    expect(leggi([voce(1, { tipo: 'image/jpeg' })]).voci[0].copertina).toBe(undefined);
    expect(leggi([1, 2, 3, 4].map((n) => voce(n))).voci.map((v) => Boolean(v.copertina))).toEqual([true, true, true, false]);
  });
  it('non si scrive nella memoria piccola del browser, dove stanno anche le chiavi', () => {
    const salva = vi.spyOn(locali, 'salvaLocale').mockImplementation(() => {});
    const cache = { a: { text: 'x', allegati: leggi([voce(1)]) }, b: { text: 'ciao' } };
    saveSentMessagesCache('io', cache);
    expect(JSON.stringify(salva.mock.calls[0][1])).not.toContain('copertina');
    expect(salva.mock.calls[0][1].a.allegati.voci[0].mini).toBe('/9j/mini');
    expect(cache.a.allegati.voci[0].copertina).toBeTruthy();  // in memoria resta
    expect(senzaCopertine(cache).b).toBe(cache.b);
  });
});

describe('[palacan-video1] nella chat', () => {
  it('si vede la copertina; un tocco solo e il video parte', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    const a = leggi([voce(1)]);
    const { container } = render(<AllegatiBolla allegati={a} roomId="r" token="t" io="io" />);
    expect(container.querySelector('.al-media > img').src).toContain('copertina');
    expect(container.querySelector('video').hasAttribute('controls')).toBe(false);
    ricordaAperto(a.voci[0].id, new Blob(['x']));
    await act(async () => { fireEvent.click(container.querySelector('.al-sopra')); });
    expect(load).toHaveBeenCalled();  // il lettore si accende DENTRO il tocco: senza, l'iPhone ne vuole un secondo
    expect(play).toHaveBeenCalled();
    expect(container.querySelector('video').getAttribute('src')).toBe('blob:video');
    expect(container.querySelector('video').hasAttribute('controls')).toBe(true);
    expect(container.querySelector('.al-sopra')).toBe(null);
  });
  it('mentre parte si vede la foto con l\'anello e la X, non il nome del file; i documenti restano com\'erano', () => {
    const invio = (f) => ({ chiave: 'k', nomi: [f.name], stato: 'invio', parte: 0.4, totaleMb: 5, dati: { files: [f] } });
    const { container, rerender } = render(<InvioInCorso invio={invio(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))} />);
    expect(container.querySelector('.al-invio-media img')).toBeTruthy();
    expect(container.textContent).not.toContain('a.jpg');
    expect(screen.getByLabelText('Annulla')).toBeTruthy();
    rerender(<InvioInCorso invio={invio(new File(['x'], 'a.pdf', { type: 'application/pdf' }))} />);
    expect(container.textContent).toContain('a.pdf');
  });
  it('elenco delle chat: la parola nella lingua di chi legge, o la didascalia; i documenti col nome', () => {
    expect(riassuntoAllegati(leggi([voce(1)]), 'it')).toBe('🎬 Video');
    expect(riassuntoAllegati(leggi([voce(1, { tipo: 'image/jpeg' }), voce(2)]), 'en')).toBe('📷 Photo +1');
    expect(riassuntoAllegati(leggi([voce(1)], 'al mare'), 'it')).toBe('🎬 al mare');
    expect(riassuntoAllegati(leggi([voce(1, { tipo: 'application/pdf', nome: 'fattura.pdf' })]), 'it')).toBe('📎 fattura.pdf');
  });
});

describe('[palacan-video1] ruota', () => {
  const scatola = (tipo, ...dentro) => { const d = dentro.flatMap((x) => [...x]); const n = d.length + 8; return new Uint8Array([n >> 24, n >> 16, n >> 8, n, ...[...tipo].map((c) => c.charCodeAt(0)), ...d]); };
  const tkhd = (l, a) => { const b = new Uint8Array(84); const v = new DataView(b.buffer); v.setInt32(40, 65536); v.setInt32(56, 65536); v.setInt32(72, 0x40000000); v.setUint32(76, l * 65536); v.setUint32(80, a * 65536); return scatola('tkhd', b); };
  it('un quarto di giro alla volta, dopo quattro torna com\'era; l\'audio non si tocca', () => {
    const b = scatola('moov', scatola('trak', tkhd(720, 1280)), scatola('trak', tkhd(0, 0)));
    const prima = [...b];
    expect(giraIndice(b)).toBe(true);
    const v = new DataView(b.buffer);
    const m = 8 + 8 + 8 + 40;
    expect([0, 4, 12, 16].map((i) => v.getInt32(m + i) / 65536)).toEqual([0, 1, -1, 0]);
    expect(v.getUint32(m + 24) / 65536).toBe(1280);
    for (let i = 0; i < 3; i += 1) giraIndice(b);
    expect([...b]).toEqual(prima);
  });
  it('senza traccia video non inventa niente', () => { expect(giraIndice(scatola('moov', scatola('trak', tkhd(0, 0))))).toBe(false); });
});
