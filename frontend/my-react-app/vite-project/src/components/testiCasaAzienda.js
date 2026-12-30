// src/components/testiCasaAzienda.js  [palacan-grafica2]  Inglese se la lingua non c'e'.
const TESTI = {
  it: {
    saluti: ['Buongiorno', 'Buon pomeriggio', 'Buonasera'], nuovi: (n) => (n === 1 ? 'Hai un messaggio nuovo.' : `Hai ${n} messaggi nuovi.`), lettoTutto: 'Hai letto tutto.',
    scrivi: 'Scrivi', daFare: 'Da fare', niente: 'Qui compaiono le attività dei tuoi reparti assegnate a te o a tutti.', amministra: 'Amministrazione',
    oggi: 'Oggi', domani: 'Domani', scaduta: 'Scaduta',
    // [palacan-azienda58]
    chat: 'Chat', colleghi: 'Colleghi', gestione: 'Gestione', profilo: 'Il tuo profilo', menu: 'Sezioni', nuovaCosa: 'Cosa da fare', cosa: 'Cosa c\'è da fare?', reparto: 'Reparto', entro: 'Entro quando (se serve)', aggiungi: 'Aggiungi', chiudi: 'Chiudi', fattoTutto: 'Non c\'è niente da fare', fatta: 'Fatta:', annulla: 'Annulla', segna: 'Segna come fatta:', errore: 'Non salvato. Riprova.', cerca: 'Cerca un collega', nessuno: 'Nessun collega trovato', spiegaColleghi: 'Tocca un nome per scrivergli in privato.', amministratore: 'Amministratore', aspetto: 'Aspetto', auto: 'Automatico', chiaro: 'Chiaro', scuro: 'Scuro', vediTutte: 'Vedi tutte', tutti: 'Tutti', posti: 'posti usati', ospiti: 'ospiti', giorni: 'licenza fino al', giorno: 'giorno', giorniN: 'giorni', su: 'su', indietroA: 'Indietro',
    repartoCosa: 'Uno spazio di lavoro, con le persone che scegli tu',  // [palacan-colori2]
    primoMessaggio: 'Non vi siete ancora scritti qui. Rompi il ghiaccio.', saluta: 'Saluta', ciao: 'Ciao!',  // [palacan-chat60]
    sezioni: { dashboard: 'Posti, licenza e colore', rooms: 'Crea e gestisci i reparti', users: 'Aggiungi, blocca, cambia ruolo', guests: 'Persone esterne invitate', roles: 'Chi può fare cosa', sessions: 'Da dove si collegano', audit: 'Chi ha fatto cosa', guide: 'Come si fa, passo per passo' },
  },
  en: {
    saluti: ['Good morning', 'Good afternoon', 'Good evening'], nuovi: (n) => (n === 1 ? 'You have one new message.' : `You have ${n} new messages.`), lettoTutto: 'You\'re all caught up.',
    scrivi: 'New message', daFare: 'To do', niente: 'Tasks from your departments assigned to you or to everyone show up here.', amministra: 'Manage company',
    oggi: 'Today', domani: 'Tomorrow', scaduta: 'Overdue',
    // [palacan-azienda58]
    chat: 'Chat', colleghi: 'Colleagues', gestione: 'Manage', profilo: 'Your profile', menu: 'Sections', nuovaCosa: 'New task', cosa: 'What needs doing?', reparto: 'Department', entro: 'Due by (optional)', aggiungi: 'Add', chiudi: 'Close', fattoTutto: 'Nothing to do', fatta: 'Done:', annulla: 'Undo', segna: 'Mark as done:', errore: 'Not saved. Try again.', cerca: 'Search for a colleague', nessuno: 'No colleague found', spiegaColleghi: 'Tap a name to write to them privately.', amministratore: 'Administrator', aspetto: 'Appearance', auto: 'Automatic', chiaro: 'Light', scuro: 'Dark', vediTutte: 'See all', tutti: 'All', posti: 'seats used', ospiti: 'guests', giorni: 'license until', giorno: 'day', giorniN: 'days', su: 'of', indietroA: 'Back',
    repartoCosa: 'A workspace with the people you choose',  // [palacan-colori2]
    primoMessaggio: 'Nothing here yet. Break the ice.', saluta: 'Say hi', ciao: 'Hi!',  // [palacan-chat60]
    sezioni: { dashboard: 'Seats, license and color', rooms: 'Create and manage departments', users: 'Add, block, change role', guests: 'People invited from outside', roles: 'Who can do what', sessions: 'Where people sign in from', audit: 'Who did what', guide: 'How to, step by step' },
  },
  fr: {
    saluti: ['Bonjour', 'Bon après-midi', 'Bonsoir'], nuovi: (n) => (n === 1 ? 'Vous avez un nouveau message.' : `Vous avez ${n} nouveaux messages.`), lettoTutto: 'Vous avez tout lu.',
    scrivi: 'Écrire', daFare: 'À faire', niente: 'Les tâches de vos services qui vous sont attribuées, ou attribuées à tous, apparaissent ici.', amministra: 'Gérer l\'entreprise',
    oggi: 'Aujourd\'hui', domani: 'Demain', scaduta: 'En retard',
    // [palacan-azienda58]
    chat: 'Chat', colleghi: 'Collègues', gestione: 'Gestion', profilo: 'Votre profil', menu: 'Sections', nuovaCosa: 'Nouvelle tâche', cosa: 'Que faut-il faire ?', reparto: 'Service', entro: 'Pour quand (facultatif)', aggiungi: 'Ajouter', chiudi: 'Fermer', fattoTutto: 'Rien à faire', fatta: 'Fait :', annulla: 'Annuler', segna: 'Marquer comme fait :', errore: 'Non enregistré. Réessayez.', cerca: 'Chercher un collègue', nessuno: 'Aucun collègue trouvé', spiegaColleghi: 'Touchez un nom pour lui écrire en privé.', amministratore: 'Administrateur', aspetto: 'Apparence', auto: 'Automatique', chiaro: 'Clair', scuro: 'Sombre', vediTutte: 'Tout voir', tutti: 'Tous', posti: 'places utilisées', ospiti: 'invités', giorni: 'licence jusqu\'au', giorno: 'jour', giorniN: 'jours', su: 'sur', indietroA: 'Retour',
    repartoCosa: 'Un espace de travail avec les personnes de votre choix',  // [palacan-colori2]
    primoMessaggio: 'Rien ici pour le moment. Brisez la glace.', saluta: 'Dire bonjour', ciao: 'Bonjour !',  // [palacan-chat60]
    sezioni: { dashboard: 'Places, licence et couleur', rooms: 'Créer et gérer les services', users: 'Ajouter, bloquer, changer de rôle', guests: 'Personnes extérieures invitées', roles: 'Qui peut faire quoi', sessions: 'D\'où ils se connectent', audit: 'Qui a fait quoi', guide: 'Comment faire, pas à pas' },
  },
  es: {
    saluti: ['Buenos días', 'Buenas tardes', 'Buenas noches'], nuovi: (n) => (n === 1 ? 'Tienes un mensaje nuevo.' : `Tienes ${n} mensajes nuevos.`), lettoTutto: 'Lo has leído todo.',
    scrivi: 'Escribir', daFare: 'Por hacer', niente: 'Aquí aparecen las tareas de tus departamentos asignadas a ti o a todos.', amministra: 'Administrar la empresa',
    oggi: 'Hoy', domani: 'Mañana', scaduta: 'Vencida',
    // [palacan-azienda58]
    chat: 'Chat', colleghi: 'Colegas', gestione: 'Gestión', profilo: 'Tu perfil', menu: 'Secciones', nuovaCosa: 'Nueva tarea', cosa: '¿Qué hay que hacer?', reparto: 'Departamento', entro: 'Para cuándo (opcional)', aggiungi: 'Añadir', chiudi: 'Cerrar', fattoTutto: 'No hay nada que hacer', fatta: 'Hecha:', annulla: 'Deshacer', segna: 'Marcar como hecha:', errore: 'No se ha guardado. Inténtalo de nuevo.', cerca: 'Buscar a un colega', nessuno: 'No se ha encontrado a nadie', spiegaColleghi: 'Toca un nombre para escribirle en privado.', amministratore: 'Administrador', aspetto: 'Aspecto', auto: 'Automático', chiaro: 'Claro', scuro: 'Oscuro', vediTutte: 'Ver todas', tutti: 'Todos', posti: 'plazas usadas', ospiti: 'invitados', giorni: 'licencia hasta el', giorno: 'día', giorniN: 'días', su: 'de', indietroA: 'Atrás',
    repartoCosa: 'Un espacio de trabajo con las personas que elijas',  // [palacan-colori2]
    primoMessaggio: 'Aquí todavía no hay nada. Rompe el hielo.', saluta: 'Saludar', ciao: '¡Hola!',  // [palacan-chat60]
    sezioni: { dashboard: 'Plazas, licencia y color', rooms: 'Crea y gestiona los departamentos', users: 'Añadir, bloquear, cambiar el rol', guests: 'Personas de fuera invitadas', roles: 'Quién puede hacer qué', sessions: 'Desde dónde se conectan', audit: 'Quién ha hecho qué', guide: 'Cómo se hace, paso a paso' },
  },
  de: {
    saluti: ['Guten Morgen', 'Guten Tag', 'Guten Abend'], nuovi: (n) => (n === 1 ? 'Du hast eine neue Nachricht.' : `Du hast ${n} neue Nachrichten.`), lettoTutto: 'Du hast alles gelesen.',
    scrivi: 'Schreiben', daFare: 'Zu erledigen', niente: 'Hier erscheinen Aufgaben deiner Abteilungen, die dir oder allen zugewiesen sind.', amministra: 'Firma verwalten',
    oggi: 'Heute', domani: 'Morgen', scaduta: 'Überfällig',
    // [palacan-azienda58]
    chat: 'Chat', colleghi: 'Kollegen', gestione: 'Verwalten', profilo: 'Dein Profil', menu: 'Bereiche', nuovaCosa: 'Neue Aufgabe', cosa: 'Was ist zu tun?', reparto: 'Abteilung', entro: 'Bis wann (optional)', aggiungi: 'Hinzufügen', chiudi: 'Schließen', fattoTutto: 'Nichts zu tun', fatta: 'Erledigt:', annulla: 'Rückgängig', segna: 'Als erledigt markieren:', errore: 'Nicht gespeichert. Versuche es erneut.', cerca: 'Kollegen suchen', nessuno: 'Niemand gefunden', spiegaColleghi: 'Tippe auf einen Namen, um privat zu schreiben.', amministratore: 'Administrator', aspetto: 'Darstellung', auto: 'Automatisch', chiaro: 'Hell', scuro: 'Dunkel', vediTutte: 'Alle ansehen', tutti: 'Alle', posti: 'Plätze belegt', ospiti: 'Gäste', giorni: 'Lizenz bis', giorno: 'Tag', giorniN: 'Tage', su: 'von', indietroA: 'Zurück',
    repartoCosa: 'Ein Arbeitsbereich mit den Personen deiner Wahl',  // [palacan-colori2]
    primoMessaggio: 'Hier ist noch nichts. Brich das Eis.', saluta: 'Hallo sagen', ciao: 'Hallo!',  // [palacan-chat60]
    sezioni: { dashboard: 'Plätze, Lizenz und Farbe', rooms: 'Abteilungen anlegen und verwalten', users: 'Hinzufügen, sperren, Rolle ändern', guests: 'Eingeladene externe Personen', roles: 'Wer was darf', sessions: 'Von wo sie sich anmelden', audit: 'Wer was getan hat', guide: 'So geht\'s, Schritt für Schritt' },
  },
};
export const LINGUE_CASA = Object.keys(TESTI);
export const testoCasa = (lingua) => TESTI[String(lingua || 'en').slice(0, 2)] || TESTI.en;
export const saluto = (x, ora) => x.saluti[ora >= 5 && ora < 13 ? 0 : ora >= 13 && ora < 18 ? 1 : 2];

/** Quando scade un'attivita', detto a parole: { testo, scaduta } o null. */
export function scadenza(quando, x, lingua, adesso = new Date()) {
  const d = quando ? new Date(quando) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  const giorno = (g) => Date.UTC(g.getFullYear(), g.getMonth(), g.getDate()) / 86400000;
  const tra = giorno(d) - giorno(adesso);
  if (tra < 0) return { testo: x.scaduta, scaduta: true };
  if (tra === 0) return { testo: x.oggi, scaduta: false };
  if (tra === 1) return { testo: x.domani, scaduta: false };
  return { testo: d.toLocaleDateString(lingua || 'en', tra < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }), scaduta: false };
}
