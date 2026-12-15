// src/utils/azioniBolla.js  [palacan-ui1]
//
// Sul telefono le azioni della bolla (Rispondi, Elimina, reazione) erano sempre visibili sotto OGNI messaggio: la chat
// sembrava un modulo pieno di pulsanti. Ora si aprono toccando la bolla, come in iMessage e WhatsApp; sul computer
// restano quelle al passaggio del mouse. Un tocco su un pulsante o su un link dentro la bolla fa il suo lavoro e non
// apre/chiude le azioni.
export function toccoApreAzioni(evento) {
  const bersaglio = evento && evento.target;
  if (!bersaglio || typeof bersaglio.closest !== 'function') return true;
  return !bersaglio.closest('button, a, input, textarea, select, [role="button"]');
}
