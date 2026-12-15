// src/utils/unioneStatiGruppi.js  [palacan-g6stato]
//
// Stati dei gruppi gia' verificati da un dispositivo della persona, dentro il backup cifrato delle chiavi (dati personali).
// Prima l'ultimo stato valido restava solo sul dispositivo (G5): un telefono nuovo o ripristinato non lo aveva, e se il
// dispositivo che aveva firmato lo stato non era piu' attivo il gruppo restava bloccato. Il backup e' cifrato con la
// passphrase e lo scrivono solo i dispositivi della persona: uno stato che arriva da li' vale come quello salvato sul
// dispositivo (l'"ultimo stato valido" di G5, mai di piu').
// Unione: per ogni gruppo il piu' recente; a parita' vince il locale; mai un creatore diverso da quello locale; stati
// rovinati o di un altro gruppo ignorati. Al massimo MAX_STATI_NEL_BACKUP gruppi (i modificati piu' di recente).
export const VOCE_STATI_GRUPPI = 'stati_gruppi';
export const MAX_STATI_NEL_BACKUP = 300;

const comeOggetto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** Lo stato salvato e' ben formato e del gruppo "stanza"? */
export function statoSalvatoValido(c, stanza) {
  return Boolean(c && typeof c === 'object' && !Array.isArray(c) && c.v === 1 && String(c.stanza) === String(stanza)
    && Number.isInteger(c.versione) && c.versione >= 0 && Array.isArray(c.membri)
    && typeof c.creatore === 'string' && c.creatore.length > 0);
}

/** Tra due stati dello stesso gruppo: il piu' recente. A parita', o con un creatore diverso, vince "locale". */
export function statoMigliore(remoto, locale, stanza) {
  const r = statoSalvatoValido(remoto, stanza) ? remoto : null;
  const l = statoSalvatoValido(locale, stanza) ? locale : null;
  if (!r) return l;
  if (!l) return r;
  if (r.creatore !== l.creatore) return l;
  return r.versione > l.versione ? r : l;
}

export function limitaStati(mappa, massimo = MAX_STATI_NEL_BACKUP) {
  const voci = Object.entries(comeOggetto(mappa));
  if (voci.length <= massimo) return Object.fromEntries(voci);
  const quando = (c) => Date.parse(c && c.modificato_il) || 0;
  return Object.fromEntries(voci.sort((a, b) => quando(b[1]) - quando(a[1])).slice(0, massimo));
}

/** Unione di due mappe stanza -> stato (backup del server e dispositivo). Mai un'eccezione. */
export function unisciStatiGruppi(remoto, locale) {
  try {
    const r = comeOggetto(remoto);
    const l = comeOggetto(locale);
    const unito = {};
    for (const stanza of new Set([...Object.keys(r), ...Object.keys(l)])) {
      const scelto = statoMigliore(r[stanza], l[stanza], stanza);
      if (scelto) unito[stanza] = scelto;
    }
    return limitaStati(unito);
  } catch (_) {
    return comeOggetto(locale);
  }
}
