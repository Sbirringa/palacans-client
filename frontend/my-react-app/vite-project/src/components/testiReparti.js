// src/components/testiReparti.js  [palacan-reparti1]  Inglese se la lingua non c'e'. {chi} = persona, {dove} = reparto.
const TESTI = {
  it: {
    senzaRete: 'Senza internet le chat dell\'azienda restano chiuse. Si riaprono da sole appena torni online.',
    tolto: 'Non fai più parte di questo reparto', storico: 'Storico del reparto · sola lettura',
    solaLettura: 'Puoi rileggere i messaggi fino a quando facevi parte del reparto, ma non scrivere.', finita: 'Questa conversazione è terminata: puoi solo rileggerla.',
    togli: 'Togli dal reparto', titolo: 'Togli {chi} da {dove}', da: 'Da subito non riceve più i messaggi e i file di questo reparto.',
    cancella: 'Cancella anche i vecchi messaggi', consigliato: 'consigliato',
    cancellaNota: 'Diventano illeggibili subito, anche se il suo telefono è spento. Vale anche per il suo backup.',
    lascia: 'Lascia lo storico in sola lettura', lasciaNota: 'Utile se cambia reparto: rilegge il passato, ma non scrive e non vede niente di nuovo.',
    limite: 'Quello che ha già copiato, fotografato o salvato fuori dall\'app non si può cancellare.',
    annulla: 'Annulla', fatto: 'Accesso cancellato', fattoStorico: 'Tolto dal reparto: gli resta lo storico in sola lettura', errore: 'Non è stato possibile. Riprova.',
    sposta: 'Sposta', spostaTitolo: 'Sposta {chi} da {dove}', nuovo: 'Reparto nuovo', scegli: 'Scegli un reparto', spostaDa: 'Entra subito nel reparto nuovo. Scegli cosa succede ai messaggi di quello di prima.', spostato: 'Spostamento fatto', cambiato: 'Il tuo reparto è cambiato',  // [palacan-sposta1]
    reparti: 'Reparti', nessunReparto: 'Non fa ancora parte di nessun reparto.', nessuno: 'Ancora nessuno', persone1: 'persona', persone: 'persone', aggiungiA: 'Aggiungi a un reparto', aggiunto: 'Aggiunta al reparto fatta', togliBreve: 'Togli',  // [palacan-persone1]
    conMe: 'Voglio farne parte anch\'io', conMeNota: 'Se non lo selezioni, gestisci comunque il reparto e le persone, ma non vedi la chat.',
  },
  en: {
    senzaRete: 'Company chats stay closed without internet. They reopen on their own as soon as you\'re back online.',
    tolto: 'You\'re no longer in this department', storico: 'Department history · read-only',
    solaLettura: 'You can reread messages from when you were in this department, but you can\'t write.', finita: 'This conversation has ended: you can only reread it.',
    togli: 'Remove from department', titolo: 'Remove {chi} from {dove}', da: 'They stop receiving this department\'s messages and files right away.',
    cancella: 'Delete past messages too', consigliato: 'recommended',
    cancellaNota: 'They become unreadable right away, even if the phone is off. This includes their backup.',
    lascia: 'Keep past messages, read-only', lasciaNota: 'Useful when someone changes department: they can reread the past, but can\'t write or see anything new.',
    limite: 'Anything already copied, photographed or saved outside the app can\'t be deleted.',
    annulla: 'Cancel', fatto: 'Access deleted', fattoStorico: 'Removed: past messages stay read-only', errore: 'That didn\'t work. Try again.',
    sposta: 'Move', spostaTitolo: 'Move {chi} from {dove}', nuovo: 'New department', scegli: 'Choose a department', spostaDa: 'They join the new department right away. Choose what happens to messages in the old one.', spostato: 'Moved to the new department', cambiato: 'Your department has changed',  // [palacan-sposta1]
    reparti: 'Departments', nessunReparto: 'Not in any department yet.', nessuno: 'Nobody yet', persone1: 'person', persone: 'people', aggiungiA: 'Add to a department', aggiunto: 'Added to the department', togliBreve: 'Remove',  // [palacan-persone1]
    conMe: 'I want to be in it too', conMeNota: 'If you leave this off, you still manage the department and its people, but you don\'t see the chat.',
  },
  fr: {
    senzaRete: 'Sans internet, les discussions de l\'entreprise restent fermées. Elles se rouvrent toutes seules dès que vous êtes en ligne.',
    tolto: 'Vous ne faites plus partie de ce service', storico: 'Historique du service · lecture seule',
    solaLettura: 'Vous pouvez relire les messages de l\'époque où vous étiez dans ce service, mais pas écrire.', finita: 'Cette conversation est terminée : vous pouvez seulement la relire.',
    togli: 'Retirer du service', titolo: 'Retirer {chi} de {dove}', da: 'Cette personne ne reçoit plus les messages ni les fichiers de ce service, dès maintenant.',
    cancella: 'Supprimer aussi les anciens messages', consigliato: 'recommandé',
    cancellaNota: 'Ils deviennent illisibles immédiatement, même si son téléphone est éteint. Sa sauvegarde est concernée aussi.',
    lascia: 'Garder l\'historique en lecture seule', lasciaNota: 'Utile en cas de changement de service : relire le passé, sans écrire ni voir la suite.',
    limite: 'Ce qui a déjà été copié, photographié ou enregistré hors de l\'application ne peut pas être supprimé.',
    annulla: 'Annuler', fatto: 'Accès supprimé', fattoStorico: 'Retiré du service : l\'historique reste en lecture seule', errore: 'Cela n\'a pas fonctionné. Réessayez.',
    sposta: 'Déplacer', spostaTitolo: 'Déplacer {chi} de {dove}', nuovo: 'Nouveau service', scegli: 'Choisissez un service', spostaDa: 'L\'entrée dans le nouveau service est immédiate. Choisissez ce que deviennent les messages de l\'ancien.', spostato: 'Déplacement effectué', cambiato: 'Votre service a changé',  // [palacan-sposta1]
    reparti: 'Services', nessunReparto: 'Ne fait encore partie d\'aucun service.', nessuno: 'Encore personne', persone1: 'personne', persone: 'personnes', aggiungiA: 'Ajouter à un service', aggiunto: 'Ajout au service effectué', togliBreve: 'Retirer',  // [palacan-persone1]
    conMe: 'Je veux en faire partie aussi', conMeNota: 'Sinon, vous gérez quand même le service et ses membres, mais vous ne voyez pas la discussion.',
  },
  es: {
    senzaRete: 'Sin internet, los chats de la empresa permanecen cerrados. Se abren solos en cuanto vuelvas a estar en línea.',
    tolto: 'Ya no formas parte de este departamento', storico: 'Historial del departamento · solo lectura',
    solaLettura: 'Puedes releer los mensajes de cuando estabas en este departamento, pero no escribir.', finita: 'Esta conversación ha terminado: solo puedes releerla.',
    togli: 'Quitar del departamento', titolo: 'Quitar a {chi} de {dove}', da: 'Deja de recibir ahora mismo los mensajes y archivos de este departamento.',
    cancella: 'Eliminar también los mensajes anteriores', consigliato: 'recomendado',
    cancellaNota: 'Dejan de poder leerse al instante, aunque su teléfono esté apagado. También los de su copia de seguridad.',
    lascia: 'Dejar el historial en solo lectura', lasciaNota: 'Útil si cambia de departamento: relee el pasado, pero no escribe ni ve nada nuevo.',
    limite: 'Lo que ya haya copiado, fotografiado o guardado fuera de la aplicación no se puede eliminar.',
    annulla: 'Cancelar', fatto: 'Acceso eliminado', fattoStorico: 'Quitado del departamento: conserva el historial en solo lectura', errore: 'No ha sido posible. Inténtalo de nuevo.',
    sposta: 'Mover', spostaTitolo: 'Mover a {chi} de {dove}', nuovo: 'Nuevo departamento', scegli: 'Elige un departamento', spostaDa: 'Entra ahora mismo en el nuevo departamento. Elige qué pasa con los mensajes del anterior.', spostato: 'Cambio de departamento hecho', cambiato: 'Tu departamento ha cambiado',  // [palacan-sposta1]
    reparti: 'Departamentos', nessunReparto: 'Todavía no está en ningún departamento.', nessuno: 'Aún no hay nadie', persone1: 'persona', persone: 'personas', aggiungiA: 'Añadir a un departamento', aggiunto: 'Incorporación al departamento hecha', togliBreve: 'Quitar',  // [palacan-persone1]
    conMe: 'Quiero formar parte también', conMeNota: 'Si no lo marcas, sigues gestionando el departamento y sus personas, pero no ves el chat.',
  },
  de: {
    senzaRete: 'Ohne Internet bleiben die Firmenchats geschlossen. Sie öffnen sich von selbst, sobald du wieder online bist.',
    tolto: 'Du gehörst nicht mehr zu dieser Abteilung', storico: 'Verlauf der Abteilung · schreibgeschützt',
    solaLettura: 'Du kannst Nachrichten aus deiner Zeit in dieser Abteilung lesen, aber nichts schreiben.', finita: 'Diese Unterhaltung ist beendet: Du kannst sie nur noch lesen.',
    togli: 'Aus der Abteilung entfernen', titolo: '{chi} aus {dove} entfernen', da: 'Ab sofort kommen keine Nachrichten und Dateien dieser Abteilung mehr an.',
    cancella: 'Auch frühere Nachrichten löschen', consigliato: 'empfohlen',
    cancellaNota: 'Sie sind sofort unlesbar, auch wenn das Telefon ausgeschaltet ist. Das gilt auch für das Backup.',
    lascia: 'Verlauf schreibgeschützt behalten', lasciaNota: 'Praktisch beim Wechsel der Abteilung: Früheres bleibt lesbar, Neues und Schreiben nicht.',
    limite: 'Was bereits kopiert, fotografiert oder außerhalb der App gespeichert wurde, lässt sich nicht löschen.',
    annulla: 'Abbrechen', fatto: 'Zugriff gelöscht', fattoStorico: 'Aus der Abteilung entfernt: Verlauf bleibt schreibgeschützt', errore: 'Das hat nicht geklappt. Versuche es erneut.',
    sposta: 'Verschieben', spostaTitolo: '{chi} aus {dove} verschieben', nuovo: 'Neue Abteilung', scegli: 'Abteilung auswählen', spostaDa: 'Der Zugang zur neuen Abteilung gilt sofort. Wähle, was mit den Nachrichten der bisherigen geschieht.', spostato: 'In die neue Abteilung verschoben', cambiato: 'Deine Abteilung hat sich geändert',  // [palacan-sposta1]
    reparti: 'Abteilungen', nessunReparto: 'Noch in keiner Abteilung.', nessuno: 'Noch niemand', persone1: 'Person', persone: 'Personen', aggiungiA: 'Zu einer Abteilung hinzufügen', aggiunto: 'Zur Abteilung hinzugefügt', togliBreve: 'Entfernen',  // [palacan-persone1]
    conMe: 'Ich möchte auch dazugehören', conMeNota: 'Ohne diese Auswahl verwaltest du die Abteilung und ihre Personen trotzdem, siehst aber den Chat nicht.',
  },
};
export const LINGUE_REPARTI = Object.keys(TESTI);
export const testoReparti = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;
export const conNomi = (testo, chi, dove) => testo.replace('{chi}', () => chi).replace('{dove}', () => dove);
