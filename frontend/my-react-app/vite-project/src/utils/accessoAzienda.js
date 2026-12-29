// src/utils/accessoAzienda.js  [palacan-nomiaz2]
//
// Aziende senza nomi: accesso senza dire al server ne' il nome ne' la password (backend/routes/accesso_azienda.py).
// Dal nome, dalla password e dal sale dell'azienda (casuale, lo da' il server) l'app ricava con Argon2id, poi HKDF, due
// valori indipendenti:
//   accesso: con questo il server trova l'account;
//   prova:   al posto della password; il server ne conserva solo l'hash bcrypt.
// Dall'accesso non si risale alla prova, e per controllare un nome bisogna indovinare insieme nome E password.
// Per il server (e per la crittografia) la persona e' il suo CODICE casuale: "d-" e 32 cifre esadecimali. Il nome vero
// viaggia solo cifrato con la chiave dell'azienda (utils/nomiPersone.js).
import { argon2id } from 'hash-wasm';
import { getSecureItem, setSecureItem, removeSecureItem } from '../secureStorage';

export const ARGON2_ACCESSO = Object.freeze({ parallelism: 1, iterations: 3, memorySize: 65536, hashLength: 32 });
const FORMA_SALE = /^[0-9a-f]{64}$/;
const FORMA_CODICE = /^d-[0-9a-f]{32}$/;
const VOCE_PERSONA = 'persona_azienda';
const codifica = new TextEncoder();
const esadecimale = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const casuali = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Stessa persona scritta in modi equivalenti (maiuscole, spazi ai lati, forme Unicode): stesso accesso. */
export const nomePerAccesso = (nome) => String(nome ?? '').normalize('NFKC').trim().toLowerCase();

export const nuovoCodicePersona = () => `d-${esadecimale(casuali(16))}`;
export const eCodicePersona = (v) => FORMA_CODICE.test(String(v ?? ''));
export const nuovoSaleAzienda = () => esadecimale(casuali(32));

async function ricava(base, uso) {
  const info = codifica.encode(`palacans-accesso-azienda-v1|${uso}`);
  return esadecimale(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info }, base, 256));
}

async function baseAccesso(nome, password, saleHex) {
  const chi = nomePerAccesso(nome);
  const segreta = String(password ?? '').normalize('NFKC');
  if (!chi || !segreta) throw new Error('accesso_incompleto');
  if (!FORMA_SALE.test(String(saleHex ?? ''))) throw new Error('sale_non_valido');
  const salt = Uint8Array.from(saleHex.match(/../g), (x) => parseInt(x, 16));
  // JSON: il confine tra nome e password e' certo ("ab" + "c" non vale mai "a" + "bc")
  const radice = await argon2id({ ...ARGON2_ACCESSO, password: JSON.stringify([chi, segreta]), salt, outputType: 'binary' });
  const base = await crypto.subtle.importKey('raw', radice, 'HKDF', false, ['deriveBits', 'deriveKey']);
  radice.fill(0);
  return base;
}

const perIlServer = async (base) => ({ accesso: await ricava(base, 'accesso'), prova: await ricava(base, 'prova') });

/** { accesso, prova } per il server. Circa mezzo secondo di calcolo, apposta: rende lento provare nomi e password. */
export async function ricavaAccesso(nome, password, saleHex) {
  return perIlServer(await baseAccesso(nome, password, saleHex));
}

/** [palacan-provv1] Come sopra, piu' la chiave "busta" (non estraibile), che resta qui: utils/chiaveProvvisoria.js. */
export async function ricavaConBusta(nome, password, saleHex) {
  const base = await baseAccesso(nome, password, saleHex);
  const busta = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: codifica.encode('palacans-accesso-azienda-v1|busta') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
  return { valori: await perIlServer(base), busta };
}

// ── chi sono, su questo dispositivo: il nome scritto all'accesso serve ancora per lo sblocco dello schermo, il cambio
// della password e il codice di recupero. Nell'archivio cifrato; si cancella all'uscita dall'account.
export async function ricordaPersona({ codice, nome, sale }) {
  if (!eCodicePersona(codice) || !FORMA_SALE.test(String(sale ?? ''))) return;
  await setSecureItem(VOCE_PERSONA, JSON.stringify({ codice, nome: nomePerAccesso(nome), sale }));
}

/** { codice, nome, sale } della persona collegata, o null (account personale, o azienda di prima). */
export async function personaLocale(utente = null) {
  try {
    const p = JSON.parse((await getSecureItem(VOCE_PERSONA)) || 'null');
    const io = utente || (await getSecureItem('username'));
    return p && eCodicePersona(p.codice) && p.codice === io && p.nome && FORMA_SALE.test(String(p.sale)) ? p : null;
  } catch (_) {
    return null;
  }
}

export function dimenticaPersona() {
  removeSecureItem(VOCE_PERSONA);
}

// senza caratteri che si confondono (0/O, 1/l/I)
const GRUPPI = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?+-='];

function indice(massimo) {
  const limite = 256 - (256 % massimo); // niente preferenze per i primi caratteri
  for (;;) {
    const [b] = casuali(1);
    if (b < limite) return b % massimo;
  }
}

// [palacan-provv1] le password nate qui sono casuali davvero: solo con queste si chiude la chiave dell'azienda
const generate = new Set();
export const generataDallApp = (password) => generate.has(password);

/** Password provvisoria (16 caratteri casuali, almeno uno per tipo: rispetta le regole dell'app). */
export function passwordProvvisoria(lunghezza = 16) {
  const tutti = GRUPPI.join('');
  const segni = GRUPPI.map((g) => g[indice(g.length)]);
  while (segni.length < lunghezza) segni.push(tutti[indice(tutti.length)]);
  for (let i = segni.length - 1; i > 0; i -= 1) {
    const j = indice(i + 1);
    [segni[i], segni[j]] = [segni[j], segni[i]];
  }
  const password = segni.join('');
  if (lunghezza >= 16) generate.add(password);  // [palacan-provv1]
  return password;
}
