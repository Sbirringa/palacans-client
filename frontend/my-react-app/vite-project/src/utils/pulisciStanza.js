// src/utils/pulisciStanza.js  [palacan-reparti1]
//
// Tolti da un reparto senza storico: quello che c'era sul dispositivo e' gia' illeggibile (la meta' del server non c'e' piu');
// qui si toglie anche fisicamente. Parte subito se l'app e' aperta, altrimenti alla prossima apertura con internet.
import { dimenticaAnteprimaChiusa } from './anteprimeChat';
import { togliChiaviStanza } from './chiaviSigillate';
import { cancellaStanza } from './cronologiaLocale';
import { togliStanzaDaiDatiLocali } from './datiLocaliCifrati';
import { dimenticaMeta, stanzaPulita } from './sigilloStanze';

export async function pulisciStanza(username, stanza, viaDallaMemoria = () => {}) {
  dimenticaMeta(stanza); // prima di tutto: da qui in poi non si apre e non si scrive piu' niente di quella chat
  viaDallaMemoria(togliChiaviStanza(username, stanza)); // senza aspettare: un salvataggio nel frattempo le riscriverebbe
  dimenticaAnteprimaChiusa(stanza);
  await togliStanzaDaiDatiLocali(username, stanza).catch(() => {});
  if (await cancellaStanza(username, stanza)) stanzaPulita(stanza); // se non riesce si riprova alla prossima apertura
}
