// src/utils/nomiDispositivi.js  [palacan-disp1]
//
// Nomi dei dispositivi ("iPhone · Safari", "Windows · Chrome", o un nome scelto). Dal taglio dic31 il server non
// conserva piu' l'etichetta dei dispositivi (privacy): ogni dispositivo compariva come "Dispositivo senza nome" e non
// si capiva quale revocare. Ora i nomi vivono cifrati nei dati personali (voce "nomi_dispositivi", anche nel backup):
// il server non li vede, e tutti i tuoi dispositivi li imparano con la sincronia del backup.
//   { "<device_id>": { nome, quando } }   - fra due versioni dello stesso dispositivo vale la piu' recente
import { leggiDato, salvaDato } from './cronologiaLocale';
import { utenteCorrenteNomi } from './nomiStanze';

export const VOCE_NOMI_DISPOSITIVI = 'nomi_dispositivi';
export const EVENTO_NOMI_DISPOSITIVI = 'palacan:nomi-dispositivi';
export const MAX_NOME = 40;
const MAX_VOCI = 200;

const comeOggetto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const pulisci = (nome) => String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME);

/** Nome automatico dal browser: "iPhone · Safari", "Android · Chrome", "Mac · Firefox", "Windows · Edge"... */
export function nomeAutomatico(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '', toccoMultiplo = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0) {
  const u = String(ua || '');
  let sistema = 'Computer';
  if (/iPhone|iPod/i.test(u)) sistema = 'iPhone';
  else if (/iPad/i.test(u) || (/Macintosh/i.test(u) && Number(toccoMultiplo) > 1)) sistema = 'iPad';
  else if (/Android/i.test(u)) sistema = /Mobile/i.test(u) ? 'Android' : 'Tablet Android';
  else if (/Windows/i.test(u)) sistema = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(u)) sistema = 'Mac';
  else if (/CrOS/i.test(u)) sistema = 'Chromebook';
  else if (/Linux/i.test(u)) sistema = 'Linux';
  let browser = null;
  if (/Edg\//i.test(u)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(u)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(u)) browser = 'Samsung Internet';
  else if (/Firefox\/|FxiOS/i.test(u)) browser = 'Firefox';
  else if (/Chrome\/|CriOS/i.test(u)) browser = 'Chrome';
  else if (/Safari\//i.test(u)) browser = 'Safari';
  return browser ? `${sistema} · ${browser}` : sistema;
}

/** Unione tra dispositivi e backup: per ogni dispositivo il nome piu' recente. */
export function unisciNomiDispositivi(a, b) {
  const x = comeOggetto(a);
  const y = comeOggetto(b);
  const unito = {};
  for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) {
    const p = x[id];
    const q = y[id];
    const buono = (v) => v && typeof v === 'object' && pulisci(v.nome);
    if (buono(p) && buono(q)) unito[id] = Number(q.quando || 0) >= Number(p.quando || 0) ? q : p;
    else if (buono(q)) unito[id] = q;
    else if (buono(p)) unito[id] = p;
  }
  const voci = Object.entries(unito);
  if (voci.length <= MAX_VOCI) return unito;
  return Object.fromEntries(voci.sort((m, n) => Number(n[1].quando || 0) - Number(m[1].quando || 0)).slice(0, MAX_VOCI));
}

export async function leggiNomiDispositivi(utente = utenteCorrenteNomi()) {
  if (!utente) return {};
  try {
    return comeOggetto(await leggiDato(utente, VOCE_NOMI_DISPOSITIVI));
  } catch (_) {
    return {};
  }
}

async function scrivi(utente, deviceId, nome, quando) {
  const attuali = await leggiNomiDispositivi(utente);
  const nuovi = unisciNomiDispositivi(attuali, { [deviceId]: { nome, quando } });
  await salvaDato(utente, VOCE_NOMI_DISPOSITIVI, nuovi);
  try { window.dispatchEvent(new CustomEvent(EVENTO_NOMI_DISPOSITIVI)); } catch (_) { /* prove */ }
  return nuovi;
}

/** Al primo accesso da questo dispositivo: nome automatico (se non ne ha gia' uno). true se l'ha scritto. */
export async function assicuraNomeQuestoDispositivo(deviceId, utente = utenteCorrenteNomi()) {
  const id = String(deviceId || '').trim();
  if (!id || !utente) return false;
  const nomi = await leggiNomiDispositivi(utente);
  if (nomi[id] && pulisci(nomi[id].nome)) return false;
  await scrivi(utente, id, nomeAutomatico(), 1);  // quando=1: qualsiasi nome scelto a mano vince
  return true;
}

/** Nome scelto dall'utente. Restituisce il nome salvato, o null se vuoto. */
export async function rinominaDispositivo(deviceId, nome, utente = utenteCorrenteNomi(), ora = Date.now()) {
  const id = String(deviceId || '').trim();
  const pulito = pulisci(nome);
  if (!id || !utente || !pulito) return null;
  await scrivi(utente, id, pulito, ora);
  return pulito;
}
