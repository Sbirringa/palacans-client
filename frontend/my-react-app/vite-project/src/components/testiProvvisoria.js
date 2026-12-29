// src/components/testiProvvisoria.js  [palacan-provv1]  Inglese se la lingua non c'e'.
const TESTI = {
  it: {
    spiega: 'La password provvisoria la crea l\'app: la vedrai dopo aver aggiunto la persona.',
    titolo: 'Password provvisoria di', copia: 'Copia la password', copiata: 'Copiata', fatto: 'L\'ho consegnata',
    nota: 'Dalla di persona o a voce, insieme al nome dell\'azienda. Non la vedrai più: se si perde, ne crei un\'altra dall\'elenco delle persone.',
  },
  en: {
    spiega: 'The app creates the temporary password: you will see it after adding the person.',
    titolo: 'Temporary password for', copia: 'Copy password', copiata: 'Copied', fatto: 'I\'ve handed it over',
    nota: 'Give it in person or by voice, along with the company name. You won\'t see it again: if it gets lost, create another one from the people list.',
  },
  fr: {
    spiega: 'L\'application crée le mot de passe temporaire : vous le verrez après avoir ajouté la personne.',
    titolo: 'Mot de passe temporaire de', copia: 'Copier le mot de passe', copiata: 'Copié', fatto: 'Je l\'ai transmis',
    nota: 'Donnez-le en personne ou de vive voix, avec le nom de l\'entreprise. Vous ne le reverrez plus : s\'il est perdu, créez-en un autre depuis la liste des personnes.',
  },
  es: {
    spiega: 'La aplicación crea la contraseña provisional: la verás después de añadir a la persona.',
    titolo: 'Contraseña provisional de', copia: 'Copiar la contraseña', copiata: 'Copiada', fatto: 'Ya la he entregado',
    nota: 'Dásela en persona o de viva voz, junto con el nombre de la empresa. No volverás a verla: si se pierde, crea otra desde la lista de personas.',
  },
  de: {
    spiega: 'Die App erstellt das vorläufige Passwort: Du siehst es, nachdem du die Person hinzugefügt hast.',
    titolo: 'Vorläufiges Passwort für', copia: 'Passwort kopieren', copiata: 'Kopiert', fatto: 'Ich habe es übergeben',
    nota: 'Gib es persönlich oder mündlich weiter, zusammen mit dem Firmennamen. Du siehst es nicht noch einmal: Geht es verloren, erstelle in der Personenliste ein neues.',
  },
};
export const LINGUE_PROVVISORIA = Object.keys(TESTI);
export const testoProvvisoria = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;
