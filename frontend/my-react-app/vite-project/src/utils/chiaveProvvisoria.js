// src/utils/chiaveProvvisoria.js  [palacan-provv1]
//
// Dipendente nuovo (o password reimpostata): la chiave dell'azienda lo aspetta gia' sul server, chiusa con un valore che si
// ricava dal suo nome e dalla password provvisoria (utils/accessoAzienda.js, uso "busta": indipendente da "accesso" e
// "prova", non va mai al server). Cosi' vede subito i nomi veri anche se nessun amministratore ha l'app aperta.
// - Solo con una password generata dall'app (16 segni casuali): una scelta a mano si potrebbe indovinare avendo il database.
// - Il server la consegna una volta sola, nella risposta al cambio della password provvisoria, e la cancella.
// - Legata all'azienda e alla persona (dati autenticati). Chi la riceve la adotta solo se la sua impronta e' quella
//   registrata (utils/chiaveAzienda.js). Se manca o non si apre, resta la consegna di prima, dall'app di un amministratore.
const FORMA = /^pp1:([A-Za-z0-9+/]{40,1000}={0,2})$/;
const codifica = new TextEncoder();
const legame = (azienda, persona) => codifica.encode(`palacans-chiave-provvisoria-v1|${azienda}|${persona}`);

export async function chiudiPerPersona(chiaveBusta, azienda, persona, chiaveB64) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: legame(azienda, persona) }, chiaveBusta, codifica.encode(chiaveB64),
  ));
  return `pp1:${btoa(String.fromCharCode(...iv, ...cifrato))}`;
}

/** La chiave dell'azienda, o null se la copia non e' di questa password, azienda o persona, o e' alterata. */
export async function apriPerPersona(chiaveBusta, azienda, persona, copia) {
  try {
    const tutto = Uint8Array.from(atob(FORMA.exec(String(copia ?? ''))[1]), (c) => c.charCodeAt(0));
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: tutto.slice(0, 12), additionalData: legame(azienda, persona) }, chiaveBusta, tutto.slice(12),
    );
    return new TextDecoder().decode(chiaro);
  } catch (_) {
    return null;
  }
}
