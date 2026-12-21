// src/components/testiOspite.js  [palacan-ospiti2]
//
// Palacans - testi della pagina del link di un'azienda per un ospite (/o/...), nelle cinque lingue dell'app (inglese
// per impostazione predefinita). Seguono la lingua scelta nel selettore, come testiInvito.

import { scomponiDurata } from '../utils/linkOspite';

const en = {
  caricamento: 'Opening your invite…',
  ingresso: 'Joining the conversation…',
  titolo: (azienda) => `${azienda} invites you to a conversation`,
  titoloSenzaNome: "You've been invited to a conversation",
  conChi: (chi) => `With ${chi}`,
  durata: (testo) => `Access lasts ${testo} from when you join.`,
  unita: { minuti: (n) => (n === 1 ? '1 minute' : `${n} minutes`), ore: (n) => (n === 1 ? '1 hour' : `${n} hours`), giorni: (n) => (n === 1 ? '1 day' : `${n} days`) },
  spiegazione: 'Messages are end-to-end encrypted.',
  account: "To join you need a personal Palacans account (it's free).",
  creaAccount: 'Create an account',
  accedi: 'I already have an account',
  entra: 'Join the conversation',
  aziendale: 'To join, sign in with a personal Palacans account, not a company one.',
  nonDisponibile: 'This invite is no longer available',
  nonDisponibileSpiega: 'The link may have expired, already been used or been closed. Ask the person who invited you for a new one.',
  incompleto: 'This link is incomplete',  // [palacan-ospiti5]
  incompletoSpiega: 'The last part, after the # sign, holds the secret key and is missing. Open the link straight from the message you received instead of copying it from the address bar.',
  esci: 'Sign out and use a personal account',
  suggerimento: 'Hover over the letters, or tap them',
  rivedi: 'Replay',
  privacy: 'Privacy',
};

const it = {
  caricamento: "Apertura dell'invito…",
  ingresso: 'Ingresso nella conversazione…',
  titolo: (azienda) => `${azienda} ti invita a una conversazione`,
  titoloSenzaNome: 'Hai ricevuto un invito a una conversazione',
  conChi: (chi) => `Con ${chi}`,
  durata: (testo) => `L'accesso dura ${testo} da quando entri.`,
  unita: { minuti: (n) => (n === 1 ? '1 minuto' : `${n} minuti`), ore: (n) => (n === 1 ? '1 ora' : `${n} ore`), giorni: (n) => (n === 1 ? '1 giorno' : `${n} giorni`) },
  spiegazione: 'I messaggi sono cifrati end-to-end.',
  account: 'Per entrare ti serve un account Palacans personale (è gratuito).',
  creaAccount: 'Crea un account',
  accedi: 'Ho già un account',
  entra: 'Entra nella conversazione',
  aziendale: 'Per entrare accedi con un account Palacans personale, non con quello aziendale.',
  nonDisponibile: 'Questo invito non è più disponibile',
  nonDisponibileSpiega: 'Il link potrebbe essere scaduto, già usato o chiuso. Chiedi a chi ti ha invitato di mandartene uno nuovo.',
  incompleto: 'Il link è incompleto',  // [palacan-ospiti5]
  incompletoSpiega: 'Manca la parte finale, quella dopo il simbolo #, che contiene la chiave segreta. Apri il link direttamente dal messaggio che ti hanno mandato, senza copiarlo dalla barra degli indirizzi.',
  esci: 'Esci e usa un account personale',
  suggerimento: 'Passa sopra le lettere, o toccale',
  rivedi: 'Rivedi',
  privacy: 'Privacy',
};

const fr = {
  caricamento: "Ouverture de l'invitation…",
  ingresso: 'Entrée dans la conversation…',
  titolo: (azienda) => `${azienda} vous invite à une conversation`,
  titoloSenzaNome: 'Vous avez reçu une invitation à une conversation',
  conChi: (chi) => `Avec ${chi}`,
  durata: (testo) => `L'accès dure ${testo} à partir de votre entrée.`,
  unita: { minuti: (n) => (n === 1 ? '1 minute' : `${n} minutes`), ore: (n) => (n === 1 ? '1 heure' : `${n} heures`), giorni: (n) => (n === 1 ? '1 jour' : `${n} jours`) },
  spiegazione: 'Les messages sont chiffrés de bout en bout.',
  account: "Pour entrer, il vous faut un compte Palacans personnel (c'est gratuit).",
  creaAccount: 'Créer un compte',
  accedi: "J'ai déjà un compte",
  entra: 'Entrer dans la conversation',
  aziendale: "Pour entrer, connectez-vous avec un compte Palacans personnel, pas avec celui de l'entreprise.",
  nonDisponibile: "Cette invitation n'est plus disponible",
  nonDisponibileSpiega: "Le lien a peut-être expiré, déjà été utilisé ou été fermé. Demandez-en un nouveau à la personne qui vous a invité.",
  incompleto: 'Ce lien est incomplet',  // [palacan-ospiti5]
  incompletoSpiega: "La dernière partie, après le signe #, contient la clé secrète et elle manque. Ouvrez le lien directement depuis le message reçu, sans le copier depuis la barre d'adresse.",
  esci: 'Se déconnecter et utiliser un compte personnel',
  suggerimento: 'Survolez les lettres, ou touchez-les',
  rivedi: 'Revoir',
  privacy: 'Confidentialité',
};

const es = {
  caricamento: 'Abriendo tu invitación…',
  ingresso: 'Entrando en la conversación…',
  titolo: (azienda) => `${azienda} te invita a una conversación`,
  titoloSenzaNome: 'Has recibido una invitación a una conversación',
  conChi: (chi) => `Con ${chi}`,
  durata: (testo) => `El acceso dura ${testo} desde que entras.`,
  unita: { minuti: (n) => (n === 1 ? '1 minuto' : `${n} minutos`), ore: (n) => (n === 1 ? '1 hora' : `${n} horas`), giorni: (n) => (n === 1 ? '1 día' : `${n} días`) },
  spiegazione: 'Los mensajes están cifrados de extremo a extremo.',
  account: 'Para entrar necesitas una cuenta personal de Palacans (es gratuita).',
  creaAccount: 'Crear una cuenta',
  accedi: 'Ya tengo una cuenta',
  entra: 'Entrar en la conversación',
  aziendale: 'Para entrar, inicia sesión con una cuenta personal de Palacans, no con la de la empresa.',
  nonDisponibile: 'Esta invitación ya no está disponible',
  nonDisponibileSpiega: 'Puede que el enlace haya caducado, ya se haya usado o se haya cerrado. Pide uno nuevo a quien te invitó.',
  incompleto: 'Este enlace está incompleto',  // [palacan-ospiti5]
  incompletoSpiega: 'Falta la última parte, después del signo #, que contiene la clave secreta. Abre el enlace directamente desde el mensaje que recibiste, sin copiarlo de la barra de direcciones.',
  esci: 'Cerrar sesión y usar una cuenta personal',
  suggerimento: 'Pasa sobre las letras, o tócalas',
  rivedi: 'Repetir',
  privacy: 'Privacidad',
};

const de = {
  caricamento: 'Einladung wird geöffnet…',
  ingresso: 'Du trittst dem Gespräch bei…',
  titolo: (azienda) => `${azienda} lädt dich zu einem Gespräch ein`,
  titoloSenzaNome: 'Du hast eine Einladung zu einem Gespräch erhalten',
  conChi: (chi) => `Mit ${chi}`,
  durata: (testo) => `Der Zugang gilt ${testo} ab deinem Beitritt.`,
  unita: { minuti: (n) => (n === 1 ? '1 Minute' : `${n} Minuten`), ore: (n) => (n === 1 ? '1 Stunde' : `${n} Stunden`), giorni: (n) => (n === 1 ? '1 Tag' : `${n} Tage`) },
  spiegazione: 'Die Nachrichten sind Ende-zu-Ende-verschlüsselt.',
  account: 'Zum Beitreten brauchst du ein persönliches Palacans-Konto (kostenlos).',
  creaAccount: 'Konto erstellen',
  accedi: 'Ich habe schon ein Konto',
  entra: 'Dem Gespräch beitreten',
  aziendale: 'Melde dich zum Beitreten mit einem persönlichen Palacans-Konto an, nicht mit dem des Unternehmens.',
  nonDisponibile: 'Diese Einladung ist nicht mehr verfügbar',
  nonDisponibileSpiega: 'Der Link ist vielleicht abgelaufen, wurde schon benutzt oder geschlossen. Bitte die Person, die dich eingeladen hat, um einen neuen.',
  incompleto: 'Dieser Link ist unvollständig',  // [palacan-ospiti5]
  incompletoSpiega: 'Der letzte Teil nach dem #-Zeichen enthält den geheimen Schlüssel und fehlt. Öffne den Link direkt aus der Nachricht, die du bekommen hast, statt ihn aus der Adressleiste zu kopieren.',
  esci: 'Abmelden und ein persönliches Konto verwenden',
  suggerimento: 'Fahre über die Buchstaben oder tippe sie an',
  rivedi: 'Wiederholen',
  privacy: 'Datenschutz',
};

const TESTI = { en, it, fr, es, de };

export function testiOspite(lingua) {
  return TESTI[lingua] || en;
}

export function testoDurata(t, minuti) {
  const { quanti, unita } = scomponiDurata(minuti);
  return t.unita[unita](quanti);
}

export const LINGUE_OSPITE = Object.keys(TESTI);
