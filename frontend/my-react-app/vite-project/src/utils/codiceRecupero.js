// src/utils/codiceRecupero.js  [palacan-recupero1]
//
// Codice di recupero degli account aziendali: nasce QUI, il server non lo vede mai. Sono 20 caratteri casuali (100 bit):
// troppi per provarli, quindi basta HKDF. Dal codice si ricavano due valori indipendenti:
//   ricerca: va al server, che con questo ritrova l'account quando il codice viene usato;
//   chiave:  resta qui; cifra una copia della chiave dell'azienda. Il server la conserva e non la puo' aprire.
// Cosi' un amministratore che ha perso tutti i suoi dispositivi, con il codice riprende l'accesso E i nomi. Il codice
// d'emergenza generato dal pannello del proprietario rida' solo l'accesso: non ha con se' nessuna copia della chiave.
// La copia e' legata all'azienda e alla persona (dati autenticati): il server non puo' darla a un altro.
import { getSecureItem, setSecureItem, removeSecureItem } from '../secureStorage';
import { eCodicePersona } from './accessoAzienda';

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 segni: 5 bit ciascuno, senza 0/O e 1/I
const FORMA_COPIA = /^rk1:([A-Za-z0-9+/]{40,1000}={0,2})$/;
const VOCE_RECUPERATA = 'chiave_recuperata';
const codifica = new TextEncoder();
const pulito = (codice) => String(codice ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function nuovoCodiceRecupero() {
  const segni = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => ALFABETO[b & 31]).join('');
  return segni.match(/.{4}/g).join('-');
}

const base = (codice, usi) => crypto.subtle.importKey('raw', codifica.encode(pulito(codice)), 'HKDF', false, usi);
const parametri = (uso) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: codifica.encode(`palacans-recupero-v1|${uso}`) });

/** Il valore con cui il server ritrova il codice (stesso calcolo in backend/routes/accesso_azienda.py). */
export async function ricercaDaCodice(codice) {
  const bit = await crypto.subtle.deriveBits(parametri('ricerca'), await base(codice, ['deriveBits']), 256);
  return Array.from(new Uint8Array(bit), (x) => x.toString(16).padStart(2, '0')).join('');
}

const chiaveDaCodice = async (codice) => crypto.subtle.deriveKey(
  parametri('chiave'), await base(codice, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
);
const legame = (azienda, persona) => codifica.encode(`palacans-recupero-v1|${azienda}|${persona}`);

/** Copia della chiave dell'azienda che si apre solo con il codice. */
export async function chiudiChiave(codice, azienda, persona, chiaveB64) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: legame(azienda, persona) }, await chiaveDaCodice(codice), codifica.encode(chiaveB64),
  ));
  return `rk1:${btoa(String.fromCharCode(...iv, ...cifrato))}`;
}

/** La chiave dell'azienda, o null se la copia non e' di questo codice, azienda o persona, o e' alterata. */
export async function apriChiave(codice, azienda, persona, copia) {
  try {
    const tutto = Uint8Array.from(atob(FORMA_COPIA.exec(String(copia ?? ''))[1]), (c) => c.charCodeAt(0));
    const chiaro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: tutto.slice(0, 12), additionalData: legame(azienda, persona) }, await chiaveDaCodice(codice), tutto.slice(12),
    );
    return new TextDecoder().decode(chiaro);
  } catch (_) {
    return null;
  }
}

// ── la chiave recuperata aspetta l'accesso con la password nuova: nell'archivio cifrato del dispositivo, perche' il codice
// vale una volta sola e un ricaricamento della pagina non la deve perdere. La adotta utils/chiaveAzienda.js, solo se la
// sua impronta e' quella registrata.
export async function conservaRecuperata({ persona, azienda, chiave }) {
  if (!eCodicePersona(persona) || !azienda || !chiave) return;
  await setSecureItem(VOCE_RECUPERATA, JSON.stringify({ persona, azienda: String(azienda), chiave }));
}

export async function chiaveRecuperata(persona, azienda) {
  try {
    const v = JSON.parse((await getSecureItem(VOCE_RECUPERATA)) || 'null');
    return v && v.persona === persona && v.azienda === String(azienda) ? v.chiave : null;
  } catch (_) {
    return null;
  }
}

export const dimenticaRecuperata = () => removeSecureItem(VOCE_RECUPERATA);

// ── "ti manca il codice di recupero": lo stabilisce nomiAziendaliApp.js, lo mostra AvvisoCodiceRecupero.jsx
export const EVENTO_CODICE_MANCANTE = 'palacan:codice-recupero';
let manca = false;
export const codiceMancante = () => manca;
export function segnaCodiceMancante(valore) {
  if (manca === Boolean(valore)) return;
  manca = Boolean(valore);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENTO_CODICE_MANCANTE));
}
