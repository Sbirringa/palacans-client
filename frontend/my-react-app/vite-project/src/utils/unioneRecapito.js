// src/utils/unioneRecapito.js  [palacan-notifiche8]
//
// UNA chiave di recapito per account, uguale su tutti i dispositivi. Il server conserva una sola impronta per account:
// prima ogni dispositivo poteva avere la SUA chiave (se all'avvio non la trovava ne creava una) e, nel backup e nella
// sincronizzazione, la chiave del dispositivo vinceva sempre su quella del backup. Due dispositivi non arrivavano mai a
// una chiave comune: l'impronta sul server cambiava a seconda di chi si apriva per ultimo e i contatti si trovavano una
// chiave che non valeva piu' (nessuna notifica, dimostrato il 10/12).
// Regola, la stessa nel ripristino, nella sincronizzazione e nell'unione del backup:
//   - vince la chiave con la "generazione" piu' alta (cambia solo al blocco di qualcuno: la chiave nuova arriva a tutti);
//   - a parita', vince quella del BACKUP (che e' comune a tutti i dispositivi): ogni dispositivo la adotta.
// Funzioni pure, senza dipendenze (le usano datiPersonali.js e backupUnito.js).

const FORMA = /^[0-9a-f]{64}$/;
export const MAX_SCARTATE_PER_CONTATTO = 5;

function valida(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v) && FORMA.test(String(v.chiave || '')));
}

function generazioneDi(v) {
  return Number.isInteger(v && v.generazione) && v.generazione >= 0 ? v.generazione : 0;
}

/** recapito_mia del backup ("remoto") e del dispositivo ("locale"): quale resta. Mai un'eccezione. */
export function unisciRecapitoMio(remoto, locale) {
  if (!valida(remoto)) return valida(locale) ? locale : (locale ?? remoto ?? null);
  if (!valida(locale)) return remoto;
  const gr = generazioneDi(remoto);
  const gl = generazioneDi(locale);
  if (gl > gr) return locale;
  if (gr > gl || remoto.chiave !== locale.chiave) return remoto;
  // stessa chiave: le chat gia' aggiornate si sommano (per ciascuna la generazione piu' alta)
  const stanze = { ...(remoto.stanze && typeof remoto.stanze === 'object' ? remoto.stanze : {}) };
  for (const [id, g] of Object.entries(locale.stanze && typeof locale.stanze === 'object' ? locale.stanze : {})) {
    stanze[id] = Math.max(Number(stanze[id]) || 0, Number(g) || 0);
  }
  return { ...remoto, stanze };
}

/** recapito_scartate ({ contatto: [chiavi rifiutate dal server] }): unione per contatto, al massimo 5 a testa. */
export function unisciScartate(a, b) {
  const uscita = {};
  for (const fonte of [a, b]) {
    if (!fonte || typeof fonte !== 'object' || Array.isArray(fonte)) continue;
    for (const [nome, chiavi] of Object.entries(fonte)) {
      const insieme = new Set(uscita[nome] || []);
      for (const k of Array.isArray(chiavi) ? chiavi : []) if (FORMA.test(String(k))) insieme.add(String(k));
      if (insieme.size) uscita[nome] = Array.from(insieme).slice(-MAX_SCARTATE_PER_CONTATTO);
    }
  }
  return uscita;
}
