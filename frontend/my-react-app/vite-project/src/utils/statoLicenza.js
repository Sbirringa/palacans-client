// src/utils/statoLicenza.js  [palacan-scadenza1]
//
// Licenza dell'azienda scaduta o revocata: il server risponde 403 { detail: { code: "licenza_scaduta" | "licenza_revocata",
// scadenza, fuso } } a ogni richiesta (anche a chi e' gia' dentro). apiService lo segnala con un evento; App mostra la
// schermata ferma (LicenzaScadutaScreen) con il solo pulsante "Esci". Sul dispositivo non si cancella niente.
export const EVENTO_LICENZA_BLOCCATA = 'palacan:licenza-bloccata';
export const CODICI_LICENZA = Object.freeze(['licenza_scaduta', 'licenza_revocata']);

/** Il dettaglio del blocco (code, scadenza, fuso) se l'errore e' "licenza scaduta/revocata", altrimenti null. */
export function bloccoLicenza(errore) {
  if (!errore || Number(errore.status) !== 403) return null;
  const dettaglio = errore.data && typeof errore.data === 'object' ? errore.data.detail : null;
  return dettaglio && typeof dettaglio === 'object' && CODICI_LICENZA.includes(dettaglio.code) ? dettaglio : null;
}

/** Da apiService, per ogni 403: se e' la licenza, parte l'evento (mai bloccante). */
export function segnalaLicenzaBloccata(errore) {
  try {
    const dettaglio = bloccoLicenza(errore);
    if (dettaglio) window.dispatchEvent(new CustomEvent(EVENTO_LICENZA_BLOCCATA, { detail: dettaglio }));
  } catch (_) {
    /* senza finestra (prove) */
  }
}
