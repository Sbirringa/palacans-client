// src/utils/sigilloMittente.js  [palacan-sigillo1]
//
// Mittente AUTENTICATO nelle buste sigillate (come il certificato del mittente di Signal).
// La busta si apre solo con la chiave del destinatario, ma chi l'ha chiusa non lasciava nessuna prova: nome e chiave
// d'identita' del mittente li scriveva lui, e la chiave d'identita' di una persona e' pubblica. Per le chiavi di stanza
// non conta (dentro c'e' Olm, che prova chi scrive); per inviti, ingressi, richieste di contatto e richieste della chiave
// di recapito il contenuto era in chiaro dentro la busta: chiunque conoscesse la busta di qualcuno (pubblica) poteva
// mandargli "un invito da un suo contatto", e un invito a una chat diretta da un contatto si accettava da solo.
// Ora l'interno di queste buste e' FIRMATO dalla chiave principale di chi lo manda (ed25519 + ML-DSA-65, la stessa che
// firma i dispositivi) sul testo che lega: tipo, mittente, sua chiave d'identita', DESTINATARIO e contenuto. Chi apre:
//   - 'firmata'           firma valida della chiave principale del mittente (ricordata, oppure consegnata e verificata);
//   - 'senza_principale'  il mittente non ha nessuna chiave principale (ne' ricordata ne' sul server): account di prima,
//                         si accetta come prima ma senza fiducia (nessuna accettazione automatica);
//   - 'rifiutata'         il mittente ha una chiave principale e la firma manca o non regge: la busta si scarta.
// Una chiave principale DIVERSA da quella ricordata non basta (il cambio lo gestisce L4c3, con il suo avviso).
import Olm from '../crypto/olm.js';
import { chiavePrincipalePerBackup, firmaConPrincipale, verificaChiavePrincipale, statoQuestoDispositivo } from './chiavePrincipale';
import { principaleDelContatto } from './fiduciaContatti';

export const CONTESTO_SIGILLO = 'sigillo';
export const TIPI_FIRMATI = Object.freeze(['palacan.invito', 'palacan.ingresso', 'palacan.contatto', 'palacan.recapito_richiesta', 'palacan.chiave_azienda', 'palacan.attivita_stato']);  // [palacan-chiaveaz2] [palacan-attivita1]
export const DURATA_PRINCIPALE_MS = 60 * 1000;
const t = (v) => (v == null ? '' : String(v).trim());
const cache = new Map(); // mittente -> { vista | null, scade }

/** JSON con le chiavi in ordine: lo stesso testo da entrambe le parti. */
export function canonico(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonico(v[k])}`).join(',')}}`;
}

/** Testo firmato: tipo, mittente, chiave d'identita' del mittente, destinatario e contenuto (mai il codice casuale). */
export function testoSigillo(interno, destinatario) {
  return [
    'palacans-sigillo-v1',
    t(interno && interno.event_type),
    t(interno && interno.sender).toLowerCase(),
    t(interno && interno.sender_key),
    t(destinatario).toLowerCase(),
    canonico(interno && interno.content !== undefined ? interno.content : null),
  ].join('|');
}

/** { impronta, firma_ed, firma_pq } se questo dispositivo ha la chiave principale di "io", altrimenti null. */
export function firmaSigillo(io, interno, destinatario, materialeDato = null) {
  try {
    const materiale = materialeDato || chiavePrincipalePerBackup(io);
    if (!materiale) return null;
    const { fe, fq } = firmaConPrincipale(materiale, CONTESTO_SIGILLO, testoSigillo(interno, destinatario));
    return { impronta: materiale.impronta, firma_ed: fe, firma_pq: fq };
  } catch (_) {
    return null;
  }
}

// [palacan-sigillo2] Subito dopo l'accesso la chiave principale arriva qualche secondo DOPO le prime buste (dimostrato dalla
// CI del 10/12: invito partito 2 s prima di "chiave principale pubblicata"): la busta partiva senza firma e l'altro non
// poteva autenticarla. Chi manda aspetta che la chiave principale di questo dispositivo sia decisa (pronta, oppure
// dispositivo da approvare: senza chiave), al massimo "attesaMassima" ms, e una sola volta per account se non arriva.
let attesaMassima = 0;  // 0 = nessuna attesa (prove); l'app la imposta all'accesso
const attesaScaduta = new Set();
export const PASSO_ATTESA_MS = 250;

/** L'app la chiama all'avvio: quanti ms al massimo aspettare la chiave principale prima di firmare una busta. */
export function attendiPrincipalePrimaDiFirmare(ms) {
  attesaMassima = Math.max(0, Number(ms) || 0);
}

/** Come firmaSigillo, ma se la chiave principale di questo dispositivo non e' ancora decisa la aspetta (con un limite). */
export async function firmaSigilloQuandoPronta(io, interno, destinatario, dip = {}) {
  const attendi = dip.attendi || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const materialeDi = dip.materiale || chiavePrincipalePerBackup;
  const statoDi = dip.stato || statoQuestoDispositivo;
  const me = t(io);
  let atteso = 0;
  const daAspettare = () => attesaMassima > 0 && me && !attesaScaduta.has(me) && !materialeDi(me) && !statoDi(me);
  while (daAspettare() && atteso < attesaMassima) {
    await attendi(PASSO_ATTESA_MS);
    atteso += PASSO_ATTESA_MS;
  }
  if (daAspettare()) attesaScaduta.add(me);  // non e' arrivata: le prossime buste non aspettano di nuovo
  return firmaSigillo(me, interno, destinatario, materialeDi(me) || null);
}

function firmaRegge(principale, testo, firma) {
  if (!principale || !firma || t(firma.impronta) !== t(principale.impronta)) return false;
  try {
    return Olm.pqfirma_verifica_ibrida(CONTESTO_SIGILLO, t(principale.ed), t(principale.pq), testo,
      t(firma.firma_ed), t(firma.firma_pq)) === true;
  } catch (_) {
    return false;
  }
}

async function principaleConsegnata(mittente, token, api, adesso, rileggi = false) {
  const voce = cache.get(mittente);
  if (!rileggi && voce && voce.scade > adesso) return voce.vista;
  let vista = null;
  try {
    const dalServer = api && typeof api.getChiavePrincipale === 'function' ? await api.getChiavePrincipale(mittente, token) : null;
    vista = dalServer && (await verificaChiavePrincipale(mittente, dalServer)) ? dalServer : null;
  } catch (_) {
    vista = null;  // 404: il mittente non ha una chiave principale
  }
  cache.set(mittente, { vista, scade: adesso + DURATA_PRINCIPALE_MS });
  return vista;
}

/** La busta aperta ("interno", diretta a "io") ha il mittente autenticato?
 *  'firmata' | 'senza_principale' | 'senza_firma' (consegnata, non autenticata) | 'rifiutata' (alterata: scartata). */
export async function valutaSigillo({ io, interno, token, api, adesso = Date.now() }) {
  try {
    const mittente = t(interno && interno.sender);
    if (!mittente) return 'rifiutata';
    const firma = interno && interno.firma_mittente;
    const ricordata = io ? principaleDelContatto(io, mittente) : null;
    let consegnata = await principaleConsegnata(mittente, token, api, adesso);
    // [palacan-sigillo2] busta firmata ma chiave principale "assente" in memoria (letta prima che il mittente la
    // pubblicasse): si rilegge subito invece di aspettare che scada
    if (firma && !ricordata && !consegnata) consegnata = await principaleConsegnata(mittente, token, api, adesso, true);
    if (ricordata && consegnata && t(consegnata.impronta) !== t(ricordata.impronta)) return 'rifiutata';
    const principale = ricordata || consegnata;
    if (!principale) return 'senza_principale';
    // [palacan-sigillo2] senza firma (dispositivo ancora da approvare, app non aggiornata): si consegna ma NON e'
    // autenticata (mai accettata da sola); una firma presente che non regge e' invece una busta alterata: scartata
    if (!firma) return 'senza_firma';
    return firmaRegge(principale, testoSigillo(interno, io), firma) ? 'firmata' : 'rifiutata';
  } catch (_) {
    return 'rifiutata';
  }
}

/** Solo per le prove. */
export function _azzeraSigilli() {
  cache.clear();
  attesaScaduta.clear();
  attesaMassima = 0;
}
