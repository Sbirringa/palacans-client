// src/public/testiTerminiAzienda.js  [palacan-consenso3]
//
// I Termini per le aziende, separati da quelli personali: li accettano chi attiva la licenza e ogni persona dell'azienda al
// primo accesso. Le parti uguali per tutti (regole, contenuti, codice, modifiche) si prendono dai Termini personali, cosi' non
// possono dire cose diverse. La parte "companies" di testiLegali.js vive solo qui. Un avvocato deve rivederli prima della vendita
// delle licenze, insieme all'accordo sul trattamento dei dati (art. 28 GDPR).
const AZIENDA = {
  en: {
    title: 'Terms for companies', summary: ['The company decides who has an account and what each person can see.', 'We cannot read your chats and files, and neither can the admin outside the chats they are in.', 'When the licence ends, save what you need: files are deleted after 60 days.'],
    service: ['The service', 'Palacans gives the company a separate workspace with end-to-end encryption, activated with a licence. The licence sets how many people can use it, the space for files and how long it lasts. Whoever activates it confirms that they can act on behalf of the company.'],
    admin: 'The company and the admin',
    people: ['If you work in the company', [
      'The company creates and manages your account: it can change your department, block your account or close it.',
      'The admin does not read the chats they are not in. They can add themselves to a department, and the people in it see who joins.',
      "Use Palacans for work, following your company's rules, and do not share your password with anyone.",
      'For questions about your data, ask your company, which is responsible for it. Accepting these terms does not replace the information the company must give you.',
    ]],
    files: ['Files and limits', ['Files have size limits, shown in the app. We may change them to keep the service working.', 'Palacans is not an archive: the company must keep its own copy of important files.']],
    suspension: ['Suspension and closure', 'We may restrict or close an account or a workspace that breaks these terms or puts the security of the service or of other people at risk. Accounts of people in the company are closed by the company.'],
    liability: 'We do our best to keep Palacans working and secure, but the service is provided as it is, with no guarantee that it will always be available or free of errors. To the extent allowed by law, we are not liable for indirect damage arising from the use of the service.',
    law: 'These terms are governed by Italian law.',
  },
  it: {
    title: 'Termini per le aziende', summary: ["È l'azienda a decidere chi ha un account e cosa può vedere.", "Noi non possiamo leggere chat e file, e nemmeno l'amministratore fuori dalle chat di cui fa parte.", 'Quando la licenza finisce, salva quello che ti serve: i file vengono cancellati dopo 60 giorni.'],
    service: ['Il servizio', "Palacans dà all'azienda uno spazio separato con crittografia end-to-end, che si attiva con una licenza. La licenza stabilisce quante persone possono usarlo, lo spazio per i file e quanto dura. Chi la attiva conferma di poter agire a nome dell'azienda."],
    admin: "L'azienda e l'amministratore",
    people: ["Se lavori nell'azienda", [
      "Il tuo account lo crea e lo gestisce l'azienda: può spostarti di reparto, bloccare il tuo account o chiuderlo.",
      "L'amministratore non legge le chat di cui non fa parte. Può aggiungersi a un reparto, e chi ne fa parte vede chi entra.",
      'Usa Palacans per lavoro, seguendo le regole della tua azienda, e non dare la tua password a nessuno.',
      "Per domande sui tuoi dati rivolgiti alla tua azienda, che ne è responsabile. Accettare questi termini non sostituisce le informazioni che l'azienda deve darti.",
    ]],
    files: ['File e limiti', ["I file hanno limiti di grandezza, indicati nell'app. Possiamo cambiarli per far funzionare il servizio.", "Palacans non è un archivio: l'azienda deve conservare una sua copia dei file importanti."]],
    suspension: ['Sospensione e chiusura', "Possiamo limitare o chiudere un account o uno spazio aziendale che viola questi termini o mette a rischio la sicurezza del servizio o di altre persone. Gli account delle persone dell'azienda li chiude l'azienda."],
    liability: "Facciamo il possibile perché Palacans funzioni sempre e in sicurezza, ma il servizio è offerto così com'è, senza garanzia che sia sempre disponibile o privo di errori. Nei limiti consentiti dalla legge, non rispondiamo dei danni indiretti derivanti dall'uso del servizio.",
    law: 'Questi termini sono regolati dalla legge italiana.',
  },
  fr: {
    title: 'Conditions pour les entreprises', summary: ["C'est l'entreprise qui décide qui a un compte et ce que chaque personne peut voir.", "Nous ne pouvons pas lire les discussions et les fichiers, et l'administrateur non plus en dehors des discussions dont il est membre.", "À la fin de la licence, enregistre ce dont tu as besoin : les fichiers sont supprimés après 60 jours."],
    service: ['Le service', "Palacans fournit à l'entreprise un espace séparé, chiffré de bout en bout, qui s'active avec une licence. La licence fixe le nombre de personnes, l'espace pour les fichiers et la durée. La personne qui l'active confirme pouvoir agir au nom de l'entreprise."],
    admin: "L'entreprise et l'administrateur",
    people: ["Si tu travailles dans l'entreprise", [
      "Ton compte est créé et géré par l'entreprise : elle peut te changer de service, bloquer ton compte ou le fermer.",
      "L'administrateur ne lit pas les discussions dont il n'est pas membre. Il peut s'ajouter à un service, et ses membres voient qui arrive.",
      "Utilise Palacans pour le travail, en suivant les règles de ton entreprise, et ne donne ton mot de passe à personne.",
      "Pour toute question sur tes données, adresse-toi à ton entreprise, qui en est responsable. Accepter ces conditions ne remplace pas les informations que l'entreprise doit te donner.",
    ]],
    files: ['Fichiers et limites', ["Les fichiers ont des limites de taille, indiquées dans l'application. Nous pouvons les modifier pour assurer le fonctionnement du service.", "Palacans n'est pas un service d'archivage : l'entreprise doit garder sa propre copie des fichiers importants."]],
    suspension: ['Suspension et fermeture', "Nous pouvons restreindre ou fermer un compte ou un espace d'entreprise qui enfreint ces conditions ou met en danger la sécurité du service ou d'autres personnes. Les comptes des personnes de l'entreprise sont fermés par l'entreprise."],
    liability: "Nous faisons de notre mieux pour que Palacans fonctionne en permanence et en sécurité, mais le service est fourni tel quel, sans garantie d'être toujours disponible ou exempt d'erreurs. Dans les limites permises par la loi, nous ne sommes pas responsables des dommages indirects liés à l'utilisation du service.",
    law: 'Ces conditions sont régies par le droit italien.',
  },
  es: {
    title: 'Términos para empresas', summary: ['La empresa decide quién tiene una cuenta y qué puede ver cada persona.', 'Nosotros no podemos leer los chats ni los archivos, y el administrador tampoco fuera de los chats de los que es miembro.', 'Cuando termine la licencia, guarda lo que necesites: los archivos se borran después de 60 días.'],
    service: ['El servicio', 'Palacans da a la empresa un espacio separado con cifrado de extremo a extremo, que se activa con una licencia. La licencia fija cuántas personas pueden usarlo, el espacio para archivos y cuánto dura. Quien la activa confirma que puede actuar en nombre de la empresa.'],
    admin: 'La empresa y el administrador',
    people: ['Si trabajas en la empresa', [
      'Tu cuenta la crea y la gestiona la empresa: puede cambiarte de departamento, bloquear tu cuenta o cerrarla.',
      'El administrador no lee los chats de los que no es miembro. Puede añadirse a un departamento, y quienes están en él ven quién entra.',
      'Usa Palacans para el trabajo, siguiendo las reglas de tu empresa, y no des tu contraseña a nadie.',
      'Si tienes preguntas sobre tus datos, dirígete a tu empresa, que es la responsable. Aceptar estos términos no sustituye la información que la empresa debe darte.',
    ]],
    files: ['Archivos y límites', ['Los archivos tienen límites de tamaño, indicados en la aplicación. Podemos cambiarlos para que el servicio funcione.', 'Palacans no es un servicio de archivo: la empresa debe guardar su propia copia de los archivos importantes.']],
    suspension: ['Suspensión y cierre', 'Podemos limitar o cerrar una cuenta o un espacio de empresa que infrinja estos términos o ponga en riesgo la seguridad del servicio o de otras personas. Las cuentas de las personas de la empresa las cierra la empresa.'],
    liability: 'Hacemos lo posible para que Palacans funcione siempre y de forma segura, pero el servicio se ofrece tal cual, sin garantía de que esté siempre disponible o libre de errores. En la medida en que la ley lo permita, no respondemos de los daños indirectos derivados del uso del servicio.',
    law: 'Estos términos se rigen por la ley italiana.',
  },
  de: {
    title: 'Bedingungen für Unternehmen', summary: ['Das Unternehmen entscheidet, wer ein Konto hat und was jede Person sehen kann.', 'Wir können Chats und Dateien nicht lesen, und auch der Admin nicht außerhalb der Chats, in denen er Mitglied ist.', 'Wenn die Lizenz endet, sichere, was du brauchst: Dateien werden nach 60 Tagen gelöscht.'],
    service: ['Der Dienst', 'Palacans gibt dem Unternehmen einen eigenen Bereich mit Ende-zu-Ende-Verschlüsselung, der mit einer Lizenz aktiviert wird. Die Lizenz legt fest, wie viele Personen ihn nutzen können, den Speicher für Dateien und die Dauer. Wer sie aktiviert, bestätigt, im Namen des Unternehmens handeln zu dürfen.'],
    admin: 'Das Unternehmen und der Admin',
    people: ['Wenn du im Unternehmen arbeitest', [
      'Dein Konto wird vom Unternehmen erstellt und verwaltet: Es kann deine Abteilung ändern, dein Konto sperren oder schließen.',
      'Der Admin liest keine Chats, in denen er nicht Mitglied ist. Er kann sich selbst zu einer Abteilung hinzufügen, und die Mitglieder sehen, wer dazukommt.',
      'Nutze Palacans für die Arbeit, nach den Regeln deines Unternehmens, und gib dein Passwort niemandem.',
      'Bei Fragen zu deinen Daten wende dich an dein Unternehmen, das dafür verantwortlich ist. Diese Bedingungen zu akzeptieren ersetzt nicht die Informationen, die dir das Unternehmen geben muss.',
    ]],
    files: ['Dateien und Grenzen', ['Für Dateien gelten Größengrenzen, die in der App stehen. Wir können sie ändern, damit der Dienst funktioniert.', 'Palacans ist kein Archiv: Das Unternehmen muss eine eigene Kopie wichtiger Dateien behalten.']],
    suspension: ['Sperrung und Schließung', 'Wir können ein Konto oder einen Firmenbereich einschränken oder schließen, wenn gegen diese Bedingungen verstoßen oder die Sicherheit des Dienstes oder anderer Menschen gefährdet wird. Die Konten der Personen im Unternehmen schließt das Unternehmen.'],
    liability: 'Wir tun unser Bestes, damit Palacans zuverlässig und sicher funktioniert, aber der Dienst wird so bereitgestellt, wie er ist, ohne Garantie, dass er immer verfügbar oder fehlerfrei ist. Soweit gesetzlich zulässig, haften wir nicht für indirekte Schäden aus der Nutzung des Dienstes.',
    law: 'Diese Bedingungen unterliegen italienischem Recht.',
  },
};

/** Divide i Termini: personali in "terms", aziendali in "termsCompany". Una volta sola, all'avvio, dopo tutte le aggiunte. */
export function dividiTermini(tutti) {
  for (const [lingua, a] of Object.entries(AZIENDA)) {
    const testi = tutti[lingua];
    const comuni = Object.fromEntries(testi.terms.sections.map((s) => [s.key, s]));
    testi.terms.sections = testi.terms.sections.filter((s) => s.key !== 'companies');
    testi.termsCompany = {
      title: a.title, dim: testi.terms.dim, summary: a.summary,
      sections: [
        { key: 'service', title: a.service[0], paragraphs: [a.service[1]] },
        { ...comuni.companies, title: a.admin },
        { key: 'people', title: a.people[0], items: a.people[1] },
        comuni.account, comuni.rules, comuni.content,
        { key: 'files', title: a.files[0], paragraphs: a.files[1] },
        { key: 'suspension', title: a.suspension[0], paragraphs: [a.suspension[1]] },
        comuni.code,
        { ...comuni.liability, paragraphs: [a.liability] },
        { ...comuni.law, paragraphs: [a.law] },
        comuni.changes,
      ],
    };
  }
}
