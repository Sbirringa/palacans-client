// src/public/testiLegaliFile.js  [palacan-legali27]
//
// Aggiunte di gennaio 2027 a Privacy e Termini, in 5 lingue: file nelle chat, modifica ed eliminazione dei messaggi, chiave in
// due meta' delle chat aziendali, chi conserva i file e da dove passano le chiamate. testiLegali.js le mette al loro posto.
// Ogni frase corrisponde al codice: utils/allegatiCifrati.js, preparaAllegati.js, sigilloStanze.js e, sul server, file_cifrati.py
// (30 giorni Free, 60 dopo la licenza), elimina_messaggio.py, meta_chiavi.py. Se si cambia "giorni garantiti" dal pannello del
// proprietario, si cambia anche qui (tests/legali27.test.js).
export const GIORNI_FILE_FREE = 30;
export const GIORNI_FILE_AZIENDA = 60;
export const ORE_MODIFICA_DETTE = 24;

export const AGGIUNTE = {
  en: {
    collect: 'the photos, videos, voice messages and files you send, encrypted, for the time stated below;',
    files: { key: 'files', title: 'Photos, videos and files', paragraphs: [
      'Photos, videos, voice messages and documents are encrypted on your device, each with its own key, which travels only inside the encrypted message. The server receives unreadable blocks: it cannot know what they contain or what they are called, and it does not record who sent them or in which chat. It keeps an approximate size and, for a company\'s files, which company they belong to.',
      'Before sending a photo or a video, the app removes the location, date and phone details stored in it, also when you choose the original quality. If it cannot, it does not send the file. Other documents, such as PDF or Word files, leave as they are, with the information they contain: only the people who receive them can see it.',
    ] },
    retention: [
      'files sent from personal accounts stay on the server for at least 30 days; after that they stay while there is room and, when space is needed, the oldest are deleted first. In a chat with a timer they are deleted after about 30 days at the latest;',
      'a company\'s files stay until they are deleted and, when the licence ends, for another 60 days; then they are deleted;',
      'when you delete a message for everyone, the server deletes its copy and its files; in company chats only the words "Message deleted" remain. Anyone who had already read, copied or saved it may still have it;',
      'a message can be edited within 24 hours: the edit is a new encrypted message, and the earlier version is not erased;',
      'what is deleted from the server may remain for a limited time in the safety copies of the database, still encrypted, until they are replaced;',
    ],
    account: ' Files do not carry the name of the person who sent them, so after you delete your account they follow the times above.',
    company: [
      'Company chats open with two half keys: one stays on the person\'s device, the server gives the other only to those who may read that chat at that moment. The server\'s half opens nothing by itself. This is why company chats can be read only with an internet connection.',
      'When someone is removed from a department or moved, the admin chooses whether they keep past messages, read-only, or lose access at once. In the second case the server destroys its half, and the messages on that person\'s device and in their backup no longer open, even if the device is off. An app that is open but offline closes them after a few minutes. This does not cover what was already copied, photographed or saved outside the app, or the use of a modified app. The admin also decides whether employees can delete their own messages.',
    ],
    where: 'Encrypted files are stored by Cloudflare (R2 service), in storage restricted to the European Union. Only our server talks to that storage, so Cloudflare does not see from there your IP address or who you are; it does record when each encrypted block was saved. Calls go through a relay of our own, on Fly.io in Frankfurt: it needs the IP addresses of the two sides while the call lasts, does not record them and cannot listen. Cloudflare is certified under the EU-US Data Privacy Framework and also applies the standard contractual clauses.',
    termsFiles: { key: 'files', title: 'Files and limits', paragraphs: [
      'Photos, videos, voice messages and files have size limits and, for personal accounts, a monthly amount. The app tells you what they are. We may change them to keep the service working and, if space runs out, sending files may be paused.',
      'Palacans is not an archive: keep your own copy of the files that matter to you. Files from personal accounts are kept for at least 30 days; if we change this period, the change applies only to files sent afterwards.',
    ] },
    termsCompany: 'The space for files is the one included in the licence. When the licence ends the company can no longer open its chats, and its files are deleted after 60 days: it must save the ones it needs before the licence ends. Removing a person from a department takes away their access inside Palacans, but cannot erase what they already copied or saved elsewhere.',
  },
  it: {
    collect: 'le foto, i video, i messaggi vocali e i file che invii, cifrati, per il tempo indicato più sotto;',
    files: { key: 'files', title: 'Foto, video e file', paragraphs: [
      "Foto, video, messaggi vocali e documenti si cifrano sul tuo dispositivo, ognuno con una chiave diversa che viaggia solo dentro il messaggio cifrato. Il server riceve blocchi illeggibili: non può sapere cosa contengono né come si chiamano, e non registra chi li ha inviati né in quale chat. Conserva una grandezza approssimativa e, per i file di un'azienda, a quale azienda appartengono.",
      "Prima di inviare una foto o un video, l'app toglie la posizione, la data e i dati del telefono che contiene, anche quando scegli la qualità originale. Se non ci riesce, il file non parte. Gli altri documenti, come i PDF o i file Word, partono così come sono, con le informazioni che hanno dentro: può vederle solo chi li riceve.",
    ] },
    retention: [
      'i file inviati dagli account personali restano sul server per almeno 30 giorni; dopo restano finché c\'è posto e, quando serve spazio, si cancellano per primi i più vecchi. In una chat con il timer si cancellano al più tardi dopo circa 30 giorni;',
      "i file di un'azienda restano finché non vengono eliminati e, quando la licenza finisce, per altri 60 giorni; poi vengono cancellati;",
      'quando elimini un messaggio per tutti, il server cancella la sua copia e i suoi file; nelle chat aziendali resta solo la scritta “Messaggio eliminato”. Chi lo aveva già letto, copiato o salvato può averlo ancora;',
      'un messaggio si può modificare entro 24 ore: la modifica è un nuovo messaggio cifrato e la versione di prima non viene cancellata;',
      'ciò che viene cancellato dal server può restare per un tempo limitato nelle copie di sicurezza del database, sempre cifrato, finché non vengono sostituite;',
    ],
    account: " I file non portano il nome di chi li ha inviati: dopo che hai eliminato l'account seguono le durate indicate sopra.",
    company: [
      "Le chat aziendali si aprono con due mezze chiavi: una resta sul dispositivo della persona, l'altra il server la dà solo a chi può leggere quella chat in quel momento. La metà del server, da sola, non apre niente. Per questo le chat aziendali si leggono solo con una connessione a internet.",
      "Quando una persona viene tolta da un reparto o spostata, l'amministratore sceglie se lasciarle i vecchi messaggi in sola lettura o toglierle subito l'accesso. Nel secondo caso il server distrugge la sua metà, e i messaggi sul dispositivo e nel backup di quella persona non si aprono più, anche se il dispositivo è spento. Un'app aperta ma senza internet li chiude dopo qualche minuto. Questo non riguarda ciò che è già stato copiato, fotografato o salvato fuori dall'app, né l'uso di un'app modificata. L'amministratore decide anche se i dipendenti possono eliminare i propri messaggi.",
    ],
    where: "I file cifrati sono conservati da Cloudflare (servizio R2), in un archivio limitato all'Unione europea. Con quell'archivio parla solo il nostro server, quindi da lì Cloudflare non vede il tuo indirizzo IP né chi sei; registra però quando ogni blocco cifrato è stato salvato. Le chiamate passano da un inoltro nostro, su Fly.io a Francoforte: usa gli indirizzi IP delle due parti finché dura la chiamata, non li registra e non può ascoltare. Cloudflare aderisce al Data Privacy Framework UE-USA e applica anche le clausole contrattuali standard.",
    termsFiles: { key: 'files', title: 'File e limiti', paragraphs: [
      "Foto, video, messaggi vocali e file hanno limiti di grandezza e, per gli account personali, una quantità al mese. L'app ti dice quali sono. Possiamo cambiarli per far funzionare il servizio e, se lo spazio finisce, l'invio dei file può essere sospeso.",
      'Palacans non è un archivio: conserva una tua copia dei file importanti. I file degli account personali restano per almeno 30 giorni; se cambiamo questa durata, il cambiamento vale solo per i file inviati dopo.',
    ] },
    termsCompany: "Lo spazio per i file è quello compreso nella licenza. Quando la licenza finisce l'azienda non può più aprire le sue chat e dopo 60 giorni i suoi file vengono cancellati: deve salvare quelli che le servono prima della fine della licenza. Togliere una persona da un reparto le toglie l'accesso dentro Palacans, ma non può cancellare ciò che ha già copiato o salvato altrove.",
  },
  fr: {
    collect: 'les photos, vidéos, messages vocaux et fichiers que tu envoies, chiffrés, pendant la durée indiquée plus bas ;',
    files: { key: 'files', title: 'Photos, vidéos et fichiers', paragraphs: [
      "Les photos, vidéos, messages vocaux et documents sont chiffrés sur ton appareil, chacun avec sa propre clé, qui voyage uniquement dans le message chiffré. Le serveur reçoit des blocs illisibles : il ne peut pas savoir ce qu'ils contiennent ni comment ils s'appellent, et n'enregistre pas qui les a envoyés ni dans quelle discussion. Il garde une taille approximative et, pour les fichiers d'une entreprise, à quelle entreprise ils appartiennent.",
      "Avant d'envoyer une photo ou une vidéo, l'application retire la position, la date et les données du téléphone qu'elle contient, même si tu choisis la qualité d'origine. Si elle n'y parvient pas, le fichier n'est pas envoyé. Les autres documents, comme les PDF ou les fichiers Word, partent tels quels, avec les informations qu'ils contiennent : seules les personnes qui les reçoivent peuvent les voir.",
    ] },
    retention: [
      "les fichiers envoyés depuis un compte personnel restent sur le serveur au moins 30 jours ; ensuite ils restent tant qu'il y a de la place et, si l'espace manque, les plus anciens sont supprimés en premier. Dans une discussion avec minuteur, ils sont supprimés au plus tard après environ 30 jours ;",
      "les fichiers d'une entreprise restent jusqu'à leur suppression et, à la fin de la licence, encore 60 jours ; ils sont ensuite supprimés ;",
      "quand tu supprimes un message pour tous, le serveur supprime sa copie et ses fichiers ; dans les discussions d'entreprise, seule reste la mention « Message supprimé ». Une personne qui l'avait déjà lu, copié ou enregistré peut encore l'avoir ;",
      "un message peut être modifié dans les 24 heures : la modification est un nouveau message chiffré et la version précédente n'est pas effacée ;",
      "ce qui est supprimé du serveur peut rester pendant un temps limité dans les copies de sécurité de la base de données, toujours chiffré, jusqu'à leur remplacement ;",
    ],
    account: " Les fichiers ne portent pas le nom de la personne qui les a envoyés : après la suppression de ton compte, ils suivent les durées indiquées ci-dessus.",
    company: [
      "Les discussions d'entreprise s'ouvrent avec deux moitiés de clé : l'une reste sur l'appareil de la personne, l'autre n'est donnée par le serveur qu'aux personnes qui peuvent lire cette discussion à ce moment-là. La moitié du serveur, seule, n'ouvre rien. C'est pourquoi les discussions d'entreprise ne se lisent qu'avec une connexion internet.",
      "Quand une personne est retirée d'un service ou déplacée, l'administrateur choisit de lui laisser les anciens messages en lecture seule ou de lui retirer l'accès immédiatement. Dans le second cas, le serveur détruit sa moitié, et les messages présents sur l'appareil et dans la sauvegarde de cette personne ne s'ouvrent plus, même si l'appareil est éteint. Une application ouverte mais sans internet les ferme après quelques minutes. Cela ne concerne pas ce qui a déjà été copié, photographié ou enregistré hors de l'application, ni l'usage d'une application modifiée. L'administrateur décide aussi si les employés peuvent supprimer leurs propres messages.",
    ],
    where: "Les fichiers chiffrés sont conservés par Cloudflare (service R2), dans un stockage limité à l'Union européenne. Seul notre serveur communique avec ce stockage : Cloudflare n'y voit donc ni ton adresse IP ni qui tu es ; il enregistre toutefois quand chaque bloc chiffré a été sauvegardé. Les appels passent par notre propre relais, chez Fly.io à Francfort : il utilise les adresses IP des deux côtés pendant l'appel, ne les enregistre pas et ne peut pas écouter. Cloudflare est certifié dans le cadre du Data Privacy Framework UE-États-Unis et applique aussi les clauses contractuelles types.",
    termsFiles: { key: 'files', title: 'Fichiers et limites', paragraphs: [
      "Les photos, vidéos, messages vocaux et fichiers ont des limites de taille et, pour les comptes personnels, une quantité par mois. L'application te les indique. Nous pouvons les modifier pour assurer le fonctionnement du service et, si l'espace vient à manquer, l'envoi de fichiers peut être suspendu.",
      "Palacans n'est pas un service d'archivage : garde ta propre copie des fichiers importants. Les fichiers des comptes personnels sont conservés au moins 30 jours ; si nous changeons cette durée, le changement ne vaut que pour les fichiers envoyés ensuite.",
    ] },
    termsCompany: "L'espace pour les fichiers est celui prévu par la licence. À la fin de la licence, l'entreprise ne peut plus ouvrir ses discussions et ses fichiers sont supprimés après 60 jours : elle doit enregistrer ceux dont elle a besoin avant la fin de la licence. Retirer une personne d'un service lui retire l'accès dans Palacans, mais ne peut pas effacer ce qu'elle a déjà copié ou enregistré ailleurs.",
  },
  es: {
    collect: 'las fotos, los vídeos, los mensajes de voz y los archivos que envías, cifrados, durante el tiempo indicado más abajo;',
    files: { key: 'files', title: 'Fotos, vídeos y archivos', paragraphs: [
      'Las fotos, los vídeos, los mensajes de voz y los documentos se cifran en tu dispositivo, cada uno con su propia clave, que viaja solo dentro del mensaje cifrado. El servidor recibe bloques ilegibles: no puede saber qué contienen ni cómo se llaman, y no registra quién los envió ni en qué chat. Guarda un tamaño aproximado y, en los archivos de una empresa, a qué empresa pertenecen.',
      'Antes de enviar una foto o un vídeo, la aplicación elimina la ubicación, la fecha y los datos del teléfono que contiene, también cuando eliges la calidad original. Si no puede, el archivo no se envía. Los demás documentos, como los PDF o los archivos de Word, salen tal como están, con la información que llevan dentro: solo pueden verla quienes los reciben.',
    ] },
    retention: [
      'los archivos enviados desde cuentas personales se quedan en el servidor al menos 30 días; después se quedan mientras haya sitio y, cuando hace falta espacio, se borran primero los más antiguos. En un chat con temporizador se borran como muy tarde después de unos 30 días;',
      'los archivos de una empresa se quedan hasta que se borran y, cuando termina la licencia, otros 60 días; luego se eliminan;',
      'cuando eliminas un mensaje para todos, el servidor borra su copia y sus archivos; en los chats de empresa solo queda el texto «Mensaje eliminado». Quien ya lo había leído, copiado o guardado puede seguir teniéndolo;',
      'un mensaje se puede editar durante 24 horas: la edición es un nuevo mensaje cifrado y la versión anterior no se borra;',
      'lo que se borra del servidor puede quedar durante un tiempo limitado en las copias de seguridad de la base de datos, siempre cifrado, hasta que se sustituyen;',
    ],
    account: ' Los archivos no llevan el nombre de quien los envió: después de eliminar tu cuenta siguen los plazos indicados arriba.',
    company: [
      'Los chats de empresa se abren con dos mitades de clave: una se queda en el dispositivo de la persona y la otra el servidor la da solo a quien puede leer ese chat en ese momento. La mitad del servidor, por sí sola, no abre nada. Por eso los chats de empresa solo se leen con conexión a internet.',
      'Cuando se quita a una persona de un departamento o se la cambia a otro, el administrador elige si le deja los mensajes anteriores en solo lectura o le retira el acceso al instante. En el segundo caso el servidor destruye su mitad, y los mensajes del dispositivo y de la copia de seguridad de esa persona dejan de abrirse, aunque el dispositivo esté apagado. Una aplicación abierta pero sin internet los cierra después de unos minutos. Esto no afecta a lo que ya se haya copiado, fotografiado o guardado fuera de la aplicación, ni al uso de una aplicación modificada. El administrador también decide si los empleados pueden eliminar sus propios mensajes.',
    ],
    where: 'Los archivos cifrados los guarda Cloudflare (servicio R2), en un almacenamiento limitado a la Unión Europea. Con ese almacenamiento solo habla nuestro servidor, así que Cloudflare no ve ahí tu dirección IP ni quién eres; sí registra cuándo se guardó cada bloque cifrado. Las llamadas pasan por un retransmisor nuestro, en Fly.io en Fráncfort: usa las direcciones IP de las dos partes mientras dura la llamada, no las registra y no puede escuchar. Cloudflare está certificado en el Marco de Privacidad de Datos UE-EE. UU. y aplica también las cláusulas contractuales tipo.',
    termsFiles: { key: 'files', title: 'Archivos y límites', paragraphs: [
      'Las fotos, los vídeos, los mensajes de voz y los archivos tienen límites de tamaño y, en las cuentas personales, una cantidad al mes. La aplicación te dice cuáles son. Podemos cambiarlos para que el servicio funcione y, si se acaba el espacio, el envío de archivos puede suspenderse.',
      'Palacans no es un servicio de archivo: guarda tu propia copia de los archivos importantes. Los archivos de las cuentas personales se conservan al menos 30 días; si cambiamos este plazo, el cambio vale solo para los archivos enviados después.',
    ] },
    termsCompany: 'El espacio para archivos es el incluido en la licencia. Cuando la licencia termina, la empresa ya no puede abrir sus chats y sus archivos se borran después de 60 días: debe guardar los que necesite antes de que termine la licencia. Quitar a una persona de un departamento le retira el acceso dentro de Palacans, pero no puede borrar lo que ya haya copiado o guardado en otro sitio.',
  },
  de: {
    collect: 'die Fotos, Videos, Sprachnachrichten und Dateien, die du sendest, verschlüsselt und für die unten genannte Dauer;',
    files: { key: 'files', title: 'Fotos, Videos und Dateien', paragraphs: [
      'Fotos, Videos, Sprachnachrichten und Dokumente werden auf deinem Gerät verschlüsselt, jede Datei mit einem eigenen Schlüssel, der nur in der verschlüsselten Nachricht mitreist. Der Server erhält unlesbare Blöcke: Er kann nicht wissen, was sie enthalten oder wie sie heißen, und speichert nicht, wer sie gesendet hat oder in welchem Chat. Er behält eine ungefähre Größe und bei Dateien eines Unternehmens, zu welchem Unternehmen sie gehören.',
      'Vor dem Senden entfernt die App aus Fotos und Videos den Standort, das Datum und die Telefondaten, auch wenn du die Originalqualität wählst. Gelingt das nicht, wird die Datei nicht gesendet. Andere Dokumente wie PDF- oder Word-Dateien gehen unverändert hinaus, mit den Informationen, die darin stehen: Nur wer sie erhält, kann diese sehen.',
    ] },
    retention: [
      'Dateien aus privaten Konten bleiben mindestens 30 Tage auf dem Server; danach bleiben sie, solange Platz ist, und wenn Speicher gebraucht wird, werden zuerst die ältesten gelöscht. In einem Chat mit Timer werden sie spätestens nach etwa 30 Tagen gelöscht;',
      'Dateien eines Unternehmens bleiben, bis sie gelöscht werden, und nach dem Ende der Lizenz noch 60 Tage; danach werden sie gelöscht;',
      'wenn du eine Nachricht für alle löschst, löscht der Server seine Kopie und ihre Dateien; in Firmenchats bleibt nur der Hinweis „Nachricht gelöscht“. Wer sie bereits gelesen, kopiert oder gespeichert hat, kann sie noch haben;',
      'eine Nachricht kann innerhalb von 24 Stunden bearbeitet werden: Die Bearbeitung ist eine neue verschlüsselte Nachricht, und die frühere Fassung wird nicht gelöscht;',
      'was vom Server gelöscht wird, kann für begrenzte Zeit in den Sicherungskopien der Datenbank bleiben, weiterhin verschlüsselt, bis sie ersetzt werden;',
    ],
    account: ' Dateien tragen nicht den Namen der Person, die sie gesendet hat: Nach dem Löschen deines Kontos gelten für sie die oben genannten Zeiten.',
    company: [
      'Firmenchats öffnen sich mit zwei Schlüsselhälften: Eine bleibt auf dem Gerät der Person, die andere gibt der Server nur denen, die diesen Chat in diesem Moment lesen dürfen. Die Hälfte des Servers öffnet allein nichts. Deshalb lassen sich Firmenchats nur mit Internetverbindung lesen.',
      'Wird eine Person aus einer Abteilung entfernt oder verschoben, entscheidet der Admin, ob sie frühere Nachrichten schreibgeschützt behält oder den Zugriff sofort verliert. Im zweiten Fall vernichtet der Server seine Hälfte, und die Nachrichten auf dem Gerät und im Backup dieser Person öffnen sich nicht mehr, auch wenn das Gerät ausgeschaltet ist. Eine geöffnete App ohne Internet schließt sie nach einigen Minuten. Das gilt nicht für das, was bereits kopiert, fotografiert oder außerhalb der App gespeichert wurde, und nicht bei einer veränderten App. Der Admin entscheidet auch, ob Mitarbeitende ihre eigenen Nachrichten löschen können.',
    ],
    where: 'Die verschlüsselten Dateien speichert Cloudflare (Dienst R2) in einem auf die Europäische Union beschränkten Speicher. Mit diesem Speicher spricht nur unser Server, daher sieht Cloudflare dort weder deine IP-Adresse noch, wer du bist; er erfasst aber, wann jeder verschlüsselte Block gespeichert wurde. Anrufe laufen über unser eigenes Relay bei Fly.io in Frankfurt: Es verwendet die IP-Adressen beider Seiten, solange der Anruf dauert, speichert sie nicht und kann nicht mithören. Cloudflare ist nach dem EU-US Data Privacy Framework zertifiziert und wendet auch die Standardvertragsklauseln an.',
    termsFiles: { key: 'files', title: 'Dateien und Grenzen', paragraphs: [
      'Für Fotos, Videos, Sprachnachrichten und Dateien gelten Größengrenzen und bei privaten Konten eine Menge pro Monat. Die App nennt sie dir. Wir können sie ändern, damit der Dienst funktioniert, und wenn der Speicher voll ist, kann das Senden von Dateien pausieren.',
      'Palacans ist kein Archiv: Behalte eine eigene Kopie der Dateien, die dir wichtig sind. Dateien aus privaten Konten bleiben mindestens 30 Tage; wenn wir diese Dauer ändern, gilt die Änderung nur für danach gesendete Dateien.',
    ] },
    termsCompany: 'Der Speicher für Dateien ist der in der Lizenz enthaltene. Endet die Lizenz, kann das Unternehmen seine Chats nicht mehr öffnen, und seine Dateien werden nach 60 Tagen gelöscht: Es muss die benötigten Dateien vor dem Ende der Lizenz sichern. Wird eine Person aus einer Abteilung entfernt, verliert sie den Zugriff in Palacans; was sie bereits kopiert oder anderswo gespeichert hat, lässt sich dadurch nicht löschen.',
  },
};

/** Mette le aggiunte di una lingua dentro i suoi testi (una volta sola, all'avvio). */
export function aggiungiFile(testi, a) {
  const p = (k) => testi.privacy.sections.find((s) => s.key === k);
  p('collect').items.splice(3, 0, a.collect);
  p('company').paragraphs.splice(1, 0, ...a.company);
  testi.privacy.sections.splice(testi.privacy.sections.indexOf(p('company')), 0, a.files);
  p('retention').items.splice(2, 0, ...a.retention);
  p('retention').items.push(p('retention').items.pop() + a.account);
  p('where').paragraphs.push(a.where);
  const t = testi.terms.sections;
  t.splice(t.findIndex((s) => s.key === 'content') + 1, 0, a.termsFiles);
  t.find((s) => s.key === 'companies').paragraphs.push(a.termsCompany);
}
