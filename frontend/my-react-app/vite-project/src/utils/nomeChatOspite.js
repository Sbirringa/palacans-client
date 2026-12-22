// src/utils/nomeChatOspite.js  [palacan-rospiti1]
//
// Nome della chat con un ospite, DIVERSO per ciascun lato e calcolato sul dispositivo. Non va nello stato comune ne'
// nella chiave di stanza: un nome pensato per un lato non deve arrivare all'altro (e il server non ne ha nessuno).
//   OSPITE      "<azienda> · <chi ha invitato>"  (l'azienda dalla pagina d'invito; senza: solo chi ha invitato)
//   DIPENDENTE  "<ospite> · ospite"  l'ospite e' quello ammesso da questo dispositivo (conChi) oppure, per un collega
//               aggiunto dopo, l'unico membro dello stato firmato che non e' ne' lui ne' il creatore. Se non e' certo:
//               "Conversazione con ospite" (mai un nome tirato a indovinare).
import { conChi } from './elencoStanze';
import { statoConosciuto } from './statoGruppo';
import { utenteCorrenteNomi } from './nomiStanze';
import { invitoOspiteDi } from './ospitiApp';
import { eChatOspite } from './chatOspiteNote';  // [palacan-ospiti9] segno messo da formaOspite a ogni elenco

const TESTI = {
  it: { ospite: 'ospite', conOspite: 'Conversazione con ospite' },
  en: { ospite: 'guest', conOspite: 'Conversation with a guest' },
  fr: { ospite: 'invité', conOspite: 'Conversation avec un invité' },
  es: { ospite: 'invitado', conOspite: 'Conversación con un invitado' },
  de: { ospite: 'Gast', conOspite: 'Gespräch mit einem Gast' },
};

const DIPENDENZE = { invitoDi: invitoOspiteDi, conChi, stato: statoConosciuto, io: utenteCorrenteNomi, segno: eChatOspite };  // [palacan-ospiti9]

// [palacan-ospiti9] DIAG (da togliere prima del lancio): come si e' ricavato il nome lato dipendente. Solo si'/no e quanti, mai
// nomi; ultime 4 cifre della chat; si scrive solo quando cambia.
const ultimeDiagNome = new Map();
function diagnosticaNome(id, riga) {
  try {
    if (ultimeDiagNome.get(id) === riga) return;
    ultimeDiagNome.set(id, riga);
    console.log(`[DIAG] nome chat ospite ...${String(id).slice(-4)}: ${riga}`);
  } catch (_) {
    /* niente */
  }
}

function ospiteDellaChat(id, io, dip) {
  const con = dip.conChi(id);
  if (con && con !== io) return con;
  const stato = dip.stato(id);
  if (stato && Array.isArray(stato.membri)) {
    const resto = stato.membri.filter((m) => m && m !== io && m !== stato.creatore);
    if (resto.length === 1) return resto[0];
  }
  return null;
}

/** Il nome da mostrare, oppure null se non e' una chat con ospite (allora vale il nome di sempre). Mai un'eccezione. */
export function nomeChatOspite(room, lingua = 'en', dip = DIPENDENZE) {
  try {
    if (!room || typeof room !== 'object') return null;
    const id = String(room.id ?? room.room_id ?? room.roomId ?? '').trim();
    if (!id) return null;
    const t = TESTI[lingua] || TESTI.en;
    const invito = dip.invitoDi(id);
    if (invito && invito.invitante) return invito.azienda ? `${invito.azienda} · ${invito.invitante}` : invito.invitante;
    // [palacan-ospiti9] chat con ospite: dal campo di formaOspite OPPURE dal segno che formaOspite mette a ogni elenco (il campo
    // non arriva in tutti i passaggi dell'elenco)
    const campo = Boolean(room.ospite);
    const segno = Boolean((dip.segno || eChatOspite)(id));
    if (!campo && !segno) return null;
    const io = dip.io();
    const ospite = ospiteDellaChat(id, io, dip);
    if (dip === DIPENDENZE) {
      const stato = dip.stato(id);
      diagnosticaNome(id, `campo=${campo ? 'si' : 'no'} segno=${segno ? 'si' : 'no'} con=${dip.conChi(id) ? 'si' : 'no'} `
        + `stato=${stato && Array.isArray(stato.membri) ? stato.membri.length : '-'} io=${io ? 'si' : 'no'} esito=${ospite ? 'nome' : 'generico'}`);
    }
    return ospite ? `${ospite} · ${t.ospite}` : t.conOspite;
  } catch (_) {
    return null;
  }
}
