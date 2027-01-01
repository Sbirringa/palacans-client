// src/utils/invioFile.js  [palacan-allegati1]
//
// Un file dal dispositivo al server e ritorno, sempre cifrato (utils/allegatiCifrati.js). Un pezzo alla volta, con la
// percentuale vera (byte partiti), annullabile. Se la rete cade si ripete lo STESSO pezzo gia' cifrato: il server deve
// avere esattamente i byte la cui impronta finisce nel messaggio.
import { API_URL, fetchWithAuth, testataFile } from '../apiService';
import { apriFile, daBase64, inBase64, nuovoCodice, preparaFile } from './allegatiCifrati';
import { leggiPezzo, salvaPezzo, segnaCopiato, togliPezzi } from './archivioFile';  // [palacan-allegati2]
import { improntaSegreto, segretiPossibili, segretoPer } from './segretoElimina';

const IN_PIU = 28;  // nonce e sigillo di ogni pezzo
export const ATTESE_MS = [1000, 3000, 7000, 15000];
// [palacan-app70] 507 = spazio finito, file_spenti = archivio non attivo: riprovare non serve, si dice subito (prima 26 secondi di attesa)
const temporaneo = (e) => !['file_spenti', 'troppi_oggi'].includes(e.codice) && e.stato !== 507 && (!e.stato || e.stato >= 500 || e.stato === 429 || e.stato === 408);

export class ErroreFile extends Error {
  constructor(codice, stato = 0) {
    super(`file: ${codice}`);
    this.name = 'ErroreFile';
    this.codice = codice;
    this.stato = stato;
  }
}
const annullato = () => new ErroreFile('annullato');

const pausa = (ms, segnale) => new Promise((ok, ko) => {
  const fine = setTimeout(ok, ms);
  segnale?.addEventListener('abort', () => { clearTimeout(fine); ko(annullato()); }, { once: true });
});

async function conTentativi(azione, segnale, attese = ATTESE_MS) {
  for (let i = 0; ; i += 1) {
    if (segnale?.aborted) throw annullato();
    try {
      return await azione();
    } catch (e) {
      if (segnale?.aborted) throw annullato();
      if (i >= attese.length || (e.codice && !temporaneo(e)) || e.name === 'FileNonIntegro') throw e;
      await pausa(attese[i], segnale);
    }
  }
}

async function erroreDi(r) {
  let codice = '';
  try { codice = (await r.json())?.detail?.code || ''; } catch (_) { /* senza dettagli */ }
  return new ErroreFile(codice || `stato_${r.status}`, r.status);
}

// XMLHttpRequest e non fetch: e' l'unico che dice quanti byte sono partiti.
function mandaPezzo({ url, pezzo, segreto, avanza, segnale }) {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    const ferma = () => x.abort();
    const fine = (f) => (v) => { segnale?.removeEventListener('abort', ferma); f(v); };
    x.open('PUT', url);
    x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.setRequestHeader('X-Palacan-Delete-Token', segreto);
    x.upload.onprogress = (e) => avanza(Math.min(e.loaded, pezzo.length));
    x.onload = fine(() => (x.status >= 200 && x.status < 300 ? ok() : ko(new ErroreFile(`stato_${x.status}`, x.status))));
    x.onerror = fine(() => ko(new ErroreFile('rete')));
    x.onabort = fine(() => ko(annullato()));
    segnale?.addEventListener('abort', ferma, { once: true });
    x.send(pezzo);
  });
}

const cosaFile = (codice) => `file|${codice}`;

/** Quanto si puo' mandare in questa chat: { attivo, massimo_mb, spazio }. */
export async function statoFile(roomId, token) {
  const { stanza, testa, conAccesso } = await testataFile(roomId, token);
  const via = `/file/stato${stanza ? `?stanza=${encodeURIComponent(stanza)}` : ''}`;
  if (conAccesso) return fetchWithAuth(via, token, { method: 'GET' });
  const r = await fetch(`${API_URL}${via}`, { headers: testa });
  if (!r.ok) throw await erroreDi(r);
  return r.json();
}

/** Manda un file. Restituisce { id, k, h, byte } da mettere nel messaggio. avanza(parte) da 0 a 1. */
export async function inviaFile({ blob, roomId, token, io, avanza = () => {}, segnale = null, attese = ATTESE_MS, aTempo = false }) {
  const file = await preparaFile(blob);
  const id = nuovoCodice();
  const segreto = await segretoPer(io, cosaFile(id));
  if (!segreto) throw new ErroreFile('archivio_dispositivo');
  const sulServer = await improntaSegreto(id);
  const byteCifrati = file.totale + IN_PIU * file.pezzi;
  const { stanza, testa, conAccesso } = await testataFile(roomId, token);
  const corpo = JSON.stringify({ id: sulServer, elimina: await improntaSegreto(segreto), byte: byteCifrati, stanza: stanza || null, ...(aTempo ? { a_tempo: true } : {}) });  // [palacan-limiti1] chat con il timer
  await conTentativi(async () => {
    if (conAccesso) {
      try {
        await fetchWithAuth('/file', token, { method: 'POST', body: corpo });
      } catch (e) {
        if (e.status === 409) return;  // la prenotazione era arrivata, si era persa la risposta (il codice e' casuale: e' la nostra)
        throw new ErroreFile(e.detail?.code || e.data?.detail?.code || `stato_${e.status || 0}`, e.status || 0);
      }
      return;
    }
    const r = await fetch(`${API_URL}/file`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...testa }, body: corpo });
    if (!r.ok && r.status !== 409) throw await erroreDi(r);
  }, segnale, attese);
  try {
    let partiti = 0;
    for (let i = 0; i < file.pezzi; i += 1) {
      const pezzo = await file.cifra(i);
      const prima = partiti;
      await conTentativi(() => mandaPezzo({ url: `${API_URL}/file/${sulServer}/pezzi/${i}`, pezzo, segreto, segnale, avanza: (n) => avanza(Math.min(1, (prima + n) / byteCifrati)) }), segnale, attese);
      partiti += pezzo.length;
      await salvaPezzo(io, id, i, pezzo);  // il mio file si rivede senza riscaricarlo
      avanza(partiti / byteCifrati);
    }
    await segnaCopiato(io, id);
    return { id, k: inBase64(file.chiave), h: await file.radice(), byte: blob.size };
  } catch (e) {
    fetch(`${API_URL}/file/${sulServer}`, { method: 'DELETE', headers: { 'X-Palacan-Delete-Token': segreto } }).catch(() => {});  // niente resti; se non arriva, li toglie la pulizia
    throw e;
  }
}

/** Scarica e apre un allegato: un Blob, solo se e' integro. */
export async function scaricaFile({ voce, roomId, token, io = null, avanza = () => {}, segnale = null, attese = ATTESE_MS }) {
  const chiedi = async (i, rinnovato = false) => {
    const qui = await leggiPezzo(io, voce.id, i);
    if (qui) return qui;
    const { stanza, testa, conAccesso } = await testataFile(roomId, token);
    const r = await fetch(`${API_URL}/file/${voce.id}/pezzi/${i}${stanza ? `?stanza=${encodeURIComponent(stanza)}` : ''}`, { headers: testa, signal: segnale, cache: 'no-store' });
    if (r.status === 401 && conAccesso && !rinnovato) {
      await fetchWithAuth('/auth/me', token, { method: 'GET' });  // rinnova l'accesso scaduto
      return chiedi(i, true);
    }
    if (!r.ok) throw await erroreDi(r);
    const pezzo = new Uint8Array(await r.arrayBuffer());
    await salvaPezzo(io, voce.id, i, pezzo);
    return pezzo;
  };
  try {
    const aperto = await apriFile({
      chiave: daBase64(voce.k), byte: voce.byte, radice: voce.h, tipo: voce.tipo,
      prendi: (i) => conTentativi(() => chiedi(i), segnale, attese), avanza: (n, tutti) => avanza(n / tutti),
    });
    await segnaCopiato(io, voce.id);
    return aperto;
  } catch (e) {
    if (e.name === 'FileNonIntegro') await togliPezzi(io, [voce.id]);  // la copia sul dispositivo non deve restare rotta per sempre
    throw e;
  }
}

/** Elimina dal server i file di un mio messaggio. Mai un'eccezione: true se non ci sono piu'. */
export async function eliminaFile(io, voci = []) {
  const esiti = await Promise.all(voci.map(async (v) => {
    try {
      const sulServer = await improntaSegreto(v.id);
      for (const segreto of await segretiPossibili(io, cosaFile(v.id))) {
        const r = await fetch(`${API_URL}/file/${sulServer}`, { method: 'DELETE', headers: { 'X-Palacan-Delete-Token': segreto } });
        if (r.ok) return true;
      }
    } catch (_) { /* senza rete: ci pensa la scadenza */ }
    return false;
  }));
  return esiti.every(Boolean);
}
