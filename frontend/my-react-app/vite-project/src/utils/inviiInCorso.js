// src/utils/inviiInCorso.js  [palacan-allegati2]
//
// Gli invii di file in corso, fuori dai componenti: cambiando chat un invio continua, e il messaggio parte SEMPRE nella
// chat in cui e' stato scelto. Finito l'ultimo file, "manda" spedisce il messaggio con le chiavi.
import { useSyncExternalStore } from 'react';
import { VERSIONE } from './allegatiCifrati';
import { allegatiDelMessaggio, testoAllegati } from './allegatiMessaggio';
import { aggiornaLimiti, limiteMese } from './limitiFile';  // [palacan-limiti2]
import { aggiungiConsumo, consumoDelMese } from './consumoFile';  // [palacan-limiti1]
import { ricordaAperto } from './fileAperti';  // [palacan-video1]
import { eliminaFile, inviaFile } from './invioFile';
import { limiteByte, prepara, totaleMassimo, MB } from './preparaAllegati';

let elenco = [];
const ascolto = new Set();
const cambia = (nuovo) => { elenco = nuovo; ascolto.forEach((f) => f()); };
const aggiorna = (chiave, altro) => cambia(elenco.map((x) => (x.chiave === chiave ? { ...x, ...altro } : x)));

export const inviiInCorso = () => elenco;
export const useInvii = () => useSyncExternalStore((f) => { ascolto.add(f); return () => ascolto.delete(f); }, inviiInCorso, inviiInCorso);

async function lavora(chiave) {
  const x = elenco.find((e) => e.chiave === chiave);
  if (!x) return;
  const { stanza, files, dida, replyTo, originale, azienda, token, io, manda, fermo, bloccato, personale, aTempo } = x.dati;
  const voci = [];
  let partito = false;
  // [palacan-l4a] la chiave del contatto puo' cambiare MENTRE il file sale: si ricontrolla subito prima di mandare le chiavi
  const controlla = () => { if (bloccato?.()) throw Object.assign(new Error('identita'), { codice: 'identita' }); };
  try {
    controlla();
    await aggiornaLimiti();
    const pronti = [];
    for (const f of files) pronti.push(f.vocale ? { blob: f.blob, nome: f.nome, tipo: f.blob.type, secondi: f.secondi, voce: true } : await prepara(f, { originale }));
    const lungo = pronti.find((p) => p.blob.size > limiteByte(p.tipo, azienda));
    if (lungo) throw Object.assign(new Error('grande'), { codice: 'file_troppo_grande' });
    const totale = pronti.reduce((n, p) => n + p.blob.size, 0);
    if (totale > totaleMassimo(azienda)) throw Object.assign(new Error('totale'), { codice: 'totale_troppo_grande' });  // [palacan-limiti1]
    if (personale && await consumoDelMese(io) + totale > limiteMese()) throw Object.assign(new Error('mese'), { codice: 'limite_mese' });
    aggiorna(chiave, { stato: 'invio', totaleMb: totale / MB });
    let prima = 0;
    for (const p of pronti) {
      const inizio = prima;
      const mandato = await inviaFile({ blob: p.blob, roomId: stanza.id, token, io, aTempo, segnale: fermo.signal, avanza: (q) => aggiorna(chiave, { parte: (inizio + q * p.blob.size) / totale }) });
      prima += p.blob.size;
      const { nome, tipo, larga, alta, mini, copertina, secondi, voce } = p;
      voci.push({ ...mandato, nome, tipo, larga, alta, mini, copertina, secondi, voce });
      if (larga) ricordaAperto(mandato.id, p.blob);  // [palacan-video1] chi manda rivede subito la sua foto o il suo video
    }
    const allegati = allegatiDelMessaggio({ allegati: { v: VERSIONE, dida, voci } });  // le stesse regole di chi lo ricevera'
    if (fermo.signal.aborted) throw Object.assign(new Error('annullato'), { codice: 'annullato' });
    controlla();
    if (!allegati) throw Object.assign(new Error('descrizione'), { codice: 'altro' });  // mai sparire in silenzio
    partito = true;
    if (personale) aggiungiConsumo(io, totale);
    cambia(elenco.filter((e) => e.chiave !== chiave));
    await manda(testoAllegati(allegati), replyTo, allegati, stanza);
  } catch (e) {
    if (!partito && voci.length) eliminaFile(io, voci);  // [palacan-limiti1] il messaggio non e' partito: i file gia' caricati non restano sul server
    if (e.codice === 'annullato') cambia(elenco.filter((y) => y.chiave !== chiave));
    else aggiorna(chiave, { stato: 'errore', motivo: e.message === 'foto_non_leggibile' ? 'foto_non_leggibile' : e.codice || 'rete' });
  }
}

export function avviaInvio(dati) {
  const chiave = crypto.randomUUID();
  const fermo = new AbortController();
  const nomi = dati.files.map((f) => f.nome || f.name);
  cambia([...elenco, { chiave, roomId: String(dati.stanza.id), nomi, vocale: Boolean(dati.files[0]?.vocale), stato: 'preparo', parte: 0, totaleMb: 0, dati: { ...dati, fermo } }]);
  lavora(chiave);
  return chiave;
}
export function annullaInvio(chiave) {
  elenco.find((x) => x.chiave === chiave)?.dati.fermo.abort();
  cambia(elenco.filter((x) => x.chiave !== chiave));
}
export function riprovaInvio(chiave) {
  aggiorna(chiave, { stato: 'preparo', parte: 0, motivo: undefined });
  const x = elenco.find((e) => e.chiave === chiave);
  if (x) lavora(chiave);
}
/** Uscita dall'account: si ferma tutto. */
export function fermaInvii() {
  elenco.forEach((x) => x.dati.fermo.abort());
  cambia([]);
}
