// src/utils/lavoroStato.js  [palacan-lavoro1]
//
// Dal registro (utils/lavoro.js) alle attivita' come si vedono. Solo conti: niente rete, niente chiavi.
// Scadenza: 'AAAA-MM-GG' = tutto il giorno, dovunque ci si trovi; un istante ISO con la Z = a quell'ora precisa.

export const TITOLO_MAX = 200;
export const TESTO_MAX = 4000;
export const PASSI_MAX = 50;
const SOLO_GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const due = (n) => String(n).padStart(2, '0');
export const giornoDi = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const conOra = (scade) => Boolean(scade) && !SOLO_GIORNO.test(scade);
const scadenzaValida = (s) => typeof s === 'string' && (SOLO_GIORNO.test(s) || (/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(s) && !Number.isNaN(Date.parse(s))));
/** L'ultimo istante utile. */
export function fineDi(scade) {
  if (!scade) return null;
  if (!SOLO_GIORNO.test(scade)) return new Date(scade);
  const [a, m, g] = scade.split('-').map(Number);
  return new Date(a, m - 1, g, 23, 59, 59, 999);
}
/** Da giorno e ora scelti nel modulo a scadenza. */
export const faiScadenza = (giorno, ora) => (!giorno ? null : ora ? new Date(`${giorno}T${ora}`).toISOString() : giorno);
export const giorniTra = (da, a) => Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);

const testo = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const passi = (v) => (Array.isArray(v) ? v : []).filter((p) => p && typeof p.id === 'string' && typeof p.t === 'string' && p.t.trim()).slice(0, PASSI_MAX).map((p) => ({ id: p.id, t: testo(p.t, TITOLO_MAX), fatto: p.fatto === true }));
const persone = (v) => [...new Set((Array.isArray(v) ? v : []).filter((u) => typeof u === 'string' && u))].slice(0, 50);
const CAMPI = {
  titolo: (v) => testo(v, TITOLO_MAX) || undefined,
  descr: (v) => testo(v, TESTO_MAX),
  scade: (v) => (v === null ? null : scadenzaValida(v) ? v : undefined),
  prio: (v) => ([0, 1, 2].includes(v) ? v : undefined),
  chi: persone,
  passi,
};

/** Tutte le attivita' di un reparto, dal registro in ordine. */
export function attivitaDaiFatti(fatti, stanza, adesso = Date.now()) {
  const tutte = new Map();
  for (const f of fatti) {
    const quando = Math.min(f.quando, adesso);  // un orologio sbagliato non porta nel futuro
    const chi = { da: f.da, quando, sicuro: f.sicuro !== false };
    let a = tutte.get(f.gruppo);
    if (!a) {
      const titolo = f.t === 'nuova' ? CAMPI.titolo(f.d.titolo) : undefined;
      if (!titolo) continue;  // senza la riga che la crea non e' un'attivita'
      a = { id: f.gruppo, stanza, titolo, descr: '', scade: null, prio: 0, chi: [], passi: [], creatore: f.da, creata: quando, inCorso: false, fatta: null, commenti: [], storia: [{ ...chi, t: 'nuova' }], ultimo: quando };
      for (const c of ['descr', 'scade', 'prio', 'chi', 'passi']) { const v = CAMPI[c](f.d[c] ?? (c === 'scade' ? null : undefined)); if (v !== undefined) a[c] = v; }
      tutte.set(f.gruppo, a);
      continue;
    }
    a.ultimo = quando;
    if (f.t === 'cambia') {
      for (const [campo, pulisci] of Object.entries(CAMPI)) {
        if (!(campo in f.d)) continue;
        const v = pulisci(f.d[campo]);
        if (v === undefined || JSON.stringify(v) === JSON.stringify(a[campo])) continue;
        a.storia.push({ ...chi, t: campo, prima: a[campo], dopo: v });
        a[campo] = v;
      }
    } else if (f.t === 'passo') {
      const p = a.passi.find((x) => x.id === f.d.id);
      if (!p || p.fatto === (f.d.fatto === true)) continue;
      a.passi = a.passi.map((x) => (x === p ? { ...x, fatto: !p.fatto } : x));
      if (!p.fatto) a.inCorso = true;  // chi spunta un passaggio ha iniziato
      a.storia.push({ ...chi, t: p.fatto ? 'passo_no' : 'passo', dopo: p.t });
    } else if (f.t === 'inizia' && a.inCorso !== (f.d.si === true)) {
      a.inCorso = f.d.si === true;
      a.storia.push({ ...chi, t: a.inCorso ? 'inizia' : 'ferma' });
    } else if (f.t === 'commento') {
      const t = testo(f.d.testo, TESTO_MAX);
      if (t) a.commenti.push({ ...chi, id: f.id, testo: t });
    } else if (f.t === 'fatta' && !a.fatta) {
      a.fatta = chi;
      a.storia.push({ ...chi, t: 'fatta' });
    } else if (f.t === 'riaperta' && a.fatta) {
      a.fatta = null;
      a.storia.push({ ...chi, t: 'riaperta' });
    }
  }
  return [...tutte.values()];
}

/** Un'attivita' di prima (server routes/tasks.py) nella stessa forma: si segna fatta e si riapre, non si modifica. */
export function daVecchia(a, stanza) {
  if (a.undecryptable || !a.title) return null;
  const quando = Date.parse(a.updated_at || a.created_at || '') || 0;
  return {
    id: `v:${a.id}`, vecchia: a, stanza, titolo: a.title, descr: a.description || '', scade: scadenzaValida(a.due_date) ? a.due_date : a.due_date && !Number.isNaN(Date.parse(a.due_date)) ? new Date(a.due_date).toISOString() : null,
    prio: 0, chi: a.assegnato?.username ? [a.assegnato.username] : [], passi: [], creatore: a.creatore || null, creata: quando, commenti: [], storia: [], ultimo: quando, inCorso: false,
    fatta: a.status === 'done' ? { da: null, quando, sicuro: false } : null,
  };
}

export const mia = (a, io) => a.chi.includes(io) || a.chi.length === 0;
export const inRitardo = (a, adesso = new Date()) => !a.fatta && Boolean(a.scade) && fineDi(a.scade) < adesso;
/** Chi la puo' modificare: chi l'ha creata, chi la fa, il responsabile. Senza nessuno assegnato: tutti. */
export const posso = (a, { io, responsabile }) => !a.vecchia && (responsabile || a.creatore === io || mia(a, io));
export const possoSpuntare = (a, { io, responsabile }) => responsabile || a.creatore === io || mia(a, io);

const quandoScade = (a) => (a.scade ? fineDi(a.scade).getTime() : Infinity);
export const inOrdine = (x, y) => (quandoScade(x) === quandoScade(y) ? 0 : quandoScade(x) - quandoScade(y)) || y.prio - x.prio || x.creata - y.creata;

/** Le aperte divise per quando scadono: [['ritardo', [...]], ['oggi', ...], ['settimana', ...], ['dopo', ...], ['senza', ...]], senza gruppi vuoti. */
export function perQuando(attivita, adesso = new Date()) {
  const g = { ritardo: [], oggi: [], settimana: [], dopo: [], senza: [] };
  for (const a of attivita.filter((x) => !x.fatta).sort(inOrdine)) {
    if (!a.scade) g.senza.push(a);
    else if (inRitardo(a, adesso)) g.ritardo.push(a);
    else { const tra = giorniTra(adesso, fineDi(a.scade)); g[tra <= 0 ? 'oggi' : tra < 7 ? 'settimana' : 'dopo'].push(a); }
  }
  return Object.entries(g).filter(([, v]) => v.length);
}

/** Giorni di ritardo con cui e' stata finita: 0 = in tempo, null = senza scadenza. */
export function ritardoDi(a) {
  if (!a.scade || !a.fatta) return null;
  const fine = fineDi(a.scade);
  const quando = new Date(a.fatta.quando);
  return quando <= fine ? 0 : Math.max(1, giorniTra(fine, quando));
}

/**
 * Il registro delle fatte che questa persona vede: le sue; tutte se e' responsabile o se l'azienda ha scelto cosi'.
 * E' una scelta di schermata: le righe sono dei membri del reparto, che ne hanno la chiave.
 */
export const fatteVisibili = (attivita, { io, tuttoDi }) => attivita
  .filter((a) => a.fatta && (tuttoDi(a.stanza) || a.fatta.da === io || a.chi.includes(io) || a.creatore === io))
  .sort((x, y) => y.fatta.quando - x.fatta.quando);

export const contaFatte = (fatte) => fatte.reduce((c, a) => { const r = ritardoDi(a); c.totale += 1; if (r === 0) c.entro += 1; else if (r > 0) c.dopo += 1; return c; }, { totale: 0, entro: 0, dopo: 0 });
