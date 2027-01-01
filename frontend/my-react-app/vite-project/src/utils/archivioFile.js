// src/utils/archivioFile.js  [palacan-allegati2]
//
// I file gia' visti restano sul dispositivo: si riaprono subito, senza rete e anche se il server li ha tolti.
// Si conservano i pezzi CIFRATI cosi' come arrivano: la chiave sta solo nel messaggio, che sul dispositivo e' gia' cifrato.
// Qualunque problema (niente IndexedDB, spazio finito) = si riscarica: mai un errore per chi guarda.
const nome = (io) => `palacan_file_${String(io || '').trim()}`;

function usa(io, modo, fn) {
  return new Promise((ok, ko) => {
    if (!io || typeof indexedDB === 'undefined') { ok(undefined); return; }
    const r = indexedDB.open(nome(io), 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pezzi');
    r.onerror = () => ko(r.error);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction('pezzi', modo);
      const q = fn(tx.objectStore('pezzi'));
      tx.oncomplete = () => { db.close(); ok(q?.result); };
      tx.onerror = tx.onabort = () => { db.close(); ko(tx.error); };
    };
  });
}

export async function leggiPezzo(io, id, i) {
  try {
    const v = await usa(io, 'readonly', (s) => s.get(`${id}/${i}`));
    return v ? new Uint8Array(v) : null;
  } catch (_) {
    return null;
  }
}
export const salvaPezzo = (io, id, i, byte) => usa(io, 'readwrite', (s) => s.put(byte.slice().buffer, `${id}/${i}`)).then(() => true, () => false);
// [palacan-limiti1] copia completa: il segno si mette solo dopo aver aperto il file con successo
export const segnaCopiato = (io, id) => usa(io, 'readwrite', (s) => s.put(1, `${id}/ok`)).then(() => true, () => false);
export const giaCopiato = (io, id) => usa(io, 'readonly', (s) => s.get(`${id}/ok`)).then((v) => v === 1, () => false);
export const togliPezzi = (io, ids = []) => usa(io, 'readwrite', (s) => { ids.forEach((id) => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/~`))); }).then(() => true, () => false);

/** All'uscita dall'account: via tutto. */
export function cancellaArchivioFile(io) {
  return new Promise((ok) => {
    if (!io || typeof indexedDB === 'undefined') { ok(false); return; }
    const r = indexedDB.deleteDatabase(nome(io));
    r.onsuccess = () => ok(true);
    r.onerror = r.onblocked = () => ok(false);
  });
}
