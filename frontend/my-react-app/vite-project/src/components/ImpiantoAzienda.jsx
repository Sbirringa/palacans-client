// src/components/ImpiantoAzienda.jsx  [palacan-azienda58]
//
// La schermata dell'azienda (Dashboard.jsx la usa solo in azienda). Stili in src/styles/azienda.css.
//   BarraAzienda    le quattro sezioni: a sinistra dal computer, in basso dal telefono;
//   TestataAzienda  saluto e nome dell'azienda, sopra l'elenco delle chat;
//   CasaAzienda     dal computer, quando nessuna chat e' aperta;
//   PaginaFare      le attivita' aperte dei propri reparti: si spuntano e se ne aggiungono. Il testo e' cifrato e si apre
//                   qui, con le chiavi del dispositivo: quelle che non si aprono non si mostrano;
//   PaginaColleghi  le persone dell'azienda: un tocco apre la chat privata;
//   IngressoAzienda il nome dell'azienda all'apertura, una volta per sessione; non ferma i tocchi.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ListChecks, Loader2, MessageSquare, Plus, Search, SlidersHorizontal, Users } from 'lucide-react';
import { getRoomTasks, getWorkspaceColleagues, updateTaskStatus } from '../apiService';
import { useNomi } from './Nome';
import { ASPETTI, impostaAspetto, useAspetto } from '../utils/temaAzienda';
import { misureNome } from './testiAccessoAzienda';
import { testoCasa, saluto, scadenza } from './testiCasaAzienda';

const MAX_REPARTI = 20;
const RIPROVE = [2500, 6000, 15000];
const nonLetti = (r) => (r?.nascosta ? 0 : Math.max(0, Number(r?.unread_count ?? r?.unreadCount ?? 0) || 0));
export const daLeggere = (stanze) => (Array.isArray(stanze) ? stanze : []).reduce((n, r) => n + nonLetti(r), 0);
const grande = (nome) => nome.charAt(0).toUpperCase() + nome.slice(1);  // i nomi si scrivono minuscoli per accedere: nel saluto no
const usaTesti = () => {
  const { i18n } = useTranslation();
  return [testoCasa(i18n?.language), i18n?.language];
};

export function BarraAzienda({ sezione, onVai, amministra, etichettaAmministra, stanze, io, onProfilo }) {
  const [x] = usaTesti();
  const nuovi = daLeggere(stanze);
  const voci = [
    ['chat', MessageSquare, x.chat],
    ['fare', ListChecks, x.daFare],
    ['colleghi', Users, x.colleghi],
    ...(amministra ? [['gestione', SlidersHorizontal, x.gestione]] : []),
  ];
  return (
    <nav className="az-barra" aria-label={x.menu}>
      {voci.map(([chiave, Icona, nome]) => (
        <button key={chiave} type="button" onClick={() => onVai(chiave)} aria-current={sezione === chiave ? 'page' : undefined} aria-label={chiave === 'gestione' ? etichettaAmministra : undefined}>
          <span className="az-barra-icona">
            <Icona size={22} strokeWidth={1.8} aria-hidden="true" />
            {chiave === 'chat' && nuovi > 0 && <i key={nuovi} aria-hidden="true">{nuovi > 99 ? '99+' : nuovi}</i>}
          </span>
          {nome}
        </button>
      ))}
      <button type="button" className="az-io" onClick={onProfilo} aria-label={x.profilo} title={x.profilo}>{io}</button>
    </nav>
  );
}

export function TestataAzienda({ nomeAzienda, nome, io, onProfilo, children }) {
  const [x] = usaTesti();
  return (
    <div className="az-capoelenco">
      <div className="az-capoelenco-riga">
        <p>{saluto(x, new Date().getHours())}{nome ? ` ${grande(nome)}` : ''}</p>
        <div className="az-tasti">
          {children}
          <button type="button" className="az-io-tel" onClick={onProfilo} aria-label={x.profilo}>{io}</button>
        </div>
      </div>
      <h1 className="az-nomone" style={misureNome(nomeAzienda, 6)}>{nomeAzienda}</h1>
    </div>
  );
}

/** Le attivita' da mostrare: aperte, leggibili, mie o di nessuno; prima quelle che scadono prima, poi quelle senza data. */
export function coseDaFare(perReparto, { io, mioId, massimo = Infinity }) {
  const quando = (a) => (a.due_date ? new Date(a.due_date).getTime() : Infinity);
  return perReparto
    .flatMap(({ stanza, attivita }) => attivita.map((a) => ({ ...a, stanza })))
    .filter((a) => a.status === 'open' && !a.undecryptable && a.title)
    .filter((a) => !a.assegnato || String(a.assegnato.id) === String(mioId) || a.assegnato.username === io)
    .sort((a, b) => (quando(a) === quando(b) ? 0 : quando(a) - quando(b)))
    .slice(0, massimo);
}
export const repartiAperti = (stanze) => (Array.isArray(stanze) ? stanze : [])
  .filter((r) => r?.id && r.is_corporate === true && r.room_kind === 'department' && !r.nascosta).slice(0, MAX_REPARTI);

/** Legge le attivita' dei reparti. Appena aperta l'app le chiavi possono non essere ancora pronte: si riprova poche volte. */
export function usaCose({ stanze, authToken, io, mioId, decifra }) {
  const [perReparto, setPerReparto] = useState(null);
  const reparti = repartiAperti(stanze);
  const quali = reparti.map((r) => r.id).sort().join('|');
  const attuali = useRef(reparti);
  attuali.current = reparti;
  useEffect(() => {
    if (!authToken || !quali || typeof decifra !== 'function') { setPerReparto([]); return undefined; }
    let fermo = false;
    let attesa = null;
    const leggi = async (giro) => {
      const tutte = await Promise.all(attuali.current.map((stanza) => getRoomTasks(stanza.id, authToken)
        .then((lista) => ({ stanza, attivita: decifra(lista.filter((a) => a?.status === 'open')) }))
        .catch(() => ({ stanza, attivita: [] }))));
      if (fermo) return;
      setPerReparto(tutte);
      if (giro < RIPROVE.length && tutte.some(({ attivita }) => attivita.some((a) => a.undecryptable))) attesa = setTimeout(() => leggi(giro + 1), RIPROVE[giro]);
    };
    leggi(0);
    return () => { fermo = true; clearTimeout(attesa); };
  }, [quali, authToken, decifra]);  // "quali" riassume i reparti: niente richieste a ogni messaggio

  const cambia = useCallback((id, status) => setPerReparto((p) => (p || []).map((g) => ({ ...g, attivita: g.attivita.map((a) => (String(a.id) === String(id) ? { ...a, status } : a)) }))), []);
  const segna = useCallback(async (cosa, status) => {
    cambia(cosa.id, status);
    try {
      const { gettoneAttivita } = await import('../utils/gettoniAttivita');
      await updateTaskStatus(cosa.id, status, authToken, await gettoneAttivita(cosa, 'stato'));
    } catch (e) {
      cambia(cosa.id, status === 'done' ? 'open' : 'done');
      throw e;
    }
  }, [authToken, cambia]);
  const unisci = useCallback((stanza, nuova) => setPerReparto((p) => {
    const resto = (p || []).filter((g) => g.stanza.id !== stanza.id);
    const prima = (p || []).find((g) => g.stanza.id === stanza.id)?.attivita || [];
    return [...resto, { stanza, attivita: [...prima, nuova] }];
  }), []);
  const cose = useMemo(() => coseDaFare(perReparto || [], { io, mioId }), [perReparto, io, mioId]);
  return { cose, pronte: perReparto !== null, reparti, segna, unisci };
}

function ListaCose({ cose, segna, nomeStanza, onApri, showToast, onFatta }) {
  const [x, lingua] = usaTesti();
  const [via, setVia] = useState(null);
  const spunta = (cosa) => {
    if (via) return;
    setVia(cosa.id);
    setTimeout(async () => {
      setVia(null);
      try { await segna(cosa, 'done'); onFatta?.(cosa); } catch (e) { showToast?.(e?.message || x.errore, 'error'); }
    }, 620);  // il segno di spunta si disegna, poi la riga si chiude
  };
  return (
    <ul className="az-gruppo">
      {cose.map((c) => {
        const entro = scadenza(c.due_date, x, lingua);
        return (
          <li key={c.id} className={`az-cosa${via === c.id ? ' az-via' : ''}`}>
            <div>
              <div className="az-riga">
                <button type="button" className="az-casella" onClick={() => spunta(c)} aria-label={`${x.segna} ${c.title}`}><span><Check size={18} strokeWidth={3.2} aria-hidden="true" /></span></button>
                <button type="button" className="az-riga-testo" onClick={() => onApri(c.stanza)}><b>{c.title}</b><span>{nomeStanza(c.stanza)}</span></button>
                {entro && <time dateTime={c.due_date} data-scaduta={entro.scaduta ? 'si' : undefined}>{entro.testo}</time>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function CasaAzienda({ nomeAzienda, nome, stanze, onScrivi, onVediTutte, ...resto }) {
  const [x] = usaTesti();
  const nuovi = daLeggere(stanze);
  const lavoro = usaCose({ stanze, ...resto });
  return (
    <div className="az-spazio az-casa">
      <p className="az-saluto">{saluto(x, new Date().getHours())}{nome ? ` ${grande(nome)}` : ''}. {nuovi > 0 ? x.nuovi(nuovi) : x.lettoTutto}</p>
      <p className="az-grande" style={misureNome(nomeAzienda, 6)} aria-hidden="true">{nomeAzienda}</p>
      {lavoro.cose.length > 0 && (
        <section aria-labelledby="az-casa-fare">
          <div className="az-capo"><h2 id="az-casa-fare">{x.daFare}</h2>{lavoro.cose.length > 3 && <button type="button" className="az-testo" onClick={onVediTutte}>{x.vediTutte}</button>}</div>
          <ListaCose cose={lavoro.cose.slice(0, 3)} segna={lavoro.segna} nomeStanza={resto.nomeStanza} onApri={resto.onApri} showToast={resto.showToast} />
        </section>
      )}
      <button type="button" className="az-bottone" onClick={onScrivi}><Plus size={20} aria-hidden="true" />{x.scrivi}</button>
    </div>
  );
}

export function PaginaFare({ onCrea, ...resto }) {
  const [x] = usaTesti();
  const { cose, pronte, reparti, segna, unisci } = usaCose(resto);
  const [apri, setApri] = useState(false);
  const [titolo, setTitolo] = useState('');
  const [reparto, setReparto] = useState('');
  const [entro, setEntro] = useState('');
  const [salva, setSalva] = useState(false);
  const [fatta, setFatta] = useState(null);
  useEffect(() => {
    if (!fatta) return undefined;
    const fine = setTimeout(() => setFatta(null), 7000);
    return () => clearTimeout(fine);
  }, [fatta]);
  const dove = reparti.find((r) => String(r.id) === reparto) || reparti[0];
  const crea = async (e) => {
    e.preventDefault();
    if (!titolo.trim() || !dove || salva) return;
    setSalva(true);
    try {
      const dati = { title: titolo.trim(), description: '', dueDate: entro ? new Date(`${entro}T18:00`).toISOString() : null };
      const nuova = await onCrea(dove.id, dati);
      if (nuova?.id) unisci(dove, { ...nuova, title: dati.title, due_date: dati.dueDate, status: 'open', undecryptable: false });
      setTitolo(''); setEntro(''); setApri(false);
    } catch (err) {
      resto.showToast?.(err?.message || x.errore, 'error');
    } finally {
      setSalva(false);
    }
  };
  return (
    <div className="az-spazio">
      <header className="az-titolo">
        <h1>{x.daFare}</h1>
        {reparti.length > 0 && !apri && <button type="button" className="az-bottone" onClick={() => setApri(true)}><Plus size={20} aria-hidden="true" />{x.nuovaCosa}</button>}
      </header>
      {apri && (
        <form className="az-nuova" onSubmit={crea}>
          <label>{x.cosa}<input value={titolo} onChange={(e) => setTitolo(e.target.value)} maxLength={200} required autoFocus autoComplete="off" /></label>
          <div>
            <label>{x.reparto}<select value={dove ? String(dove.id) : ''} onChange={(e) => setReparto(e.target.value)}>{reparti.map((r) => <option key={r.id} value={String(r.id)}>{resto.nomeStanza(r)}</option>)}</select></label>
            <label>{x.entro}<input type="date" value={entro} onChange={(e) => setEntro(e.target.value)} /></label>
          </div>
          <div className="az-piede">
            <button type="button" className="az-bottone az-quieto" onClick={() => setApri(false)}>{x.chiudi}</button>
            <button type="submit" className="az-bottone" disabled={salva || !titolo.trim()}>{salva ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : null}{x.aggiungi}</button>
          </div>
        </form>
      )}
      {!pronte ? <Attesa /> : cose.length > 0
        ? <ListaCose cose={cose} segna={segna} nomeStanza={resto.nomeStanza} onApri={resto.onApri} showToast={resto.showToast} onFatta={setFatta} />
        : <div className="az-vuoto"><span aria-hidden="true"><Check size={30} strokeWidth={2.4} /></span><b>{x.fattoTutto}</b><p>{x.niente}</p></div>}
      {fatta && (
        <div className="az-avviso" role="status">
          <span>{x.fatta} {fatta.title}</span>
          <button type="button" onClick={() => { const f = fatta; setFatta(null); segna(f, 'open').catch((e) => resto.showToast?.(e?.message || x.errore, 'error')); }}>{x.annulla}</button>
        </div>
      )}
    </div>
  );
}

const Attesa = () => <div className="az-attesa" role="status" aria-busy="true">{[70, 52, 61].map((l) => <i key={l} style={{ width: `${l}%` }} />)}</div>;

export function PaginaColleghi({ authToken, onOpen, Volto }) {
  const [x] = usaTesti();
  const n = useNomi();
  const [colleghi, setColleghi] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [apertura, setApertura] = useState(null);
  useEffect(() => {
    if (!authToken) return undefined;
    let fermo = false;
    getWorkspaceColleagues(authToken)
      .then((elenco) => { if (!fermo) setColleghi(Array.isArray(elenco) ? elenco : []); })
      .catch(() => { if (!fermo) setColleghi([]); });
    return () => { fermo = true; };
  }, [authToken]);
  const cercato = filtro.trim().toLowerCase();
  const visibili = (colleghi || [])
    .filter((c) => c && c.username && !c.is_me && c.is_active !== false)
    .filter((c) => !cercato || String(n(c.username)).toLowerCase().includes(cercato))
    .sort((a, b) => String(n(a.username)).localeCompare(String(n(b.username))));
  return (
    <div className="az-spazio">
      <header className="az-titolo"><div><h1>{x.colleghi}</h1><p>{x.spiegaColleghi}</p></div></header>
      <label className="az-cerca"><Search size={19} aria-hidden="true" /><input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={x.cerca} aria-label={x.cerca} autoComplete="off" /></label>
      {colleghi === null ? <Attesa /> : visibili.length === 0 ? <div className="az-vuoto"><b>{x.nessuno}</b></div> : (
        <ul className="az-gruppo">
          {visibili.map((c) => (
            <li key={c.id || c.username}>
              <button type="button" className="az-riga" disabled={apertura !== null} onClick={async () => { setApertura(c.username); try { await onOpen(c.username); } finally { setApertura(null); } }}>
                <Volto username={c.username} size={48} />
                <span className="az-riga-testo"><b>{n(c.username)}</b>{c.role === 'admin' && <span>{x.amministratore}</span>}</span>
                {apertura === c.username ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <MessageSquare size={20} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const VISTO = 'palacan_ingresso_azienda';
export function IngressoAzienda({ nomeAzienda, nome }) {
  const [x] = usaTesti();
  const [stato, setStato] = useState(() => {
    try { return sessionStorage.getItem(VISTO) === nomeAzienda ? 'finito' : 'dentro'; } catch (_) { return 'finito'; }
  });
  useEffect(() => {
    if (stato === 'finito') return undefined;
    try { sessionStorage.setItem(VISTO, nomeAzienda); } catch (_) { /* si rivede alla prossima apertura */ }
    const fine = setTimeout(() => setStato(stato === 'dentro' ? 'fuori' : 'finito'), stato === 'dentro' ? 1500 : 520);
    return () => clearTimeout(fine);
  }, [stato, nomeAzienda]);
  if (stato === 'finito' || !nomeAzienda) return null;
  let i = 0;
  return (
    <div className="az-ingresso" data-stato={stato} aria-hidden="true">
      <p>{saluto(x, new Date().getHours())}{nome ? ` ${grande(nome)}` : ''}</p>
      <div style={misureNome(nomeAzienda, 6)}>
        {nomeAzienda.trim().split(/\s+/).map((parola, k) => (
          <span key={k} className="az-parola">{Array.from(parola).map((l, j) => { i += 1; return <span key={j} style={{ '--i': i }}>{l}</span>; })}</span>
        ))}
      </div>
    </div>
  );
}

export function SceltaAspetto() {
  const [x] = usaTesti();
  const ora = useAspetto();
  return (
    <div className="az-aspetto" role="radiogroup" aria-label={x.aspetto}>
      <p>{x.aspetto}</p>
      <div>{ASPETTI.map((a) => <button key={a} type="button" role="radio" aria-checked={ora === a} onClick={() => impostaAspetto(a)}>{x[a]}</button>)}</div>
    </div>
  );
}
