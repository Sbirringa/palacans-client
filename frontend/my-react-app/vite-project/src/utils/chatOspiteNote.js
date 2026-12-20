// src/utils/chatOspiteNote.js  [palacan-ospiti4]
//
// Chat con ospite viste da questo dispositivo (solo in memoria, mai salvate, mai inviate). Servono allo stato firmato del
// gruppo: l'ospite non e' MAI iscritto sul server (entra con il gettone, il server non sa chi e'), quindi chi ha creato la
// chat non deve toglierlo dallo stato solo perche' il server non lo elenca tra i partecipanti.
// Le segnano: l'elenco delle chat (formaOspite, linkOspite.js) e l'ammissione dell'ospite (ammettiOspite, ospitiApp.js).

const note = new Set();

export function segnaChatOspite(roomId) {
  const id = String(roomId ?? '').trim();
  if (id) note.add(id);
}

export function eChatOspite(roomId) {
  return note.has(String(roomId ?? '').trim());
}

/** Solo per le prove. */
export function _dimenticaChatOspite() {
  note.clear();
}
