// src/components/testiEliminaAccount.js  [palacan-dic21]
// Testi di "Elimina account" (menu dell'account e finestra di conferma), in 5 lingue (inglese = riserva).
// Dicono esattamente cosa fa il server (backend/services/elimina_account.py): tutto cio' che e' tuo si cancella, i
// messaggi gia' arrivati agli altri restano a loro, il nome non torna mai libero.
import { useTranslation } from 'react-i18next';

export const TESTI_ELIMINA_ACCOUNT = {
  en: {
    menu: 'Delete account',
    title: 'Delete your account',
    intro: 'This cannot be undone. Your account and everything the server keeps about you are deleted, right away.',
    deletedTitle: 'What is deleted',
    deleted: ['Your account, your devices and all your keys', 'Your encrypted backup and your recovery code', 'Your contacts, requests, invitations and blocks', 'Your chat history on this device'],
    staysTitle: 'What stays',
    stays: ['Messages you already sent stay with the people who received them, as on any messaging app.', 'Your username stays reserved forever: nobody can register it and pretend to be you.'],
    next: 'Continue',
    cancel: 'Cancel',
    nameLabel: 'Type your username to confirm',
    passwordLabel: 'Your password',
    confirm: 'Delete my account forever',
    deleting: 'Deleting…',
    wrongPassword: 'Wrong password.',
    wrongName: 'The username does not match.',
    tooMany: 'Too many attempts. Try again in an hour.',
    error: 'The account could not be deleted. Try again.',
  },
  it: {
    menu: 'Elimina account',
    title: 'Elimina il tuo account',
    intro: 'Non si può annullare. Il tuo account e tutto ciò che il server conserva di te vengono cancellati, subito.',
    deletedTitle: 'Cosa viene cancellato',
    deleted: ['Il tuo account, i tuoi dispositivi e tutte le tue chiavi', 'Il tuo backup cifrato e il codice di recupero', 'I tuoi contatti, le richieste, gli inviti e i blocchi', 'La cronologia delle chat su questo dispositivo'],
    staysTitle: 'Cosa resta',
    stays: ['I messaggi che hai già inviato restano a chi li ha ricevuti, come in ogni app di messaggi.', 'Il tuo nome utente resta riservato per sempre: nessuno potrà registrarlo e farsi passare per te.'],
    next: 'Continua',
    cancel: 'Annulla',
    nameLabel: 'Scrivi il tuo nome utente per confermare',
    passwordLabel: 'La tua password',
    confirm: 'Elimina per sempre il mio account',
    deleting: 'Eliminazione…',
    wrongPassword: 'Password non corretta.',
    wrongName: 'Il nome utente non corrisponde.',
    tooMany: 'Troppi tentativi. Riprova tra un’ora.',
    error: 'Non è stato possibile eliminare l’account. Riprova.',
  },
  fr: {
    menu: 'Supprimer le compte',
    title: 'Supprimer ton compte',
    intro: 'C’est irréversible. Ton compte et tout ce que le serveur garde sur toi sont supprimés, immédiatement.',
    deletedTitle: 'Ce qui est supprimé',
    deleted: ['Ton compte, tes appareils et toutes tes clés', 'Ta sauvegarde chiffrée et ton code de récupération', 'Tes contacts, demandes, invitations et blocages', 'L’historique des discussions sur cet appareil'],
    staysTitle: 'Ce qui reste',
    stays: ['Les messages déjà envoyés restent chez les personnes qui les ont reçus, comme sur toute messagerie.', 'Ton nom d’utilisateur reste réservé pour toujours : personne ne pourra l’enregistrer pour se faire passer pour toi.'],
    next: 'Continuer',
    cancel: 'Annuler',
    nameLabel: 'Écris ton nom d’utilisateur pour confirmer',
    passwordLabel: 'Ton mot de passe',
    confirm: 'Supprimer mon compte pour toujours',
    deleting: 'Suppression…',
    wrongPassword: 'Mot de passe incorrect.',
    wrongName: 'Le nom d’utilisateur ne correspond pas.',
    tooMany: 'Trop de tentatives. Réessaie dans une heure.',
    error: 'Impossible de supprimer le compte. Réessaie.',
  },
  es: {
    menu: 'Eliminar cuenta',
    title: 'Elimina tu cuenta',
    intro: 'No se puede deshacer. Tu cuenta y todo lo que el servidor guarda de ti se borran, al instante.',
    deletedTitle: 'Qué se borra',
    deleted: ['Tu cuenta, tus dispositivos y todas tus claves', 'Tu copia de seguridad cifrada y tu código de recuperación', 'Tus contactos, solicitudes, invitaciones y bloqueos', 'El historial de chats en este dispositivo'],
    staysTitle: 'Qué queda',
    stays: ['Los mensajes que ya enviaste se quedan con quien los recibió, como en cualquier app de mensajería.', 'Tu nombre de usuario queda reservado para siempre: nadie podrá registrarlo y hacerse pasar por ti.'],
    next: 'Continuar',
    cancel: 'Cancelar',
    nameLabel: 'Escribe tu nombre de usuario para confirmar',
    passwordLabel: 'Tu contraseña',
    confirm: 'Eliminar mi cuenta para siempre',
    deleting: 'Eliminando…',
    wrongPassword: 'Contraseña incorrecta.',
    wrongName: 'El nombre de usuario no coincide.',
    tooMany: 'Demasiados intentos. Vuelve a intentarlo en una hora.',
    error: 'No se ha podido eliminar la cuenta. Inténtalo de nuevo.',
  },
  de: {
    menu: 'Konto löschen',
    title: 'Dein Konto löschen',
    intro: 'Das lässt sich nicht rückgängig machen. Dein Konto und alles, was der Server über dich speichert, werden sofort gelöscht.',
    deletedTitle: 'Was gelöscht wird',
    deleted: ['Dein Konto, deine Geräte und alle deine Schlüssel', 'Dein verschlüsseltes Backup und dein Wiederherstellungscode', 'Deine Kontakte, Anfragen, Einladungen und Blockierungen', 'Der Chatverlauf auf diesem Gerät'],
    staysTitle: 'Was bleibt',
    stays: ['Bereits gesendete Nachrichten bleiben bei den Empfängern, wie bei jeder Messaging-App.', 'Dein Benutzername bleibt für immer reserviert: Niemand kann ihn registrieren und sich als dich ausgeben.'],
    next: 'Weiter',
    cancel: 'Abbrechen',
    nameLabel: 'Gib zur Bestätigung deinen Benutzernamen ein',
    passwordLabel: 'Dein Passwort',
    confirm: 'Mein Konto für immer löschen',
    deleting: 'Wird gelöscht…',
    wrongPassword: 'Falsches Passwort.',
    wrongName: 'Der Benutzername stimmt nicht überein.',
    tooMany: 'Zu viele Versuche. Versuche es in einer Stunde erneut.',
    error: 'Das Konto konnte nicht gelöscht werden. Versuche es erneut.',
  },
};

export function useTestiEliminaAccount() {
  const { i18n } = useTranslation();
  const lingua = String((i18n && (i18n.resolvedLanguage || i18n.language)) || 'en').split('-')[0];
  return TESTI_ELIMINA_ACCOUNT[lingua] || TESTI_ELIMINA_ACCOUNT.en;
}

// il nome scritto per confermare: stesso confronto del server (spazi ai lati tolti, maiuscole indifferenti)
export const nomeConfermato = (scritto, nome) =>
  String(scritto || '').trim().toLowerCase() !== '' && String(scritto || '').trim().toLowerCase() === String(nome || '').trim().toLowerCase();

// dall'errore del server al messaggio per l'utente
export function messaggioErrore(errore, testi) {
  const stato = errore && errore.status;
  if (stato === 403) return testi.wrongPassword;
  if (stato === 400) return testi.wrongName;
  if (stato === 429) return testi.tooMany;
  return testi.error;
}
