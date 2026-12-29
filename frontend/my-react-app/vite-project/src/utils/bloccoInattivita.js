// src/utils/bloccoInattivita.js  [palacan-dic13]
//
// Blocco dello schermo dopo 30 minuti senza attivita' (come Signal e WhatsApp): le chat si nascondono e per riaprirle
// serve di nuovo la password. NON e' un logout: niente viene cancellato, i messaggi continuano ad arrivare e la
// cronologia del dispositivo resta (un logout la cancellerebbe). Vale anche tra piu' schede e dopo una ricarica:
// l'ultima attivita' e lo stato "bloccato" stanno nel localStorage (solo un orario e un si'/no, niente di riservato).
// Limite dichiarato: il blocco nasconde le chat a chi si siede davanti al computer; chi usa gli strumenti per
// sviluppatori del browser puo' aggirarlo. La protezione dei dati sul dispositivo resta la loro cifratura.
import { useCallback, useEffect, useRef, useState } from 'react';
import { dimenticaRecuperata, segnaCodiceMancante } from './codiceRecupero';  // [palacan-recupero1]
import { dimenticaPersona, personaLocale, ricavaAccesso } from './accessoAzienda';  // [palacan-nomiaz2]

export const MINUTI_BLOCCO = 30;
const LIMITE_MS = MINUTI_BLOCCO * 60 * 1000;
const CHIAVE = 'palacan_inattivita';
// cosa conta come attivita' (solo dentro Palacans: il browser non fa vedere cosa si fa negli altri siti). Si ascolta
// in "capture", cosi' vale anche dentro le liste e le chat, non solo per la pagina.
// [palacan-sessione1] NON lo scorrimento ('scroll'): lo fa anche l'app da sola (arriva un messaggio e la chat va in
// fondo, la tastiera cambia l'altezza dello schermo) e azzerava il conto: il blocco non scattava quasi mai. Chi scorre
// con le dita o con la rotella fa comunque 'touchstart' o 'wheel'.
const EVENTI = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

function leggi() {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch (_) {
    return null;
  }
}

function scrivi(v) {
  try {
    if (v) localStorage.setItem(CHIAVE, JSON.stringify(v));
    else localStorage.removeItem(CHIAVE);
  } catch (_) {
    /* memoria non disponibile: il blocco vale solo per questa scheda */
  }
}

/** Questo utente deve trovare lo schermo bloccato? (bloccato prima, o fermo da almeno 30 minuti) */
export function deveEssereBloccato(utente, ora = Date.now()) {
  const v = leggi();
  if (!utente || !v || v.utente !== utente) return false;
  return Boolean(v.bloccato) || (typeof v.ultima === 'number' && ora - v.ultima >= LIMITE_MS);
}

/** [palacan-blocco2] Uscita vera dall'account (logout): si dimentica il blocco. Solo da qui, mai all'avvio. */
export function dimenticaBlocco() {
  dimenticaRecuperata();  // [palacan-recupero1]
  segnaCodiceMancante(false);
  dimenticaPersona();  // [palacan-nomiaz2] anche il nome vero tenuto per lo sblocco
  scrivi(null);
}

/** Stato del blocco per l'utente collegato (null = nessuno collegato ancora, o uscito). */
export function useBloccoInattivita(utente) {
  const [bloccato, setBloccato] = useState(() => deveEssereBloccato(utente));
  const bloccatoRef = useRef(bloccato);
  bloccatoRef.current = bloccato;
  const ultimaScrittura = useRef(0);

  useEffect(() => {
    if (!utente) {
      // [palacan-blocco2] NON si cancella il blocco salvato: all'apertura di una scheda nuova (o dopo una ricarica)
      // l'utente qui e' ancora null per un attimo (il token si legge dopo) e cancellarlo voleva dire riaprire l'app
      // SENZA password chiudendo la scheda bloccata e aprendone un'altra (trovato il 10/12). Si dimentica solo
      // all'uscita vera dall'account (dimenticaBlocco, chiamata da performLogout).
      setBloccato(false);
      return undefined;
    }
    const subito = deveEssereBloccato(utente);
    const prima = leggi();
    scrivi({ utente, ultima: subito && prima ? prima.ultima : Date.now(), bloccato: subito });
    setBloccato(subito);

    const segna = () => {
      if (bloccatoRef.current) return;
      const ora = Date.now();
      if (ora - ultimaScrittura.current < 5000) return;  // al massimo una scrittura ogni 5 secondi
      ultimaScrittura.current = ora;
      scrivi({ utente, ultima: ora, bloccato: false });
    };
    const controlla = () => {
      const v = leggi();
      if (!v || v.utente !== utente) return;
      if (deveEssereBloccato(utente)) {
        if (!v.bloccato) scrivi({ ...v, bloccato: true });
        setBloccato(true);
      } else if (bloccatoRef.current) {
        setBloccato(false);  // sbloccato da un'altra scheda
      }
    };

    EVENTI.forEach((e) => window.addEventListener(e, segna, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', controlla);
    window.addEventListener('storage', controlla);
    const id = setInterval(controlla, 15000);
    return () => {
      EVENTI.forEach((e) => window.removeEventListener(e, segna, { capture: true }));
      document.removeEventListener('visibilitychange', controlla);
      window.removeEventListener('storage', controlla);
      clearInterval(id);
    };
  }, [utente]);

  const sblocca = useCallback(() => {
    ultimaScrittura.current = Date.now();
    scrivi({ utente, ultima: Date.now(), bloccato: false });
    setBloccato(false);
  }, [utente]);

  // [palacan-blocco2] gia' al primo disegno con l'utente: nessun istante in cui le chat si vedono prima del blocco
  return { bloccato: Boolean(utente) && (bloccato || deveEssereBloccato(utente)), sblocca };
}

/**
 * Controlla la password chiedendo al server un accesso nuovo, poi chiude subito quella sessione nuova. Usa fetch
 * diretto, NON apiService: li' un 401 (password sbagliata) farebbe scattare il logout automatico dell'app.
 * Lancia un errore con .tipo = 'password' | 'troppi' | 'rete'.
 */
// [palacan-sessione1] tieniSessione: allo sblocco la sessione nuova si tiene (quella vecchia e' stata chiusa al blocco)
// e si restituiscono i suoi dati { access_token, refresh_token, ... } invece di true.
export async function verificaPassword({ apiUrl, utente, azienda, password, tieniSessione = false }) {
  const persona = azienda ? await personaLocale(utente) : null;  // [palacan-nomiaz2] azienda: ne' nome ne' password al server
  const percorso = persona ? '/auth/azienda/accedi' : azienda ? '/auth/login-enterprise' : '/auth/login-consumer';
  const corpo = persona ? { azienda, ...(await ricavaAccesso(persona.nome, password, persona.sale)) }
    : azienda ? { company_name: azienda, username: utente, password } : { username: utente, password };
  let risposta;
  try {
    risposta = await fetch(`${apiUrl}${percorso}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch (_) {
    const e = new Error('rete');
    e.tipo = 'rete';
    throw e;
  }
  if (!risposta.ok) {
    const e = new Error('password');
    e.tipo = risposta.status === 429 ? 'troppi' : risposta.status >= 500 ? 'rete' : 'password';
    throw e;
  }
  let dati = null;
  try { dati = await risposta.json(); } catch (_) { dati = null; }
  const token = dati && dati.access_token;
  if (token && !tieniSessione) {
    try {
      await fetch(`${apiUrl}/auth/logout`, { method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
    } catch (_) {
      /* la sessione di controllo scade comunque da sola */
    }
  }
  return tieniSessione ? dati : true;
}


/**
 * [palacan-sessione1] Al blocco la sessione si chiude anche sul server (come un logout), ma SENZA cancellare niente dal
 * dispositivo: chat, chiavi e cronologia restano; allo sblocco con la password se ne apre una nuova. Fetch diretto, non
 * apiService (un 401 farebbe partire l'uscita completa dall'app). Mai un'eccezione: senza rete scade comunque da sola.
 */
export async function chiudiSessione({ apiUrl, token }) {
  if (!apiUrl || !token) return false;
  try {
    const r = await fetch(`${apiUrl}/auth/logout`, { method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
    return Boolean(r && r.ok);
  } catch (_) {
    return false;
  }
}
