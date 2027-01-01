// src/components/ImpiantoAzienda.jsx  [palacan-azienda58]
//
// La schermata dell'azienda (Dashboard.jsx la usa solo in azienda). Stili in src/styles/azienda.css.
//   BarraAzienda    le quattro sezioni: a sinistra dal computer, in basso dal telefono;
//   TestataAzienda  saluto e nome dell'azienda, sopra l'elenco delle chat;
//   CasaAzienda     dal computer, quando nessuna chat e' aperta;
//   (Lavoro         attivita' e registro dei reparti: PaginaLavoro.jsx)
//   PaginaColleghi  le persone dell'azienda: un tocco apre la chat privata;
//   IngressoAzienda il nome dell'azienda all'apertura, una volta per sessione; non ferma i tocchi.
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BriefcaseBusiness, Check, Loader2, MessageSquare, Plus, Search, SlidersHorizontal, Users } from 'lucide-react';
import { getWorkspaceColleagues } from '../apiService';
import { useNomi } from './Nome';
import { ASPETTI, impostaAspetto, useAspetto } from '../utils/temaAzienda';
import { misureNome } from './testiAccessoAzienda';
import { testoCasa, saluto } from './testiCasaAzienda';
import { dettoQuando } from './PaginaLavoro';  // [palacan-lavoro1]
import { testoLavoro } from './testiLavoro';
import { inOrdine, inRitardo } from '../utils/lavoroStato';

const nonLetti = (r) => (r?.nascosta ? 0 : Math.max(0, Number(r?.unread_count ?? r?.unreadCount ?? 0) || 0));
export const daLeggere = (stanze) => (Array.isArray(stanze) ? stanze : []).reduce((n, r) => n + nonLetti(r), 0);
const grande = (nome) => nome.charAt(0).toUpperCase() + nome.slice(1);  // i nomi si scrivono minuscoli per accedere: nel saluto no
const usaTesti = () => {
  const { i18n } = useTranslation();
  return [testoCasa(i18n?.language), i18n?.language];
};

export function BarraAzienda({ sezione, onVai, amministra, etichettaAmministra, stanze, urgenti = 0, io, onProfilo }) {
  const [x, lingua] = usaTesti();
  const nuovi = daLeggere(stanze);
  const voci = [
    ['chat', MessageSquare, x.chat],
    ['fare', BriefcaseBusiness, testoLavoro(lingua).lavoro],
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
            {chiave === 'fare' && urgenti > 0 && <i key={urgenti} aria-hidden="true">{urgenti > 99 ? '99+' : urgenti}</i>}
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

function ListaCose({ cose, segna, nomeStanza, onApri, showToast }) {
  const [x, lingua] = usaTesti();
  const [via, setVia] = useState(null);
  const spunta = (cosa) => {
    if (via) return;
    setVia(cosa.id);
    setTimeout(async () => {
      setVia(null);
      try { await segna(cosa, true); } catch (e) { showToast?.(e?.message || x.errore, 'error'); }
    }, 620);  // il segno di spunta si disegna, poi la riga si chiude
  };
  return (
    <ul className="az-gruppo">
      {cose.map((c) => {
        const entro = c.scade ? dettoQuando(c.scade, testoLavoro(lingua), lingua) : null;
        return (
          <li key={c.id} className={`az-cosa${via === c.id ? ' az-via' : ''}`}>
            <div>
              <div className="az-riga">
                <button type="button" className="az-casella" onClick={() => spunta(c)} aria-label={`${x.segna} ${c.titolo}`}><span><Check size={18} strokeWidth={3.2} aria-hidden="true" /></span></button>
                <button type="button" className="az-riga-testo" onClick={() => onApri(c)}><b>{c.titolo}</b><span>{nomeStanza(c.stanza)}</span></button>
                {entro && <time dateTime={c.scade} data-scaduta={inRitardo(c) ? 'si' : undefined}>{entro}</time>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function CasaAzienda({ nomeAzienda, nome, stanze, onScrivi, onVediTutte, lavoro, nomeStanza, showToast }) {
  const [x] = usaTesti();
  const nuovi = daLeggere(stanze);
  const cose = [...lavoro.mieAperte].sort(inOrdine);
  const nomi = new Map(lavoro.reparti.map((r) => [String(r.id), nomeStanza(r)]));
  return (
    <div className="az-spazio az-casa">
      <p className="az-saluto">{saluto(x, new Date().getHours())}{nome ? ` ${grande(nome)}` : ''}. {nuovi > 0 ? x.nuovi(nuovi) : x.lettoTutto}</p>
      <p className="az-grande" style={misureNome(nomeAzienda, 6)} aria-hidden="true">{nomeAzienda}</p>
      {cose.length > 0 && (
        <section aria-labelledby="az-casa-fare">
          <div className="az-capo"><h2 id="az-casa-fare">{x.daFare}</h2>{cose.length > 3 && <button type="button" className="az-testo" onClick={onVediTutte}>{x.vediTutte}</button>}</div>
          <ListaCose cose={cose.slice(0, 3)} segna={lavoro.segna} nomeStanza={(id) => nomi.get(id)} onApri={onVediTutte} showToast={showToast} />
        </section>
      )}
      <button type="button" className="az-bottone" onClick={onScrivi}><Plus size={20} aria-hidden="true" />{x.scrivi}</button>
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
