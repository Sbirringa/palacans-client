// src/components/testiRecupero.js  [palacan-recupero1]
//
// Avviso "salva il codice di recupero" per gli amministratori e testi della finestra. Inglese se la lingua non c'e'.
const TESTI = {
  it: {
    titolo: 'Salva il tuo codice di recupero',
    corpo: 'Se perdi i tuoi dispositivi o la password, è l\'unico modo per riavere l\'accesso e i nomi dei dipendenti. Noi non possiamo recuperarli.',
    crea: 'Crea il codice',
    dopo: 'Più tardi',
    serve: 'Serve per rientrare se dimentichi la password o perdi i dispositivi',
    ora: 'Salvalo ora: non lo vedrai più',
    annulla: 'Un codice nuovo annulla quello precedente, se ne avevi già uno.',
    fatto: 'Codice di recupero salvato',
  },
  en: {
    titolo: 'Save your recovery code',
    corpo: 'If you lose your devices or your password, it is the only way to get back both your access and your employees\' names. We cannot recover them.',
    crea: 'Create the code',
    dopo: 'Later',
    serve: 'Lets you back in if you forget your password or lose your devices',
    ora: 'Save it now: you won\'t see it again',
    annulla: 'A new code cancels the previous one, if you had one.',
    fatto: 'Recovery code saved',
  },
  fr: {
    titolo: 'Enregistrez votre code de récupération',
    corpo: 'Si vous perdez vos appareils ou votre mot de passe, c\'est le seul moyen de retrouver votre accès et les noms des employés. Nous ne pouvons pas les récupérer.',
    crea: 'Créer le code',
    dopo: 'Plus tard',
    serve: 'Permet de revenir si vous oubliez le mot de passe ou perdez vos appareils',
    ora: 'Enregistrez-le maintenant : vous ne le reverrez plus',
    annulla: 'Un nouveau code annule le précédent, si vous en aviez un.',
    fatto: 'Code de récupération enregistré',
  },
  es: {
    titolo: 'Guarda tu código de recuperación',
    corpo: 'Si pierdes tus dispositivos o la contraseña, es la única forma de recuperar el acceso y los nombres de los empleados. Nosotros no podemos recuperarlos.',
    crea: 'Crear el código',
    dopo: 'Más tarde',
    serve: 'Sirve para volver a entrar si olvidas la contraseña o pierdes los dispositivos',
    ora: 'Guárdalo ahora: no volverás a verlo',
    annulla: 'Un código nuevo anula el anterior, si ya tenías uno.',
    fatto: 'Código de recuperación guardado',
  },
  de: {
    titolo: 'Speichere deinen Wiederherstellungscode',
    corpo: 'Wenn du deine Geräte oder dein Passwort verlierst, bekommst du nur damit den Zugang und die Namen der Mitarbeitenden zurück. Wir können sie nicht wiederherstellen.',
    crea: 'Code erstellen',
    dopo: 'Später',
    serve: 'Damit kommst du wieder hinein, wenn du das Passwort vergisst oder deine Geräte verlierst',
    ora: 'Jetzt speichern: Du siehst ihn nicht noch einmal',
    annulla: 'Ein neuer Code macht den vorherigen ungültig, falls du schon einen hattest.',
    fatto: 'Wiederherstellungscode gespeichert',
  },
};

export const LINGUE_RECUPERO = Object.keys(TESTI);

export function testoRecupero(chiave, lingua) {
  const l = String(lingua || 'en').slice(0, 2).toLowerCase();
  return (TESTI[l] || TESTI.en)[chiave];
}
