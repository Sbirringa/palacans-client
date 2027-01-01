// src/utils/mediaChat.js  [palacan-media1]
//
// La sezione "Media" si ricava ogni volta dai messaggi gia' decifrati della chat: nessun elenco a parte, ne' sul server ne'
// sul dispositivo. Un messaggio eliminato, scaduto o nascosto sparisce anche da qui, senza doverlo togliere due volte.
export const SEZIONI = ['tutti', 'immagine', 'video', 'file', 'audio'];

/** Tutti gli allegati della chat, dal piu' recente. */
export function mediaDellaChat(messaggi) {
  const fuori = [];
  const visti = new Set();
  for (const m of [...(Array.isArray(messaggi) ? messaggi : [])].reverse()) {
    if (!m || m.eliminato || m.failed || !m.allegati) continue;
    for (const voce of m.allegati.voci) {
      if (visti.has(voce.id)) continue;
      visti.add(voce.id);
      fuori.push({ voce, messaggio: m });
    }
  }
  return fuori;
}

/** "tutti" = foto e video insieme; le altre sezioni una cosa sola. */
export const diSezione = (elenco, sezione) => elenco.filter(({ voce }) => (sezione === 'tutti' ? voce.genere === 'immagine' || voce.genere === 'video' : voce.genere === sezione));

/** A gruppi per mese: [{ chiave, quando, voci }]. */
export function perMese(elenco) {
  const mesi = [];
  for (const x of elenco) {
    const d = new Date(x.messaggio.created_at || NaN);
    const chiave = Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${d.getMonth()}`;
    const ultimo = mesi[mesi.length - 1];
    if (ultimo && (ultimo.chiave === chiave || !chiave)) ultimo.voci.push(x);
    else mesi.push({ chiave, quando: chiave ? d : null, voci: [x] });
  }
  return mesi;
}
