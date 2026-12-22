// tests/ospiti9NomeDipendente.test.js  [palacan-ospiti9]
// CI 615ef3d: lato ospite il nome per lato compariva, lato dipendente no. La chat con ospite si riconosce ora anche dal
// segno che formaOspite mette a ogni elenco (non solo dal campo room.ospite, che non arriva in tutti i passaggi).
import { describe, it, expect } from 'vitest';
import { nomeChatOspite } from '../src/utils/nomeChatOspite';

const S = '11111111-2222-4333-8444-555555555555';
const dip = (x = {}) => ({ invitoDi: () => null, conChi: () => null, stato: () => null, io: () => 'mario', segno: () => false, ...x });

describe('ospiti9 - nome lato dipendente', () => {
  it('senza il campo ospite ma con il segno: nome per lato', () => {
    expect(nomeChatOspite({ id: S }, 'en', dip({ segno: () => true, conChi: () => 'maradona' }))).toBe('maradona · guest');
  });
  it('senza campo e senza segno: non e\' una chat con ospite (null, come prima)', () => {
    expect(nomeChatOspite({ id: S }, 'en', dip({ conChi: () => 'maradona' }))).toBeNull();
  });
  it('con il campo come prima; dallo stato quando manca conChi', () => {
    expect(nomeChatOspite({ id: S, ospite: true }, 'it', dip({ stato: () => ({ creatore: 'mario', membri: ['mario', 'maradona'] }) }))).toBe('maradona · ospite');
  });
});
