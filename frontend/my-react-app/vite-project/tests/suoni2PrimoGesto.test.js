// tests/suoni2PrimoGesto.test.js  [palacan-suoni2]
// L'audio dei messaggi e delle chiamate si crea solo dopo il primo tocco o tasto: prima il browser lo blocca e
// scrive un avviso nella console. Dopo il primo gesto si crea e suona.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let creati = 0;
class FintoAudio {
  constructor() { creati += 1; this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() { return Promise.resolve(); }
  createOscillator() { return { type: '', frequency: {}, connect: (g) => g, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (d) => d }; }
}

function attivazione(attiva) {
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: attiva, isActive: attiva } });
}

describe('[palacan-suoni2] audio solo dopo il primo gesto', () => {
  beforeEach(() => { vi.resetModules(); creati = 0; window.AudioContext = FintoAudio; });
  afterEach(() => { delete window.AudioContext; delete navigator.userActivation; });

  it('prima del primo gesto non crea l\'audio e non suona', async () => {
    attivazione(false);
    const { suonaMessaggio } = await import('../src/utils/suoniMessaggi.js');
    expect(suonaMessaggio('arrivo', { preferenze: { suoni: true, vibrazione: false } })).toBe(false);
    expect(creati).toBe(0);
  });

  it('dopo il primo gesto crea l\'audio e suona', async () => {
    attivazione(true);
    const { suonaMessaggio } = await import('../src/utils/suoniMessaggi.js');
    expect(suonaMessaggio('arrivo', { preferenze: { suoni: true, vibrazione: false } })).toBe(true);
    expect(creati).toBe(1);
  });

  it('anche il suono delle chiamate aspetta il primo gesto', async () => {
    const fonte = (await import('node:fs')).readFileSync((await import('node:path')).resolve(process.cwd(), 'src/utils/audioCondiviso.js'), 'utf8');  // [palacan-audio1] un motore solo per tutti i suoni
    expect(fonte).toContain('navigator.userActivation && !navigator.userActivation.hasBeenActive');
  });
});
