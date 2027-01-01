// tests/media1.test.jsx  [palacan-media1]  Sezione Media: cosa mostra, dove, e niente di cio' che non c'e' piu'.
// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../src/utils/invioFile', () => ({ scaricaFile: vi.fn(async () => new Blob(['x'])), inviaFile: vi.fn() }));
const { scaricaFile } = await import('../src/utils/invioFile');
const { diSezione, mediaDellaChat, perMese } = await import('../src/utils/mediaChat');
const { dimenticaAperti, giaAperto, ricordaAperto, trattieni } = await import('../src/utils/fileAperti');
const { default: MediaChat } = await import('../src/components/MediaChat.jsx');

const id = (n) => String(n).padStart(64, '0');
const voce = (n, genere, altro = {}) => ({ id: id(n), genere, nome: `${genere}${n}`, byte: 1000, ...altro });
const msg = (n, quando, voci, altro = {}) => ({ id: `m${n}`, type: 'self', sender: 'anna', created_at: quando, allegati: { v: 1, dida: '', voci }, ...altro });
const chat = [
  { id: 'm0', text: 'ciao', created_at: '2026-11-01T10:00:00Z' },
  msg(1, '2026-11-02T10:00:00Z', [voce(1, 'immagine'), voce(2, 'video')]),
  msg(2, '2026-12-03T10:00:00Z', [voce(3, 'file')]),
  msg(3, '2026-12-04T10:00:00Z', [voce(4, 'audio', { voce: true, secondi: 4 })]),
  msg(4, '2026-12-05T10:00:00Z', [voce(5, 'immagine')]),
  { id: 'm5', eliminato: true, text: '', created_at: '2026-12-06T10:00:00Z' },
  msg(6, '2026-12-07T10:00:00Z', [voce(6, 'immagine')], { failed: true }),
];
beforeEach(() => { let n = 0; URL.createObjectURL = () => `blob:${n += 1}`; URL.revokeObjectURL = vi.fn(); HTMLElement.prototype.scrollIntoView = () => {}; });
afterEach(() => { cleanup(); dimenticaAperti(); scaricaFile.mockClear(); });

describe('cosa finisce in Media', () => {
  it('foto e video insieme, le altre sezioni separate, dal piu\' recente; niente eliminati ne\' non inviati', () => {
    const tutto = mediaDellaChat(chat);
    const ids = (s) => diSezione(tutto, s).map((x) => Number(x.voce.id));
    expect(ids('tutti')).toEqual([5, 1, 2]);
    expect(ids('immagine')).toEqual([5, 1]);
    expect(ids('video')).toEqual([2]);
    expect(ids('file')).toEqual([3]);
    expect(ids('audio')).toEqual([4]);
    expect(perMese(diSezione(tutto, 'tutti')).map((m) => m.voci.length)).toEqual([1, 2]);
    expect(mediaDellaChat(null)).toEqual([]);
  });
});

describe('la schermata', () => {
  const apri = (altro = {}) => render(<MediaChat messaggi={chat} titolo="Marketing" roomId="r" token="t" io="anna" onChiudi={vi.fn()} onVai={vi.fn()} {...altro} />);
  it('5 sezioni; si passa anche con le frecce; il file porta al suo messaggio', () => {
    const onVai = vi.fn();
    apri({ onVai });
    const schede = screen.getAllByRole('tab');
    expect(schede).toHaveLength(5);
    expect(document.querySelectorAll('.al-tante .al-media')).toHaveLength(3);
    fireEvent.click(schede[3]);
    expect(screen.getByText('file3')).toBeTruthy();
    fireEvent.click(document.querySelector('.al-corpo li > button:last-child'));
    expect(onVai.mock.calls[0][0].id).toBe('m2');
    fireEvent.keyDown(schede[3], { key: 'ArrowRight' });
    expect(schede[4].getAttribute('aria-selected')).toBe('true');
  });
  it('a tutto schermo si passa alla foto dopo; Esc chiude solo quella, non la sezione', async () => {
    const onChiudi = vi.fn();
    apri({ onChiudi });
    fireEvent.click(document.querySelector('.al-tante .al-media'));
    const visore = () => document.querySelector('.al-visore');
    await waitFor(() => within(visore()).getByAltText('immagine5'));
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await waitFor(() => within(visore()).getByAltText('immagine1'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(visore()).toBeNull();
    expect(onChiudi).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onChiudi).toHaveBeenCalledTimes(1);
  });
  it('eliminata mentre la si guarda: il visore si chiude', async () => {
    const r = apri();
    fireEvent.click(document.querySelector('.al-tante .al-media'));
    r.rerender(<MediaChat messaggi={chat.filter((m) => m.id !== 'm4')} titolo="Marketing" roomId="r" token="t" io="anna" onChiudi={vi.fn()} onVai={vi.fn()} />);
    await waitFor(() => expect(document.querySelector('.al-visore')).toBeNull());
  });
  it('si scaricano solo le foto vicine allo schermo', async () => {
    const guardati = [];
    vi.stubGlobal('IntersectionObserver', class { constructor(f) { this.f = f; } observe(e) { guardati.push([e, this.f]); } disconnect() {} });
    apri();
    expect(scaricaFile).not.toHaveBeenCalled();
    const [, avvisa] = guardati.find(([e]) => e.getAttribute('aria-label').endsWith('immagine5'));
    React.act(() => avvisa([{ isIntersecting: true }]));
    await waitFor(() => expect(scaricaFile).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });
});

describe('file aperti', () => {
  it('oltre 40 si toglie il piu\' vecchio, mai uno che si sta mostrando', () => {
    ricordaAperto('a', new Blob());
    ricordaAperto('b', new Blob());
    const lascia = trattieni('a');
    for (let i = 0; i < 45; i += 1) ricordaAperto(`x${i}`, new Blob());
    expect(giaAperto('a')).toBeTruthy();
    expect(giaAperto('b')).toBeNull();
    lascia();
    ricordaAperto('ultimo', new Blob());
    expect(giaAperto('a')).toBeNull();
  });
});
