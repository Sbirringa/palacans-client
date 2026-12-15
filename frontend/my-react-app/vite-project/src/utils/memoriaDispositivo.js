// src/utils/memoriaDispositivo.js  [palacan-backup1]
//
// Quanto spazio usa l'app nella memoria del browser (localStorage, circa 5 MB al massimo su iPhone) e se si puo'
// ancora scrivere. Se e' piena, ogni salvataggio fallisce in silenzio: il suggerimento dei gesti torna a ogni apertura
// e, peggio, sessioni e chiavi non si salvano. Solo numeri nel pannello ?debug=1: mai nomi di chiavi o contenuti.
import { diagnostica } from './diagnostica';

export function misuraMemoria(archivio = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!archivio) return null;
  let caratteri = 0;
  let voci = 0;
  try {
    voci = archivio.length;
    for (let i = 0; i < voci; i += 1) {
      const chiave = archivio.key(i) || '';
      caratteri += chiave.length + String(archivio.getItem(chiave) || '').length;
    }
  } catch (_) {
    return null;
  }
  let scrivibile = true;
  try {
    archivio.setItem('palacan_prova_scrittura', '1');
    archivio.removeItem('palacan_prova_scrittura');
  } catch (_) {
    scrivibile = false;
  }
  return { kb: Math.round((caratteri * 2) / 1024), voci, scrivibile };  // il browser conta 2 byte per carattere
}

export function diagnosticaMemoria() {
  const m = misuraMemoria();
  if (!m) return null;
  diagnostica(`[DIAG] memoria del dispositivo: ${m.kb} KB in ${m.voci} voci, scrittura ${m.scrivibile ? 'ok' : 'PIENA (i salvataggi falliscono)'}`);
  return m;
}
