// src/public/testiLegali.js  [palacan-dic12]
// [palacan-fra1] server spostati dalla regione cdg a Francoforte (fra), dove c'e' gia' il database: stessa citta'.
//
// Informativa privacy e Termini di utilizzo, in 5 lingue (inglese = predefinito e riserva). Ogni frase deve
// corrispondere a come funziona Palacans oggi (docs/ARCHITECTURE.md, sezione 3) e l'informativa copre i punti
// dell'art. 13 GDPR (titolare, finalita' e basi giuridiche, destinatari, trasferimenti, conservazione, diritti,
// reclamo, obbligo di fornire i dati, decisioni automatizzate).
//
// TITOLARE: nome ed email di contatto del titolare del trattamento (GDPR, art. 13). Finche' l'email e' vuota, la
// pagina Privacy mostra la frase "contactPending" al posto del contatto (tests/privacyTermini.test.jsx).
import { useTranslation } from 'react-i18next';
import { AGGIUNTE, aggiungiFile } from './testiLegaliFile';  // [palacan-legali27]
import { dividiTermini } from './testiTerminiAzienda';  // [palacan-consenso3]

export const TITOLARE = { nome: 'Palacans', email: 'info@palacans.com' };  // [palacan-dic28] casella del progetto, mai un'email personale
export const DATA_TESTI_LEGALI = '2027-01-01';  // [palacan-legali27] file, reparti, R2; era 2026-12-29  // [palacan-testi1] nome utente cifrato, messaggi fino all'eliminazione [palacan-pushprivacy] notifiche push descritte come sono; prima: 2026-12-08 [palacan-testi-autoelim]  // [palacan-testiaz1] era 2026-12-15  // [palacan-guida1] ospiti; era 2026-12-19
export const ETA_MINIMA = 16;

const en = {
  updated: 'Last updated',
  summaryTitle: 'In short',
  contactLabel: 'Contact',
  contactPending: 'The contact address of the controller will be published here soon. Until then, you can reach us through the private channel described on the Security page.',
  privacy: {
    title: 'Privacy',
    dim: 'Said plainly.',
    summary: [
      'We do not ask for your email or your phone number.',
      'We cannot read your messages, your calls or the names of your groups.',
      'We store no IP addresses and no times, and there is no advertising or tracking.',
    ],
    sections: [
      { key: 'controller', title: 'Who is responsible', paragraphs: ['The controller of your data is Palacans.'] },
      { key: 'collect', title: 'What data we process', paragraphs: ['To make the service work, the server keeps only:'], items: [
        'your username, stored encrypted together with a fingerprint used to find it when someone types it exactly, and a hash of your password (never the password itself);',
        'the public keys and signatures of your devices;',
        'your messages, encrypted, until they are deleted or, in a chat with a timer, until they expire;',
        'for each private chat: a random identifier, an access verifier, the encrypted group state and the number of messages, without members, name or senders;',
        'the encrypted backup of your keys, if you choose to turn it on;',
        'if you turn on notifications on a device, the push subscription of that browser (an address at its push service and two encryption keys), deleted when you turn them off, sign out or remove the device;',
        'the reports you send on purpose, with the content you choose to include.',
      ] },
      { key: 'required', title: "What you must provide", paragraphs: ["A username and a password are needed to create an account: without them the service cannot work. We ask for nothing else. The encrypted key backup, notifications and reports are optional: you decide whether to use them."] },  // [palacan-docs1]
      { key: 'company', title: 'In company workspaces', paragraphs: [
        'In a company the organisation is declared, because the admin manages it. The server knows the name of the company, how many people it has, which departments and chats exist and who is in them, the permissions of each role, and which tasks exist, but not who created them or who they are assigned to. For the server each person is a random code: the names of employees are encrypted, and the server never receives them, nor their passwords. The names of employees, departments, chats and roles, and the title, description and due date of tasks, are encrypted with a company key that only the company\'s devices have. The server does not keep the sender of any message: only the members of a chat see who wrote what. The log of admin actions contains no times and no names: who acted, on whom and the details can be opened only with the company key, and the server sees only the type of action.',  // [palacan-testiaz1] [palacan-testiaz2] attivita' e registro dopo A3
        'For employees\' data, the company that uses Palacans is the controller and Palacans processes the data on its behalf. The company must inform its employees.',
      ] },
      { key: 'notcollect', title: 'What we do not collect', items: [
        'email addresses, phone numbers or ID documents;',
        'your address book, contact requests and blocks of personal accounts: they stay on your device only, encrypted;',
        'IP addresses and browser details in sessions and logs;',
        'times: not when a message was sent or read, not when an account was created;',
        'the content of messages, reactions and calls, which we cannot read;',
        'data for advertising, profiling or third-party analytics: there is none.',
      ], after: 'While you are connected, the server and its hosting provider necessarily see your IP address, but we do not store it. Push notifications are optional and off until you turn them on. If you do, the push service of your browser (Google, Apple, Mozilla or Microsoft) delivers an encrypted wake-up with no content: it learns that something arrived for that browser and when, never what, from whom or in which chat. The phone shows a fixed text.' },
      { key: 'why', title: 'Why, and on what legal basis', items: [
        'to provide the service you asked for, that is, to create and manage your account and deliver your messages (performance of a contract, Article 6(1)(b) GDPR);',
        'to protect the service from abuse and attacks, for example by limiting sign-in attempts (legitimate interest, Article 6(1)(f) GDPR);',
        'to comply with legal obligations (Article 6(1)(c) GDPR).',
      ] },
      { key: 'retention', title: 'How long we keep data', items: [
        'account data is kept for as long as the account exists;',
        'messages stay on the server, encrypted, until they are deleted; in a chat with a timer, each message disappears from each of your devices when the timer runs out, counted from when it reached that device, and the server deletes its encrypted copy in its following cleanup rounds, without knowing when any message was sent;',
        'sessions expire and are deleted;',
        'the encrypted backup stays until you replace it or delete it;',
        'when you delete your account, everything the server keeps about you is deleted at once; only a fingerprint of your username stays, so that nobody can register it again. Messages you already sent stay with the people who received them.',
      ] },
      { key: 'where', title: 'Where the data is', paragraphs: [
        "The servers are hosted by Fly.io and the database by Neon (Amazon Web Services), both in Frankfurt (Germany): the data stays in the European Union. These providers process data on our behalf and, as companies based in the United States, are also subject to US law. This is one more reason why the most sensitive data reaches the server already encrypted. For transfers to the United States the safeguards required by the GDPR apply: Fly.io is certified under the EU-US Data Privacy Framework and Neon applies the standard contractual clauses.",
      ] },
      { key: 'rights', title: 'Your rights', paragraphs: [
        'You can ask to access your data, correct it, delete it, restrict its processing, receive it in a readable format or object to its processing. To do so, write to the contact above. You can delete your account yourself, at any time, from the app: account menu, then "Delete account"; company accounts are closed by the company. We cannot give you the content of messages or other encrypted data: we do not have the keys.',
        'If you believe your data is not handled correctly, you can lodge a complaint with the data protection authority of the country where you live or work. Because Palacans is based in Italy, our lead authority is the Garante per la protezione dei dati personali.',  // [palacan-testiaz1] pubblico mondiale
        'We apply the same protections to everyone, wherever you live, and we do not sell or share personal data. If a law where you live gives you further rights, for example in California or in Brazil, you can exercise them by writing to the contact above.',
      ] },
      { key: 'cookies', title: "Cookies and automated decisions", paragraphs: ["The site uses no cookies. To work, it stores your keys and chat history in your browser, encrypted: this is technical storage that the service needs, it is not used to track you, and you can delete it by clearing the site data in your browser.", "We make no automated decisions about you and do no profiling."] },
      { key: 'age', title: 'Minimum age', paragraphs: ['Palacans is only for people who are at least 16 years old.'] },
      { key: 'changes', title: 'Changes', paragraphs: ['If we change this policy, we update the date at the top of the page.'] },
    ],
  },
  terms: {
    title: 'Terms',
    dim: 'A few rules, written clearly.',
    summary: [
      'You can use Palacans if you are at least 16 years old.',
      'Personal accounts are free.',
      'Your keys are yours alone: if you lose your password, recovery code and passphrase, we cannot recover anything.',
    ],
    sections: [
      { key: 'service', title: 'The service', paragraphs: [
        'Palacans is a messaging service with end-to-end encryption, for personal use and for companies. Personal accounts are free; company workspaces are activated with a licence code. By using Palacans you accept these terms.',
      ] },
      { key: 'who', title: 'Who can use it', paragraphs: [
        'You must be at least 16 years old. If you use Palacans on behalf of a company, you confirm that you are allowed to do so.',
      ] },
      { key: 'account', title: 'Your account', items: [
        'Keep your password, recovery code and backup passphrase safe: nobody else knows them, not even us.',
        'If you lose them, we cannot recover your messages or your keys.',
        'You are responsible for what happens with your account.',
        'Compare safety numbers with the people you talk to, to be sure nobody is in the middle.',
      ] },
      { key: 'rules', title: 'What is not allowed', items: [
        'breaking the law or the rights of others;',
        'sending illegal content, harassment, threats or spam;',
        'accessing other people\'s accounts, data or systems without permission;',
        'disrupting the service, for example with attacks, excessive load or abusive automation;',
        'pretending to be someone else.',
      ], after: 'Security research in good faith is welcome, following the rules of the security policy.' },
      { key: 'content', title: 'Your content', paragraphs: [
        'What you write stays yours. We cannot read it and we do not use it for any other purpose. If you receive illegal content you can block the sender and report it: a report sends us only what you choose.',
      ] },
      { key: 'companies', title: 'For companies', paragraphs: [
        'The admin manages employee accounts but does not have the keys to their messages. Like anyone else, the admin reads only the chats they are a member of, and the server does not record who wrote what. The company must tell its employees how it uses Palacans and comply with the employment and privacy laws that apply to it.',  // [palacan-testiaz1]
        'The admin must keep the recovery code safe. If the admins lose all their devices and the code, we cannot recover the names of employees, departments and roles: we do not have the key.',  // [palacan-nomiaz4]
      ] },
      { key: 'suspension', title: 'Suspension and closure', paragraphs: [
        'We may restrict or close an account that breaks these terms or puts the security of the service or of other people at risk. You can stop using Palacans at any time and delete your account yourself from the app; company accounts are closed by the company.',
      ] },
      { key: 'code', title: 'The public code', paragraphs: [
        'The code of the app is public so that it can be verified: its licence allows you to read it, build it and verify it, not to reuse it in other products or services.',
      ] },
      { key: 'liability', title: 'Availability and liability', paragraphs: [
        'We do our best to keep Palacans working and secure, but the service is provided as it is, with no guarantee that it will always be available or free of errors. To the extent allowed by law, we are not liable for indirect damage arising from the use of the service. This does not affect the rights the law of your country gives you as a consumer.',
      ] },
      { key: 'law', title: 'Applicable law', paragraphs: [
        'These terms are governed by Italian law, without prejudice to the consumer protection rules of the country where you live.',
      ] },
      { key: 'changes', title: 'Changes', paragraphs: [
        'If we change these terms, we update the date at the top of the page. If you keep using Palacans after a change, you accept the new terms.',
      ] },
    ],
  },
};

const it = {
  updated: 'Ultimo aggiornamento',
  summaryTitle: 'In breve',
  contactLabel: 'Contatto',
  contactPending: "L'indirizzo di contatto del titolare sarà pubblicato qui a breve. Fino ad allora puoi raggiungerci con il canale privato indicato nella pagina Sicurezza.",
  privacy: {
    title: 'Privacy',
    dim: 'Detta chiaramente.',
    summary: [
      'Non ti chiediamo email né numero di telefono.',
      'Non possiamo leggere i tuoi messaggi, le tue chiamate o i nomi dei tuoi gruppi.',
      'Non salviamo indirizzi IP né orari, e non ci sono pubblicità o tracciamenti.',
    ],
    sections: [
      { key: 'controller', title: 'Chi è il titolare', paragraphs: ['Il titolare del trattamento dei tuoi dati è Palacans.'] },
      { key: 'collect', title: 'Quali dati trattiamo', paragraphs: ['Per far funzionare il servizio, il server conserva solo:'], items: [
        "il tuo nome utente, conservato cifrato insieme a un'impronta che serve a trovarlo quando qualcuno lo scrive esatto, e un hash della password (mai la password);",
        'le chiavi pubbliche e le firme dei tuoi dispositivi;',
        'i tuoi messaggi, cifrati, finché non vengono eliminati o, nelle chat con il timer, finché non scadono;',
        "per ogni chat privata: un identificativo casuale, un codice di controllo per l'accesso, lo stato del gruppo cifrato e il numero di messaggi, senza membri, nome o mittenti;",
        'il backup cifrato delle tue chiavi, se decidi di attivarlo;',
        "se attivi le notifiche su un dispositivo, l'iscrizione push di quel browser (un indirizzo presso il suo servizio push e due chiavi di cifratura), cancellata quando le spegni, esci dall'account o togli il dispositivo;",
        'le segnalazioni che invii volontariamente, con il contenuto che scegli di allegare.',
      ] },
      { key: 'required', title: "Cosa sei tenuto a fornire", paragraphs: ["Nome utente e password servono per creare l'account: senza, il servizio non può funzionare. Non ti chiediamo nient'altro. Il backup cifrato delle chiavi, le notifiche e le segnalazioni sono facoltativi: decidi tu se usarli."] },
      { key: 'company', title: 'Negli spazi aziendali', paragraphs: [
        "In un'azienda l'organizzazione è dichiarata, perché l'amministratore la gestisce. Il server conosce il nome dell'azienda, quante persone ha, quali reparti e chat esistono e chi ne fa parte, i permessi di ogni ruolo e quali attività esistono, ma non chi le ha create né a chi sono assegnate. Per il server ogni persona è un codice casuale: non riceve mai in chiaro i nomi dei dipendenti, né le loro password. I nomi di dipendenti, reparti, chat e ruoli, e titolo, descrizione e scadenza delle attività, sono cifrati con una chiave dell'azienda che hanno solo i suoi dispositivi. Il server non conserva il mittente di nessun messaggio: chi ha scritto cosa lo vedono solo i membri della chat. Il registro delle azioni amministrative non contiene né orari né nomi: chi ha agito, su chi e i dettagli si possono aprire solo con la chiave dell'azienda, e il server vede solo il tipo di azione.",
        "Per i dati dei dipendenti, il titolare è l'azienda che usa Palacans, e Palacans li tratta per suo conto. L'azienda deve informare i propri dipendenti.",
      ] },
      { key: 'notcollect', title: 'Cosa non raccogliamo', items: [
        'indirizzi email, numeri di telefono o documenti;',
        'la tua rubrica, le richieste di contatto e i blocchi degli account personali: restano solo sul tuo dispositivo, cifrati;',
        'indirizzi IP e dati del browser nelle sessioni e nei log;',
        'orari: né quando un messaggio è stato inviato o letto, né quando un account è stato creato;',
        'il contenuto di messaggi, reazioni e chiamate, che non possiamo leggere;',
        'dati per pubblicità, profilazione o analisi di terze parti: non ce ne sono.',
      ], after: 'Mentre sei collegato, il server e il fornitore che lo ospita vedono per forza il tuo indirizzo IP, ma non lo salviamo. Le notifiche push sono facoltative e spente finché non le attivi. Se le attivi, il servizio push del tuo browser (Google, Apple, Mozilla o Microsoft) consegna una sveglia cifrata senza contenuto: sa che è arrivato qualcosa per quel browser e quando, mai cosa, da chi o in quale chat. Il telefono mostra un testo fisso.' },
      { key: 'why', title: 'Perché, e su quale base giuridica', items: [
        "per fornirti il servizio che hai chiesto, cioè creare e gestire l'account e consegnare i messaggi (esecuzione di un contratto, art. 6.1.b GDPR);",
        'per proteggere il servizio da abusi e attacchi, per esempio limitando i tentativi di accesso (legittimo interesse, art. 6.1.f GDPR);',
        'per rispettare gli obblighi di legge (art. 6.1.c GDPR).',
      ] },
      { key: 'retention', title: 'Per quanto tempo', items: [
        "i dati dell'account restano finché l'account esiste;",
        'i messaggi restano sul server, cifrati, finché non vengono eliminati; nelle chat con il timer ogni messaggio sparisce da ciascuno dei tuoi dispositivi allo scadere del timer, contato da quando è arrivato su quel dispositivo, e il server cancella la sua copia cifrata nei giri di pulizia successivi, senza sapere quando è stato inviato ciascun messaggio;',
        'le sessioni scadono e vengono eliminate;',
        'il backup cifrato resta finché non lo sostituisci o lo elimini;',
        "quando elimini l'account, tutto ciò che il server conserva di te viene cancellato subito; resta solo un'impronta del tuo nome utente, perché nessuno possa registrarlo di nuovo. I messaggi che hai già inviato restano a chi li ha ricevuti.",
      ] },
      { key: 'where', title: 'Dove sono i dati', paragraphs: [
        "I server sono ospitati da Fly.io e il database da Neon (Amazon Web Services), entrambi a Francoforte (Germania): i dati restano nell'Unione europea. Questi fornitori trattano i dati per nostro conto e, essendo aziende con sede negli Stati Uniti, sono soggetti anche alla legge statunitense. Anche per questo i dati più delicati arrivano al server già cifrati. Per i trasferimenti verso gli Stati Uniti valgono le garanzie previste dal GDPR: Fly.io aderisce al Data Privacy Framework UE-USA e Neon applica le clausole contrattuali standard.",
      ] },
      { key: 'rights', title: 'I tuoi diritti', paragraphs: [
        "Puoi chiedere di accedere ai tuoi dati, correggerli, cancellarli, limitarne il trattamento, riceverli in un formato leggibile o opporti al trattamento. Per farlo, scrivi al contatto indicato sopra. Il tuo account puoi eliminarlo da solo, quando vuoi, dall'app: menu dell'account, poi “Elimina account”; gli account aziendali li chiude l'azienda. Del contenuto dei messaggi e degli altri dati cifrati non possiamo darti niente: non abbiamo le chiavi.",
        "Se ritieni che i tuoi dati non siano trattati correttamente puoi presentare un reclamo all'autorità per la protezione dei dati del Paese in cui vivi o lavori. Poiché Palacans ha sede in Italia, la nostra autorità capofila è il Garante per la protezione dei dati personali.",
        "Applichiamo le stesse protezioni a tutti, ovunque tu viva, e non vendiamo né condividiamo dati personali. Se la legge del luogo in cui vivi ti dà diritti in più, per esempio in California o in Brasile, puoi esercitarli scrivendo al contatto indicato sopra.",
      ] },
      { key: 'cookies', title: "Cookie e decisioni automatiche", paragraphs: ["Il sito non usa cookie. Per funzionare salva nel tuo browser le chiavi e la cronologia delle chat, cifrate: è una memoria tecnica necessaria al servizio, non serve a tracciarti e puoi cancellarla svuotando i dati del sito nel browser.", "Non prendiamo decisioni automatizzate su di te e non facciamo profilazione."] },
      { key: 'age', title: 'Età minima', paragraphs: ['Palacans è riservato a chi ha almeno 16 anni.'] },
      { key: 'changes', title: 'Modifiche', paragraphs: ['Se cambiamo questa informativa, aggiorniamo la data in cima alla pagina.'] },
    ],
  },
  terms: {
    title: 'Termini',
    dim: 'Poche regole, scritte chiare.',
    summary: [
      'Puoi usare Palacans se hai almeno 16 anni.',
      "L'account personale è gratuito.",
      'Le chiavi sono solo tue: se perdi password, codice di recupero e passphrase, non possiamo recuperare niente.',
    ],
    sections: [
      { key: 'service', title: 'Il servizio', paragraphs: [
        "Palacans è un servizio di messaggistica con crittografia end-to-end, per uso personale e per le aziende. L'account personale è gratuito; gli spazi aziendali si attivano con un codice di licenza. Usando Palacans accetti questi termini.",
      ] },
      { key: 'who', title: 'Chi può usarlo', paragraphs: [
        "Devi avere almeno 16 anni. Se usi Palacans per conto di un'azienda, confermi di avere il diritto di farlo.",
      ] },
      { key: 'account', title: 'Il tuo account', items: [
        'Tieni al sicuro password, codice di recupero e passphrase del backup: nessun altro li conosce, nemmeno noi.',
        'Se li perdi, non possiamo recuperare i tuoi messaggi o le tue chiavi.',
        'Sei responsabile di quello che succede con il tuo account.',
        'Confronta il numero di sicurezza con le persone con cui parli, per essere certo che nessuno stia in mezzo.',
      ] },
      { key: 'rules', title: 'Cosa non è permesso', items: [
        'violare la legge o i diritti degli altri;',
        'inviare contenuti illeciti, molestie, minacce o spam;',
        'accedere senza permesso ad account, dati o sistemi di altre persone;',
        'ostacolare il servizio, per esempio con attacchi, carico eccessivo o automazioni abusive;',
        'fingerti un\'altra persona.',
      ], after: 'La ricerca di sicurezza in buona fede è benvenuta, seguendo le regole della politica di sicurezza.' },
      { key: 'content', title: 'I tuoi contenuti', paragraphs: [
        'Quello che scrivi resta tuo. Non possiamo leggerlo e non lo usiamo per nessun altro scopo. Se ricevi contenuti illeciti puoi bloccare chi li invia e segnalarli: la segnalazione ci invia solo quello che scegli.',
      ] },
      { key: 'companies', title: 'Per le aziende', paragraphs: [
        "L'amministratore gestisce gli account dei dipendenti ma non ha le chiavi dei loro messaggi. Come chiunque, legge solo le chat di cui fa parte, e il server non registra chi ha scritto cosa. L'azienda deve spiegare ai dipendenti come usa Palacans e rispettare le leggi sul lavoro e sulla privacy che la riguardano.",
        "L'amministratore deve conservare il codice di recupero. Se gli amministratori perdono tutti i dispositivi e il codice, non possiamo recuperare i nomi di dipendenti, reparti e ruoli: non abbiamo la chiave.",
      ] },
      { key: 'suspension', title: 'Sospensione e chiusura', paragraphs: [
        "Possiamo limitare o chiudere un account che viola questi termini o mette a rischio la sicurezza del servizio o di altre persone. Puoi smettere di usare Palacans quando vuoi ed eliminare da solo il tuo account dall'app; gli account aziendali li chiude l'azienda.",
      ] },
      { key: 'code', title: 'Il codice pubblico', paragraphs: [
        "Il codice dell'app è pubblico per essere verificato: la sua licenza permette di leggerlo, compilarlo e verificarlo, non di riutilizzarlo in altri prodotti o servizi.",
      ] },
      { key: 'liability', title: 'Disponibilità e responsabilità', paragraphs: [
        "Facciamo il possibile perché Palacans funzioni sempre e in sicurezza, ma il servizio è offerto così com'è, senza garanzia che sia sempre disponibile o privo di errori. Nei limiti consentiti dalla legge, non rispondiamo dei danni indiretti derivanti dall'uso del servizio. Restano salvi i diritti che la legge del tuo Paese ti riconosce come consumatore.",
      ] },
      { key: 'law', title: 'Legge applicabile', paragraphs: [
        'Questi termini sono regolati dalla legge italiana, fatte salve le norme a tutela dei consumatori del Paese in cui vivi.',
      ] },
      { key: 'changes', title: 'Modifiche', paragraphs: [
        'Se cambiamo questi termini, aggiorniamo la data in cima alla pagina. Se continui a usare Palacans dopo una modifica, accetti i nuovi termini.',
      ] },
    ],
  },
};

const fr = {
  updated: 'Dernière mise à jour',
  summaryTitle: 'En bref',
  contactLabel: 'Contact',
  contactPending: "L'adresse de contact du responsable du traitement sera publiée ici prochainement. D'ici là, tu peux nous joindre par le canal privé indiqué sur la page Sécurité.",
  privacy: {
    title: 'Confidentialité',
    dim: 'Dit clairement.',
    summary: [
      "Nous ne te demandons ni e-mail ni numéro de téléphone.",
      'Nous ne pouvons pas lire tes messages, tes appels ni les noms de tes groupes.',
      "Nous n'enregistrons ni adresses IP ni heures, et il n'y a ni publicité ni pistage.",
    ],
    sections: [
      { key: 'controller', title: 'Qui est responsable', paragraphs: ['Le responsable du traitement de tes données est Palacans.'] },
      { key: 'collect', title: 'Quelles données nous traitons', paragraphs: ['Pour faire fonctionner le service, le serveur conserve uniquement :'], items: [
        "ton nom d'utilisateur, conservé chiffré avec une empreinte qui sert à le trouver quand quelqu'un le tape exactement, et une empreinte (hash) de ton mot de passe, jamais le mot de passe lui-même ;",
        'les clés publiques et les signatures de tes appareils ;',
        "tes messages, chiffrés, jusqu'à leur suppression ou, dans une discussion avec minuteur, jusqu'à leur expiration ;",
        "pour chaque discussion privée : un identifiant aléatoire, un vérificateur d'accès, l'état chiffré du groupe et le nombre de messages, sans membres, nom ni expéditeurs ;",
        "la sauvegarde chiffrée de tes clés, si tu choisis de l'activer ;",
        "si tu actives les notifications sur un appareil, l'abonnement push de ce navigateur (une adresse auprès de son service push et deux clés de chiffrement), supprimé quand tu les désactives, te déconnectes ou retires l'appareil ;",
        'les signalements que tu envoies volontairement, avec le contenu que tu choisis de joindre.',
      ] },
      { key: 'required', title: "Ce que tu dois fournir", paragraphs: ["Un nom d'utilisateur et un mot de passe sont nécessaires pour créer un compte : sans eux, le service ne peut pas fonctionner. Nous ne te demandons rien d'autre. La sauvegarde chiffrée des clés, les notifications et les signalements sont facultatifs : c'est toi qui décides de les utiliser."] },
      { key: 'company', title: "Dans les espaces d'entreprise", paragraphs: [
        "Dans une entreprise, l'organisation est déclarée, car l'administrateur la gère. Le serveur connaît le nom de l'entreprise, le nombre de personnes, les services et les discussions qui existent et qui en fait partie, les permissions de chaque rôle, ainsi que les tâches qui existent, mais pas qui les a créées ni à qui elles sont attribuées. Pour le serveur, chaque personne est un code aléatoire : il ne reçoit jamais en clair les noms des employés, ni leurs mots de passe. Les noms des employés, des services, des discussions et des rôles, ainsi que le titre, la description et l'échéance des tâches, sont chiffrés avec une clé de l'entreprise que seuls ses appareils possèdent. Le serveur ne conserve l'expéditeur d'aucun message : seuls les membres d'une discussion voient qui a écrit quoi. Le journal des actions d'administration ne contient ni heure ni nom : qui a agi, sur qui et les détails ne peuvent être ouverts qu'avec la clé de l'entreprise, et le serveur ne voit que le type d'action.",
        "Pour les données des employés, le responsable du traitement est l'entreprise qui utilise Palacans, et Palacans les traite pour son compte. L'entreprise doit informer ses employés.",
      ] },
      { key: 'notcollect', title: 'Ce que nous ne collectons pas', items: [
        "les adresses e-mail, numéros de téléphone ou pièces d'identité ;",
        "ton carnet d'adresses, les demandes de contact et les blocages des comptes personnels : ils restent uniquement sur ton appareil, chiffrés ;",
        'les adresses IP et les informations du navigateur dans les sessions et les journaux ;',
        "les heures : ni quand un message a été envoyé ou lu, ni quand un compte a été créé ;",
        'le contenu des messages, réactions et appels, que nous ne pouvons pas lire ;',
        "des données pour la publicité, le profilage ou l'analyse par des tiers : il n'y en a pas.",
      ], after: "Pendant que tu es connecté, le serveur et son hébergeur voient forcément ton adresse IP, mais nous ne l'enregistrons pas. Les notifications push sont facultatives et désactivées tant que tu ne les actives pas. Si tu les actives, le service push de ton navigateur (Google, Apple, Mozilla ou Microsoft) remet un réveil chiffré sans contenu : il sait que quelque chose est arrivé pour ce navigateur et quand, jamais quoi, de qui ni dans quelle discussion. Le téléphone affiche un texte fixe." },
      { key: 'why', title: 'Pourquoi, et sur quelle base juridique', items: [
        'pour fournir le service que tu as demandé, c’est-à-dire créer et gérer ton compte et remettre tes messages (exécution d’un contrat, art. 6.1.b RGPD) ;',
        'pour protéger le service contre les abus et les attaques, par exemple en limitant les tentatives de connexion (intérêt légitime, art. 6.1.f RGPD) ;',
        'pour respecter nos obligations légales (art. 6.1.c RGPD).',
      ] },
      { key: 'retention', title: 'Combien de temps', items: [
        'les données du compte sont conservées tant que le compte existe ;',
        "les messages restent sur le serveur, chiffrés, jusqu'à leur suppression ; dans une discussion avec minuteur, chaque message disparaît de chacun de tes appareils à la fin du minuteur, compté à partir de son arrivée sur cet appareil, et le serveur supprime sa copie chiffrée lors de ses tournées de nettoyage suivantes, sans savoir quand un message a été envoyé ;",
        'les sessions expirent et sont supprimées ;',
        "la sauvegarde chiffrée reste jusqu'à ce que tu la remplaces ou la supprimes ;",
        "quand tu supprimes ton compte, tout ce que le serveur garde sur toi est supprimé aussitôt ; seule reste une empreinte de ton nom d'utilisateur, pour que personne ne puisse l'enregistrer de nouveau. Les messages déjà envoyés restent chez les personnes qui les ont reçus.",
      ] },
      { key: 'where', title: 'Où sont les données', paragraphs: [
        "Les serveurs sont hébergés par Fly.io et la base de données par Neon (Amazon Web Services), tous deux à Francfort (Allemagne) : les données restent dans l'Union européenne. Ces prestataires traitent les données pour notre compte et, étant des entreprises basées aux États-Unis, sont aussi soumis au droit américain. C'est une raison de plus pour laquelle les données les plus sensibles arrivent au serveur déjà chiffrées. Pour les transferts vers les États-Unis, les garanties prévues par le RGPD s'appliquent : Fly.io est certifié dans le cadre du Data Privacy Framework UE-États-Unis et Neon applique les clauses contractuelles types.",
      ] },
      { key: 'rights', title: 'Tes droits', paragraphs: [
        "Tu peux demander à accéder à tes données, les rectifier, les effacer, en limiter le traitement, les recevoir dans un format lisible ou t'opposer à leur traitement. Pour cela, écris au contact indiqué ci-dessus. Tu peux supprimer ton compte toi-même, à tout moment, depuis l'app : menu du compte, puis « Supprimer le compte » ; les comptes d'entreprise sont fermés par l'entreprise. Nous ne pouvons pas te fournir le contenu des messages ni des autres données chiffrées : nous n'avons pas les clés.",
        "Si tu estimes que tes données ne sont pas traitées correctement, tu peux introduire une réclamation auprès de l'autorité de protection des données du pays où tu vis ou travailles. Palacans étant basé en Italie, notre autorité chef de file est le Garante per la protezione dei dati personali.",
        "Nous appliquons les mêmes protections à tout le monde, où que tu vives, et nous ne vendons ni ne partageons de données personnelles. Si la loi de l'endroit où tu vis te donne des droits supplémentaires, par exemple en Californie ou au Brésil, tu peux les exercer en écrivant au contact indiqué ci-dessus.",
      ] },
      { key: 'cookies', title: "Cookies et décisions automatisées", paragraphs: ["Le site n'utilise pas de cookies. Pour fonctionner, il enregistre dans ton navigateur tes clés et l'historique des discussions, chiffrés : c'est un stockage technique nécessaire au service, qui ne sert pas à te pister et que tu peux effacer en supprimant les données du site dans ton navigateur.", "Nous ne prenons aucune décision automatisée te concernant et ne faisons aucun profilage."] },
      { key: 'age', title: 'Âge minimum', paragraphs: ['Palacans est réservé aux personnes âgées d’au moins 16 ans.'] },
      { key: 'changes', title: 'Modifications', paragraphs: ['Si nous modifions cette politique, nous mettons à jour la date en haut de la page.'] },
    ],
  },
  terms: {
    title: 'Conditions',
    dim: 'Quelques règles, écrites clairement.',
    summary: [
      'Tu peux utiliser Palacans si tu as au moins 16 ans.',
      'Les comptes personnels sont gratuits.',
      'Tes clés n’appartiennent qu’à toi : si tu perds ton mot de passe, ton code de récupération et ta phrase secrète, nous ne pouvons rien récupérer.',
    ],
    sections: [
      { key: 'service', title: 'Le service', paragraphs: [
        "Palacans est un service de messagerie chiffré de bout en bout, pour un usage personnel et pour les entreprises. Les comptes personnels sont gratuits ; les espaces d'entreprise s'activent avec un code de licence. En utilisant Palacans, tu acceptes ces conditions.",
      ] },
      { key: 'who', title: 'Qui peut l’utiliser', paragraphs: [
        "Tu dois avoir au moins 16 ans. Si tu utilises Palacans pour le compte d'une entreprise, tu confirmes en avoir le droit.",
      ] },
      { key: 'account', title: 'Ton compte', items: [
        'Garde en sécurité ton mot de passe, ton code de récupération et la phrase secrète de ta sauvegarde : personne d’autre ne les connaît, pas même nous.',
        'Si tu les perds, nous ne pouvons pas récupérer tes messages ni tes clés.',
        'Tu es responsable de ce qui se passe avec ton compte.',
        'Compare le numéro de sécurité avec les personnes à qui tu parles, pour être sûr que personne ne s’interpose.',
      ] },
      { key: 'rules', title: 'Ce qui n’est pas permis', items: [
        'enfreindre la loi ou les droits d’autrui ;',
        'envoyer des contenus illicites, du harcèlement, des menaces ou du spam ;',
        'accéder sans autorisation aux comptes, données ou systèmes d’autres personnes ;',
        'perturber le service, par exemple par des attaques, une charge excessive ou une automatisation abusive ;',
        'te faire passer pour quelqu’un d’autre.',
      ], after: 'La recherche en sécurité de bonne foi est bienvenue, dans le respect de la politique de sécurité.' },
      { key: 'content', title: 'Tes contenus', paragraphs: [
        "Ce que tu écris reste à toi. Nous ne pouvons pas le lire et nous ne l'utilisons à aucune autre fin. Si tu reçois des contenus illicites, tu peux bloquer l'expéditeur et les signaler : un signalement ne nous envoie que ce que tu choisis.",
      ] },
      { key: 'companies', title: 'Pour les entreprises', paragraphs: [
        "L'administrateur gère les comptes des employés mais n'a pas les clés de leurs messages. Comme tout le monde, il ne lit que les discussions dont il est membre, et le serveur n'enregistre pas qui a écrit quoi. L'entreprise doit expliquer à ses employés comment elle utilise Palacans et respecter le droit du travail et les règles de protection des données qui s'appliquent à elle.",
        "L'administrateur doit conserver le code de récupération. Si les administrateurs perdent tous leurs appareils et le code, nous ne pouvons pas récupérer les noms des employés, des services et des rôles : nous n'avons pas la clé.",
      ] },
      { key: 'suspension', title: 'Suspension et fermeture', paragraphs: [
        "Nous pouvons restreindre ou fermer un compte qui enfreint ces conditions ou met en danger la sécurité du service ou d'autres personnes. Tu peux arrêter d'utiliser Palacans à tout moment et supprimer toi-même ton compte depuis l'app ; les comptes d'entreprise sont fermés par l'entreprise.",
      ] },
      { key: 'code', title: 'Le code public', paragraphs: [
        "Le code de l'application est public pour pouvoir être vérifié : sa licence permet de le lire, de le compiler et de le vérifier, pas de le réutiliser dans d'autres produits ou services.",
      ] },
      { key: 'liability', title: 'Disponibilité et responsabilité', paragraphs: [
        "Nous faisons de notre mieux pour que Palacans fonctionne en permanence et en sécurité, mais le service est fourni tel quel, sans garantie d'être toujours disponible ou exempt d'erreurs. Dans les limites permises par la loi, nous ne sommes pas responsables des dommages indirects liés à l'utilisation du service. Cela ne limite pas les droits que la loi de ton pays te reconnaît en tant que consommateur.",
      ] },
      { key: 'law', title: 'Droit applicable', paragraphs: [
        'Ces conditions sont régies par le droit italien, sans préjudice des règles de protection des consommateurs du pays où tu vis.',
      ] },
      { key: 'changes', title: 'Modifications', paragraphs: [
        'Si nous modifions ces conditions, nous mettons à jour la date en haut de la page. Si tu continues à utiliser Palacans après une modification, tu acceptes les nouvelles conditions.',
      ] },
    ],
  },
};

const es = {
  updated: 'Última actualización',
  summaryTitle: 'En resumen',
  contactLabel: 'Contacto',
  contactPending: 'La dirección de contacto del responsable del tratamiento se publicará aquí en breve. Mientras tanto, puedes escribirnos por el canal privado indicado en la página Seguridad.',
  privacy: {
    title: 'Privacidad',
    dim: 'Dicho con claridad.',
    summary: [
      'No te pedimos correo ni número de teléfono.',
      'No podemos leer tus mensajes, tus llamadas ni los nombres de tus grupos.',
      'No guardamos direcciones IP ni horas, y no hay publicidad ni rastreo.',
    ],
    sections: [
      { key: 'controller', title: 'Quién es el responsable', paragraphs: ['El responsable del tratamiento de tus datos es Palacans.'] },
      { key: 'collect', title: 'Qué datos tratamos', paragraphs: ['Para que el servicio funcione, el servidor guarda solo:'], items: [
        'tu nombre de usuario, guardado cifrado junto con una huella que sirve para encontrarlo cuando alguien lo escribe exacto, y un hash de tu contraseña (nunca la contraseña);',
        'las claves públicas y las firmas de tus dispositivos;',
        'tus mensajes, cifrados, hasta que se borran o, en un chat con temporizador, hasta que caducan;',
        'para cada chat privado: un identificador aleatorio, un verificador de acceso, el estado cifrado del grupo y el número de mensajes, sin miembros, nombre ni remitentes;',
        'la copia cifrada de tus claves, si decides activarla;',
        'si activas las notificaciones en un dispositivo, la suscripción push de ese navegador (una dirección en su servicio push y dos claves de cifrado), que se borra cuando las desactivas, cierras sesión o quitas el dispositivo;',
        'los avisos que envías voluntariamente, con el contenido que decides adjuntar.',
      ] },
      { key: 'required', title: "Qué debes facilitar", paragraphs: ["Un nombre de usuario y una contraseña son necesarios para crear una cuenta: sin ellos el servicio no puede funcionar. No te pedimos nada más. La copia cifrada de las claves, las notificaciones y los avisos son opcionales: tú decides si usarlos."] },
      { key: 'company', title: 'En los espacios de empresa', paragraphs: [
        'En una empresa la organización es declarada, porque la gestiona el administrador. El servidor conoce el nombre de la empresa, cuántas personas tiene, qué departamentos y chats existen y quién está en ellos, los permisos de cada rol, y qué tareas existen, pero no quién las creó ni a quién están asignadas. Para el servidor cada persona es un código aleatorio: nunca recibe en claro los nombres de los empleados, ni sus contraseñas. Los nombres de empleados, departamentos, chats y roles, y el título, la descripción y la fecha límite de las tareas, están cifrados con una clave de la empresa que solo tienen sus dispositivos. El servidor no guarda el remitente de ningún mensaje: solo los miembros de un chat ven quién escribió qué. El registro de acciones de administración no contiene horas ni nombres: quién actuó, sobre quién y los detalles solo se pueden abrir con la clave de la empresa, y el servidor solo ve el tipo de acción.',
        'Para los datos de los empleados, el responsable del tratamiento es la empresa que usa Palacans, y Palacans los trata por su cuenta. La empresa debe informar a sus empleados.',
      ] },
      { key: 'notcollect', title: 'Qué no recogemos', items: [
        'direcciones de correo, números de teléfono ni documentos;',
        'tu agenda, las solicitudes de contacto y los bloqueos de las cuentas personales: se quedan solo en tu dispositivo, cifrados;',
        'direcciones IP ni datos del navegador en sesiones y registros;',
        'horas: ni cuándo se envió o leyó un mensaje, ni cuándo se creó una cuenta;',
        'el contenido de mensajes, reacciones y llamadas, que no podemos leer;',
        'datos para publicidad, perfilado o análisis de terceros: no los hay.',
      ], after: 'Mientras estás conectado, el servidor y su proveedor de alojamiento ven necesariamente tu dirección IP, pero no la guardamos. Las notificaciones push son opcionales y están desactivadas hasta que las activas. Si las activas, el servicio push de tu navegador (Google, Apple, Mozilla o Microsoft) entrega un aviso cifrado sin contenido: sabe que ha llegado algo para ese navegador y cuándo, nunca qué, de quién ni en qué chat. El teléfono muestra un texto fijo.' },
      { key: 'why', title: 'Para qué y con qué base jurídica', items: [
        'para prestarte el servicio que has pedido, es decir, crear y gestionar tu cuenta y entregar tus mensajes (ejecución de un contrato, art. 6.1.b RGPD);',
        'para proteger el servicio de abusos y ataques, por ejemplo limitando los intentos de acceso (interés legítimo, art. 6.1.f RGPD);',
        'para cumplir las obligaciones legales (art. 6.1.c RGPD).',
      ] },
      { key: 'retention', title: 'Durante cuánto tiempo', items: [
        'los datos de la cuenta se conservan mientras la cuenta exista;',
        'los mensajes se quedan en el servidor, cifrados, hasta que se borran; en un chat con temporizador, cada mensaje desaparece de cada uno de tus dispositivos cuando se cumple el temporizador, contado desde que llegó a ese dispositivo, y el servidor borra su copia cifrada en sus siguientes rondas de limpieza, sin saber cuándo se envió cada mensaje;',
        'las sesiones caducan y se eliminan;',
        'la copia cifrada se conserva hasta que la sustituyas o la borres;',
        'cuando eliminas tu cuenta, todo lo que el servidor guarda de ti se borra al momento; solo queda una huella de tu nombre de usuario, para que nadie pueda registrarlo de nuevo. Los mensajes que ya enviaste se quedan con quien los recibió.',
      ] },
      { key: 'where', title: 'Dónde están los datos', paragraphs: [
        "Los servidores están alojados por Fly.io y la base de datos por Neon (Amazon Web Services), ambos en Fráncfort (Alemania): los datos se quedan en la Unión Europea. Estos proveedores tratan los datos por nuestra cuenta y, al ser empresas con sede en Estados Unidos, también están sujetos a la ley estadounidense. Es una razón más para que los datos más delicados lleguen al servidor ya cifrados. Para las transferencias a Estados Unidos se aplican las garantías previstas por el RGPD: Fly.io está certificado en el Marco de Privacidad de Datos UE-EE. UU. y Neon aplica las cláusulas contractuales tipo.",
      ] },
      { key: 'rights', title: 'Tus derechos', paragraphs: [
        'Puedes pedir acceder a tus datos, rectificarlos, borrarlos, limitar su tratamiento, recibirlos en un formato legible u oponerte a su tratamiento. Para ello, escribe al contacto indicado arriba. Puedes eliminar tu cuenta tú mismo, cuando quieras, desde la app: menú de la cuenta y luego "Eliminar cuenta"; las cuentas de empresa las cierra la empresa. No podemos darte el contenido de los mensajes ni de otros datos cifrados: no tenemos las claves.',
        'Si crees que tus datos no se tratan correctamente, puedes presentar una reclamación ante la autoridad de protección de datos del país donde vives o trabajas. Como Palacans tiene su sede en Italia, nuestra autoridad principal es el Garante per la protezione dei dati personali.',
        'Aplicamos las mismas protecciones a todos, vivas donde vivas, y no vendemos ni compartimos datos personales. Si la ley del lugar donde vives te da más derechos, por ejemplo en California o en Brasil, puedes ejercerlos escribiendo al contacto indicado arriba.',
      ] },
      { key: 'cookies', title: "Cookies y decisiones automatizadas", paragraphs: ["El sitio no usa cookies. Para funcionar guarda en tu navegador tus claves y el historial de los chats, cifrados: es un almacenamiento técnico necesario para el servicio, no sirve para rastrearte y puedes borrarlo eliminando los datos del sitio en tu navegador.", "No tomamos decisiones automatizadas sobre ti ni elaboramos perfiles."] },
      { key: 'age', title: 'Edad mínima', paragraphs: ['Palacans es solo para personas de al menos 16 años.'] },
      { key: 'changes', title: 'Cambios', paragraphs: ['Si cambiamos esta política, actualizamos la fecha en la parte superior de la página.'] },
    ],
  },
  terms: {
    title: 'Términos',
    dim: 'Pocas reglas, escritas con claridad.',
    summary: [
      'Puedes usar Palacans si tienes al menos 16 años.',
      'Las cuentas personales son gratuitas.',
      'Tus claves son solo tuyas: si pierdes la contraseña, el código de recuperación y la frase de contraseña, no podemos recuperar nada.',
    ],
    sections: [
      { key: 'service', title: 'El servicio', paragraphs: [
        'Palacans es un servicio de mensajería con cifrado de extremo a extremo, para uso personal y para empresas. Las cuentas personales son gratuitas; los espacios de empresa se activan con un código de licencia. Al usar Palacans aceptas estos términos.',
      ] },
      { key: 'who', title: 'Quién puede usarlo', paragraphs: [
        'Debes tener al menos 16 años. Si usas Palacans en nombre de una empresa, confirmas que tienes derecho a hacerlo.',
      ] },
      { key: 'account', title: 'Tu cuenta', items: [
        'Guarda bien tu contraseña, tu código de recuperación y la frase de contraseña de la copia: nadie más los conoce, ni siquiera nosotros.',
        'Si los pierdes, no podemos recuperar tus mensajes ni tus claves.',
        'Eres responsable de lo que ocurra con tu cuenta.',
        'Compara el número de seguridad con las personas con las que hablas, para estar seguro de que nadie se interpone.',
      ] },
      { key: 'rules', title: 'Qué no está permitido', items: [
        'infringir la ley o los derechos de otras personas;',
        'enviar contenidos ilícitos, acoso, amenazas o spam;',
        'acceder sin permiso a cuentas, datos o sistemas de otras personas;',
        'perturbar el servicio, por ejemplo con ataques, carga excesiva o automatizaciones abusivas;',
        'hacerte pasar por otra persona.',
      ], after: 'La investigación de seguridad de buena fe es bienvenida, siguiendo las reglas de la política de seguridad.' },
      { key: 'content', title: 'Tus contenidos', paragraphs: [
        'Lo que escribes sigue siendo tuyo. No podemos leerlo y no lo usamos para ningún otro fin. Si recibes contenidos ilícitos puedes bloquear a quien los envía y denunciarlos: un aviso solo nos envía lo que eliges.',
      ] },
      { key: 'companies', title: 'Para empresas', paragraphs: [
        'El administrador gestiona las cuentas de los empleados, pero no tiene las claves de sus mensajes. Como cualquiera, solo lee los chats de los que es miembro, y el servidor no registra quién escribió qué. La empresa debe explicar a sus empleados cómo usa Palacans y cumplir las leyes laborales y de privacidad que le son aplicables.',
        'El administrador debe guardar el código de recuperación. Si los administradores pierden todos sus dispositivos y el código, no podemos recuperar los nombres de empleados, departamentos y roles: no tenemos la clave.',
      ] },
      { key: 'suspension', title: 'Suspensión y cierre', paragraphs: [
        'Podemos limitar o cerrar una cuenta que infrinja estos términos o ponga en riesgo la seguridad del servicio o de otras personas. Puedes dejar de usar Palacans cuando quieras y eliminar tú mismo tu cuenta desde la app; las cuentas de empresa las cierra la empresa.',
      ] },
      { key: 'code', title: 'El código público', paragraphs: [
        'El código de la app es público para poder verificarlo: su licencia permite leerlo, compilarlo y verificarlo, no reutilizarlo en otros productos o servicios.',
      ] },
      { key: 'liability', title: 'Disponibilidad y responsabilidad', paragraphs: [
        'Hacemos lo posible para que Palacans funcione siempre y de forma segura, pero el servicio se ofrece tal cual, sin garantía de que esté siempre disponible o libre de errores. En la medida en que la ley lo permita, no respondemos de los daños indirectos derivados del uso del servicio. Esto no afecta a los derechos que la ley de tu país te reconoce como consumidor.',
      ] },
      { key: 'law', title: 'Ley aplicable', paragraphs: [
        'Estos términos se rigen por la ley italiana, sin perjuicio de las normas de protección de los consumidores del país donde vives.',
      ] },
      { key: 'changes', title: 'Cambios', paragraphs: [
        'Si cambiamos estos términos, actualizamos la fecha en la parte superior de la página. Si sigues usando Palacans después de un cambio, aceptas los nuevos términos.',
      ] },
    ],
  },
};

const de = {
  updated: 'Zuletzt aktualisiert',
  summaryTitle: 'Kurz gesagt',
  contactLabel: 'Kontakt',
  contactPending: 'Die Kontaktadresse des Verantwortlichen wird hier in Kürze veröffentlicht. Bis dahin erreichst du uns über den privaten Kanal, der auf der Seite Sicherheit beschrieben ist.',
  privacy: {
    title: 'Datenschutz',
    dim: 'Klar gesagt.',
    summary: [
      'Wir fragen nicht nach deiner E-Mail-Adresse oder Telefonnummer.',
      'Wir können deine Nachrichten, Anrufe und Gruppennamen nicht lesen.',
      'Wir speichern keine IP-Adressen und keine Uhrzeiten, und es gibt keine Werbung und kein Tracking.',
    ],
    sections: [
      { key: 'controller', title: 'Wer verantwortlich ist', paragraphs: ['Verantwortlicher für die Verarbeitung deiner Daten ist Palacans.'] },
      { key: 'collect', title: 'Welche Daten wir verarbeiten', paragraphs: ['Damit der Dienst funktioniert, speichert der Server nur:'], items: [
        'deinen Benutzernamen, verschlüsselt gespeichert zusammen mit einem Fingerabdruck, mit dem man ihn findet, wenn jemand ihn genau eintippt, und einen Hash deines Passworts (nie das Passwort selbst);',
        'die öffentlichen Schlüssel und Signaturen deiner Geräte;',
        'deine Nachrichten, verschlüsselt, bis sie gelöscht werden oder, in einem Chat mit Timer, ablaufen;',
        'für jeden privaten Chat: eine zufällige Kennung, einen Zugangsprüfwert, den verschlüsselten Gruppenzustand und die Anzahl der Nachrichten, ohne Mitglieder, Namen oder Absender;',
        'das verschlüsselte Backup deiner Schlüssel, wenn du es einschaltest;',
        'wenn du Benachrichtigungen auf einem Gerät einschaltest, das Push-Abonnement dieses Browsers (eine Adresse bei seinem Push-Dienst und zwei Verschlüsselungsschlüssel), das gelöscht wird, wenn du sie ausschaltest, dich abmeldest oder das Gerät entfernst;',
        'Meldungen, die du absichtlich sendest, mit dem Inhalt, den du anhängst.',
      ] },
      { key: 'required', title: "Was du angeben musst", paragraphs: ["Benutzername und Passwort sind nötig, um ein Konto zu erstellen: Ohne sie kann der Dienst nicht funktionieren. Mehr verlangen wir nicht. Das verschlüsselte Schlüssel-Backup, Benachrichtigungen und Meldungen sind freiwillig: Du entscheidest, ob du sie nutzt."] },
      { key: 'company', title: 'In Firmenbereichen', paragraphs: [
        'In einem Unternehmen ist die Organisation offengelegt, weil der Admin sie verwaltet. Der Server kennt den Namen des Unternehmens, die Anzahl der Personen, welche Abteilungen und Chats es gibt und wer darin ist, die Rechte jeder Rolle sowie, welche Aufgaben es gibt, aber nicht, wer sie erstellt hat oder wem sie zugewiesen sind. Für den Server steht jede Person für einen zufälligen Code: Er erhält nie die Namen der Mitarbeitenden im Klartext und auch nicht ihre Passwörter. Die Namen von Mitarbeitenden, Abteilungen, Chats und Rollen sowie Titel, Beschreibung und Fälligkeit der Aufgaben sind mit einem Schlüssel des Unternehmens verschlüsselt, den nur seine Geräte haben. Der Server speichert bei keiner Nachricht den Absender: Wer was geschrieben hat, sehen nur die Mitglieder eines Chats. Das Protokoll der Admin-Aktionen enthält weder Uhrzeiten noch Namen: Wer gehandelt hat, an wem und die Details lassen sich nur mit dem Schlüssel des Unternehmens öffnen, und der Server sieht nur die Art der Aktion.',
        'Für die Daten der Mitarbeitenden ist das Unternehmen, das Palacans nutzt, der Verantwortliche; Palacans verarbeitet sie in seinem Auftrag. Das Unternehmen muss seine Mitarbeitenden informieren.',
      ] },
      { key: 'notcollect', title: 'Was wir nicht erheben', items: [
        'E-Mail-Adressen, Telefonnummern oder Ausweisdokumente;',
        'dein Adressbuch, Kontaktanfragen und Blockierungen privater Konten: Sie bleiben nur auf deinem Gerät, verschlüsselt;',
        'IP-Adressen und Browserdaten in Sitzungen und Protokollen;',
        'Uhrzeiten: weder wann eine Nachricht gesendet oder gelesen wurde noch wann ein Konto erstellt wurde;',
        'den Inhalt von Nachrichten, Reaktionen und Anrufen, den wir nicht lesen können;',
        'Daten für Werbung, Profilbildung oder Analysen durch Dritte: Es gibt keine.',
      ], after: 'Während du verbunden bist, sehen der Server und sein Hosting-Anbieter zwangsläufig deine IP-Adresse, aber wir speichern sie nicht. Push-Benachrichtigungen sind freiwillig und aus, bis du sie einschaltest. Wenn du sie einschaltest, stellt der Push-Dienst deines Browsers (Google, Apple, Mozilla oder Microsoft) ein verschlüsseltes Wecksignal ohne Inhalt zu: Er erfährt, dass für diesen Browser etwas angekommen ist und wann, nie was, von wem oder in welchem Chat. Das Telefon zeigt einen festen Text.' },
      { key: 'why', title: 'Wozu und auf welcher Rechtsgrundlage', items: [
        'um dir den gewünschten Dienst zu erbringen, also dein Konto zu erstellen und zu verwalten und deine Nachrichten zuzustellen (Vertragserfüllung, Art. 6 Abs. 1 lit. b DSGVO);',
        'um den Dienst vor Missbrauch und Angriffen zu schützen, zum Beispiel durch die Begrenzung von Anmeldeversuchen (berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO);',
        'um gesetzliche Pflichten zu erfüllen (Art. 6 Abs. 1 lit. c DSGVO).',
      ] },
      { key: 'retention', title: 'Wie lange', items: [
        'Kontodaten bleiben gespeichert, solange das Konto besteht;',
        'Nachrichten bleiben verschlüsselt auf dem Server, bis sie gelöscht werden; in einem Chat mit Timer verschwindet jede Nachricht von jedem deiner Geräte, wenn der Timer abläuft, gerechnet ab ihrer Ankunft auf diesem Gerät, und der Server löscht seine verschlüsselte Kopie in seinen nächsten Aufräumrunden, ohne zu wissen, wann eine Nachricht gesendet wurde;',
        'Sitzungen laufen ab und werden gelöscht;',
        'das verschlüsselte Backup bleibt, bis du es ersetzt oder löschst;',
        'wenn du dein Konto löschst, wird alles, was der Server über dich speichert, sofort gelöscht; nur ein Fingerabdruck deines Benutzernamens bleibt, damit ihn niemand erneut registrieren kann. Bereits gesendete Nachrichten bleiben bei den Empfängern.',
      ] },
      { key: 'where', title: 'Wo die Daten liegen', paragraphs: [
        "Die Server werden von Fly.io betrieben und die Datenbank von Neon (Amazon Web Services), beide in Frankfurt (Deutschland): Die Daten bleiben in der Europäischen Union. Diese Anbieter verarbeiten die Daten in unserem Auftrag und unterliegen als Unternehmen mit Sitz in den USA auch US-Recht. Auch deshalb erreichen die sensibelsten Daten den Server bereits verschlüsselt. Für Übermittlungen in die USA gelten die von der DSGVO vorgesehenen Garantien: Fly.io ist nach dem EU-US Data Privacy Framework zertifiziert, und Neon wendet die Standardvertragsklauseln an.",
      ] },
      { key: 'rights', title: 'Deine Rechte', paragraphs: [
        'Du kannst Auskunft über deine Daten verlangen, sie berichtigen, löschen, ihre Verarbeitung einschränken, sie in einem lesbaren Format erhalten oder der Verarbeitung widersprechen. Dafür schreib an den oben genannten Kontakt. Dein Konto kannst du jederzeit selbst in der App löschen: Kontomenü, dann „Konto löschen“; Firmenkonten schließt die Firma. Den Inhalt von Nachrichten und anderen verschlüsselten Daten können wir dir nicht geben: Wir haben die Schlüssel nicht.',
        'Wenn du meinst, dass deine Daten nicht korrekt verarbeitet werden, kannst du dich bei der Datenschutzaufsichtsbehörde des Landes beschweren, in dem du lebst oder arbeitest. Da Palacans seinen Sitz in Italien hat, ist unsere federführende Behörde der Garante per la protezione dei dati personali.',
        'Wir wenden für alle denselben Schutz an, egal wo du lebst, und wir verkaufen oder teilen keine personenbezogenen Daten. Wenn dir das Recht an deinem Wohnort weitere Rechte gibt, zum Beispiel in Kalifornien oder Brasilien, kannst du sie ausüben, indem du an den oben genannten Kontakt schreibst.',
      ] },
      { key: 'cookies', title: "Cookies und automatisierte Entscheidungen", paragraphs: ["Die Website verwendet keine Cookies. Damit sie funktioniert, speichert sie deine Schlüssel und den Chatverlauf verschlüsselt in deinem Browser: Das ist technisch notwendiger Speicher, er dient nicht dazu, dich zu verfolgen, und du kannst ihn löschen, indem du die Website-Daten in deinem Browser entfernst.", "Wir treffen keine automatisierten Entscheidungen über dich und erstellen keine Profile."] },
      { key: 'age', title: 'Mindestalter', paragraphs: ['Palacans ist nur für Personen ab 16 Jahren.'] },
      { key: 'changes', title: 'Änderungen', paragraphs: ['Wenn wir diese Erklärung ändern, aktualisieren wir das Datum oben auf der Seite.'] },
    ],
  },
  terms: {
    title: 'Nutzungsbedingungen',
    dim: 'Wenige Regeln, klar geschrieben.',
    summary: [
      'Du kannst Palacans ab 16 Jahren nutzen.',
      'Private Konten sind kostenlos.',
      'Deine Schlüssel gehören nur dir: Wenn du Passwort, Wiederherstellungscode und Passphrase verlierst, können wir nichts wiederherstellen.',
    ],
    sections: [
      { key: 'service', title: 'Der Dienst', paragraphs: [
        'Palacans ist ein Messaging-Dienst mit Ende-zu-Ende-Verschlüsselung, für private Nutzung und für Unternehmen. Private Konten sind kostenlos; Firmenbereiche werden mit einem Lizenzcode aktiviert. Wenn du Palacans nutzt, akzeptierst du diese Bedingungen.',
      ] },
      { key: 'who', title: 'Wer es nutzen darf', paragraphs: [
        'Du musst mindestens 16 Jahre alt sein. Wenn du Palacans für ein Unternehmen nutzt, bestätigst du, dass du dazu berechtigt bist.',
      ] },
      { key: 'account', title: 'Dein Konto', items: [
        'Bewahre Passwort, Wiederherstellungscode und Backup-Passphrase sicher auf: Niemand sonst kennt sie, auch wir nicht.',
        'Wenn du sie verlierst, können wir deine Nachrichten und Schlüssel nicht wiederherstellen.',
        'Du bist für das verantwortlich, was mit deinem Konto geschieht.',
        'Vergleiche die Sicherheitsnummer mit den Menschen, mit denen du sprichst, damit sich niemand dazwischenschaltet.',
      ] },
      { key: 'rules', title: 'Was nicht erlaubt ist', items: [
        'gegen Gesetze oder die Rechte anderer verstoßen;',
        'rechtswidrige Inhalte, Belästigung, Drohungen oder Spam senden;',
        'ohne Erlaubnis auf Konten, Daten oder Systeme anderer zugreifen;',
        'den Dienst stören, zum Beispiel durch Angriffe, übermäßige Last oder missbräuchliche Automatisierung;',
        'dich als jemand anderes ausgeben.',
      ], after: 'Sicherheitsforschung in gutem Glauben ist willkommen, nach den Regeln der Sicherheitsrichtlinie.' },
      { key: 'content', title: 'Deine Inhalte', paragraphs: [
        'Was du schreibst, gehört dir. Wir können es nicht lesen und nutzen es für keinen anderen Zweck. Wenn du rechtswidrige Inhalte erhältst, kannst du den Absender blockieren und melden: Eine Meldung schickt uns nur, was du auswählst.',
      ] },
      { key: 'companies', title: 'Für Unternehmen', paragraphs: [
        'Der Admin verwaltet die Konten der Mitarbeitenden, hat aber nicht die Schlüssel zu ihren Nachrichten. Wie alle anderen liest er nur die Chats, in denen er Mitglied ist, und der Server speichert nicht, wer was geschrieben hat. Das Unternehmen muss seinen Mitarbeitenden erklären, wie es Palacans nutzt, und die für es geltenden Arbeits- und Datenschutzgesetze einhalten.',
        'Der Admin muss den Wiederherstellungscode sicher aufbewahren. Verlieren die Admins alle Geräte und den Code, können wir die Namen von Mitarbeitenden, Abteilungen und Rollen nicht wiederherstellen: Wir haben den Schlüssel nicht.',
      ] },
      { key: 'suspension', title: 'Sperrung und Schließung', paragraphs: [
        'Wir können ein Konto einschränken oder schließen, das gegen diese Bedingungen verstößt oder die Sicherheit des Dienstes oder anderer Menschen gefährdet. Du kannst Palacans jederzeit nicht mehr nutzen und dein Konto selbst in der App löschen; Firmenkonten schließt die Firma.',
      ] },
      { key: 'code', title: 'Der öffentliche Code', paragraphs: [
        'Der Code der App ist öffentlich, damit er geprüft werden kann: Seine Lizenz erlaubt es, ihn zu lesen, zu bauen und zu prüfen, aber nicht, ihn in anderen Produkten oder Diensten wiederzuverwenden.',
      ] },
      { key: 'liability', title: 'Verfügbarkeit und Haftung', paragraphs: [
        'Wir tun unser Bestes, damit Palacans zuverlässig und sicher funktioniert, aber der Dienst wird so bereitgestellt, wie er ist, ohne Garantie, dass er immer verfügbar oder fehlerfrei ist. Soweit gesetzlich zulässig, haften wir nicht für indirekte Schäden aus der Nutzung des Dienstes. Deine Rechte als Verbraucher nach dem Recht deines Landes bleiben unberührt.',
      ] },
      { key: 'law', title: 'Anwendbares Recht', paragraphs: [
        'Diese Bedingungen unterliegen italienischem Recht, unbeschadet der Verbraucherschutzvorschriften des Landes, in dem du lebst.',
      ] },
      { key: 'changes', title: 'Änderungen', paragraphs: [
        'Wenn wir diese Bedingungen ändern, aktualisieren wir das Datum oben auf der Seite. Wenn du Palacans nach einer Änderung weiter nutzt, akzeptierst du die neuen Bedingungen.',
      ] },
    ],
  },
};

// [palacan-guida1] Ospiti delle aziende: una sezione dell'informativa subito dopo "company", in ogni lingua.
const OSPITI_PRIVACY = {
  en: { key: 'guests', title: "Guests of a company", paragraphs: [
    "A company can invite a person from outside to a conversation for a limited time. The guest joins with their personal Palacans account, using a one-time code contained in the link: the server does not know which account the guest is. It knows only that the company has a conversation with a guest and how long it lasts.",
    "The people from the company in that conversation read what the guest writes and, when it ends, keep it read-only. For these messages the company is the controller. What the guest has already received stays on their device.",
  ] },
  it: { key: 'guests', title: "Ospiti di un'azienda", paragraphs: [
    "Un'azienda può invitare una persona esterna a una conversazione per un tempo limitato. L'ospite entra con il suo account Palacans personale, usando un codice usa e getta contenuto nel link: il server non sa quale account sia l'ospite. Sa solo che l'azienda ha una conversazione con un ospite e quanto dura.",
    "Le persone dell'azienda in quella conversazione leggono quello che l'ospite scrive e, quando finisce, la conservano in sola lettura. Per questi messaggi il titolare è l'azienda. Quello che l'ospite ha già ricevuto resta sul suo dispositivo.",
  ] },
  fr: { key: 'guests', title: "Invités d'une entreprise", paragraphs: [
    "Une entreprise peut inviter une personne extérieure à une conversation pour une durée limitée. L'invité entre avec son compte Palacans personnel, grâce à un code à usage unique contenu dans le lien : le serveur ne sait pas de quel compte il s'agit. Il sait seulement que l'entreprise a une conversation avec un invité et combien de temps elle dure.",
    "Les personnes de l'entreprise présentes dans cette conversation lisent ce que l'invité écrit et, à la fin, la conservent en lecture seule. Pour ces messages, le responsable du traitement est l'entreprise. Ce que l'invité a déjà reçu reste sur son appareil.",
  ] },
  es: { key: 'guests', title: "Invitados de una empresa", paragraphs: [
    "Una empresa puede invitar a una persona externa a una conversación durante un tiempo limitado. El invitado entra con su cuenta personal de Palacans, usando un código de un solo uso incluido en el enlace: el servidor no sabe qué cuenta es la del invitado. Solo sabe que la empresa tiene una conversación con un invitado y cuánto dura.",
    "Las personas de la empresa que están en esa conversación leen lo que escribe el invitado y, cuando termina, la conservan en solo lectura. Para estos mensajes, el responsable del tratamiento es la empresa. Lo que el invitado ya ha recibido permanece en su dispositivo.",
  ] },
  de: { key: 'guests', title: "Gäste eines Unternehmens", paragraphs: [
    "Ein Unternehmen kann eine externe Person für begrenzte Zeit zu einem Gespräch einladen. Der Gast tritt mit seinem persönlichen Palacans-Konto bei, über einen Einmalcode im Link: Der Server weiß nicht, welches Konto der Gast ist. Er weiß nur, dass das Unternehmen ein Gespräch mit einem Gast führt und wie lange es dauert.",
    "Die Personen aus dem Unternehmen in diesem Gespräch lesen, was der Gast schreibt, und behalten es nach dem Ende schreibgeschützt. Für diese Nachrichten ist das Unternehmen der Verantwortliche. Was der Gast bereits erhalten hat, bleibt auf seinem Gerät.",
  ] },
};
for (const [lingua, sezione] of Object.entries(OSPITI_PRIVACY)) {
  const sezioni = ({ en, it, fr, es, de })[lingua].privacy.sections;
  const dopo = sezioni.findIndex((s) => s.key === 'company');
  if (dopo >= 0 && !sezioni.some((s) => s.key === 'guests')) sezioni.splice(dopo + 1, 0, sezione);
}

export const TESTI_LEGALI = { en, it, fr, es, de };
for (const [lingua, aggiunta] of Object.entries(AGGIUNTE)) aggiungiFile(TESTI_LEGALI[lingua], aggiunta);  // [palacan-legali27]
dividiTermini(TESTI_LEGALI);  // [palacan-consenso3] personali e aziendali separati

/** Testi legali nella lingua scelta (inglese se la lingua non c'e'). */
export function useTestiLegali() {
  const { i18n } = useTranslation();
  const lingua = String((i18n && (i18n.resolvedLanguage || i18n.language)) || 'en').split('-')[0];
  return TESTI_LEGALI[lingua] || TESTI_LEGALI.en;
}
