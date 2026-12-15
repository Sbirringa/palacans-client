// src/components/testiBlocco.js  [palacan-dic13]  [palacan-blocco1] testi piu' brevi
// Testi della schermata di blocco dopo 30 minuti di inattivita', in 5 lingue (inglese = riserva).
import { useTranslation } from 'react-i18next';

export const TESTI_BLOCCO = {
  en: { title: 'Palacans is locked', text: 'Locked after 30 minutes of inactivity. Enter your password to continue.', password: 'Password', unlock: 'Unlock', unlocking: 'Checking…', wrong: 'Wrong password.', tooMany: 'Too many attempts. Try again in a few minutes.', network: 'Cannot reach the server. Try again.', logout: 'Log out' },
  it: { title: 'Palacans è bloccato', text: 'Bloccato dopo 30 minuti di inattività. Inserisci la password per continuare.', password: 'Password', unlock: 'Sblocca', unlocking: 'Controllo…', wrong: 'Password non corretta.', tooMany: 'Troppi tentativi. Riprova tra qualche minuto.', network: 'Non riesco a contattare il server. Riprova.', logout: 'Esci' },
  fr: { title: 'Palacans est verrouillé', text: 'Verrouillé après 30 minutes d’inactivité. Saisis ton mot de passe pour continuer.', password: 'Mot de passe', unlock: 'Déverrouiller', unlocking: 'Vérification…', wrong: 'Mot de passe incorrect.', tooMany: 'Trop de tentatives. Réessaie dans quelques minutes.', network: 'Impossible de joindre le serveur. Réessaie.', logout: 'Se déconnecter' },
  es: { title: 'Palacans está bloqueado', text: 'Bloqueado tras 30 minutos de inactividad. Introduce tu contraseña para continuar.', password: 'Contraseña', unlock: 'Desbloquear', unlocking: 'Comprobando…', wrong: 'Contraseña incorrecta.', tooMany: 'Demasiados intentos. Vuelve a intentarlo en unos minutos.', network: 'No se puede contactar con el servidor. Inténtalo de nuevo.', logout: 'Cerrar sesión' },
  de: { title: 'Palacans ist gesperrt', text: 'Nach 30 Minuten Inaktivität gesperrt. Gib dein Passwort ein, um fortzufahren.', password: 'Passwort', unlock: 'Entsperren', unlocking: 'Wird geprüft…', wrong: 'Falsches Passwort.', tooMany: 'Zu viele Versuche. Versuche es in ein paar Minuten erneut.', network: 'Der Server ist nicht erreichbar. Versuche es erneut.', logout: 'Abmelden' },
};

export function useTestiBlocco() {
  const { i18n } = useTranslation();
  const lingua = String((i18n && (i18n.resolvedLanguage || i18n.language)) || 'en').split('-')[0];
  return TESTI_BLOCCO[lingua] || TESTI_BLOCCO.en;
}
