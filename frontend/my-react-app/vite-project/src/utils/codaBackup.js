// src/utils/codaBackup.js  [palacan-backup1]
//
// Un caricamento del backup alla volta. Ogni chiave di chat ricevuta chiedeva subito un backup completo
// (scarica quello del server, unisce, ricarica): con molte chiavi insieme (dopo un ripristino, o quando l'altro
// dispositivo ricondivide tutte le chat) partivano DECINE di caricamenti contemporanei dello stesso file grande. Nei
// log del server: PUT /keys/backup fino a 18 secondi, e tutto il resto (messaggi, chiavi, avvisi) in coda dietro.
// Ora: uno alla volta; le richieste arrivate nel frattempo diventano UN solo caricamento dopo, con lo stato piu'
// recente; tra un caricamento e il successivo almeno pausaMs. Ogni richiesta e' servita da un caricamento partito
// DOPO di lei (niente stato vecchio).
export function creaCodaBackup(esegui, { pausaMs = 5000, ora = () => Date.now(), attendi = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  let inCorso = null;
  let prossimo = null;
  let ultimaFine = -Infinity;

  const giro = async () => {
    try {
      while (prossimo) {
        const attesa = ultimaFine + pausaMs - ora();
        if (attesa > 0) await attendi(attesa);
        const { argomenti, risolvi } = prossimo;
        prossimo = null;
        try {
          await esegui(...argomenti);
        } catch (_) {
          /* chi esegue gestisce i suoi errori; la coda va avanti */
        } finally {
          ultimaFine = ora();
          risolvi();
        }
      }
    } finally {
      inCorso = null;
    }
  };

  return (...argomenti) => {
    if (prossimo) {
      prossimo.argomenti = argomenti;
      return prossimo.promessa;
    }
    let risolvi;
    const promessa = new Promise((ok) => { risolvi = ok; });
    prossimo = { argomenti, promessa, risolvi };
    if (!inCorso) inCorso = giro();
    return promessa;
  };
}
