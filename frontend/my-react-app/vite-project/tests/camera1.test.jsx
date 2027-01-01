// tests/camera1.test.jsx  [palacan-camera1]  Il menu "+", la fotocamera dell'app e i limiti dei video.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { MAX_VIDEO_S, bitVideo, comeSiVede, durataVera, parteVisibile, formatoVideo, misureVideo, registraVideo } from '../src/utils/registraVideo';
import { limiteByte, MB } from '../src/utils/preparaAllegati';
import { BottoneAllega } from '../src/components/Allegati.jsx';

vi.mock('react-i18next', async (vero) => ({ ...(await vero()), useTranslation: () => ({ t: (k) => k, i18n: { language: 'it' } }) }));

let pezzo, spenti, registratori;
const traccia = () => ({ stop: () => { spenti += 1; }, addEventListener() {} });
const flusso = () => { const t = traccia(); return { getTracks: () => [t], getVideoTracks: () => [t], getAudioTracks: () => [t] }; };
beforeEach(() => {
  pezzo = 1000; spenti = 0; registratori = [];
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('MediaStream', class {});
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported(t) { return t.startsWith('video/mp4'); }
    constructor(_, o) { this.o = o; this.mimeType = o.mimeType; this.state = 'inactive'; registratori.push(this); }
    start() { this.state = 'recording'; this.onstart(); this.id = setInterval(() => this.ondataavailable({ data: { size: pezzo } }), 1000); }
    stop() { this.state = 'inactive'; clearInterval(this.id); this.onstop(); }
  });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  HTMLCanvasElement.prototype.captureStream = flusso;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {}, fillRect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((f) => f(new Blob(['x'], { type: 'image/jpeg' })));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 1080 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 1920 });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => flusso()), enumerateDevices: async () => [] } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete HTMLVideoElement.prototype.videoWidth; delete HTMLVideoElement.prototype.videoHeight; });

const tasto = (testo) => [...document.querySelectorAll('button')].find((b) => b.textContent === testo || b.getAttribute('aria-label') === testo);
const clicca = (testo) => act(async () => { fireEvent.click(tasto(testo)); });

describe('[palacan-camera1] video girati dall\'app', () => {
  it('2 minuti i personali, 5 le aziende, e con la durata massima stanno nel limite di invio', () => {
    expect(MAX_VIDEO_S).toEqual({ free: 120, azienda: 300 });
    for (const azienda of [false, true]) {
      const s = MAX_VIDEO_S[azienda ? 'azienda' : 'free'];
      const limite = limiteByte('video/mp4', azienda);
      expect(((bitVideo(limite, s) + 64000) * s) / 8).toBeLessThan(limite);
    }
  });
  it('720p, numeri pari, verticale resta verticale; H.264 per primo', () => {
    expect(misureVideo(1080, 1920)).toEqual({ larga: 720, alta: 1280 });
    expect(misureVideo(641, 479)).toEqual({ larga: 642, alta: 480 });
    expect(formatoVideo()).toContain('avc1');
  });
  it('[palacan-camera2] riempie lo schermo se taglia poco, altrimenti resta intera; si prende solo quello che si vede', () => {
    const v = { videoWidth: 1080, videoHeight: 1920 };
    expect(comeSiVede(v, 390, 760)).toBe('pieno');   // iPhone in Safari
    expect(comeSiVede(v, 390, 844)).toBe('alto');    // app sulla Home, schermo lungo: niente tagli, nero sotto i comandi
    expect(comeSiVede({ videoWidth: 640, videoHeight: 480 }, 1900, 950)).toBe('intero');
    expect(comeSiVede({ videoWidth: 0, videoHeight: 0 }, 390, 760)).toBe('intero');
    const p = parteVisibile({ ...v, clientWidth: 390, clientHeight: 760 });
    expect(p).toEqual({ x: 48, y: 0, l: 985, a: 1920 });
    expect(Math.abs(p.l / p.a - 390 / 760)).toBeLessThan(0.002);
    expect(parteVisibile({ ...v, clientWidth: 390, clientHeight: 844 })).toEqual({ x: 0, y: 0, l: 1080, a: 1920 });
  });
  const gira = async (piu = {}) => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    const finito = vi.fn();
    const r = await registraVideo({ video: document.createElement('video'), finito, ...piu });
    return { r, finito };
  };
  it('si ferma da solo alla durata massima e spegne microfono e fotogrammi', async () => {
    const { finito } = await gira();
    vi.advanceTimersByTime(119_000);
    expect(finito).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(finito).toHaveBeenCalledTimes(1);
    expect(finito.mock.calls[0][0].secondiGirati).toBe(120);
    expect(finito.mock.calls[0][0].name).toMatch(/\.mp4$/);
    expect(spenti).toBe(2);
  });
  it('se il telefono ignora la qualita\' chiesta si ferma prima di superare il limite, e quello girato resta', async () => {
    pezzo = 5 * MB;
    const { finito } = await gira();
    vi.advanceTimersByTime(60_000);
    expect(finito).toHaveBeenCalledTimes(1);
    expect(finito.mock.calls[0][0].secondiGirati).toBeLessThan(10);
  });
  it('annullato: niente file. Microfono negato: si dice', async () => {
    const { r, finito } = await gira();
    vi.advanceTimersByTime(3000);
    r.annulla();
    expect(finito).toHaveBeenCalledWith(null);
    navigator.mediaDevices.getUserMedia = vi.fn(async () => { throw new Error('no'); });
    await expect(registraVideo({ video: document.createElement('video'), finito })).rejects.toThrow('microfono');
  });
  it('la durata si cerca solo nei WebM', () => {
    expect(durataVera('video/mp4')).toBe(undefined);
    expect(typeof durataVera('video/webm')).toBe('function');
  });
});

describe('[palacan-camera1] menu e fotocamera', () => {
  const apri = async (scelti = vi.fn(), piu = {}) => { render(<BottoneAllega onScelti={scelti} {...piu} />); await clicca('Allega'); return scelti; };
  it('tre voci diverse: fotocamera, libreria, file', async () => {
    await apri();
    expect([...document.querySelectorAll('[role=menuitem]')].map((b) => b.textContent)).toEqual(['Fotocamera', 'Libreria', 'File']);
  });
  it('in chiamata la fotocamera non si tocca', async () => {
    await apri(vi.fn(), { inChiamata: true });
    expect(tasto('Fotocamera').disabled).toBe(true);
  });
  it('dopo lo scatto la X torna alla chat senza mandare niente e spegne la fotocamera', async () => {
    const scelti = await apri();
    await clicca('Fotocamera');
    await clicca('Scatta');
    expect(tasto('Riprova')).toBeTruthy();
    await clicca('Torna alla chat');
    expect(document.querySelector('.fc')).toBe(null);
    expect(scelti).not.toHaveBeenCalled();
    expect(spenti).toBe(navigator.mediaDevices.getUserMedia.mock.calls.length);
  });
  it('usa foto: arriva un JPEG', async () => {
    const scelti = await apri();
    await clicca('Fotocamera');
    await clicca('Scatta');
    await clicca('Usa foto');
    expect(scelti.mock.calls[0][0][0].type).toBe('image/jpeg');
  });
  it('un\'azienda legge 5 minuti; la X mentre registra butta via tutto', async () => {
    const scelti = await apri(vi.fn(), { azienda: true });
    await clicca('Fotocamera');
    await clicca('Video');
    expect(document.querySelector('.fc').textContent).toContain('Fino a 5 minuti');
    await clicca('Inizia a registrare');
    expect(registratori[0].state).toBe('recording');
    await clicca('Torna alla chat');
    expect(registratori[0].state).toBe('inactive');
    expect(scelti).not.toHaveBeenCalled();
  });
  it('permesso negato: lo dice e fa riprovare', async () => {
    navigator.mediaDevices.getUserMedia = vi.fn(async () => { throw new Error('no'); });
    await apri();
    await clicca('Fotocamera');
    expect(document.querySelector('.fc-errore').textContent).toContain('permesso');
    await clicca('Riprova');
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2);
  });
});
