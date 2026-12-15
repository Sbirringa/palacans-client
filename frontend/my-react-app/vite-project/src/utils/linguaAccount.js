// src/utils/linguaAccount.js  [palacan-lingua1]
//
// Lingua scelta dall'utente nelle impostazioni dell'account. Si ricorda su questo dispositivo (la stessa voce della pagina
// iniziale, "palacan_lang": l'app parte gia' nella lingua scelta) e nel backup cifrato dei dati personali, cosi' su un
// dispositivo nuovo, dopo l'accesso, l'app torna nella lingua dell'account. Il server non la vede mai (backup cifrato).
import i18nApp from '../i18n';
import { salvaDato, leggiDato } from './cronologiaLocale';

export const LINGUE_APP = Object.freeze([
  { code: 'en', nome: 'English' },
  { code: 'it', nome: 'Italiano' },
  { code: 'fr', nome: 'Français' },
  { code: 'es', nome: 'Español' },
  { code: 'de', nome: 'Deutsch' },
]);
export const VOCE_LINGUA = 'preferenza_lingua';

export function linguaValida(code) {
  return LINGUE_APP.some((l) => l.code === code);
}

/** Lingua che l'app sta mostrando ('en' se non si sa). */
export function linguaAttuale(i18n = i18nApp) {
  const c = String(i18n?.resolvedLanguage || i18n?.language || 'en').split('-')[0];
  return linguaValida(c) ? c : 'en';
}

/** Scelta dell'utente: cambia subito la lingua, la ricorda sul dispositivo e nell'account (backup cifrato). */
export async function scegliLingua(username, code, i18n = i18nApp) {
  if (!linguaValida(code)) return false;
  await i18n.changeLanguage(code);  // i18n la salva da solo in "palacan_lang" (vedi i18n.js)
  if (username) await salvaDato(username, VOCE_LINGUA, { lingua: code }).catch(() => false);
  return true;
}

/** All'accesso: se l'account ha una lingua scelta (anche da un altro dispositivo, dal backup) l'app la usa. */
export async function applicaLinguaAccount(username, i18n = i18nApp) {
  if (!username) return null;
  try {
    const dati = await leggiDato(username, VOCE_LINGUA);
    const code = dati && typeof dati === 'object' ? dati.lingua : null;
    if (!linguaValida(code)) return null;
    if (linguaAttuale(i18n) !== code) await i18n.changeLanguage(code);
    return code;
  } catch (_) {
    return null;
  }
}
