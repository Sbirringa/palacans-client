// src/components/testiAccessoAzienda.js  [palacan-grafica1]
//
// Testi delle schermate di accesso dell'azienda (il cambio della password provvisoria prima era solo in italiano).
const TESTI = {
  it: {
    benvenuto: (nome) => (nome ? `Ciao ${nome}, benvenuto in` : 'Benvenuto in'),
    scegli: 'Scegli una password che conosci solo tu. Quella provvisoria che ti hanno dato smette subito di valere.',
    provvisoria: 'Password provvisoria', nuova: 'Nuova password', ripeti: 'Ripeti la nuova password',
    entra: 'Entra', attendi: 'Un momento…', esci: 'Esci e riprova più tardi',
    uguale: 'La nuova password deve essere diversa da quella provvisoria.', errore: 'Non è stato possibile cambiare la password. Riprova.',
    server: 'Il nostro server non legge mai il tuo nome né la password. Subito dopo ti faremo salvare un codice di recupero.',
    accesso: 'Usa il nome e la password che ti ha dato chi amministra l\'azienda.',
  },
  en: {
    benvenuto: (nome) => (nome ? `Hi ${nome}, welcome to` : 'Welcome to'),
    scegli: 'Choose a password that only you know. The temporary one you were given stops working right away.',
    provvisoria: 'Temporary password', nuova: 'New password', ripeti: 'Repeat the new password',
    entra: 'Enter', attendi: 'One moment…', esci: 'Log out and try again later',
    uguale: 'The new password must be different from the temporary one.', errore: 'The password could not be changed. Try again.',
    server: 'Our server never reads your name or your password. Right after this, we\'ll have you save a recovery code.',
    accesso: 'Use the name and password given to you by your company\'s administrator.',
  },
  fr: {
    benvenuto: (nome) => (nome ? `Bonjour ${nome}, bienvenue chez` : 'Bienvenue chez'),
    scegli: 'Choisissez un mot de passe que vous seul connaissez. Le mot de passe temporaire reçu cesse aussitôt de fonctionner.',
    provvisoria: 'Mot de passe temporaire', nuova: 'Nouveau mot de passe', ripeti: 'Répétez le nouveau mot de passe',
    entra: 'Entrer', attendi: 'Un instant…', esci: 'Se déconnecter et réessayer plus tard',
    uguale: 'Le nouveau mot de passe doit être différent du mot de passe temporaire.', errore: 'Le mot de passe n\'a pas pu être changé. Réessayez.',
    server: 'Notre serveur ne lit jamais votre nom ni votre mot de passe. Juste après, vous enregistrerez un code de récupération.',
    accesso: 'Utilisez le nom et le mot de passe donnés par l\'administrateur de votre entreprise.',
  },
  es: {
    benvenuto: (nome) => (nome ? `Hola, ${nome}. Te damos la bienvenida a` : 'Te damos la bienvenida a'),
    scegli: 'Elige una contraseña que solo tú conozcas. La provisional que te dieron deja de valer al momento.',
    provvisoria: 'Contraseña provisional', nuova: 'Nueva contraseña', ripeti: 'Repite la nueva contraseña',
    entra: 'Entrar', attendi: 'Un momento…', esci: 'Salir e intentarlo más tarde',
    uguale: 'La nueva contraseña debe ser distinta de la provisional.', errore: 'No se ha podido cambiar la contraseña. Inténtalo de nuevo.',
    server: 'Nuestro servidor nunca lee tu nombre ni tu contraseña. Justo después guardarás un código de recuperación.',
    accesso: 'Usa el nombre y la contraseña que te dio quien administra la empresa.',
  },
  de: {
    benvenuto: (nome) => (nome ? `Hallo ${nome}, willkommen bei` : 'Willkommen bei'),
    scegli: 'Wähle ein Passwort, das nur du kennst. Das vorläufige Passwort gilt danach sofort nicht mehr.',
    provvisoria: 'Vorläufiges Passwort', nuova: 'Neues Passwort', ripeti: 'Neues Passwort wiederholen',
    entra: 'Weiter', attendi: 'Einen Moment…', esci: 'Abmelden und später erneut versuchen',
    uguale: 'Das neue Passwort muss sich vom vorläufigen unterscheiden.', errore: 'Das Passwort konnte nicht geändert werden. Versuche es erneut.',
    server: 'Unser Server liest weder deinen Namen noch dein Passwort. Direkt danach speicherst du einen Wiederherstellungscode.',
    accesso: 'Verwende den Namen und das Passwort, die du von der Verwaltung deiner Firma bekommen hast.',
  },
};
export const LINGUE_ACCESSO = Object.keys(TESTI);
export const testoAccesso = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;

/** Misure per il nome grande (accessoAzienda.css): lettere in tutto, della riga (un nome lungo va su due) e della parola piu' lunga. */
export function misureNome(nome, minimo = 9) {
  const testo = String(nome ?? '').trim();
  const lettere = Math.max(minimo, Array.from(testo).length);
  const parola = Math.max(5, ...testo.split(/\s+/).map((p) => Array.from(p).length));
  const riga = lettere > 20 ? Math.max(parola, Math.ceil(lettere / 2) + 3) : lettere;
  return { '--az-lettere': lettere, '--az-riga': riga, '--az-parola': parola };
}
