// tests/chiamate3SopraBlocco.test.jsx  [palacan-chiamate3]
// Come WhatsApp e Signal: la chiamata in arrivo (e quella in corso) sta SOPRA il blocco di Palacans dopo 30 minuti.
// Si risponde senza password; le chat restano coperte dal blocco. Prima il blocco copriva la chiamata: "Rispondi"
// non si vedeva. Piu' una riga di diagnostica (solo parole fisse) a ogni cambio di stato della chiamata.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, cleanup } from '@testing-library/react';
import SchermataChiamata from '../src/components/SchermataChiamata.jsx';
import { righeDiagnostica } from '../src/utils/diagnostica.js';

const leggi = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');
const livello = (css, selettore) => {
  const i = css.indexOf(`${selettore} {`);
  const blocco = css.slice(i, css.indexOf('}', i));
  return Number((blocco.match(/z-index:\s*(\d+)/) || [])[1]);
};

describe('[palacan-chiamate3] chiamata sopra il blocco', () => {
  beforeEach(() => cleanup());

  it('schermata, barra ed errore della chiamata stanno sopra il blocco', () => {
    const css = leggi('src/styles/palacan-tema.css');
    const blocco = Number((leggi('src/components/BloccoInattivita.jsx').match(/zIndex:\s*(\d+)/) || [])[1]);
    expect(blocco).toBeGreaterThan(1000);
    for (const sel of ['.pa-chiamata', '.pa-chiamata-barra', '.pa-chiamata-errore']) {
      expect(livello(css, sel)).toBeGreaterThan(blocco);
    }
  });

  it('una chiamata in arrivo scrive una riga di diagnostica senza nomi', () => {
    const cm = { callState: 'ringing', incomingCall: { roomId: 'r1', fromUsername: 'mario_segreto', isVideo: false } };
    render(<SchermataChiamata callManager={cm} />);
    const righe = righeDiagnostica().filter((r) => r.includes('[DIAG] chiamata:'));
    expect(righe.at(-1)).toMatch(/stato=ringing blocco_palacans=(si|no) pagina=/);
    expect(righe.join('\n')).not.toContain('mario_segreto');
    expect(righe.join('\n')).not.toContain('r1');
  });
});
