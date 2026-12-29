// src/components/testiCasaAzienda.js  [palacan-grafica2]  Inglese se la lingua non c'e'.
const TESTI = {
  it: {
    saluti: ['Buongiorno', 'Buon pomeriggio', 'Buonasera'], nuovi: (n) => (n === 1 ? 'Hai un messaggio nuovo.' : `Hai ${n} messaggi nuovi.`), lettoTutto: 'Hai letto tutto.',
    scrivi: 'Scrivi', daFare: 'Da fare', niente: 'Qui compaiono le attività dei tuoi reparti assegnate a te o a tutti.', amministra: 'Amministrazione',
    oggi: 'Oggi', domani: 'Domani', scaduta: 'Scaduta',
  },
  en: {
    saluti: ['Good morning', 'Good afternoon', 'Good evening'], nuovi: (n) => (n === 1 ? 'You have one new message.' : `You have ${n} new messages.`), lettoTutto: 'You\'re all caught up.',
    scrivi: 'New message', daFare: 'To do', niente: 'Tasks from your departments assigned to you or to everyone show up here.', amministra: 'Manage company',
    oggi: 'Today', domani: 'Tomorrow', scaduta: 'Overdue',
  },
  fr: {
    saluti: ['Bonjour', 'Bon après-midi', 'Bonsoir'], nuovi: (n) => (n === 1 ? 'Vous avez un nouveau message.' : `Vous avez ${n} nouveaux messages.`), lettoTutto: 'Vous avez tout lu.',
    scrivi: 'Écrire', daFare: 'À faire', niente: 'Les tâches de vos services qui vous sont attribuées, ou attribuées à tous, apparaissent ici.', amministra: 'Gérer l\'entreprise',
    oggi: 'Aujourd\'hui', domani: 'Demain', scaduta: 'En retard',
  },
  es: {
    saluti: ['Buenos días', 'Buenas tardes', 'Buenas noches'], nuovi: (n) => (n === 1 ? 'Tienes un mensaje nuevo.' : `Tienes ${n} mensajes nuevos.`), lettoTutto: 'Lo has leído todo.',
    scrivi: 'Escribir', daFare: 'Por hacer', niente: 'Aquí aparecen las tareas de tus departamentos asignadas a ti o a todos.', amministra: 'Administrar la empresa',
    oggi: 'Hoy', domani: 'Mañana', scaduta: 'Vencida',
  },
  de: {
    saluti: ['Guten Morgen', 'Guten Tag', 'Guten Abend'], nuovi: (n) => (n === 1 ? 'Du hast eine neue Nachricht.' : `Du hast ${n} neue Nachrichten.`), lettoTutto: 'Du hast alles gelesen.',
    scrivi: 'Schreiben', daFare: 'Zu erledigen', niente: 'Hier erscheinen Aufgaben deiner Abteilungen, die dir oder allen zugewiesen sind.', amministra: 'Firma verwalten',
    oggi: 'Heute', domani: 'Morgen', scaduta: 'Überfällig',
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
