// src/utils/giorniMessaggi.js  [palacan-errori1]
// Separatori di giorno nella chat: scorrendo indietro si vede dove cambia il giorno ("Oggi", "Ieri", "lunedì",
// "3 dicembre", "3 dicembre 2025"). Solo dall'ora del messaggio, che c'e' gia' nella bolla: niente dati nuovi.

function istante(m) {
  const t = Date.parse((m && (m.created_at || m.createdAt)) || '');
  return Number.isNaN(t) ? null : t;
}

export function giornoDi(m) {
  const t = istante(m);
  if (t === null) return null;
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** true se prima del messaggio idx va il separatore (primo della lista o giorno diverso dal precedente). */
export function serveSeparatore(lista, idx) {
  if (!Array.isArray(lista) || !lista[idx]) return false;
  const giorno = giornoDi(lista[idx]);
  if (!giorno) return false;
  for (let i = idx - 1; i >= 0; i -= 1) {
    const prima = giornoDi(lista[i]);
    if (prima) return prima !== giorno;
  }
  return true;
}

const mezzanotte = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function etichettaGiorno(m, { ora = Date.now(), lingua = 'it', oggi = 'Oggi', ieri = 'Ieri' } = {}) {
  const t = istante(m);
  if (t === null) return '';
  const giorni = Math.round((mezzanotte(ora) - mezzanotte(t)) / 86400000);
  if (giorni === 0) return oggi;
  if (giorni === 1) return ieri;
  try {
    if (giorni > 1 && giorni < 7) return new Intl.DateTimeFormat(lingua, { weekday: 'long' }).format(new Date(t));
    const stessoAnno = new Date(t).getFullYear() === new Date(ora).getFullYear();
    return new Intl.DateTimeFormat(lingua, stessoAnno ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(t));
  } catch (_) {
    return new Date(t).toLocaleDateString();
  }
}
