// tests/posizione1.test.jsx  [palacan-posizione1]  Posizione e dati del telefono non partono mai, da nessuna voce del menu.
// I campioni sono file veri, piccolissimi, fatti apposta con dentro luogo, telefono e data.
import { Blob as BlobVero, File as FileVero } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { togliDati } from '../src/utils/togliDati';
import { prepara } from '../src/utils/preparaAllegati';
import { AnteprimaInvio, BottoneAllega } from '../src/components/Allegati.jsx';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));
Object.assign(globalThis, { Blob: BlobVero, File: FileVero });  // quelli del DOM finto non si leggono
URL.createObjectURL = vi.fn(() => 'blob:x');
URL.revokeObjectURL = vi.fn();
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const CAMPIONI = {
  jpg: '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',
  png: 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAIAAADbtmxLAAAAPHRFWHRYTUw6Y29tLmFkb2JlLnhtcAA8eDp4bXBtZXRhPkdQU0xhdGl0dWRlPTM3LjE0NTk8L3g6eG1wbWV0YT4kDbivAAAAimVYSWZNTQAqAAAACAADARAAAgAAAAoAAAAyARIAAwAAAAEABgAAiCUABAAAAAEAAAA8AAAAAGlQaG9uZSAxNQAAAwABAAIAAAACTgAAAAACAAUAAAADAAAAZgAdAAIAAAALAAAAfgAAAAAAAAAlAAAAAQAAAAgAAAABAANxUQAAE4gyMDI3OjAxOjAxAACMqObwAAAAUElEQVR4Xu3QsQkAMQwEQRsEkvovV4k7+M0eBTvxBcfeiDibRGZu+nOiu3cdqioPfbEQsRCxELEQsRCxELEQsRCxELEQsRCxELEQuTNDm189R9gGSONC24AAAAAASUVORK5CYII=',
  webp: 'UklGRhoBAABXRUJQVlA4WAoAAAAMAAAALwAAHwAAVlA4IDgAAAAwAwCdASowACAALrV2u12kqampiYC0S0gABc0U2bWwqEgAAP73lB/ZLbEe4HkUgsMwu0JAGkAAAEVYSUaKAAAATU0AKgAAAAgAAwEQAAIAAAAKAAAAMgESAAMAAAABAAYAAIglAAQAAAABAAAAPAAAAABpUGhvbmUgMTUAAAMAAQACAAAAAk4AAAAAAgAFAAAAAwAAAGYAHQACAAAACwAAAH4AAAAAAAAAJQAAAAEAAAAIAAAAAQADcVEAABOIMjAyNzowMTowMQAAWE1QICoAAAA8eDp4bXBtZXRhPkdQU0xhdGl0dWRlPTM3LjE0NTk8L3g6eG1wbWV0YT4=',
  gif: 'R0lGODlhMAAgAIQAAPv7+/T09Ozs7OTk5Nzc3NTU1MzMzMTExLy8vLS0tKysrKSkpJycnJSUlIyMjISEhHx8fHR0dGxsbGRkZFxcXFRUVExMTERERDw8PDQ0NCwsLCQkJBwcHBQUFAsLCwQEBCH/C05FVFNDQVBFMi4wAwEAAAAh/ghHUFMgY2FzYQAsAAAAADAAIAAACP8APwgcSLCgwYMIEw70wLChw4cQI0qc2LCDxYsYM2rcyLHjRQ4gQ4ocSbKkyZMhN6hcybKly5cwY67UQLOmzZs4c+rcWTODz59AgwodSrToTwxIkypdyrSp06dJL0idSrWq1atYs061wLWr169gw4od27WC2bNo06pdy7btWQpw48qdS7eu3btxJ+jdy7ev37+AA++VQLiw4cOIEyteXDiC48eQI0ueTLnyYwiYM2vezLmz58+ZH4geTbq06dOoU492wLq169ewY8ue3bqB7du4c+vezbv3bQbAgwsfTry48ePBFyhfzry58+fQoy9XQL269evYs2vfXj2B9+/gw4t0H0++/HcE6NOrX8++vfv36Q/In0+/vv37+PPPN8C/v///AAYo4ID9FWDggQgmqOCCDDZ4IAEQRijhhBRWaOGFEQ6g4YYcdujhhyCGuKEAJJZo4okopqjiiiUG4OKLMMYo44w01vgiADjmqOOOPPbo4485BgQAIfkEAQAAIAAsAAAAADAAIACE+/v79PT07Ozs5OTk3Nzc1NTUzMzMxMTEvLy8tLS0rKyspKSknJyclJSUjIyMhISEfHx8dHR0bGxsZGRkXFxcVFRUTExMREREPDw8NDQ0LCwsJCQkHBwcFBQUCwsLBAQECP8AAQgcSLCgwYMIEw4MwLChw4cQI0qc2FCAxYsYM2rcyLHjxQEgQ4ocSbKkyZMhCahcybKly5cwY64sQLOmzZs4c+rcWdOAz59AgwodSrTozwNIkypdyrSp06dJEUidSrWq1atYs05NwLWr169gw4od21WB2bNo06pdy7bt2QVw48qdS7eu3btxGejdy7ev37+AA+9tQLiw4cOIEyteXNiB48eQI0ueTLny4weYM2vezLmz58+ZIYgeTbq06dOoU4+OwLq169ewY8ue3VqC7du4c+vezbv37QnAgwsfTry48ePBKShfzry58+fQoy+vQL269evYs2vfXt2C9+/gw4t0H0++/PcL6NOrX8++vfv36THIn0+/vv37+PPPz8C/v///AAYo4ID9aWDggQgmqOCCDDZ44AYQRijhhBRWaOGFEXKg4YYcdujhhyCGuGEHJJZo4okopqjiiiV64OKLMMYo44w01vjiBzjmqOOOPPbo4485BgQAOw==',
  heic: 'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAchtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAAB7AABAAAAAAAAABwAAgAAAAACCAABAAAAAAAAAJQAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAA5waXRtAAAAAAABAAABB2lwcnAAAADmaXBjbwAAAHZodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAoY2xhcAAAADAAAAABAAAAIAAAAAH////wAAAAAv///+AAAAACAAAAEHBpeGkAAAAAAwgICAAAAAlpcm90AwAAABlpcG1hAAAAAAAAAAEAAQaBAgMFhIYAAAAaaXJlZgAAAAAAAAAOY2RzYwACAAEAAQAAALhtZGF0AAAAGCgBrxmA7iYBfWtOdvQgGB3qnYfyKzWDuAAAAAZFeGlmAABNTQAqAAAACAADARAAAgAAAAoAAAAyARIAAwAAAAEABgAAiCUABAAAAAEAAAA8AAAAAGlQaG9uZSAxNQAAAwABAAIAAAACTgAAAAACAAUAAAADAAAAZgAdAAIAAAALAAAAfgAAAAAAAAAlAAAAAQAAAAgAAAABAANxUQAAE4gyMDI3OjAxOjAxAAA=',
  avif: 'AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAF+bWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAADppbG9jAAAAAEQAAAMAAQAAAAEAAAJYAAAAJwACAAAAAQAAAaYAAACIAAMAAAABAAACLgAAACoAAABtaWluZgAAAAAAAwAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAGWluZmUCAAAAAAIAAEV4aWZFeGlmAAAAACxpbmZlAgAAAAADAABtaW1lWE1QAGFwcGxpY2F0aW9uL3JkZit4bWwAAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAHRpcHJwAAAAVGlwY28AAAAUaXNwZQAAAAAAAAAwAAAAIAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAQANAAaAAAAACWlyb3QDAAAAGGlwbWEAAAAAAAAAAQABBQECgwSFAAAA4W1kYXQAAAAGRXhpZgAATU0AKgAAAAgAAgEQAAIAAAAKAAAAJoglAAQAAAABAAAAMAAAAABpUGhvbmUgMTUAAAMAAQACAAAAAk4AAAAAAgAFAAAAAwAAAFoAHQACAAAACwAAAHIAAAAAAAAAJQAAAAEAAAAIAAAAAQADcVEAABOIMjAyNzowMTowMQAAPHg6eG1wbWV0YT5HUFNMYXRpdHVkZT0zNy4xNDU5PC94OnhtcG1ldGE+EgAKCRgVL/tEBDQaEDIYHEeHhd3TTTTCwACA3EfWNTEK22P6q4Lq',
  tif: 'TU0AKgAAAAgAAgEQAAIAAAAKAAAAJoglAAQAAAABAAAAMAAAAABpUGhvbmUgMTUAAAMAAQACAAAAAk4AAAAAAgAFAAAAAwAAAFoAHQACAAAACwAAAHIAAAAAAAAAJQAAAAEAAAAIAAAAAQADcVEAABOIMjAyNzowMTowMQAA',
  mov: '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',
};
const TIPI = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', avif: 'image/avif', tif: 'image/tiff', mov: 'video/quicktime' };
const byte = (n) => Buffer.from(CAMPIONI[n], 'base64');
const file = (n) => new File([byte(n)], `foto.${n}`, { type: TIPI[n] });
const letto = async (b) => Buffer.from(await b.arrayBuffer());
const DATI = ['GPS', '37.14', 'iPhone', 'casa', 'Niscemi', '2027:01:01', 'xmpmeta'];
const trovati = (b) => DATI.filter((d) => b.includes(d));

describe('[palacan-posizione1] togliDati', () => {
  it.each(Object.keys(CAMPIONI))('%s: prima ci sono, dopo no', async (n) => {
    const prima = byte(n);
    if (n !== 'tif') expect(trovati(prima).length).toBeGreaterThan(0);
    const dopo = await letto(await togliDati(file(n)));
    expect(trovati(dopo).filter((d) => !(n === 'tif' && d === 'iPhone'))).toEqual([]);  // nei RAW il modello serve ad aprirli
    if (['heic', 'avif', 'mov', 'tif'].includes(n)) expect(dopo.length).toBe(prima.length);  // niente si sposta dentro il file
  });
  it('TIFF e RAW: le coordinate non ci sono piu\'', async () => {
    const gradi = Buffer.from([0x25, 0, 0, 0, 1, 0, 0, 0]);  // 37/1
    const dritto = byte('tif').includes(gradi) ? gradi : Buffer.from([0, 0, 0, 0x25, 0, 0, 0, 1]);
    expect(byte('tif').includes(dritto)).toBe(true);
    expect((await letto(await togliDati(file('tif')))).includes(dritto)).toBe(false);
  });
  it('JPEG: resta solo come va girata la foto, e sparisce l\'immagine attaccata in coda', async () => {
    const dopo = await letto(await togliDati(file('jpg')));
    expect(dopo.subarray(2, 4)).toEqual(Buffer.from([0xff, 0xe1]));
    expect(dopo[31]).toBe(6);
    expect(dopo.length).toBeLessThan(byte('jpg').length / 2);
  });
  it('un documento torna identico; una foto rovinata non parte', async () => {
    const pdf = new File(['%PDF-1.7 GPS 37.14 testo scelto da chi scrive'], 'a.pdf', { type: 'application/pdf' });
    expect(await togliDati(pdf)).toBe(pdf);
    await expect(togliDati(new File([byte('jpg').subarray(0, 60)], 'x.jpg'))).rejects.toThrow('foto_non_leggibile');
    await expect(togliDati(new File([byte('png').subarray(0, 90)], 'x.png'))).rejects.toThrow('foto_non_leggibile');
  });
});

describe('[palacan-posizione1] ogni strada passa dalla pulizia', () => {
  it.each(Object.keys(CAMPIONI).flatMap((n) => [[n, false], [n, true]]))('%s, originale=%s', async (n, originale) => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('non si apre'); }));  // il caso peggiore: niente ricompressione
    const p = await prepara(file(n), { originale });
    expect(trovati(await letto(p.blob)).filter((d) => !(n === 'tif' && d === 'iPhone'))).toEqual([]);
  });
});

describe('[palacan-posizione1] prima di inviare', () => {
  const foglio = (files, piu = {}) => { const onInvia = vi.fn(); render(<AnteprimaInvio inizio={files} titolo="Invia" io="u" azienda onInvia={onInvia} onChiudi={() => {}} {...piu} />); return onInvia; };
  it('una foto: si vede grande, senza scelte, pesi o percentuali', () => {
    foglio([file('jpg')]);
    const f = document.querySelector('.al-foglio');
    expect(f.querySelector('.al-grande img')).toBeTruthy();
    expect(f.querySelector('input[type=checkbox], .al-barra')).toBe(null);
    expect(f.textContent).toBe('Invia');
  });
  it('tante foto: si tolgono una per una', () => {
    foglio([file('jpg'), file('png')]);
    expect(document.querySelectorAll('.al-tessera')).toHaveLength(2);
    fireEvent.click(document.querySelector('.al-tessera button'));
    expect(document.querySelectorAll('.al-grande')).toHaveLength(1);
  });
  it('"File" manda la qualita\' originale, la libreria no', async () => {
    const scelti = vi.fn();
    render(<BottoneAllega onScelti={scelti} />);
    const [, libreria, voceFile] = document.querySelectorAll('input[type=file]');
    await act(async () => { fireEvent.change(libreria, { target: { files: [file('jpg')] } }); fireEvent.change(voceFile, { target: { files: [file('jpg')] } }); });
    expect(scelti.mock.calls.map((c) => c[1])).toEqual([false, true]);
    cleanup();
    const manda = foglio([file('jpg')], { originale: true });
    fireEvent.submit(document.querySelector('form'));
    expect(manda.mock.calls[0][0].originale).toBe(true);
  });
});
