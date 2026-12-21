// src/components/testiBackup.js  [palacan-rimanda1]
//
// Testi aggiunti alla finestra della passphrase del backup: "Piu' tardi" in creazione, la X (Chiudi) e l'avviso su cosa
// vuol dire rimandare. Inglese se la lingua non c'e'.
const TESTI = {
  it: {
    piuTardi: 'Più tardi',
    chiudi: 'Chiudi',
    avviso: 'Senza backup, se cambi dispositivo o browser non ritrovi le tue chat. Te lo chiederemo di nuovo la prossima volta che apri Palacans.',
  },
  en: {
    piuTardi: 'Later',
    chiudi: 'Close',
    avviso: "Without a backup, your chats won't follow you to a new device or browser. We'll ask again the next time you open Palacans.",
  },
  fr: {
    piuTardi: 'Plus tard',
    chiudi: 'Fermer',
    avviso: 'Sans sauvegarde, vous ne retrouverez pas vos discussions sur un nouvel appareil ou navigateur. Nous vous le redemanderons la prochaine fois que vous ouvrirez Palacans.',
  },
  es: {
    piuTardi: 'Más tarde',
    chiudi: 'Cerrar',
    avviso: 'Sin copia de seguridad, no recuperarás tus chats en un nuevo dispositivo o navegador. Te lo volveremos a pedir la próxima vez que abras Palacans.',
  },
  de: {
    piuTardi: 'Später',
    chiudi: 'Schließen',
    avviso: 'Ohne Backup findest du deine Chats auf einem neuen Gerät oder in einem neuen Browser nicht wieder. Wir fragen dich beim nächsten Öffnen von Palacans erneut.',
  },
};

export const LINGUE_BACKUP = Object.keys(TESTI);

export function testoBackup(chiave, lingua) {
  const l = String(lingua || '').slice(0, 2).toLowerCase();
  return (TESTI[l] || TESTI.en)[chiave] ?? TESTI.en[chiave];
}
