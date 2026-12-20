// src/utils/statoGruppo.js
//
// Palacans - METADATI A4.2b: stato del gruppo cifrato e firmato (membri, nome, creatore).
//
// Lo stato di una chat privata e' un piccolo documento che il server conserva SENZA saperlo leggere
// (GET/PUT /rooms/{id}/stato con il gettone di stanza, A4.2a):
//   cifratura: chiave AES-GCM derivata dal segreto di stanza (HKDF-SHA256, info "palacan-stato-v1"),
//              dati autenticati "palacan-stato-v1:<stanza>" (uno stato non si puo' spostare su un'altra stanza)
//   firma:     chiave Ed25519 dell'account Olm di chi lo modifica, sul testo canonico (chiavi ordinate) di tutto
//              tranne la firma; la chiave dichiarata deve essere quella PUBBLICATA per l'autore (come le buste A2.4)
// Regole (le fa rispettare l'app di ciascun membro, non il server):
//   - rinominare e togliere altri membri: solo il creatore;  - uscire: ciascuno per se';
//   - aggiungere membri: qualunque membro;  - il creatore non cambia;  - la versione cresce sempre.
// In questo passo lo stato si costruisce IN PARALLELO: l'app lo usera' per condividere le chiavi dall'A4.4.

import Olm from '../crypto/olm.js';  // [palacan-vodozemac]
import * as apiService from '../apiService';
import { gettoneDa, segretoConfermato } from './segretiStanze';
import { ruotaSegretoStanza } from './segretiStanze';  // [palacan-m6a4]
import { imparaNomeStanza } from './nomiStanze';
import { chiaveFirmaPerQuestoAccount } from './firmaAutore';  // [palacan-n5e]
import { improntePqFirmaPerChiave } from './firmaAutore';  // [palacan-pq5c]
import { chiaveGarantitaDaPrincipale } from './firmaDispositiviV2';  // [palacan-g2firmav2]
import { chiaveOlmAncoraGarantita } from './garanziaDispositivi';  // [palacan-kric2]
import { salvaDato as salvaDatoG5, leggiDato as leggiDatoG5 } from './cronologiaLocale';  // [palacan-g5stato]
import { richiediChiavePqFirma } from './firmaAutore';  // [palacan-grp3]
import { firmaIbrida, firmaIbridaPronta, verificaIbrida, chiavePqFirmaNota } from './firmaPq';  // [palacan-pq5c]
import { chiavePrincipalePerBackup, firmaConPrincipale, improntaPrincipale } from './chiavePrincipale';  // [palacan-g6stato]
import { valutaPrincipale } from './fiduciaContatti';  // [palacan-g6stato]
import { statoSalvatoValido } from './unioneStatiGruppi';  // [palacan-g6stato]
import { eChatOspite } from './chatOspiteNote';  // [palacan-ospiti4] l'ospite non e' mai iscritto sul server

const INFO = new TextEncoder().encode('palacan-stato-v1');
const stati = new Map(); // stanza -> ultimo stato valido (in memoria; sul dispositivo dall'A4.3)

function base64(bytes) {
  let testo = '';
  for (const b of new Uint8Array(bytes)) testo += String.fromCharCode(b);
  return btoa(testo);
}

function daBase64(testo) {
  return Uint8Array.from(atob(String(testo || '')), (c) => c.charCodeAt(0));
}

// JSON con le chiavi in ordine: lo stesso contenuto da' sempre lo stesso testo da firmare.
export function canonico(valore) {
  if (Array.isArray(valore)) return `[${valore.map(canonico).join(',')}]`;
  if (valore && typeof valore === 'object') {
    return `{${Object.keys(valore).sort().map((k) => `${JSON.stringify(k)}:${canonico(valore[k])}`).join(',')}}`;
  }
  return JSON.stringify(valore === undefined ? null : valore);
}

async function chiaveStato(segreto) {
  const materiale = await crypto.subtle.importKey('raw', daBase64(segreto), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: INFO },
    materiale, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

function datiAutenticati(roomId) {
  return new TextEncoder().encode(`palacan-stato-v1:${roomId}`);
}

export async function cifraStato(segreto, roomId, contenuto) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: datiAutenticati(roomId) },
    await chiaveStato(segreto), new TextEncoder().encode(JSON.stringify(contenuto)),
  ));
  const uscita = new Uint8Array(12 + cifrato.length);
  uscita.set(nonce, 0);
  uscita.set(cifrato, 12);
  return base64(uscita);
}

export async function decifraStato(segreto, roomId, blob) {
  const dati = daBase64(blob);
  const chiaro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: dati.slice(0, 12), additionalData: datiAutenticati(roomId) },
    await chiaveStato(segreto), dati.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(chiaro));
}

function verificaOlm(chiave, testo, firma) {
  const utilita = new Olm.Utility();
  try {
    utilita.ed25519_verify(chiave, testo, firma);
    return true;
  } catch (_) {
    return false;
  } finally {
    utilita.free();
  }
}

function senzaFirma(contenuto) {
  const { firma, firma_pq, ...resto } = contenuto;  // [palacan-pq5c] firma_pq copre lo stesso testo della firma ed25519
  return resto;
}

// [palacan-g6stato] Testo firmato dalla CHIAVE PRINCIPALE: il contenuto senza nessuna firma. La firma del dispositivo (e la sua
// parte ibrida) coprono invece anche firma_principale: un'app di prima verifica lo stato come sempre.
function senzaFirme(contenuto) {
  const { firma, firma_pq, firma_principale, ...resto } = contenuto;
  return resto;
}

// [palacan-pq5c] Stanze in cui si e' gia' visto uno stato con firma ibrida valida: da li' in poi uno stato con la sola
// ed25519 di un autore che ha una chiave ML-DSA-65 non vale piu' (niente downgrade). Sul dispositivo, per utente.
const archivioIbride = (io) => `palacan_stato_ibrido_${String(io || '').trim()}`;

function stanzeIbride(io) {
  try {
    const o = JSON.parse(localStorage.getItem(archivioIbride(io)) || '[]');
    return Array.isArray(o) ? o : [];
  } catch (_) {
    return [];
  }
}

function segnaStanzaIbrida(io, roomId) {
  if (!io) return;
  const elenco = stanzeIbride(io);
  if (elenco.includes(String(roomId))) return;
  try {
    localStorage.setItem(archivioIbride(io), JSON.stringify(elenco.concat(String(roomId)).slice(-2000)));
  } catch (_) { /* archivio pieno: si risegna al prossimo stato */ }
}

/**
 * [palacan-pq5c] Firma ibrida dello stato, per chi legge "io": 'valida' (ed25519 E ML-DSA-65 reggono), 'ammessa'
 * (autore senza chiave ML-DSA-65: come prima), 'da_aggiornare' (stato scritto prima della chiave ML-DSA-65: valido,
 * da riscrivere con la firma ibrida) o 'rifiutata' (parte ibrida falsa, chiave non ancora scaricata, o sola ed25519
 * dove si e' gia' visto uno stato ibrido).
 */
export function esitoIbridoStato({ io, contenuto, testo }) {
  const impronte = io ? improntePqFirmaPerChiave(io, contenuto.autore, contenuto.chiave_firma) : [];
  const fp = contenuto.firma_pq && typeof contenuto.firma_pq === 'object' ? contenuto.firma_pq : null;
  if (fp && impronte.includes(String(fp.q || ''))) {
    const pubblica = chiavePqFirmaNota(io, fp.q);
    if (!pubblica) {  // [palacan-grp3] la chiave ML-DSA-65 dell'autore non e' ancora qui: la si chiede (si scarica e si verifica), poi si riprova
      richiediChiavePqFirma(io, contenuto.autore, contenuto.chiave_firma, fp.q);
      return 'rifiutata';
    }
    return verificaIbrida({ contesto: 'stato-gruppo', ed: contenuto.chiave_firma, pubblica, messaggio: testo, fe: fp.fe, fq: fp.fq })
      ? 'valida' : 'rifiutata';
  }
  if (!impronte.length) return 'ammessa';
  return stanzeIbride(io).includes(String(contenuto.stanza)) ? 'rifiutata' : 'da_aggiornare';
}

function elenco(membri) {
  return Array.from(new Set((membri || []).map((m) => String(m)))).sort();
}

// Regole della modifica (la firma si controlla a parte).
// [palacan-m6a2] ingressi: { membro: versione dello stato a cui e' entrato }. Chi entra prende la versione nuova; chi
// c'era la tiene per sempre; una volta che lo stato ha gli ingressi non li puo' piu' perdere (niente downgrade).
export function transizioneValida(precedente, nuovo, roomId) {
  if (!nuovo || nuovo.v !== 1 || String(nuovo.stanza) !== String(roomId)) return false;
  if (!Array.isArray(nuovo.membri) || !nuovo.creatore || !nuovo.autore || !Number.isInteger(nuovo.versione)) return false;
  if (!ingressiValidi(precedente, nuovo)) return false;  // [palacan-m6a2]
  if (!precedente) return nuovo.membri.includes(nuovo.autore);
  if (nuovo.versione <= precedente.versione || nuovo.creatore !== precedente.creatore) return false;
  const eCreatore = nuovo.autore === precedente.creatore;
  if (!eCreatore && !precedente.membri.includes(nuovo.autore)) return false;
  const tolti = precedente.membri.filter((m) => !nuovo.membri.includes(m));
  if (tolti.length && !eCreatore && !(tolti.length === 1 && tolti[0] === nuovo.autore)) return false;
  if ((nuovo.nome ?? null) !== (precedente.nome ?? null) && !eCreatore) return false;
  return true;
}

// [palacan-m6a2] Regole delle versioni d'ingresso.
export function ingressiValidi(precedente, nuovo) {
  const ing = nuovo.ingressi;
  if (ing === undefined) return !(precedente && precedente.ingressi);
  if (!ing || typeof ing !== 'object' || Array.isArray(ing)) return false;
  if (Object.keys(ing).some((k) => !nuovo.membri.includes(k))) return false;
  for (const m of nuovo.membri) {
    const v = ing[m];
    if (!Number.isInteger(v) || v < 0 || v > nuovo.versione) return false;
    // [palacan-m6a5d2a] primo stato visto da questo dispositivo (appena entrati, o pagina ricaricata): la storia non
    // si conosce, valgono solo i limiti. Lo stato di nascita (versione 1) resta con la regola severa.
    if (!precedente && nuovo.versione > 1) continue;
    const cera = Boolean(precedente && precedente.membri.includes(m));
    if (!cera && v !== nuovo.versione) return false;
    if (cera && precedente.ingressi && v !== precedente.ingressi[m]) return false;
    if (cera && !precedente.ingressi && v > precedente.versione) return false;
  }
  return true;
}

// [palacan-m6a2] Ingressi della prossima versione: chi c'era tiene il suo (0 = da prima degli ingressi), chi entra
// prende la versione nuova.
export function prossimiIngressi(precedente, membri, versioneNuova) {
  const prima = precedente && precedente.ingressi && typeof precedente.ingressi === 'object' ? precedente.ingressi : {};
  const giaDentro = new Set((precedente && precedente.membri) || []);
  const uscita = {};
  for (const m of elenco(membri)) {
    if (giaDentro.has(m)) uscita[m] = Number.isInteger(prima[m]) ? prima[m] : 0;
    else uscita[m] = versioneNuova;
  }
  return uscita;
}

// Firma valida, chiave pubblicata per l'autore, modifica permessa.
// [palacan-g6stato] Con la firma della CHIAVE PRINCIPALE dell'autore che regge non serve che il dispositivo che ha scritto sia ancora
// attivo (cambio di telefono, ripristino, revoca, scadenza dopo 30 giorni): la persona e' la stessa. La firma del
// dispositivo e le regole della modifica restano obbligatorie. Senza firma principale valida: le regole di prima.
export async function statoValido(contenuto, precedente, roomId, { verifica = verificaOlm, chiavePubblicata, io = null, ibrido = esitoIbridoStato, principaleAutore = null, verificaPrincipale = verificaFirmaPrincipale }) {
  if (!contenuto || !contenuto.firma || !contenuto.chiave_firma) return false;
  const testoFirmato = canonico(senzaFirma(contenuto));
  if (!verifica(contenuto.chiave_firma, testoFirmato, contenuto.firma)) return false;
  if (!(await firmaPrincipaleRegge(contenuto, principaleAutore, verificaPrincipale))) {  // [palacan-g6stato]
    if (!(await chiavePubblicata(contenuto.autore, contenuto.chiave_firma))) return false;
    if (ibrido({ io, contenuto, testo: testoFirmato }) === 'rifiutata') return false;  // [palacan-pq5c]
  }
  return transizioneValida(precedente, contenuto, roomId);
}

function applica(roomId, contenuto) {
  stati.set(String(roomId), contenuto);
  statiDalDisco.delete(String(roomId));  // [palacan-g5stato] confermato dal server in questa sessione
  salvaStatiG5();  // [palacan-g5stato]
  if (contenuto.nome) imparaNomeStanza(roomId, contenuto.nome, Date.parse(contenuto.modificato_il) || 0);
}

async function leggiEVerifica(roomId, segreto, gettone, dip) {
  await caricaStatiSalvati(dip.io);  // [palacan-g5stato] ultimo stato valido salvato sul dispositivo (una volta per utente)
  const { stato, versione } = await dip.leggi(roomId, gettone);
  if (!stato) return { versione: Number(versione) || 0, contenuto: null };
  const contenuto = await decifraStato(segreto, roomId, stato);
  await dalDiscoSeServe(dip.io, roomId, contenuto);  // [palacan-g6stato] stato verificato arrivato dal backup (un mio altro dispositivo)
  const precedente = stati.get(String(roomId)) || null;
  const precedenteDalDisco = Boolean(precedente) && statiDalDisco.has(String(roomId));  // [palacan-g5stato]
  const valido = contenuto.versione === Number(versione)
    && (precedente && precedente.versione === contenuto.versione
      ? canonico(precedente) === canonico(contenuto)
      : (await statoValido(contenuto, precedente, roomId, dip))
        || (precedenteDalDisco && await validoDopoRicarica(contenuto, precedente, roomId, dip)));  // [palacan-g5stato]
  if (valido) applica(roomId, contenuto);
  // [palacan-m6a4] [palacan-g5stato] chi torna dopo un ricaricamento non cambia il segreto per uscite gia' viste (e gestite) da chi c'era
  if (valido && !precedenteDalDisco) ruotaSeTolti(roomId, precedente, contenuto, dip.io, dip);
  if (valido && dip.io && !dip.ruota && rotazioniInSospeso.has(String(roomId))) riprovaRotazione(roomId, contenuto, dip);  // [palacan-grp1] cambio rimasto a meta'
  // [palacan-pq5c] stato con firma ibrida valida: stanza segnata (da qui niente stati con la sola ed25519);
  // stato scritto prima della chiave ML-DSA-65: valido, da riscrivere con la firma ibrida
  const esitoPq = valido && dip.io ? esitoIbridoStato({ io: dip.io, contenuto, testo: canonico(senzaFirma(contenuto)) }) : null;
  if (esitoPq === 'valida') segnaStanzaIbrida(dip.io, roomId);
  return { versione: Number(versione) || 0, contenuto: valido ? contenuto : null, rifiutato: !valido, daAggiornare: esitoPq === 'da_aggiornare',
    _diag: valido ? null : { contenuto, precedente, versioneServer: Number(versione) || 0 } };  // [palacan-w2] solo per la DIAG del motivo
}

async function scrivi(roomId, segreto, gettone, versioneAttuale, campi, io, dip) {
  const contenuto = {
    v: 1, stanza: String(roomId), versione: versioneAttuale + 1, ...campi,
    membri: elenco(campi.membri), autore: io, chiave_firma: dip.miaChiave, modificato_il: new Date().toISOString(),
  };
  contenuto.ingressi = prossimiIngressi(stati.get(String(roomId)) || null, contenuto.membri, contenuto.versione);  // [palacan-m6a2]
  aggiungiFirmaPrincipale(contenuto, dip);  // [palacan-g6stato] prima della firma del dispositivo, che la copre
  contenuto.firma = dip.firmatore(canonico(senzaFirma(contenuto)));
  const ibrida = firmaIbrida({ io, contesto: 'stato-gruppo', messaggio: canonico(senzaFirma(contenuto)), firmaEd: dip.firmatore });  // [palacan-pq5c]
  if (ibrida) contenuto.firma_pq = ibrida;
  const precedente = stati.get(String(roomId)) || null;
  if (!transizioneValida(precedente, contenuto, roomId)) return false;
  try {
    await dip.scrivi(roomId, gettone, await cifraStato(segreto, roomId, contenuto), versioneAttuale);
  } catch (_) {
    return false; // 409: qualcuno ha scritto prima; si riprova alla prossima sincronizzazione
  }
  applica(roomId, contenuto);
  if (ibrida) segnaStanzaIbrida(io, roomId);  // [palacan-pq5c]
  ruotaSeTolti(roomId, precedente, contenuto, io, dip);  // [palacan-m6a4]
  return true;
}

function dipendenze(token, altre = {}) {
  return {
    leggi: apiService.getRoomState,
    scrivi: apiService.putRoomState,
    // [palacan-n5e] /keys/query non ha mai pubblicato le chiavi di firma: si usano quelle imparate via Olm (mai dal server)
    // [palacan-g2firmav2] oppure garantita dalla chiave principale dell'autore (firma v2 di un suo dispositivo ATTIVO)
    // [palacan-kric2] K2: una chiave imparata via Olm vale solo se il suo dispositivo e' firmato dalla chiave principale dell'autore
    chiavePubblicata: async (utente, chiave) => (chiaveFirmaPerQuestoAccount(utente, chiave) && await chiaveOlmAncoraGarantita(altre.io, utente, chiave, { token }))
      || chiaveGarantitaDaPrincipale(altre.io, utente, chiave, { token }),
    // [palacan-g6stato] chiave principale dell'autore (autofirma, prima vista ricordata) e firma con la propria, se e' su questo dispositivo
    principaleAutore: (utente) => principaleDellAutore(altre.io, utente, token),
    firmaPrincipale: (testo) => firmaStatoConPrincipale(altre.io, testo),
    improntaPrincipale: (chi) => improntaPrincipaleSicura(chi),
    ...altre,
  };
}

// Allinea lo stato ai partecipanti attuali (in parallelo alla condivisione delle chiavi). Mai un'eccezione.
export async function sincronizzaStatoGruppo({ roomId, utenti, io, token, firmatore, miaChiave, ...altre }) {
  try {
    const segreto = segretoConfermato(roomId);
    if (!segreto || !io || !firmatore || !miaChiave) return false;
    const dip = dipendenze(token, { firmatore, miaChiave, io, ...altre });  // [palacan-pq5c] io: chi verifica
    const gettone = await gettoneDa(segreto);
    const { versione, contenuto, rifiutato, daAggiornare } = await leggiEVerifica(roomId, segreto, gettone, dip);  // [palacan-pq5c] daAggiornare
    if (rifiutato) return false;
    const presenti = elenco((Array.isArray(utenti) ? utenti : []).map((u) => u?.username || u).filter(Boolean).concat([io]));
    if (!contenuto) {
      if (versione !== 0) return false;
      return scrivi(roomId, segreto, gettone, 0, { creatore: utenti?.creatore || io, membri: presenti, nome: null }, io, dip);
    }
    if (!contenuto.membri.includes(io)) return false;
    let membri = elenco(contenuto.membri.concat(presenti.filter((m) => !contenuto.membri.includes(m))));
    // [palacan-ospiti4] chat con ospite: l'ospite non e' mai tra i partecipanti del server (entra con il gettone), quindi
    // il creatore non lo toglie dallo stato perche' il server non lo elenca (prima lo toglieva, e il cambio di segreto: 403)
    if (io === contenuto.creatore && !eChatOspite(roomId)) membri = membri.filter((m) => presenti.includes(m) || m === io);
    if (canonico(membri) === canonico(contenuto.membri) && !(daAggiornare && firmaIbridaPronta(io))
      && !daFirmareConPrincipale(contenuto, io, dip)  // [palacan-g6stato] migrazione: stato senza la firma della chiave principale
      && !(await daRifirmare(contenuto, io, miaChiave, token))) return true;  // [palacan-pq5c] [palacan-g2firmav2] riparazione
    return scrivi(roomId, segreto, gettone, versione, { creatore: contenuto.creatore, membri, nome: contenuto.nome ?? null }, io, dip);
  } catch (_) {
    return false;
  }
}

// Il creatore rinomina: il nome nuovo va anche nello stato. Mai un'eccezione.
export async function aggiornaNomeStatoGruppo({ roomId, nome, io, token, firmatore, miaChiave, ...altre }) {
  try {
    const segreto = segretoConfermato(roomId);
    if (!segreto || !io || !firmatore || !miaChiave || !String(nome || '').trim()) return false;
    const dip = dipendenze(token, { firmatore, miaChiave, io, ...altre });  // [palacan-pq5c] io: chi verifica
    const gettone = await gettoneDa(segreto);
    const { versione, contenuto } = await leggiEVerifica(roomId, segreto, gettone, dip);
    if (!contenuto || contenuto.creatore !== io) return false;
    return scrivi(roomId, segreto, gettone, versione,
      { creatore: contenuto.creatore, membri: contenuto.membri, nome: String(nome).trim().slice(0, 100) }, io, dip);
  } catch (_) {
    return false;
  }
}

export function statoConosciuto(roomId) {
  if (statiDalDisco.has(String(roomId))) return null;  // [palacan-g5stato] salvato ma non ancora confermato dal server: come prima
  return stati.get(String(roomId)) || null;
}

export function dimenticaStati() {
  stati.clear();
  statiDalDisco.clear();  // [palacan-g5stato]
  utentiCaricati.clear();
  utenteSalvataggio = null;
  clearTimeout(attesaSalvaStati);
  dimenticaG6();  // [palacan-g6stato]
}

// [palacan-m6a4] Nello stato qualcuno non c'e' piu' (uscito o tolto): chi resta cambia il segreto di stanza. Non chi e'
// stato tolto (ha il segreto vecchio, che deve smettere di valere). Il primo che ci riesce vince, gli altri no.
function ruotaSeTolti(roomId, precedente, contenuto, io, dip = {}) {
  if (!precedente || !io || !contenuto || !contenuto.membri.includes(io)) return;
  if (!precedente.membri.some((m) => !contenuto.membri.includes(m))) return;
  // [palacan-grp1] il segreto nuovo parte INSIEME allo stato riscritto con il segreto nuovo (prima restava cifrato con il vecchio)
  if (dip.ruota) { Promise.resolve(dip.ruota(roomId)).catch(() => false); return; }  // prove: come prima
  Promise.resolve(ruotaConStato(roomId, contenuto, io, dip)).catch(() => false);
}

// [palacan-m6a4] Uscita da un gruppo privato: ci si toglie dallo stato firmato (solo se stessi: regola gia' prevista).
// Chi resta lo vede e cambia il segreto. Mai un'eccezione.
export async function esciDaStatoGruppo({ roomId, io, token, firmatore, miaChiave, ...altre }) {
  try {
    const segreto = segretoConfermato(roomId);
    if (!segreto || !io || !firmatore || !miaChiave) return false;
    const dip = dipendenze(token, { firmatore, miaChiave, io, ...altre });
    const gettone = await gettoneDa(segreto);
    const { versione, contenuto } = await leggiEVerifica(roomId, segreto, gettone, dip);
    if (!contenuto || !contenuto.membri.includes(io)) return true;
    const membri = contenuto.membri.filter((m) => m !== io);
    if (!membri.length) return true;
    return scrivi(roomId, segreto, gettone, versione, { creatore: contenuto.creatore, membri, nome: contenuto.nome ?? null }, io, dip);
  } catch (_) {
    return false;
  }
}

// [palacan-m6a5b] Sola lettura dello stato (niente firma, niente scrittura): i membri di una chat privata quando il server
// non li dice. Stesse verifiche di sempre (firma, chiave dell'autore, modifica permessa). Mai un'eccezione.
export async function leggiStatoGruppo(roomId, io) {
  try {
    const segreto = segretoConfermato(roomId);
    if (!segreto || !io) { diagnosticaStato(roomId, io, null, !segreto ? 'senza_segreto' : 'senza_utente'); return null; }  // [palacan-w1] DIAG
    const dipW2 = dipendenze(null, { io });  // [palacan-w2]
    const esito = await leggiEVerifica(roomId, segreto, await gettoneDa(segreto), dipW2);  // [palacan-w1] esito intero per la DIAG
    diagnosticaStato(roomId, io, esito, esito && esito.rifiutato ? await motivoRifiuto(esito._diag, roomId, io, dipW2) : null);  // [palacan-w1] [palacan-w2] DIAG con il motivo
    return (esito && esito.contenuto) || null;
  } catch (e) {  // [palacan-w2] nome dell'errore (es. OperationError = lo stato non si decifra con il segreto attuale)
    diagnosticaStato(roomId, io, null, `errore=${(e && e.name) || 'sconosciuto'}`);  // [palacan-w1] [palacan-w2] DIAG
    return null;
  }
}

// [palacan-m6a5d1] Chi firma le modifiche dello stato (io, firmatore, chiave ed25519 dell'account Olm): lo imposta l'app
// all'accesso, cosi' anche i moduli che non hanno l'account (inviti, creazione di un gruppo) possono scrivere lo stato.
let firmaStato = () => null;
export function impostaFirmaStato(fn) {
  firmaStato = typeof fn === 'function' ? fn : () => null;
}

function conFirma(argomenti = {}) {
  const dati = Object.fromEntries(Object.entries(argomenti).filter(([, v]) => v !== undefined && v !== null));
  if (dati.io && dati.firmatore && dati.miaChiave) return dati;
  let dalProvider = null;
  try {
    dalProvider = firmaStato();
  } catch (_) {
    dalProvider = null;
  }
  return { ...(dalProvider || {}), ...dati };
}

// [palacan-m6a5d1] Gruppo privato appena creato: primo stato firmato con il solo creatore (serve a invitare quando il
// server non sapra' piu' chi c'e'). Se uno stato c'e' gia', non lo tocca. Mai un'eccezione.
export async function statoInizialeGruppo(argomenti) {
  try {
    const { roomId, io, token, firmatore, miaChiave, ...altre } = conFirma(argomenti);
    const segreto = segretoConfermato(roomId);
    if (!segreto || !io || !firmatore || !miaChiave) return false;
    const dip = dipendenze(token, { firmatore, miaChiave, io, ...altre });
    const gettone = await gettoneDa(segreto);
    const { versione, contenuto } = await leggiEVerifica(roomId, segreto, gettone, dip);
    if (contenuto) return contenuto.membri.includes(io);
    if (versione !== 0) return false;
    return scrivi(roomId, segreto, gettone, 0, { creatore: io, membri: [io], nome: null }, io, dip);
  } catch (_) {
    return false;
  }
}

// [palacan-m6a5d1] Chi abbiamo invitato ha ACCETTATO (busta "palacan.ingresso"): entra nello stato firmato (qualunque
// membro puo' aggiungere). Prima di accettare nessuno entra nello stato, quindi nessuno riceve chiavi senza consenso.
// Restituisce true se ora e' nello stato. Mai un'eccezione.
export async function aggiungiAStatoGruppo(argomenti) {
  try {
    const { roomId, nuovo, io, token, firmatore, miaChiave, ...altre } = conFirma(argomenti);
    const segreto = segretoConfermato(roomId);
    const chi = String(nuovo || '').trim();
    if (!segreto || !io || !firmatore || !miaChiave || !chi || chi === io) return false;
    const dip = dipendenze(token, { firmatore, miaChiave, io, ...altre });
    const gettone = await gettoneDa(segreto);
    const { versione, contenuto } = await leggiEVerifica(roomId, segreto, gettone, dip);
    if (!contenuto || !contenuto.membri.includes(io)) return false;
    if (contenuto.membri.includes(chi)) return true;
    return scrivi(roomId, segreto, gettone, versione,
      { creatore: contenuto.creatore, membri: contenuto.membri.concat([chi]), nome: contenuto.nome ?? null }, io, dip);
  } catch (_) {
    return false;
  }
}


// [palacan-w1] DIAG (da togliere prima del lancio): perche' i membri di una chat privata non si conoscono. Per ogni chat
// solo le ultime 4 cifre, la versione, se lo stato si legge, se e' stato rifiutato, quanti membri, se ci sei e se sei il
// creatore. Niente nomi. Si scrive solo quando cambia.
import { diagnostica as diagnosticaW1 } from './diagnostica';
const ultimeDiagStato = new Map();
function diagnosticaStato(roomId, io, esito, motivo = null) {
  try {
    const id = String(roomId ?? '');
    const c = esito && esito.contenuto;
    const membri = c && Array.isArray(c.membri) ? c.membri : null;
    const rif = esito && esito.rifiutato;
    const riga = motivo
      ? `motivo=${motivo}`
      : `versione=${esito ? esito.versione : '-'} contenuto=${c ? 'si' : 'no'} rifiutato=${rif ? (typeof rif === 'string' ? rif.slice(0, 60) : 'si') : 'no'} `
        + `membri=${membri ? membri.length : '-'} ci_sono=${membri ? (membri.includes(io) ? 'si' : 'no') : '-'} creatore_io=${c ? (c.creatore === io ? 'si' : 'no') : '-'}`;
    if (ultimeDiagStato.get(id) === riga) return;
    ultimeDiagStato.set(id, riga);
    diagnosticaW1(`[DIAG] stato del gruppo ...${id.slice(-4)}: ${riga}`);
  } catch (_) { /* solo diagnostica */ }
}


// [palacan-w2] DIAG (da togliere prima del lancio): PERCHE' lo stato e' stato rifiutato, ripetendo i controlli di
// statoValido uno alla volta. Solo parole fisse e si/no: chi e' l'autore non si scrive, si dice solo se sei tu (un altro
// tuo dispositivo) o un altro membro. Non cambia niente: lo stato resta rifiutato come prima.
async function motivoRifiuto(d, roomId, io, dip) {
  try {
    if (!d || !d.contenuto) return 'rifiutato=sconosciuto';
    const c = d.contenuto;
    const base = `versione=${d.versioneServer} v_stato=${c.versione} autore_io=${c.autore === io ? 'si' : 'no'} firma_pq=${c.firma_pq ? 'si' : 'no'} precedente=${d.precedente ? d.precedente.versione : '-'}`;
    let motivo = 'nessuno';
    if (c.versione !== d.versioneServer) motivo = 'versione_diversa';
    else if (d.precedente && d.precedente.versione === c.versione) motivo = 'diverso_dal_precedente';
    else if (d.precedente && c.versione < d.precedente.versione) motivo = 'piu_vecchio_del_salvato';  // [palacan-g5stato]
    else if (!c.firma || !c.chiave_firma) motivo = 'senza_firma';
    else {
      const testoFirmato = canonico(senzaFirma(c));
      if (!verificaOlm(c.chiave_firma, testoFirmato, c.firma)) motivo = 'firma_ed25519';
      else if (!(await dip.chiavePubblicata(c.autore, c.chiave_firma))) motivo = 'chiave_autore_sconosciuta';
      else if (esitoIbridoStato({ io, contenuto: c, testo: testoFirmato }) === 'rifiutata') {
        const impronte = improntePqFirmaPerChiave(io, c.autore, c.chiave_firma);
        const fp = c.firma_pq && typeof c.firma_pq === 'object' ? c.firma_pq : null;
        if (fp && impronte.includes(String(fp.q || ''))) motivo = chiavePqFirmaNota(io, fp.q) ? 'pq_firma_non_valida' : 'pq_chiave_non_scaricata';
        else motivo = 'pq_mancante_in_stanza_ibrida';
      } else if (!transizioneValida(d.precedente, c, roomId)) motivo = 'transizione_non_valida';
    }
    return `${base} rifiutato=${motivo}`;
  } catch (e) {
    return `rifiutato=errore_nel_motivo(${(e && e.name) || 'x'})`;
  }
}


// [palacan-grp1] Cambio del segreto dopo un'uscita, con lo stato del gruppo riscritto (stessi membri, firmato da chi cambia,
// versione + 1) e cifrato con il segreto NUOVO: il server cambia verificatore e stato insieme. Senza chi firma, o se il
// server rifiuta (versione cambiata, rete), il segreto resta quello di prima e si riprova alla prossima lettura dello
// stato con la stessa versione. Se un altro membro ha gia' cambiato (versione piu' alta), non si riprova.
const rotazioniInSospeso = new Map(); // stanza -> versione dello stato con cui si e' provato

function riprovaRotazione(roomId, contenuto, dip) {
  const id = String(roomId);
  if (rotazioniInSospeso.get(id) !== contenuto.versione) { rotazioniInSospeso.delete(id); return; }
  Promise.resolve(ruotaConStato(id, contenuto, dip.io, dip)).catch(() => false);
}

async function ruotaConStato(roomId, contenuto, io, dip = {}) {
  const id = String(roomId);
  const f = conFirma({ io, firmatore: dip.firmatore, miaChiave: dip.miaChiave });
  if (!contenuto || !Number.isInteger(contenuto.versione)) return false;
  if (!f.io || !f.firmatore || !f.miaChiave || !contenuto.membri.includes(f.io)) {
    rotazioniInSospeso.set(id, contenuto.versione);
    return false;
  }
  let pronto = null;
  const riuscito = await ruotaSegretoStanza(id, {
    conStato: async (segretoNuovo) => {
      const nuovo = {
        v: 1, stanza: id, versione: contenuto.versione + 1, creatore: contenuto.creatore, membri: elenco(contenuto.membri),
        nome: contenuto.nome ?? null, autore: f.io, chiave_firma: f.miaChiave, modificato_il: new Date().toISOString(),
      };
      nuovo.ingressi = prossimiIngressi(contenuto, nuovo.membri, nuovo.versione);
      aggiungiFirmaPrincipale(nuovo, { firmaPrincipale: dip.firmaPrincipale || ((testo) => firmaStatoConPrincipale(f.io, testo)) });  // [palacan-g6stato]
      nuovo.firma = f.firmatore(canonico(senzaFirma(nuovo)));
      const ibrida = firmaIbrida({ io: f.io, contesto: 'stato-gruppo', messaggio: canonico(senzaFirma(nuovo)), firmaEd: f.firmatore });
      if (ibrida) nuovo.firma_pq = ibrida;
      if (!nuovo.firma || !transizioneValida(contenuto, nuovo, id)) return null;
      pronto = nuovo;
      return { stato: await cifraStato(segretoNuovo, id, nuovo), versione_attesa: contenuto.versione };
    },
  });
  if (riuscito && pronto) {
    rotazioniInSospeso.delete(id);
    applica(id, pronto);
    if (pronto.firma_pq) segnaStanzaIbrida(f.io, id);
    return true;
  }
  rotazioniInSospeso.set(id, contenuto.versione);
  return false;
}

// Solo per le prove.
export const _ruotaConStato = ruotaConStato;


// [palacan-g2firmav2] Riparazione: lo stato e' valido per questo dispositivo, ma la chiave che l'ha firmato NON e' garantita dalla
// chiave principale dell'autore (la si conosce solo via Olm, e gli altri membri forse no: per esempio un dispositivo
// revocato). Lo si riscrive uguale, firmato da qui, SOLO se la chiave di questo dispositivo e' garantita: cosi' tutti
// lo possono verificare, e due dispositivi senza firma v2 non se lo rimpallano. Mai un'eccezione.
async function daRifirmare(contenuto, io, miaChiave, token) {
  try {
    if (!contenuto || !io || !miaChiave || contenuto.chiave_firma === miaChiave) return false;
    if (await chiaveGarantitaDaPrincipale(io, contenuto.autore, contenuto.chiave_firma, { token })) return false;
    return await chiaveGarantitaDaPrincipale(io, io, miaChiave, { token });
  } catch (_) {
    return false;
  }
}



// [palacan-g5stato] Ultimo stato valido di ogni gruppo salvato sul dispositivo (cifrato, nello stesso archivio dei segreti di
// stanza). Dopo un ricaricamento il server non puo' piu' riproporre uno stato piu' vecchio (rollback), un altro stato con
// la stessa versione (fork), ne' cambiare il creatore. Le modifiche fatte mentre si era via (piu' passi insieme) non si
// possono controllare passo per passo: per quelle valgono le regole del primo stato visto, come prima di G5 (mai meno).
const statiDalDisco = new Set();  // stanze il cui stato in memoria viene dal dispositivo e il server non l'ha ancora confermato
const utentiCaricati = new Map();  // utente -> caricamento (una volta sola)
let utenteSalvataggio = null;
let attesaSalvaStati = null;

async function caricaStatiSalvati(io) {
  if (!io) return;
  const chi = String(io);
  utenteSalvataggio = chi;
  if (!utentiCaricati.has(chi)) {
    utentiCaricati.set(chi, (async () => {
      try {
        const salvati = await leggiDatoG5(chi, 'stati_gruppi');
        if (!salvati || typeof salvati !== 'object') return;
        for (const [stanza, contenuto] of Object.entries(salvati)) {
          if (!contenuto || contenuto.v !== 1 || String(contenuto.stanza) !== stanza || !Number.isInteger(contenuto.versione)) continue;
          if (!Array.isArray(contenuto.membri) || !contenuto.membri.includes(chi) || stati.has(stanza)) continue;
          stati.set(stanza, contenuto);
          statiDalDisco.add(stanza);
        }
      } catch (_) {
        // niente stati salvati (o archivio non disponibile): come prima di G5
      }
    })());
  }
  await utentiCaricati.get(chi);
}

function salvaStatiG5() {
  const chi = utenteSalvataggio;
  if (!chi) return;
  clearTimeout(attesaSalvaStati);
  attesaSalvaStati = setTimeout(async () => {
    try {
      await utentiCaricati.get(chi);  // mai sovrascrivere il salvato prima di averlo letto
      if (utenteSalvataggio !== chi) return;
      const daSalvare = {};
      // [palacan-g6stato] mai cancellare dal disco uno stato che questa pagina non conosce (arrivato dal backup, da un mio altro
      // dispositivo, dopo il primo caricamento); quelli che conosce li decide la memoria (anche l'uscita da un gruppo)
      const suDisco = await leggiDatoG5(chi, 'stati_gruppi').catch(() => null);
      if (suDisco && typeof suDisco === 'object') {
        for (const [stanza, contenuto] of Object.entries(suDisco)) {
          if (!stati.has(stanza) && statoSalvatoValido(contenuto, stanza) && contenuto.membri.includes(chi)) daSalvare[stanza] = contenuto;
        }
      }
      for (const [stanza, contenuto] of stati) {
        if (contenuto && Array.isArray(contenuto.membri) && contenuto.membri.includes(chi)) daSalvare[stanza] = contenuto;
      }
      await salvaDatoG5(chi, 'stati_gruppi', daSalvare);
    } catch (_) {
      // il salvataggio e' un di piu': mai un errore
    }
  }, 300);
}

// Server avanti di piu' passi rispetto al salvato: mai indietro, stesso creatore, e le regole del primo stato visto.
async function validoDopoRicarica(contenuto, precedente, roomId, dip) {
  if (!contenuto || !precedente) return false;
  if (!(contenuto.versione > precedente.versione)) return false;
  if (contenuto.creatore !== precedente.creatore) return false;
  return statoValido(contenuto, null, roomId, dip);
}


// [palacan-g6stato] FIRMA DELLA CHIAVE PRINCIPALE sullo stato dei gruppi (come Signal: conta la persona, non il telefono).
// Prima lo stato valeva solo se il DISPOSITIVO che l'aveva scritto era ancora attivo: dopo un cambio di telefono, un
// ripristino (ogni ripristino crea un'identita' nuova, ident1), una revoca o la scadenza dopo 30 giorni, chi non ne aveva
// gia' una copia verificata lo rifiutava per sempre e il gruppo restava bloccato. Ora chi possiede la chiave principale
// (ed25519 + ML-DSA-65) firma anche con quella; chi legge la verifica con la chiave principale dell'autore (autofirma, prima
// vista ricordata, niente declassamento: fiduciaContatti) e allora non serve che quel dispositivo sia ancora attivo.
// Contesto ibrido 'stato-gruppo', lo stesso della firma del dispositivo: il testo ibrido e' legato alle chiavi di chi
// firma, quindi una firma del dispositivo non vale mai come firma principale, ne' il contrario.
const CONTESTO_STATO = 'stato-gruppo';
const PRINCIPALE_NOTA_MS = 10 * 60 * 1000;
const PRINCIPALE_ASSENTE_MS = 60 * 1000;
export const RILETTURA_DISCO_MS = 30 * 1000;
const principaliAutori = new Map();  // "io|autore" -> { principale, scade }
const migrazioniTentate = new Set();  // stanze gia' riscritte con la firma principale in questa pagina (un tentativo solo)
const ultimeRiletture = new Map();  // stanza -> ultima volta che si e' riletto il disco per lei

function dimenticaG6() {
  principaliAutori.clear();
  migrazioniTentate.clear();
  ultimeRiletture.clear();
}

/** La firma della chiave principale dell'autore regge sul contenuto (senza firme)? Mai un'eccezione. */
async function firmaPrincipaleRegge(contenuto, principaleAutore, verificaPrincipale) {
  try {
    const f = contenuto && contenuto.firma_principale;
    if (!f || typeof f !== 'object' || typeof principaleAutore !== 'function' || typeof verificaPrincipale !== 'function') return false;
    const p = await principaleAutore(contenuto.autore);
    if (!p || !p.ed || !p.pq || !p.impronta || String(f.q || '') !== String(p.impronta)) return false;
    return (await verificaPrincipale(p, canonico(senzaFirme(contenuto)), f)) === true;
  } catch (_) {
    return false;
  }
}

function verificaFirmaPrincipale(principale, testo, f) {
  return verificaIbrida({ contesto: CONTESTO_STATO, ed: principale.ed, pubblica: principale.pq, messaggio: testo, fe: f.fe, fq: f.fq });
}

/** Chiave principale di "autore" vista da "io": quella del server se regge l'autofirma, altrimenti quella ricordata. */
async function principaleDellAutore(io, autore, token, ora = Date.now()) {
  const me = String(io || '').trim().toLowerCase();
  const lui = String(autore || '').trim().toLowerCase();
  if (!me || !lui) return null;
  const k = `${me}|${lui}`;
  const nota = principaliAutori.get(k);
  if (nota && nota.scade > ora) return nota.principale;
  let consegnata = null;
  try {
    const elenco = await apiService.getDispositiviDi(lui, token);
    consegnata = elenco && elenco.principale ? elenco.principale : null;
  } catch (_) {
    consegnata = null;  // server che non risponde o utente non piu' trovato: vale quella ricordata
  }
  let principale = null;
  try {
    const v = await valutaPrincipale({ io: me, utente: lui, principale: consegnata });
    principale = v && v.principale ? v.principale : null;
  } catch (_) {
    principale = null;
  }
  if (principaliAutori.size > 300) principaliAutori.clear();
  principaliAutori.set(k, { principale, scade: ora + (principale ? PRINCIPALE_NOTA_MS : PRINCIPALE_ASSENTE_MS) });
  return principale;
}

/** Firma con la chiave principale di questo account, se questo dispositivo la possiede: { q, fe, fq } oppure null. */
function firmaStatoConPrincipale(io, testo) {
  try {
    const materiale = chiavePrincipalePerBackup(io);
    if (!materiale) return null;
    const f = firmaConPrincipale(materiale, CONTESTO_STATO, testo);
    return f && f.fe && f.fq ? { q: materiale.impronta, fe: f.fe, fq: f.fq } : null;
  } catch (_) {
    return null;
  }
}

function improntaPrincipaleSicura(io) {
  try {
    return improntaPrincipale(io) || null;
  } catch (_) {
    return null;
  }
}

function aggiungiFirmaPrincipale(contenuto, dip) {
  delete contenuto.firma_principale;
  try {
    const f = dip && typeof dip.firmaPrincipale === 'function' ? dip.firmaPrincipale(canonico(senzaFirme(contenuto))) : null;
    if (f && f.q && f.fe && f.fq) contenuto.firma_principale = { q: String(f.q), fe: String(f.fe), fq: String(f.fq) };
  } catch (_) { /* senza firma principale: come prima */ }
}

// Migrazione: uno stato valido senza la firma della chiave principale (o, se l'autore sono io, con una mia chiave
// principale di prima) lo riscrive uguale chi ce l'ha. Una volta per stanza in questa pagina: se la firma non riesce,
// niente riscritture a ripetizione; una volta firmato nessuno lo riscrive piu' (niente rimpalli).
function daFirmareConPrincipale(contenuto, io, dip) {
  try {
    const mia = dip && typeof dip.improntaPrincipale === 'function' ? dip.improntaPrincipale(io) : null;
    if (!mia || !contenuto || !io) return false;
    const f = contenuto.firma_principale;
    const serve = !f || typeof f !== 'object' || (contenuto.autore === io && String(f.q || '') !== String(mia));
    if (!serve) return false;
    const stanza = String(contenuto.stanza);
    if (migrazioniTentate.has(stanza)) return false;
    if (migrazioniTentate.size > 2000) migrazioniTentate.clear();
    migrazioniTentate.add(stanza);
    return true;
  } catch (_) {
    return false;
  }
}

// Il server ha una versione che qui non si conosce ancora: se nel frattempo un mio altro dispositivo ha messo nel backup
// (e la sincronizzazione ha portato sul disco) uno stato verificato piu' recente, lo si usa come ultimo stato valido,
// come dopo un ricaricamento (G5). Al massimo una rilettura ogni RILETTURA_DISCO_MS per stanza. Mai un'eccezione.
async function dalDiscoSeServe(io, roomId, contenuto, ora = Date.now()) {
  try {
    const id = String(roomId);
    const chi = String(io || '');
    if (!chi || !contenuto || !Number.isInteger(contenuto.versione)) return;
    const attuale = stati.get(id) || null;
    if (attuale && attuale.versione >= contenuto.versione) return;
    if (ora - (ultimeRiletture.get(id) || 0) < RILETTURA_DISCO_MS) return;
    if (ultimeRiletture.size > 2000) ultimeRiletture.clear();
    ultimeRiletture.set(id, ora);
    const salvati = await leggiDatoG5(chi, 'stati_gruppi');
    const s = salvati && typeof salvati === 'object' ? salvati[id] : null;
    if (!statoSalvatoValido(s, id) || !s.membri.includes(chi)) return;
    if (attuale && (s.versione <= attuale.versione || s.creatore !== attuale.creatore)) return;
    stati.set(id, s);
    statiDalDisco.add(id);
  } catch (_) {
    // il disco non si legge: come prima
  }
}

// Solo per le prove.
export function _dimenticaRiletture() {
  ultimeRiletture.clear();
}
