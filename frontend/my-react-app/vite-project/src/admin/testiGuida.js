// src/admin/testiGuida.js  [palacan-guida1]
//
// Palacans - Guida dell'Amministrazione, nelle cinque lingue dell'app (inglese per impostazione predefinita).
// I nomi di schede e pulsanti NON sono scritti qui: [[chiave]] si sostituisce con il testo dell'app (i18next), cosi'
// la guida dice sempre esattamente quello che l'amministratore vede, in ogni lingua.

export const SEZIONI = ['inizio', 'reparti', 'persone', 'ruoli', 'ospiti', 'sessioni', 'registro', 'licenza', 'chiave', 'riservatezza'];

const en = {
  titolo: 'Guide',
  intro: 'Everything you can do in Administration, step by step. Tap a topic to open it.',
  sezioni: {
    inizio: { titolo: 'First steps', passi: [
      'Open Administration with the Manage button: on the left on a computer, at the bottom on a phone.',
      'Create the departments in [[admin.app.tabs.rooms]].',
      'Add the people in [[admin.app.tabs.users]] and choose their departments.',
      'If someone needs extra powers, create a role in [[admin.app.tabs.roles]] and assign it in [[admin.app.tabs.users]].',
      'If your licence includes them, invite people from outside in [[admin.app.tabs.guests]].',
    ] },
    reparti: { titolo: 'Departments', passi: [
      'In [[admin.app.tabs.rooms]] write the name in “[[dashboard.admin_panel.room_name_placeholder]]” and press “[[dashboard.admin_panel.create_room_button]]”.',
      'Select a department in the list to see its members.',
      'To add someone, write their name in “[[admin.room_detail.add_member_placeholder]]” and press “[[admin.room_detail.add_member_button]]”.',
      'Next to each member you can give a local role (“[[admin.room_detail.assign_button]]”) or mute them in that department (“[[admin.room_detail.mute_button]]”).',
      'The status of a department can be [[admin.room_detail.status_active]], [[admin.room_detail.status_archived]] or [[admin.room_detail.status_locked]].',
    ], nota: 'Everyone in a department sees its conversation; the administrator reads it only if they are a member too.' },
    persone: { titolo: 'People', passi: [
      'In [[admin.app.tabs.users]] fill in “[[dashboard.admin_panel.username_placeholder]]” and press “[[dashboard.admin_panel.add_person_button]]”: the app creates the temporary password and shows it to you once.',
      'Choose the departments and press “[[dashboard.admin_panel.add_person_button]]”.',
      'Give the temporary password to the person privately, never in the same message as the username. At the first sign-in they must choose a new password, and until then they cannot do anything else.',
      'Select a person to choose their role, “[[admin.users_table.block_user_button]]” or “[[admin.users_table.reset_password_button]]” (the new temporary password is shown only once).',
    ], nota: 'Each active person uses a seat of the licence; blocking a person frees their seat.' },
    ruoli: { titolo: 'Roles and permissions', passi: [
      'In [[admin.app.tabs.roles]] press “[[admin.roles_panel.new_button]]”, write the name and choose the scope: “[[admin.roles_panel.scope_global]]” for the whole company or “[[admin.roles_panel.scope_room]]” inside a department.',
      'Tick the permissions and press “[[admin.roles_panel.save_button]]”.',
      'Assign a global role in [[admin.app.tabs.users]], a local role in [[admin.app.tabs.rooms]].',
      'Example: a “Recruiter” role with “[[admin.permissions_matrix.desc_users_invite]]” lets that person invite guests without being an administrator.',
    ], nota: 'System roles cannot be changed. A role that is in use cannot be deleted: assign another one first.' },
    ospiti: { titolo: 'Guests', passi: [
      'In [[admin.app.tabs.guests]] you see how many conversations with guests your licence allows.',
      'Choose how long the conversation lasts (minutes, hours or days) and create the link: copy it right away, it is shown only once.',
      'Send the link only to your guest: it works once. The time starts when the guest joins, with their personal Palacans account.',
      'While it is in progress you can extend it, add a colleague or end it now: the guest is removed at once and the people from the company keep the conversation read-only.',
    ], nota: 'Palacans does not know who the guest is: they join with a one-time code, not with their account.' },
    sessioni: { titolo: 'Sessions and devices', passi: [
      'In [[admin.app.tabs.sessions]] choose a person to see where they are signed in.',
      '“[[admin.sessions_panel.terminate_button]]” signs out one device, “[[admin.sessions_panel.terminate_all_button]]” all of them, “[[admin.sessions_panel.force_relogin_button]]” asks the person to sign in again.',
    ], nota: 'Useful if a phone is lost. When someone leaves the company, also block them in [[admin.app.tabs.users]].' },
    registro: { titolo: 'Action log', passi: [
      '[[admin.app.tabs.audit]] lists what administrators did: roles created or changed, people blocked or unblocked, passwords reset, sessions terminated.',
    ], nota: 'The server stores no times and no names: the details open only with the company key, on your devices.' },
    licenza: { titolo: 'Seats and licence', passi: [
      'At the top of [[admin.app.tabs.dashboard]] you see the seats in use and until when the licence is valid (until 23:59 of the last day). In the last 30 days a reminder appears.',
      'When the licence expires the company stops: nobody can use it until it is renewed. Nothing is deleted.',
      'To add seats, renew the licence or enable guests, contact Palacans.',
    ] },
    chiave: { titolo: 'Company key', passi: [
      'The names of departments, conversations and roles are encrypted with a company key that only the company\'s devices have.',
      'Each new person receives the key automatically from an administrator\'s device: keep Palacans open on at least one administrator device, so that new people see the names.',
    ] },
    riservatezza: { titolo: 'What the company can and cannot see', passi: [
      'Messages are end-to-end encrypted: like everyone else, the administrator reads only the conversations they are a member of.',
      'The administrator cannot read other people\'s chats, see their passwords or recover their keys, and the server does not record who wrote what.',
    ] },
  },
};

const it = {
  titolo: 'Guida',
  intro: "Tutto quello che puoi fare nell'Amministrazione, passo per passo. Tocca un argomento per aprirlo.",
  sezioni: {
    inizio: { titolo: 'Primi passi', passi: [
      "Apri l'Amministrazione con il pulsante Gestione: a sinistra dal computer, in basso dal telefono.",
      'Crea i reparti in [[admin.app.tabs.rooms]].',
      'Aggiungi le persone in [[admin.app.tabs.users]] e scegli i loro reparti.',
      'Se qualcuno deve poter fare di più, crea un ruolo in [[admin.app.tabs.roles]] e assegnalo in [[admin.app.tabs.users]].',
      'Se la licenza li prevede, invita persone esterne in [[admin.app.tabs.guests]].',
    ] },
    reparti: { titolo: 'Reparti', passi: [
      'In [[admin.app.tabs.rooms]] scrivi il nome in “[[dashboard.admin_panel.room_name_placeholder]]” e premi “[[dashboard.admin_panel.create_room_button]]”.',
      "Seleziona un reparto nell'elenco per vederne i membri.",
      'Per aggiungere qualcuno, scrivi il suo nome in “[[admin.room_detail.add_member_placeholder]]” e premi “[[admin.room_detail.add_member_button]]”.',
      'Accanto a ogni membro puoi dare un ruolo locale (“[[admin.room_detail.assign_button]]”) o silenziarlo in quel reparto (“[[admin.room_detail.mute_button]]”).',
      'Lo stato di un reparto può essere [[admin.room_detail.status_active]], [[admin.room_detail.status_archived]] o [[admin.room_detail.status_locked]].',
    ], nota: "Chi è in un reparto ne vede la conversazione; l'amministratore la legge solo se ne fa parte anche lui." },
    persone: { titolo: 'Persone', passi: [
      "In [[admin.app.tabs.users]] compila “[[dashboard.admin_panel.username_placeholder]]” e premi “[[dashboard.admin_panel.add_person_button]]”: l'app crea la password provvisoria e te la mostra una volta.",
      'Scegli i reparti e premi “[[dashboard.admin_panel.add_person_button]]”.',
      'Dai la password provvisoria alla persona in privato, mai nello stesso messaggio del nome utente. Al primo accesso dovrà sceglierne una nuova, e fino ad allora non potrà fare altro.',
      'Seleziona una persona per sceglierne il ruolo, “[[admin.users_table.block_user_button]]” o “[[admin.users_table.reset_password_button]]” (la nuova password provvisoria si vede una volta sola).',
    ], nota: 'Ogni persona attiva occupa un posto della licenza; bloccare una persona libera il suo posto.' },
    ruoli: { titolo: 'Ruoli e permessi', passi: [
      "In [[admin.app.tabs.roles]] premi “[[admin.roles_panel.new_button]]”, scrivi il nome e scegli l'ambito: “[[admin.roles_panel.scope_global]]” per tutta l'azienda o “[[admin.roles_panel.scope_room]]” dentro un reparto.",
      'Spunta i permessi e premi “[[admin.roles_panel.save_button]]”.',
      'Un ruolo globale si assegna in [[admin.app.tabs.users]], un ruolo locale in [[admin.app.tabs.rooms]].',
      "Esempio: un ruolo “Recruiter” con “[[admin.permissions_matrix.desc_users_invite]]” permette a quella persona di invitare ospiti senza essere amministratore.",
    ], nota: "I ruoli di sistema non si modificano. Un ruolo in uso non si può eliminare: prima assegnane un altro." },
    ospiti: { titolo: 'Ospiti', passi: [
      'In [[admin.app.tabs.guests]] vedi quante conversazioni con ospiti prevede la licenza.',
      'Scegli quanto dura la conversazione (minuti, ore o giorni) e crea il link: copialo subito, si vede una volta sola.',
      "Manda il link solo al tuo ospite: vale una volta. Il tempo parte quando l'ospite entra, con il suo account Palacans personale.",
      "Mentre è in corso puoi prolungarla, aggiungere un collega o terminarla subito: l'ospite esce all'istante e alle persone dell'azienda la conversazione resta in sola lettura.",
    ], nota: "Palacans non sa chi è l'ospite: entra con un codice usa e getta, non con il suo account." },
    sessioni: { titolo: 'Sessioni e dispositivi', passi: [
      'In [[admin.app.tabs.sessions]] scegli una persona per vedere dove ha fatto l\'accesso.',
      '“[[admin.sessions_panel.terminate_button]]” scollega un dispositivo, “[[admin.sessions_panel.terminate_all_button]]” tutti, “[[admin.sessions_panel.force_relogin_button]]” chiede alla persona di accedere di nuovo.',
    ], nota: "Utile se si perde un telefono. Quando qualcuno lascia l'azienda, bloccalo anche in [[admin.app.tabs.users]]." },
    registro: { titolo: 'Registro delle azioni', passi: [
      '[[admin.app.tabs.audit]] elenca quello che hanno fatto gli amministratori: ruoli creati o modificati, persone bloccate o sbloccate, password reimpostate, sessioni chiuse.',
    ], nota: "Il server non conserva né orari né nomi: i dettagli si aprono solo con la chiave dell'azienda, sui vostri dispositivi." },
    licenza: { titolo: 'Posti e licenza', passi: [
      'In cima a [[admin.app.tabs.dashboard]] vedi i posti usati e fino a quando vale la licenza (fino alle 23:59 dell\'ultimo giorno). Negli ultimi 30 giorni compare un promemoria.',
      "Quando la licenza scade l'azienda si ferma: nessuno può usarla finché non viene rinnovata. Non si cancella niente.",
      'Per aggiungere posti, rinnovare la licenza o attivare gli ospiti, contatta Palacans.',
    ] },
    chiave: { titolo: "Chiave dell'azienda", passi: [
      "I nomi di reparti, conversazioni e ruoli sono cifrati con una chiave dell'azienda che hanno solo i dispositivi dell'azienda.",
      'Ogni persona nuova riceve la chiave da sola, dal dispositivo di un amministratore: tieni Palacans aperto su almeno un dispositivo di un amministratore, così le persone nuove vedono i nomi.',
    ] },
    riservatezza: { titolo: "Cosa può vedere l'azienda e cosa no", passi: [
      "I messaggi sono cifrati end-to-end: come chiunque, l'amministratore legge solo le conversazioni di cui fa parte.",
      "L'amministratore non può leggere le chat degli altri, vedere le loro password o recuperare le loro chiavi, e il server non registra chi ha scritto cosa.",
    ] },
  },
};

const fr = {
  titolo: 'Guide',
  intro: "Tout ce que vous pouvez faire dans l'Administration, étape par étape. Touchez un sujet pour l'ouvrir.",
  sezioni: {
    inizio: { titolo: 'Premiers pas', passi: [
      "Ouvrez l'Administration avec le bouton Gestion\u00a0: à gauche sur ordinateur, en bas sur téléphone.",
      'Créez les services dans [[admin.app.tabs.rooms]].',
      'Ajoutez les personnes dans [[admin.app.tabs.users]] et choisissez leurs services.',
      "Si quelqu'un a besoin de plus de droits, créez un rôle dans [[admin.app.tabs.roles]] et attribuez-le dans [[admin.app.tabs.users]].",
      "Si votre licence les inclut, invitez des personnes extérieures dans [[admin.app.tabs.guests]].",
    ] },
    reparti: { titolo: 'Services', passi: [
      'Dans [[admin.app.tabs.rooms]], écrivez le nom dans «\u00a0[[dashboard.admin_panel.room_name_placeholder]]\u00a0» et appuyez sur «\u00a0[[dashboard.admin_panel.create_room_button]]\u00a0».',
      'Sélectionnez un service dans la liste pour voir ses membres.',
      "Pour ajouter quelqu'un, écrivez son nom dans «\u00a0[[admin.room_detail.add_member_placeholder]]\u00a0» et appuyez sur «\u00a0[[admin.room_detail.add_member_button]]\u00a0».",
      'À côté de chaque membre, vous pouvez donner un rôle local («\u00a0[[admin.room_detail.assign_button]]\u00a0») ou le rendre muet dans ce service («\u00a0[[admin.room_detail.mute_button]]\u00a0»).',
      "L'état d'un service peut être [[admin.room_detail.status_active]], [[admin.room_detail.status_archived]] ou [[admin.room_detail.status_locked]].",
    ], nota: "Les membres d'un service voient sa conversation\u00a0; l'administrateur ne la lit que s'il en fait aussi partie." },
    persone: { titolo: 'Personnes', passi: [
      "Dans [[admin.app.tabs.users]], remplissez «\u00a0[[dashboard.admin_panel.username_placeholder]]\u00a0» et appuyez sur «\u00a0[[dashboard.admin_panel.add_person_button]]\u00a0»\u00a0: l'application crée le mot de passe temporaire et vous le montre une fois.",
      'Choisissez les services et appuyez sur «\u00a0[[dashboard.admin_panel.add_person_button]]\u00a0».',
      "Donnez le mot de passe temporaire à la personne en privé, jamais dans le même message que le nom d'utilisateur. À sa première connexion, elle devra en choisir un nouveau et ne pourra rien faire d'autre avant.",
      'Sélectionnez une personne pour choisir son rôle, «\u00a0[[admin.users_table.block_user_button]]\u00a0» ou «\u00a0[[admin.users_table.reset_password_button]]\u00a0» (le nouveau mot de passe temporaire ne s\'affiche qu\'une fois).',
    ], nota: 'Chaque personne active occupe une place de la licence\u00a0; bloquer une personne libère sa place.' },
    ruoli: { titolo: 'Rôles et autorisations', passi: [
      "Dans [[admin.app.tabs.roles]], appuyez sur «\u00a0[[admin.roles_panel.new_button]]\u00a0», écrivez le nom et choisissez la portée\u00a0: «\u00a0[[admin.roles_panel.scope_global]]\u00a0» pour toute l'entreprise ou «\u00a0[[admin.roles_panel.scope_room]]\u00a0» dans un service.",
      'Cochez les autorisations et appuyez sur «\u00a0[[admin.roles_panel.save_button]]\u00a0».',
      'Un rôle global s\'attribue dans [[admin.app.tabs.users]], un rôle local dans [[admin.app.tabs.rooms]].',
      "Exemple\u00a0: un rôle «\u00a0Recruteur\u00a0» avec «\u00a0[[admin.permissions_matrix.desc_users_invite]]\u00a0» permet à cette personne d'inviter des invités sans être administrateur.",
    ], nota: "Les rôles système ne se modifient pas. Un rôle utilisé ne peut pas être supprimé\u00a0: attribuez-en d'abord un autre." },
    ospiti: { titolo: 'Invités', passi: [
      'Dans [[admin.app.tabs.guests]], vous voyez combien de conversations avec des invités votre licence permet.',
      "Choisissez la durée de la conversation (minutes, heures ou jours) et créez le lien\u00a0: copiez-le tout de suite, il ne s'affiche qu'une fois.",
      "Envoyez le lien uniquement à votre invité\u00a0: il ne fonctionne qu'une fois. Le temps commence quand l'invité entre, avec son compte Palacans personnel.",
      "Pendant la conversation, vous pouvez la prolonger, ajouter un collègue ou la terminer tout de suite\u00a0: l'invité est retiré immédiatement et les personnes de l'entreprise la gardent en lecture seule.",
    ], nota: "Palacans ne sait pas qui est l'invité\u00a0: il entre avec un code à usage unique, pas avec son compte." },
    sessioni: { titolo: 'Sessions et appareils', passi: [
      'Dans [[admin.app.tabs.sessions]], choisissez une personne pour voir où elle est connectée.',
      '«\u00a0[[admin.sessions_panel.terminate_button]]\u00a0» déconnecte un appareil, «\u00a0[[admin.sessions_panel.terminate_all_button]]\u00a0» tous, «\u00a0[[admin.sessions_panel.force_relogin_button]]\u00a0» demande à la personne de se reconnecter.',
    ], nota: "Utile en cas de téléphone perdu. Quand quelqu'un quitte l'entreprise, bloquez-le aussi dans [[admin.app.tabs.users]]." },
    registro: { titolo: 'Journal des actions', passi: [
      "[[admin.app.tabs.audit]] liste ce qu'ont fait les administrateurs\u00a0: rôles créés ou modifiés, personnes bloquées ou débloquées, mots de passe réinitialisés, sessions fermées.",
    ], nota: "Le serveur ne conserve ni heures ni noms\u00a0: les détails ne s'ouvrent qu'avec la clé de l'entreprise, sur vos appareils." },
    licenza: { titolo: 'Places et licence', passi: [
      "En haut de [[admin.app.tabs.dashboard]], vous voyez les places utilisées et jusqu'à quand la licence est valable (jusqu'à 23\u00a0h\u00a059 du dernier jour). Un rappel apparaît pendant les 30 derniers jours.",
      "Quand la licence expire, l'entreprise s'arrête\u00a0: personne ne peut l'utiliser avant son renouvellement. Rien n'est supprimé.",
      'Pour ajouter des places, renouveler la licence ou activer les invités, contactez Palacans.',
    ] },
    chiave: { titolo: "Clé de l'entreprise", passi: [
      "Les noms des services, conversations et rôles sont chiffrés avec une clé de l'entreprise que seuls ses appareils possèdent.",
      "Chaque nouvelle personne reçoit la clé automatiquement depuis l'appareil d'un administrateur\u00a0: gardez Palacans ouvert sur au moins un appareil d'administrateur pour que les nouvelles personnes voient les noms.",
    ] },
    riservatezza: { titolo: "Ce que l'entreprise peut voir ou non", passi: [
      "Les messages sont chiffrés de bout en bout\u00a0: comme tout le monde, l'administrateur ne lit que les conversations dont il fait partie.",
      "L'administrateur ne peut ni lire les discussions des autres, ni voir leurs mots de passe, ni récupérer leurs clés, et le serveur n'enregistre pas qui a écrit quoi.",
    ] },
  },
};

const es = {
  titolo: 'Guía',
  intro: 'Todo lo que puedes hacer en la Administración, paso a paso. Toca un tema para abrirlo.',
  sezioni: {
    inizio: { titolo: 'Primeros pasos', passi: [
      'Abre la Administración con el botón Gestión: a la izquierda en el ordenador, abajo en el teléfono.',
      'Crea los departamentos en [[admin.app.tabs.rooms]].',
      'Añade a las personas en [[admin.app.tabs.users]] y elige sus departamentos.',
      'Si alguien necesita más permisos, crea un rol en [[admin.app.tabs.roles]] y asígnalo en [[admin.app.tabs.users]].',
      'Si tu licencia los incluye, invita a personas externas en [[admin.app.tabs.guests]].',
    ] },
    reparti: { titolo: 'Departamentos', passi: [
      'En [[admin.app.tabs.rooms]] escribe el nombre en “[[dashboard.admin_panel.room_name_placeholder]]” y pulsa “[[dashboard.admin_panel.create_room_button]]”.',
      'Selecciona un departamento en la lista para ver sus miembros.',
      'Para añadir a alguien, escribe su nombre en “[[admin.room_detail.add_member_placeholder]]” y pulsa “[[admin.room_detail.add_member_button]]”.',
      'Junto a cada miembro puedes darle un rol local (“[[admin.room_detail.assign_button]]”) o silenciarlo en ese departamento (“[[admin.room_detail.mute_button]]”).',
      'El estado de un departamento puede ser [[admin.room_detail.status_active]], [[admin.room_detail.status_archived]] o [[admin.room_detail.status_locked]].',
    ], nota: 'Quien está en un departamento ve su conversación; el administrador solo la lee si también forma parte.' },
    persone: { titolo: 'Personas', passi: [
      'En [[admin.app.tabs.users]] rellena “[[dashboard.admin_panel.username_placeholder]]” y pulsa “[[dashboard.admin_panel.add_person_button]]”: la aplicación crea la contraseña provisional y te la muestra una vez.',
      'Elige los departamentos y pulsa “[[dashboard.admin_panel.add_person_button]]”.',
      'Da la contraseña temporal a la persona en privado, nunca en el mismo mensaje que el nombre de usuario. En su primer inicio de sesión deberá elegir una nueva y hasta entonces no podrá hacer nada más.',
      'Selecciona a una persona para elegir su rol, “[[admin.users_table.block_user_button]]” o “[[admin.users_table.reset_password_button]]” (la nueva contraseña temporal se muestra una sola vez).',
    ], nota: 'Cada persona activa ocupa una plaza de la licencia; bloquear a una persona libera su plaza.' },
    ruoli: { titolo: 'Roles y permisos', passi: [
      'En [[admin.app.tabs.roles]] pulsa “[[admin.roles_panel.new_button]]”, escribe el nombre y elige el alcance: “[[admin.roles_panel.scope_global]]” para toda la empresa o “[[admin.roles_panel.scope_room]]” dentro de un departamento.',
      'Marca los permisos y pulsa “[[admin.roles_panel.save_button]]”.',
      'Un rol global se asigna en [[admin.app.tabs.users]], un rol local en [[admin.app.tabs.rooms]].',
      'Ejemplo: un rol “Reclutador” con “[[admin.permissions_matrix.desc_users_invite]]” permite a esa persona invitar a invitados sin ser administrador.',
    ], nota: 'Los roles del sistema no se modifican. Un rol en uso no se puede borrar: primero asigna otro.' },
    ospiti: { titolo: 'Invitados', passi: [
      'En [[admin.app.tabs.guests]] ves cuántas conversaciones con invitados permite tu licencia.',
      'Elige cuánto dura la conversación (minutos, horas o días) y crea el enlace: cópialo enseguida, se muestra una sola vez.',
      'Envía el enlace solo a tu invitado: funciona una vez. El tiempo empieza cuando el invitado entra, con su cuenta personal de Palacans.',
      'Mientras está en curso puedes ampliarla, añadir a un compañero o terminarla ya: el invitado sale al instante y las personas de la empresa la conservan en solo lectura.',
    ], nota: 'Palacans no sabe quién es el invitado: entra con un código de un solo uso, no con su cuenta.' },
    sessioni: { titolo: 'Sesiones y dispositivos', passi: [
      'En [[admin.app.tabs.sessions]] elige a una persona para ver dónde ha iniciado sesión.',
      '“[[admin.sessions_panel.terminate_button]]” cierra la sesión de un dispositivo, “[[admin.sessions_panel.terminate_all_button]]” de todos, “[[admin.sessions_panel.force_relogin_button]]” pide a la persona que vuelva a iniciar sesión.',
    ], nota: 'Útil si se pierde un teléfono. Cuando alguien deja la empresa, bloquéalo también en [[admin.app.tabs.users]].' },
    registro: { titolo: 'Registro de acciones', passi: [
      '[[admin.app.tabs.audit]] muestra lo que han hecho los administradores: roles creados o cambiados, personas bloqueadas o desbloqueadas, contraseñas restablecidas, sesiones cerradas.',
    ], nota: 'El servidor no guarda horas ni nombres: los detalles solo se abren con la clave de la empresa, en vuestros dispositivos.' },
    licenza: { titolo: 'Plazas y licencia', passi: [
      'Arriba en [[admin.app.tabs.dashboard]] ves las plazas usadas y hasta cuándo vale la licencia (hasta las 23:59 del último día). En los últimos 30 días aparece un aviso.',
      'Cuando la licencia caduca, la empresa se detiene: nadie puede usarla hasta que se renueve. No se borra nada.',
      'Para añadir plazas, renovar la licencia o activar los invitados, contacta con Palacans.',
    ] },
    chiave: { titolo: 'Clave de la empresa', passi: [
      'Los nombres de departamentos, conversaciones y roles están cifrados con una clave de la empresa que solo tienen sus dispositivos.',
      'Cada persona nueva recibe la clave automáticamente desde el dispositivo de un administrador: mantén Palacans abierto en al menos un dispositivo de administrador para que las personas nuevas vean los nombres.',
    ] },
    riservatezza: { titolo: 'Qué puede ver la empresa y qué no', passi: [
      'Los mensajes están cifrados de extremo a extremo: como cualquiera, el administrador solo lee las conversaciones de las que forma parte.',
      'El administrador no puede leer los chats de los demás, ver sus contraseñas ni recuperar sus claves, y el servidor no registra quién escribió qué.',
    ] },
  },
};

const de = {
  titolo: 'Anleitung',
  intro: 'Alles, was du in der Verwaltung tun kannst, Schritt für Schritt. Tippe auf ein Thema, um es zu öffnen.',
  sezioni: {
    inizio: { titolo: 'Erste Schritte', passi: [
      'Öffne die Verwaltung mit der Taste Verwalten: am Computer links, am Telefon unten.',
      'Lege die Abteilungen in [[admin.app.tabs.rooms]] an.',
      'Füge die Personen in [[admin.app.tabs.users]] hinzu und wähle ihre Abteilungen.',
      'Wenn jemand mehr Rechte braucht, lege in [[admin.app.tabs.roles]] eine Rolle an und weise sie in [[admin.app.tabs.users]] zu.',
      'Wenn deine Lizenz sie umfasst, lade externe Personen in [[admin.app.tabs.guests]] ein.',
    ] },
    reparti: { titolo: 'Abteilungen', passi: [
      'Schreibe in [[admin.app.tabs.rooms]] den Namen in „[[dashboard.admin_panel.room_name_placeholder]]“ und tippe auf „[[dashboard.admin_panel.create_room_button]]“.',
      'Wähle eine Abteilung in der Liste, um ihre Mitglieder zu sehen.',
      'Um jemanden hinzuzufügen, schreibe den Namen in „[[admin.room_detail.add_member_placeholder]]“ und tippe auf „[[admin.room_detail.add_member_button]]“.',
      'Neben jedem Mitglied kannst du eine lokale Rolle vergeben („[[admin.room_detail.assign_button]]“) oder es in dieser Abteilung stummschalten („[[admin.room_detail.mute_button]]“).',
      'Der Status einer Abteilung kann [[admin.room_detail.status_active]], [[admin.room_detail.status_archived]] oder [[admin.room_detail.status_locked]] sein.',
    ], nota: 'Wer in einer Abteilung ist, sieht ihr Gespräch; der Administrator liest es nur, wenn er auch Mitglied ist.' },
    persone: { titolo: 'Personen', passi: [
      'Fülle in [[admin.app.tabs.users]] „[[dashboard.admin_panel.username_placeholder]]“ aus und klicke auf „[[dashboard.admin_panel.add_person_button]]“: Die App erstellt das vorläufige Passwort und zeigt es dir einmal.',
      'Wähle die Abteilungen und tippe auf „[[dashboard.admin_panel.add_person_button]]“.',
      'Gib der Person das vorläufige Passwort privat, nie in derselben Nachricht wie den Benutzernamen. Bei der ersten Anmeldung muss sie ein neues wählen und kann bis dahin nichts anderes tun.',
      'Wähle eine Person, um ihre Rolle festzulegen, „[[admin.users_table.block_user_button]]“ oder „[[admin.users_table.reset_password_button]]“ (das neue vorläufige Passwort wird nur einmal angezeigt).',
    ], nota: 'Jede aktive Person belegt einen Platz der Lizenz; eine Person zu sperren gibt ihren Platz frei.' },
    ruoli: { titolo: 'Rollen und Berechtigungen', passi: [
      'Tippe in [[admin.app.tabs.roles]] auf „[[admin.roles_panel.new_button]]“, schreibe den Namen und wähle den Geltungsbereich: „[[admin.roles_panel.scope_global]]“ für das ganze Unternehmen oder „[[admin.roles_panel.scope_room]]“ innerhalb einer Abteilung.',
      'Wähle die Berechtigungen und tippe auf „[[admin.roles_panel.save_button]]“.',
      'Eine globale Rolle weist du in [[admin.app.tabs.users]] zu, eine lokale Rolle in [[admin.app.tabs.rooms]].',
      'Beispiel: Eine Rolle „Recruiter“ mit „[[admin.permissions_matrix.desc_users_invite]]“ erlaubt dieser Person, Gäste einzuladen, ohne Administrator zu sein.',
    ], nota: 'Systemrollen lassen sich nicht ändern. Eine verwendete Rolle kann nicht gelöscht werden: Weise zuerst eine andere zu.' },
    ospiti: { titolo: 'Gäste', passi: [
      'In [[admin.app.tabs.guests]] siehst du, wie viele Gespräche mit Gästen deine Lizenz erlaubt.',
      'Wähle, wie lange das Gespräch dauert (Minuten, Stunden oder Tage), und erstelle den Link: Kopiere ihn sofort, er wird nur einmal angezeigt.',
      'Schicke den Link nur deinem Gast: Er funktioniert einmal. Die Zeit beginnt, wenn der Gast mit seinem persönlichen Palacans-Konto beitritt.',
      'Während es läuft, kannst du es verlängern, einen Kollegen hinzufügen oder es sofort beenden: Der Gast wird sofort entfernt, und die Personen aus dem Unternehmen behalten das Gespräch schreibgeschützt.',
    ], nota: 'Palacans weiß nicht, wer der Gast ist: Er tritt mit einem Einmalcode bei, nicht mit seinem Konto.' },
    sessioni: { titolo: 'Sitzungen und Geräte', passi: [
      'Wähle in [[admin.app.tabs.sessions]] eine Person, um zu sehen, wo sie angemeldet ist.',
      '„[[admin.sessions_panel.terminate_button]]“ meldet ein Gerät ab, „[[admin.sessions_panel.terminate_all_button]]“ alle, „[[admin.sessions_panel.force_relogin_button]]“ bittet die Person, sich erneut anzumelden.',
    ], nota: 'Nützlich, wenn ein Telefon verloren geht. Wenn jemand das Unternehmen verlässt, sperre die Person auch in [[admin.app.tabs.users]].' },
    registro: { titolo: 'Aktionsprotokoll', passi: [
      '[[admin.app.tabs.audit]] zeigt, was Administratoren getan haben: Rollen angelegt oder geändert, Personen gesperrt oder entsperrt, Passwörter zurückgesetzt, Sitzungen beendet.',
    ], nota: 'Der Server speichert weder Zeiten noch Namen: Die Details lassen sich nur mit dem Unternehmensschlüssel auf euren Geräten öffnen.' },
    licenza: { titolo: 'Plätze und Lizenz', passi: [
      'Oben in [[admin.app.tabs.dashboard]] siehst du die belegten Plätze und bis wann die Lizenz gilt (bis 23:59 Uhr am letzten Tag). In den letzten 30 Tagen erscheint eine Erinnerung.',
      'Wenn die Lizenz abläuft, steht das Unternehmen still: Niemand kann es nutzen, bis sie verlängert wird. Es wird nichts gelöscht.',
      'Um Plätze hinzuzufügen, die Lizenz zu verlängern oder Gäste freizuschalten, wende dich an Palacans.',
    ] },
    chiave: { titolo: 'Unternehmensschlüssel', passi: [
      'Die Namen von Abteilungen, Gesprächen und Rollen sind mit einem Unternehmensschlüssel verschlüsselt, den nur die Geräte des Unternehmens haben.',
      'Jede neue Person erhält den Schlüssel automatisch vom Gerät eines Administrators: Lass Palacans auf mindestens einem Administratorgerät geöffnet, damit neue Personen die Namen sehen.',
    ] },
    riservatezza: { titolo: 'Was das Unternehmen sehen kann und was nicht', passi: [
      'Die Nachrichten sind Ende-zu-Ende-verschlüsselt: Wie alle anderen liest der Administrator nur die Gespräche, in denen er Mitglied ist.',
      'Der Administrator kann weder die Chats anderer lesen noch ihre Passwörter sehen oder ihre Schlüssel wiederherstellen, und der Server speichert nicht, wer was geschrieben hat.',
    ] },
  },
};

const TESTI = { en, it, fr, es, de };

export function testiGuida(lingua) {
  return TESTI[lingua] || en;
}

export const LINGUE_GUIDA = Object.keys(TESTI);

// [[chiave]] -> pezzi: { testo } oppure { chiave } (il componente la traduce con i18next)
export function pezziGuida(frase) {
  const pezzi = [];
  const rx = /\[\[([\w.]+)\]\]/g;
  let ultimo = 0;
  let m;
  while ((m = rx.exec(String(frase || ''))) !== null) {
    if (m.index > ultimo) pezzi.push({ testo: frase.slice(ultimo, m.index) });
    pezzi.push({ chiave: m[1] });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < String(frase || '').length) pezzi.push({ testo: frase.slice(ultimo) });
  return pezzi;
}
