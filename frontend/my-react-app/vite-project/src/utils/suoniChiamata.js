// src/utils/suoniChiamata.js  [palacan-chiamate1]
//
// Suoneria (chiamata in arrivo), tono di attesa (chi chiama sente che squilla) e vibrazione, senza file audio:
// i suoni si generano con Web Audio, niente da scaricare e niente server esterni.
//
// Limite dei browser da sapere: Safari (iPhone) e Chrome fanno suonare solo dopo che l'utente ha toccato la pagina
// almeno una volta. Al primo tocco qui si "sblocca" l'audio; se la pagina non e' mai stata toccata la suoneria
// puo' restare muta (resta la schermata e, su Android, la vibrazione). Con l'app chiusa la chiamata non arriva:
// servono le notifiche push delle chiamate (passo separato).
//
//   usaSuoniChiamata('arrivo' | 'uscita' | null)   -> hook React: suona finche' il tipo resta quello
//   usaTitoloLampeggiante(testo | null)           -> scheda in secondo piano: il titolo alterna il testo dato
import { useEffect } from 'react';

import { installaSbloccoAudio, prendiContesto, tieniSveglio } from './audioCondiviso';  // [palacan-audio1] un motore solo

export { installaSbloccoAudio };

// una nota breve con attacco e rilascio morbidi (niente "clic")
function nota(c, frequenza, inizio, durata, volume) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequenza;
  gain.gain.setValueAtTime(0, inizio);
  gain.gain.linearRampToValueAtTime(volume, inizio + 0.02);
  gain.gain.setValueAtTime(volume, inizio + durata - 0.05);
  gain.gain.linearRampToValueAtTime(0, inizio + durata);
  osc.connect(gain).connect(c.destination);
  osc.start(inizio);
  osc.stop(inizio + durata + 0.02);
  return { osc, gain };
}

export const SCHEMI = Object.freeze({
  // arrivo: due note su e giu', ogni 2,4 s
  arrivo: { ogniMs: 2400, dura: 1.1, suona: (c, t) => [nota(c, 784, t, 0.22, 0.16), nota(c, 1047, t + 0.26, 0.22, 0.16), nota(c, 784, t + 0.6, 0.22, 0.16), nota(c, 1047, t + 0.86, 0.22, 0.16)], vibra: [400, 200, 400] },
  // uscita: tono di attesa europeo (425 Hz, 1 s acceso), basso
  uscita: { ogniMs: 4000, dura: 1, suona: (c, t) => [nota(c, 425, t, 1.0, 0.05)], vibra: null },
});

export function usaSuoniChiamata(tipo) {
  useEffect(() => {
    const schema = tipo ? SCHEMI[tipo] : null;
    if (!schema) return undefined;
    installaSbloccoAudio();
    const vibra = () => {
      if (schema.vibra && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(schema.vibra); } catch (_) {}
      }
    };
    let accese = [];
    const giro = () => {
      const c = prendiContesto();
      if (c) {
        tieniSveglio(c, schema.dura);
        try { accese = schema.suona(c, c.currentTime + 0.05); } catch (_) {}
      }
      vibra();
    };
    giro();
    const timer = setInterval(giro, schema.ogniMs);
    return () => {
      clearInterval(timer);
      // [palacan-audio1] risposta o chiusa a meta' di una nota: la nota finisce subito, prima continuava fino a un secondo
      for (const x of accese) { try { x.gain.disconnect(); x.osc.stop(); } catch (_) { /* gia' finita */ } }
      if (schema.vibra && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(0); } catch (_) {}
      }
    };
  }, [tipo]);
}

export function usaTitoloLampeggiante(testo) {
  useEffect(() => {
    if (!testo || typeof document === 'undefined') return undefined;
    const originale = document.title;
    let acceso = false;
    const timer = setInterval(() => {
      if (!document.hidden) {
        if (acceso) { document.title = originale; acceso = false; }
        return;
      }
      acceso = !acceso;
      document.title = acceso ? testo : originale;
    }, 1000);
    return () => {
      clearInterval(timer);
      document.title = originale;
    };
  }, [testo]);
}
