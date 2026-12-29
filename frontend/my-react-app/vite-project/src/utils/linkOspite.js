// src/utils/linkOspite.js  [palacan-ospiti2]
//
// Link d'invito di un'azienda per un ospite: /o/<token>#s=<segreto>&e=<chi invita>.
// Il token lo conosce il server (solo la sua impronta); il SEGRETO e chi invita stanno dopo il # e non arrivano mai al
// server. Dal segreto l'app ricava il gettone con cui l'ospite entra; appena entrato lo cambia (il link non vale piu').
// Qui solo funzioni pure (niente rete): link, lettura del frammento, invito in sospeso, forma della chat nell'elenco.

import { segnaChatOspite } from './chatOspiteNote';  // [palacan-ospiti4] formaOspite segna le chat con ospite (solo in memoria)
const CHIAVE_PENDENTE = 'palacan_ospite_pendente';
const FORMA_TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const FORMA_NOME = /^[^\s#&]{1,100}$/;

const pulisci = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100) : '');

export function tokenValido(token) {
  return FORMA_TOKEN.test(String(token || ''));
}

// [palacan-nomiaz3] nome: chi invita e' un codice per il server; il nome sta anche lui dopo il #, che al server non arriva
export function linkOspite(origine, token, segreto, invitante, nome = '') {
  const chi = pulisci(nome);
  return `${String(origine || '').replace(/\/+$/, '')}/o/${token}#s=${encodeURIComponent(segreto)}&e=${encodeURIComponent(invitante)}${chi && chi !== invitante ? `&n=${encodeURIComponent(chi)}` : ''}`;
}

// { segreto, invitante } dal frammento (#s=...&e=...), oppure null.
export function leggiFrammentoOspite(frammento) {
  const testo = String(frammento || '').replace(/^#/, '');
  const valori = {};
  for (const parte of testo.split('&')) {
    const i = parte.indexOf('=');
    if (i <= 0) continue;
    try {
      valori[parte.slice(0, i)] = decodeURIComponent(parte.slice(i + 1));
    } catch (_) {
      return null;
    }
  }
  const segreto = String(valori.s || '');
  const invitante = String(valori.e || '').trim();
  if (segreto.length < 32 || segreto.length > 200 || !FORMA_NOME.test(invitante)) return null;
  const nome = pulisci(valori.n);
  return nome ? { segreto, invitante, nome } : { segreto, invitante };
}

// L'invito resta in sospeso mentre l'ospite crea l'account o accede (anche dopo un ricaricamento della pagina).
export function salvaOspitePendente(voce) {
  try {
    if (voce && tokenValido(voce.token) && voce.segreto && voce.invitante) {
      window.localStorage.setItem(CHIAVE_PENDENTE, JSON.stringify(conAzienda({ token: voce.token, segreto: voce.segreto, invitante: voce.invitante }, voce.azienda, voce.nome)));  // [palacan-rospiti1]
    }
  } catch (_) {
    /* senza localStorage l'invito si usa solo restando sulla pagina */
  }
}

export function leggiOspitePendente() {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHIAVE_PENDENTE) || 'null');
    return v && tokenValido(v.token) && v.segreto && v.invitante ? v : null;
  } catch (_) {
    return null;
  }
}

export function dimenticaOspitePendente() {
  try {
    window.localStorage.removeItem(CHIAVE_PENDENTE);
  } catch (_) {
    /* niente */
  }
}

// La chat ospite come arriva dall'elenco del server (dipendenti): room_kind 'ospite', aziendale.
//   - finita ("chiusa"): resta aziendale, in sola lettura (canale identificato, la cronologia la legge chi c'era);
//   - con il segreto sul dispositivo: per l'app e' un piccolo gruppo privato (canale anonimo con il gettone);
//   - senza segreto (link non ancora usato, o collega che non ha ancora accettato): non si mostra.
export function formaOspite(room, segretoDi = () => null) {
  if (!room || typeof room !== 'object' || (room.room_kind ?? room.roomKind) !== 'ospite') return room;
  const id = room.id ?? room.room_id ?? room.roomId ?? null;
  if (id) segnaChatOspite(id);  // [palacan-ospiti4] per lo stato del gruppo: l'ospite non e' tra i partecipanti del server
  if (room.chiusa) return { ...room, ospite: true, chiusa: true };
  if (id && segretoDi(id)) {
    return {
      ...room,
      ospite: true,
      room_kind: 'consumer',
      roomKind: 'consumer',
      is_corporate: false,
      isCorporate: false,
      workspace_id: null,
      workspaceId: null,
    };
  }
  if (id) nascosteSenzaSegreto.add(String(id));  // [palacan-ospiti7]
  return { ...room, ospite: true, nascosta: true };
}

// [palacan-ospiti7] Chat ospite nascoste perche' il segreto non c'era ANCORA (all'avvio i segreti si caricano dopo il primo elenco).
// Appena caricati i segreti, App chiede se qualcuna ora si puo' mostrare: se si', l'elenco si ricarica una volta.
const nascosteSenzaSegreto = new Set();
export function ospiteNascostaOraConSegreto(segretoDi = () => null) {
  let ora = false;
  for (const id of Array.from(nascosteSenzaSegreto)) {
    if (segretoDi(id)) {
      nascosteSenzaSegreto.delete(id);
      ora = true;
    }
  }
  return ora;
}

// Minuti -> { quanti, unita: 'minuti' | 'ore' | 'giorni' } (la forma piu' semplice esatta).
export function scomponiDurata(minuti) {
  const n = Math.max(0, Math.round(Number(minuti) || 0));
  if (n && n % 1440 === 0) return { quanti: n / 1440, unita: 'giorni' };
  if (n && n % 60 === 0) return { quanti: n / 60, unita: 'ore' };
  return { quanti: n, unita: 'minuti' };
}


// [palacan-ospiti5] Account aziendale sulla pagina d'invito: "Esci e usa un account personale". L'uscita ricarica la pagina
// su '/': l'invito e dove tornare restano per questa SCHEDA (sessionStorage), poi App riapre la pagina del link.
const CHIAVE_RITORNO = 'palacan_ospite_ritorno';

export function segnaRitornoOspite(voce) {
  try {
    if (voce && tokenValido(voce.token) && voce.segreto && voce.invitante) {
      window.sessionStorage.setItem(CHIAVE_RITORNO, JSON.stringify(conAzienda({ token: voce.token, segreto: voce.segreto, invitante: voce.invitante }, voce.azienda, voce.nome)));  // [palacan-rospiti1]
    }
  } catch (_) {
    /* senza sessionStorage si riapre il link a mano */
  }
}

// Una volta sola: l'invito da riprendere dopo l'uscita, oppure null.
export function prendiRitornoOspite() {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(CHIAVE_RITORNO) || 'null');
    window.sessionStorage.removeItem(CHIAVE_RITORNO);
    return v && tokenValido(v.token) && v.segreto && v.invitante ? v : null;
  } catch (_) {
    return null;
  }
}

// [palacan-rospiti1] il nome dell'azienda (da GET /ospiti/link) resta con l'invito: serve al nome della chat sul dispositivo dell'ospite
function conAzienda(voce, azienda, nome) {
  const a = pulisci(azienda);
  const n = pulisci(nome);  // [palacan-nomiaz3]
  return { ...voce, ...(a ? { azienda: a } : {}), ...(n ? { nome: n } : {}) };
}
