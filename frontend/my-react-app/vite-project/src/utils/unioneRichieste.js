// src/utils/unioneRichieste.js  [palacan-propri1]
//
// Unione delle richieste di contatto (voce "richieste_contatto") tra il backup e questo dispositivo. Per ogni persona vince
// quella del dispositivo, tranne un caso: qui e' ancora "in attesa" e nel backup la STESSA richiesta (stesso id) e' gia'
// gestita (accettata o rifiutata su un altro mio dispositivo): allora vince quella gestita, cosi' non torna da gestire.
// Una richiesta nuova (id diverso, per esempio dopo un rifiuto) resta quella del dispositivo. Nessun import.

const oggetto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const gestita = (v) => Boolean(oggetto(v)) && (v.stato === 'accettata' || v.stato === 'rifiutata');

export function unisciRichieste(dalBackup, locali) {
  const backup = oggetto(dalBackup) || {};
  const qui = oggetto(locali) || {};
  const uniti = { ...backup };
  for (const [nome, voce] of Object.entries(qui)) {
    const vecchia = backup[nome];
    if (oggetto(voce) && voce.stato === 'in_attesa' && gestita(vecchia) && vecchia.id && vecchia.id === voce.id) continue;
    uniti[nome] = voce;
  }
  return uniti;
}
