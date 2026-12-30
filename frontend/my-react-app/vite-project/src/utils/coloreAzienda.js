// src/utils/coloreAzienda.js  [palacan-colore1]
//
// Il colore dell'insegna dell'azienda: uno di cinque, scelto dall'amministratore. Il server conosce solo il nome del colore.
// L'ultimo visto resta su questo dispositivo (solo il nome del colore), cosi' la schermata nasce gia' giusta e anche
// l'accesso ha il colore dell'azienda. Tutti e cinque sono chiari: la scritta scura si legge sempre (tests/colore1Azienda).
import { useEffect, useSyncExternalStore } from 'react';

export const COLORI_AZIENDA = { acqua: '#8ED8D5', pesca: '#FFC29A', glicine: '#C6C4FF', lime: '#D4E86B', sabbia: '#E6DAC4' };
// [palacan-azienda58] le tinte della schermata: fondo profondo, due luci, chiaro, bolla propria di giorno e di notte,
// [palacan-chat60] n1 e n2: foglio e riquadri di notte, nel colore dell'azienda (prima erano quasi neri).
// Il testo bianco sul fondo e quello scuro sul chiaro si leggono sempre (tests/azienda58Tema).
export const TINTE_AZIENDA = {
  acqua: { d: '#0B4A4D', g1: '#23A79C', g2: '#0D6F92', p: '#8ED8D5', t: '#D9F1EE', ts: '#126665', n1: '#0A2A2C', n2: '#0B3E41' },
  pesca: { d: '#742C20', g1: '#D2683C', g2: '#A5364F', p: '#FFC29A', t: '#FFE8DB', ts: '#903E28', n1: '#391C18', n2: '#5F261D' },
  glicine: { d: '#332B7A', g1: '#7565DC', g2: '#2F63C2', p: '#C6C4FF', t: '#E8E7FF', ts: '#473C97', n1: '#1C1C40', n2: '#2B2665' },
  lime: { d: '#33470F', g1: '#7D9726', g2: '#2F7A45', p: '#D4E86B', t: '#EEF5CD', ts: '#495F16', n1: '#1C2811', n2: '#2B3C10' },
  sabbia: { d: '#4D3920', g1: '#A57D42', g2: '#7C4636', p: '#E6DAC4', t: '#F5EEE0', ts: '#674D2A', n1: '#272218', n2: '#40311D' },
};
export const COLORE_INIZIALE = 'acqua';
const VOCE = 'palacan_colore_azienda';
const OGNI = 60_000;
const RIGUARDA = 120_000;  // [palacan-aggiorna1] a finestra visibile
const valido = (c) => (Object.hasOwn(COLORI_AZIENDA, String(c)) ? c : COLORE_INIZIALE);

let attuale = null;
let ultima = { token: null, quando: 0 };
const ascoltatori = new Set();

export function coloreAzienda() {
  if (!attuale) {
    try { attuale = valido(localStorage.getItem(VOCE)); } catch (_) { attuale = COLORE_INIZIALE; }
  }
  return attuale;
}

/** null o un nome sconosciuto (azienda che non ha scelto): il colore iniziale. */
export function ricordaColore(colore) {
  const nuovo = valido(colore);
  try { localStorage.setItem(VOCE, nuovo); } catch (_) { /* resta in memoria */ }
  if (nuovo === attuale) return;
  attuale = nuovo;
  ascoltatori.forEach((f) => f());
}

export const stileColore = (colore) => ({ '--az-campo': COLORI_AZIENDA[valido(colore)], ...Object.fromEntries(Object.entries(TINTE_AZIENDA[valido(colore)]).map(([k, v]) => [`--az-${k}`, v])) });  // [palacan-azienda58] anche le tinte

const segui = (f) => { ascoltatori.add(f); return () => ascoltatori.delete(f); };

/** Il colore da mostrare. Con token e chiedi lo rilegge dal server, al massimo una volta al minuto. [palacan-aggiorna1] Si rilegge
    anche tornando sulla finestra e ogni due minuti: se l'amministratore lo cambia, i dipendenti lo vedono senza ricaricare. */
export function useColoreAzienda(token = null, chiedi = null) {
  const colore = useSyncExternalStore(segui, coloreAzienda);
  useEffect(() => {
    if (!token || !chiedi) return undefined;
    const leggi = () => {
      if (ultima.token === token && Date.now() - ultima.quando < OGNI) return;
      ultima = { token, quando: Date.now() };
      chiedi(token).then((r) => { if (r && 'colore' in r && ultima.token === token) ricordaColore(r.colore); }).catch(() => {});
    };
    const seVisibile = () => { if (document.visibilityState === 'visible') leggi(); };
    leggi();
    const giro = setInterval(seVisibile, RIGUARDA);
    document.addEventListener('visibilitychange', seVisibile);
    window.addEventListener('focus', seVisibile);
    return () => { clearInterval(giro); document.removeEventListener('visibilitychange', seVisibile); window.removeEventListener('focus', seVisibile); };
  }, [token, chiedi]);
  return colore;
}

export function _azzeraColore() { attuale = null; ultima = { token: null, quando: 0 }; }
