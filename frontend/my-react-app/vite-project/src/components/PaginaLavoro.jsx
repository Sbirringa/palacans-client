// src/components/PaginaLavoro.jsx  [palacan-lavoro1]
//
// La sezione Lavoro dell'azienda: Oggi, Attivita' (elenco, colonne, scheda, modulo) e registro delle fatte. Dal computer il
// menu sta nella colonna colorata a sinistra; dal telefono in una testata, e una cosa alla volta. Dati: usaLavoro.js.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, Columns3, Download, Flag, List, ListChecks, Loader2, MessageSquare, Pencil, Plus, RotateCcw, Search, SendHorizontal, Sun, Trash2, X } from 'lucide-react';
import { useNomi } from './Nome';
import Volto, { quale } from './Volto';
import { chiediConferma } from './DialogoApp';
import { riempi, testoLavoro } from './testiLavoro';
import { possoEliminare } from '../utils/lavoro';
import { foglioExcel } from '../utils/foglioExcel';
import { PASSI_MAX, TESTO_MAX, TITOLO_MAX, conOra, contaFatte, faiScadenza, fatteVisibili, fineDi, giornoDi, giorniTra, inOrdine, inRitardo, mia, perQuando, posso, possoSpuntare, ritardoDi } from '../utils/lavoroStato';
import '../styles/lavoro.css';

const usaTesti = () => { const { i18n } = useTranslation(); return [testoLavoro(i18n?.language), i18n?.language || 'en']; };
const maiuscola = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ore = (d, lingua) => d.toLocaleTimeString(lingua, { hour: '2-digit', minute: '2-digit' });

/** Una scadenza detta a parole: Ieri, Oggi, 16:00, giovedi', 9 gennaio. */
export function dettoQuando(scade, x, lingua, adesso = new Date()) {
  const d = fineDi(scade);
  const tra = giorniTra(adesso, d);
  const giorno = tra === 0 ? x.oggi : tra === 1 ? x.domani : tra === -1 ? x.ieri
    : maiuscola(d.toLocaleDateString(lingua, tra > 1 && tra < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(d.getFullYear() === adesso.getFullYear() ? {} : { year: 'numeric' }) }));
  return conOra(scade) ? (tra === 0 ? ore(d, lingua) : `${giorno}, ${ore(d, lingua)}`) : giorno;
}
function dettoMomento(ms, x, lingua) {
  const d = new Date(ms); const tra = giorniTra(new Date(), d);
  return `${tra === 0 ? x.oggi : tra === -1 ? x.ieri : d.toLocaleDateString(lingua, { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}, ${ore(d, lingua)}`;
}

const Reparto = ({ nome }) => <span className="lv-reparto"><i data-tinta={quale(nome)} aria-hidden="true" />{nome}</span>;
const Priorita = ({ prio, x }) => (prio ? <span className="lv-prio" data-alta={prio === 2 ? 'si' : undefined}><Flag size={14} aria-hidden="true" />{x.prio[prio]}</span> : null);
function Volti({ chi, size = 28 }) {
  const n = useNomi();
  if (!chi.length) return null;
  return <span className="lv-volti" role="img" aria-label={chi.map((u) => n(u)).join(', ')}>{chi.slice(0, 3).map((u) => <Volto key={u} username={u} size={size} />)}{chi.length > 3 && <b>+{chi.length - 3}</b>}</span>;
}
const Conti = ({ a, x }) => (
  <>
    {a.passi.length > 0 && <span className="lv-conto"><ListChecks size={15} aria-hidden="true" />{riempi(x.di, { a: a.passi.filter((p) => p.fatto).length, b: a.passi.length })}</span>}
    {a.commenti.length > 0 && <span className="lv-conto"><MessageSquare size={14} aria-hidden="true" /><span className="lv-nascosto">{x.commenti}: </span>{a.commenti.length}</span>}
  </>
);

function Riga({ a, c }) {
  const { x, lingua } = c;
  const [via, setVia] = useState(false);
  const spunta = async () => {
    if (via) return;
    setVia(true);
    await new Promise((r) => setTimeout(r, 560));  // il segno si disegna, poi la riga si chiude
    if (!(await c.segna(a, true))) setVia(false);
  };
  const tardi = inRitardo(a);
  return (
    <li className={`az-cosa${via ? ' az-via' : ''}`}>
      <div>
        <div className="lv-riga">
          <button type="button" className="az-casella" onClick={spunta} disabled={!possoSpuntare(a, c.ruolo(a))} aria-label={`${x.segnaFatta}: ${a.titolo}`}><span><Check size={18} strokeWidth={3.2} aria-hidden="true" /></span></button>
          <button type="button" className="lv-riga-testo" onClick={() => c.apri(a.id)}>
            <b>{a.titolo}</b>
            <span><Reparto nome={c.nomeReparto(a.stanza)} /><Conti a={a} x={x} /></span>
          </button>
          <span className="lv-riga-fine">
            <Priorita prio={a.prio} x={x} />
            {a.scade && <time dateTime={a.scade} data-tardi={tardi ? 'si' : undefined}>{dettoQuando(a.scade, x, lingua)}</time>}
            <Volti chi={a.chi} />
          </span>
        </div>
      </div>
    </li>
  );
}
const Righe = ({ attivita, c }) => <ul className="lv-righe">{attivita.map((a) => <Riga key={a.id} a={a} c={c} />)}</ul>;
const Vuoto = ({ titolo, nota, children }) => <div className="az-vuoto"><span aria-hidden="true"><Check size={30} strokeWidth={2.4} /></span><b>{titolo}</b>{nota && <p>{nota}</p>}{children}</div>;

function Oggi({ c }) {
  const { x, lavoro } = c;
  const gruppi = Object.fromEntries(perQuando(c.visibili.filter((a) => mia(a, lavoro.io))));
  const adesso = [...(gruppi.ritardo || []), ...(gruppi.oggi || [])];
  const poi = [...(gruppi.settimana || []), ...(gruppi.dopo || []), ...(gruppi.senza || [])].slice(0, 6);
  return (
    <>
      <p className="lv-sommario">{x.riassunto((gruppi.oggi || []).length, (gruppi.ritardo || []).length)}</p>
      {adesso.length > 0 && <section><h2>{x.oggi}</h2><Righe attivita={adesso} c={c} /></section>}
      {poi.length > 0 && <section><h2>{x.inArrivo}</h2><Righe attivita={poi} c={c} /></section>}
      {!adesso.length && !poi.length && <Vuoto titolo={x.vuotoMie} />}
      {lavoro.attivita.length > 0 && <button type="button" className="az-bottone az-quieto lv-tutte" onClick={() => c.vai('attivita')}>{x.vediTutte}</button>}
    </>
  );
}

const FILTRI = ['mie', 'reparto', 'ritardo', 'fatte'];
function Attivita({ c, filtro, setFiltro, vista, setVista, cerca }) {
  const { x, lavoro } = c;
  const aperte = c.visibili.filter((a) => !a.fatta && (filtro !== 'mie' || mia(a, lavoro.io)) && (filtro !== 'ritardo' || inRitardo(a)) && cerca(a));
  const nomi = { ritardo: x.ritardo, oggi: x.oggi, settimana: x.settimana, dopo: x.dopo, senza: x.senza };
  const colonne = vista === 'colonne' && filtro !== 'fatte';
  return (
    <>
      <div className="lv-barra">
        <div className="lv-filtri" role="group" aria-label={x.mostra}>{FILTRI.map((f) => <button key={f} type="button" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{x[f]}</button>)}</div>
        {filtro !== 'fatte' && (
          <div className="lv-viste" role="group" aria-label={x.vista}>
            <button type="button" aria-pressed={vista === 'elenco'} onClick={() => setVista('elenco')}><List size={18} aria-hidden="true" />{x.elenco}</button>
            <button type="button" aria-pressed={vista === 'colonne'} onClick={() => setVista('colonne')}><Columns3 size={18} aria-hidden="true" />{x.colonne}</button>
          </div>
        )}
      </div>
      {filtro === 'fatte' ? <Registro c={c} cerca={cerca} /> : (
        <>
          {colonne && <Colonne c={c} aperte={aperte} filtro={filtro} cerca={cerca} />}
          <div className={colonne ? 'lv-solo-tel' : undefined}>
            {perQuando(aperte).map(([quando, v]) => <section key={quando}><h2 data-tardi={quando === 'ritardo' ? 'si' : undefined}>{nomi[quando]} <span>{v.length}</span></h2><Righe attivita={v} c={c} /></section>)}
            {!aperte.length && <Vuoto titolo={c.cercato ? x.vuotoCerca : filtro === 'mie' ? x.vuotoMie : filtro === 'ritardo' ? x.vuotoRitardo : x.vuotoReparto} nota={!c.cercato && filtro === 'reparto' ? x.vuotoNota : null} />}
          </div>
        </>
      )}
    </>
  );
}

function Colonne({ c, aperte, filtro, cerca }) {
  const { x, lingua, lavoro } = c;
  const [sopra, setSopra] = useState(null);
  const fatte = fatteVisibili(c.visibili, { io: lavoro.io, tuttoDi: c.tuttoDi }).filter((a) => cerca(a) && (filtro !== 'mie' || a.chi.includes(lavoro.io) || a.fatta.da === lavoro.io) && Date.now() - a.fatta.quando < 7 * 86400000);
  const gruppi = [['daFare', aperte.filter((a) => !a.inCorso).sort(inOrdine)], ['inCorso', aperte.filter((a) => a.inCorso).sort(inOrdine)], ...(filtro === 'ritardo' ? [] : [['fatte', fatte]])];
  const lascia = (dove, e) => {
    e.preventDefault(); setSopra(null);
    const a = c.visibili.find((v) => v.id === e.dataTransfer.getData('text/plain'));
    if (a) c.sposta(a, dove === 'fatte' ? 'fatta' : dove);
  };
  return (
    <div className="lv-colonne">
      {gruppi.map(([dove, v]) => (
        <section key={dove} data-sopra={sopra === dove ? 'si' : undefined} onDragOver={(e) => { e.preventDefault(); setSopra(dove); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSopra(null); }} onDrop={(e) => lascia(dove, e)}>
          <h2>{x[dove]} <span>{v.length}</span></h2>
          {v.map((a) => (
            <button key={a.id} type="button" className="lv-carta" data-fatta={a.fatta ? 'si' : undefined} draggable={possoSpuntare(a, c.ruolo(a))} onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'move'; }} onClick={() => c.apri(a.id)}>
              <span><Reparto nome={c.nomeReparto(a.stanza)} /><Priorita prio={a.fatta ? 0 : a.prio} x={x} /></span>
              <b>{a.titolo}</b>
              <span>{a.fatta ? <span>{dettoMomento(a.fatta.quando, x, lingua)}</span> : a.scade && <time data-tardi={inRitardo(a) ? 'si' : undefined}>{dettoQuando(a.scade, x, lingua)}</time>}{!a.fatta && <Conti a={a} x={x} />}<Volti chi={a.fatta?.da ? [a.fatta.da] : a.chi} size={26} /></span>
            </button>
          ))}
          {dove === 'daFare' && <button type="button" className="lv-aggiungi" onClick={c.nuova}><Plus size={18} aria-hidden="true" />{x.aggiungi}</button>}
        </section>
      ))}
    </div>
  );
}

const mese = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
function Registro({ c, cerca }) {
  const { x, lingua, lavoro } = c;
  const n = useNomi();
  const tutte = fatteVisibili(c.visibili, { io: lavoro.io, tuttoDi: c.tuttoDi });
  const mesi = [...new Set([mese(Date.now()), ...tutte.map((a) => mese(a.fatta.quando))])].sort().reverse();
  const persone = [...new Set(tutte.map((a) => a.fatta.da).filter(Boolean))].sort((a, b) => String(n(a)).localeCompare(String(n(b))));
  const [quale_, setQuale] = useState(mesi[0]);
  const [chi, setChi] = useState('');
  const fatte = tutte.filter((a) => (!quale_ || mese(a.fatta.quando) === quale_) && (!chi || a.fatta.da === chi) && cerca(a));
  const conta = contaFatte(fatte);
  const nomeMese = (m) => maiuscola(new Date(`${m}-15T12:00`).toLocaleDateString(lingua, { month: 'long', year: 'numeric' }));
  const esito = (a) => { const r = ritardoDi(a); return r === null ? '' : r === 0 ? x.tempo : x.tardi(r); };
  const scarica = () => {
    const righe = [[x.attivita, x.dove, x.fattaDa, x.quando, x.scadenza, x.stato, x.chi, x.creataDa, x.creataIl, x.priorita],
      ...fatte.map((a) => [a.titolo, c.nomeReparto(a.stanza), a.fatta.da ? n(a.fatta.da) : '', new Date(a.fatta.quando), a.scade ? { giorno: fineDi(a.scade) } : null, esito(a), a.chi.map((u) => n(u)).join(', '), a.creatore ? n(a.creatore) : '', a.creata ? { giorno: new Date(a.creata) } : null, a.prio ? x.prio[a.prio] : ''])];
    const url = URL.createObjectURL(foglioExcel({ nome: x.fatte, righe, larghezze: [44, 18, 18, 17, 13, 17, 28, 18, 13, 11] }));
    const l = Object.assign(document.createElement('a'), { href: url, download: `${x.file}${quale_ ? `-${quale_}` : ''}.xlsx` });
    document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  if (!tutte.length) return <Vuoto titolo={x.vuotoFatte} />;
  return (
    <>
      <div className="lv-registro-testa">
        <select value={quale_} onChange={(e) => setQuale(e.target.value)} aria-label={x.quando}>{mesi.map((m) => <option key={m} value={m}>{nomeMese(m)}</option>)}<option value="">{x.sempre}</option></select>
        {persone.length > 1 && <select value={chi} onChange={(e) => setChi(e.target.value)} aria-label={x.fattaDa}><option value="">{x.tutte}</option>{persone.map((p) => <option key={p} value={p}>{n(p)}</option>)}</select>}
        <button type="button" className="az-bottone az-quieto" onClick={scarica} disabled={!fatte.length}><Download size={18} aria-hidden="true" />{x.excel}</button>
      </div>
      <dl className="lv-cifre"><div><dd>{conta.totale}</dd><dt>{x.cFatte}</dt></div><div><dd>{conta.entro}</dd><dt>{x.cEntro}</dt></div><div data-tardi={conta.dopo ? 'si' : undefined}><dd>{conta.dopo}</dd><dt>{x.cDopo}</dt></div></dl>
      {!lavoro.reparti.every((r) => c.tuttoDi(String(r.id))) && <p className="lv-nota">{x.registroMio}</p>}
      {fatte.length === 0 ? <Vuoto titolo={c.cercato ? x.vuotoCerca : x.vuotoFatte} /> : (
        <table className="lv-registro">
          <thead><tr>{[x.attivita, x.dove, x.fattaDa, x.quando, x.scadenza].map((t) => <th key={t} scope="col">{t}</th>)}<th scope="col"><span className="lv-nascosto">{x.riapri}</span></th></tr></thead>
          <tbody>
            {fatte.map((a) => (
              <tr key={a.id}>
                <th scope="row"><button type="button" onClick={() => c.apri(a.id)}>{a.titolo}</button></th>
                <td className="lv-c-reparto"><Reparto nome={c.nomeReparto(a.stanza)} /></td>
                <td className="lv-c-chi">{a.fatta.da && <div><Volto username={a.fatta.da} size={28} /><span>{n(a.fatta.da)}{!a.fatta.sicuro && <small>{x.nonSicuro}</small>}</span></div>}</td>
                <td className="lv-c-quando">{dettoMomento(a.fatta.quando, x, lingua)}</td>
                <td className="lv-c-esito" data-tardi={ritardoDi(a) > 0 ? 'si' : undefined}>{esito(a)}</td>
                <td className="lv-c-riapri">{possoSpuntare(a, c.ruolo(a)) && <button type="button" onClick={() => c.segna(a, false)} aria-label={`${x.riapri}: ${a.titolo}`}><RotateCcw size={16} aria-hidden="true" /><span>{x.riapri}</span></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Scheda({ a, c }) {
  const { x, lingua, lavoro } = c;
  const n = useNomi();
  const [testo, setTesto] = useState('');
  const [invia, setInvia] = useState(false);
  const [mioSegreto, setMioSegreto] = useState(false);
  useEffect(() => { let via = false; setMioSegreto(false); possoEliminare(lavoro.io, a.vecchia ? a.vecchia.id : a.id).then((s) => { if (!via) setMioSegreto(s); }).catch(() => {}); return () => { via = true; }; }, [a.id, a.vecchia, lavoro.io]);
  const ruolo = c.ruolo(a);
  const cambio = posso(a, ruolo); const spunto = possoSpuntare(a, ruolo);
  const fatti = a.passi.filter((p) => p.fatto).length;
  const tardi = inRitardo(a);
  const stato = a.fatta ? 'fatta' : a.inCorso ? 'inCorso' : 'daFare';
  const commenta = async (e) => {
    e.preventDefault();
    if (!testo.trim() || invia) return;
    setInvia(true);
    if (await c.prova(() => lavoro.scrivi(a.stanza, a.id, 'commento', { testo: testo.trim() }))) setTesto('');
    setInvia(false);
  };
  const elimina = async () => {
    if (!(await chiediConferma({ titolo: x.eliminaTitolo, messaggio: x.eliminaTesto, conferma: x.elimina, annulla: x.annulla, pericolo: true }))) return;
    if (await c.prova(() => lavoro.elimina(a))) c.chiudi();
  };
  const detto = (s) => {
    const v = { chi: s.da ? n(s.da) : '', v: '' };
    let chiave = s.t;
    if (s.t === 'scade') { if (s.dopo) v.v = dettoQuando(s.dopo, x, lingua); else chiave = 'scadeNo'; }
    if (s.t === 'prio') v.v = x.prio[s.dopo];
    if (s.t === 'chi') { chiave = 'persone'; v.v = s.dopo.length ? s.dopo.map((u) => n(u)).join(', ') : x.nessuno; }
    if (s.t.startsWith('passo')) v.v = s.dopo;
    return riempi(x.storia[chiave], v);
  };
  const dubbio = (di) => (di.sicuro ? null : <small>{x.nonSicuro}</small>);
  return (
    <div className="lv-scheda">
      <div className="lv-scheda-capo">
        <button type="button" className="lv-indietro" onClick={c.chiudi}><ChevronLeft size={20} aria-hidden="true" />{x.attivita}</button>
        <span>
          {cambio && !a.fatta && <button type="button" className="lv-tondo" onClick={() => c.modifica(a)} aria-label={x.modifica} title={x.modifica}><Pencil size={19} aria-hidden="true" /></button>}
          {(mioSegreto || c.amministra) && <button type="button" className="lv-tondo lv-rosso" onClick={elimina} aria-label={x.elimina} title={x.elimina}><Trash2 size={19} aria-hidden="true" /></button>}
        </span>
      </div>
      <div className="lv-scheda-testo">
        <h1>{a.titolo}</h1>
        {a.descr && <p className="lv-descr">{a.descr}</p>}
        {a.vecchia && <p className="lv-nota">{x.vecchia}</p>}
      </div>
      <aside>
        {spunto && !a.vecchia && (
          <div><h3 id="lv-stato">{x.stato}</h3><div className="lv-scelta" role="radiogroup" aria-labelledby="lv-stato">{['daFare', 'inCorso', 'fatta'].map((s) => <button key={s} type="button" role="radio" aria-checked={stato === s} onClick={() => c.sposta(a, s)}>{x[s]}</button>)}</div></div>
        )}
        <div><h3>{x.scadenza}</h3><p data-tardi={tardi ? 'si' : undefined}>{a.scade ? `${conOra(a.scade) && giorniTra(new Date(), fineDi(a.scade)) === 0 ? `${x.oggi}, ` : ''}${dettoQuando(a.scade, x, lingua)}${tardi ? `, ${x.ritardo.toLowerCase()}` : ''}` : x.nessuna}</p></div>
        {a.prio > 0 && <div><h3>{x.priorita}</h3><Priorita prio={a.prio} x={x} /></div>}
        <div><h3>{x.chi}</h3>{a.chi.length ? <div className="lv-chi">{a.chi.map((u) => <p key={u} className="lv-persona"><Volto username={u} size={32} />{n(u)}</p>)}</div> : <p>{x.nessuno}</p>}</div>
        <div><h3>{x.dove}</h3><p><Reparto nome={c.nomeReparto(a.stanza)} /></p></div>
        {a.fatta && <div><h3>{x.fattaDa}</h3><p>{a.fatta.da ? n(a.fatta.da) : ''}<small>{dettoMomento(a.fatta.quando, x, lingua)}</small></p></div>}
      </aside>
      <div className="lv-scheda-resto">
        {a.passi.length > 0 && (
          <section>
            <h2>{x.passaggi} <span>{riempi(x.di, { a: fatti, b: a.passi.length })}</span></h2>
            <div className="lv-avanza" aria-hidden="true"><i style={{ width: `${(fatti / a.passi.length) * 100}%` }} /></div>
            <ul className="lv-passi">{a.passi.map((p) => <li key={p.id}><label><input type="checkbox" checked={p.fatto} disabled={!spunto || Boolean(a.fatta)} onChange={() => c.prova(() => lavoro.scrivi(a.stanza, a.id, 'passo', { id: p.id, fatto: !p.fatto }))} /><span>{p.t}</span></label></li>)}</ul>
          </section>
        )}
        {!a.vecchia && (
          <section>
            <h2>{x.commenti}</h2>
            <ul className="lv-commenti">{a.commenti.map((m) => <li key={m.id}><Volto username={m.da} size={34} /><div><p><b>{n(m.da)}</b> <time>{dettoMomento(m.quando, x, lingua)}</time>{dubbio(m)}</p><p>{m.testo}</p></div></li>)}</ul>
            <form className="lv-commenta" onSubmit={commenta}>
              <textarea rows={1} value={testo} onChange={(e) => setTesto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia?.('(hover: hover)').matches) commenta(e); }} maxLength={TESTO_MAX} placeholder={x.commenta} aria-label={x.commenta} />
              <button type="submit" disabled={!testo.trim() || invia} aria-label={x.invia}>{invia ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <SendHorizontal size={20} aria-hidden="true" />}</button>
            </form>
          </section>
        )}
        {a.storia.length > 0 && <section><h2>{x.cronologia}</h2><ol className="lv-storia">{[...a.storia].reverse().map((s, i) => <li key={a.storia.length - i}><span>{detto(s)}{dubbio(s)}</span><time>{dettoMomento(s.quando, x, lingua)}</time></li>)}</ol></section>}
      </div>
      {spunto && <div className="lv-piede"><button type="button" className={`az-bottone${a.fatta ? ' az-quieto' : ''}`} onClick={() => c.segna(a, !a.fatta)}>{a.fatta ? <RotateCcw size={19} aria-hidden="true" /> : <Check size={20} aria-hidden="true" />}{a.fatta ? x.riapri : x.segnaFatta}</button></div>}
    </div>
  );
}

const nuovoPasso = (t = '') => ({ id: Math.random().toString(36).slice(2, 12), t, fatto: false });
function Modulo({ a, c, inizio }) {
  const { x, lavoro } = c;
  const n = useNomi();
  const id = useId();
  const [stanza, setStanza] = useState(a?.stanza || inizio);
  const [d, setD] = useState(() => ({
    titolo: a?.titolo || '', descr: a?.descr || '', chi: a?.chi || [], prio: a?.prio || 0, passi: a?.passi || [],
    giorno: a?.scade ? giornoDi(fineDi(a.scade)) : '', ora: conOra(a?.scade) ? `${String(new Date(a.scade).getHours()).padStart(2, '0')}:${String(new Date(a.scade).getMinutes()).padStart(2, '0')}` : '',
  }));
  const [prima] = useState(() => JSON.stringify(d));
  const [salva, setSalva] = useState(false);
  const [passo, setPasso] = useState('');
  const metti = (v) => setD((p) => ({ ...p, ...v }));
  const s = lavoro.di(stanza);
  const altri = s.responsabile || lavoro.regole.assegnaAltri;
  const membri = [...s.membri].sort((p, q) => (p.username === lavoro.io ? -1 : q.username === lavoro.io ? 1 : String(n(p.username)).localeCompare(String(n(q.username)))));
  const scelte = [...new Set([...membri.map((m) => m.username).filter((u) => altri || u === lavoro.io), ...d.chi])];
  c.sporco.current = JSON.stringify(d) !== prima || Boolean(passo.trim());
  const conPasso = () => (passo.trim() ? [...d.passi, nuovoPasso(passo.trim())].slice(0, PASSI_MAX) : d.passi);
  const invia = async (e) => {
    e.preventDefault();
    if (salva || !d.titolo.trim()) return;
    setSalva(true);
    const dati = { titolo: d.titolo.trim(), descr: d.descr.trim(), scade: faiScadenza(d.giorno, d.ora), prio: d.prio, chi: d.chi, passi: conPasso().filter((p) => p.t.trim()) };
    let quale_ = a?.id;
    const ok = await c.prova(async () => {
      if (!a) { quale_ = await lavoro.scrivi(stanza, null, 'nuova', dati); return; }
      const cambiati = Object.fromEntries(Object.entries(dati).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(a[k])));
      if (Object.keys(cambiati).length) await lavoro.scrivi(stanza, a.id, 'cambia', cambiati);
    });
    setSalva(false);
    if (ok) { c.sporco.current = false; c.apri(quale_); }
  };
  return (
    <form className="lv-modulo" onSubmit={invia}>
      <div className="lv-scheda-capo"><button type="button" className="lv-indietro" onClick={c.chiudi}><ChevronLeft size={20} aria-hidden="true" />{x.indietro}</button></div>
      <h1>{a ? x.modifica : x.nuova}</h1>
      <label>{x.titolo}<input value={d.titolo} onChange={(e) => metti({ titolo: e.target.value })} maxLength={TITOLO_MAX} required autoFocus={!a && window.matchMedia?.('(hover: hover)').matches} autoComplete="off" /></label>
      <label>{x.descr}<textarea rows={3} value={d.descr} onChange={(e) => metti({ descr: e.target.value })} maxLength={TESTO_MAX} /></label>
      <div className="lv-affianco">
        <label>{x.dove}<select value={stanza} disabled={Boolean(a)} onChange={(e) => { setStanza(e.target.value); metti({ chi: [] }); }}>{lavoro.reparti.map((r) => <option key={r.id} value={String(r.id)}>{c.nomeReparto(String(r.id))}</option>)}</select></label>
        <label>{x.entro}<input type="date" value={d.giorno} onChange={(e) => metti({ giorno: e.target.value, ...(e.target.value ? {} : { ora: '' }) })} /></label>
        <label>{x.ora}<input type="time" value={d.ora} disabled={!d.giorno} onChange={(e) => metti({ ora: e.target.value })} /></label>
      </div>
      <fieldset><legend>{x.chi}</legend>
        <div className="lv-persone">{scelte.map((u) => <button key={u} type="button" aria-pressed={d.chi.includes(u)} onClick={() => metti({ chi: d.chi.includes(u) ? d.chi.filter((v) => v !== u) : [...d.chi, u] })}><Volto username={u} size={30} />{n(u)}{d.chi.includes(u) && <Check size={17} strokeWidth={3} aria-hidden="true" />}</button>)}</div>
        <p className="lv-nota">{!altri ? x.soloTu : d.chi.length ? '' : x.nessuno}</p>
      </fieldset>
      <fieldset><legend id={`${id}-p`}>{x.priorita}</legend><div className="lv-scelta" role="radiogroup" aria-labelledby={`${id}-p`}>{[0, 1, 2].map((p) => <button key={p} type="button" role="radio" aria-checked={d.prio === p} onClick={() => metti({ prio: p })}>{x.prio[p]}</button>)}</div></fieldset>
      <fieldset><legend>{x.passaggi}</legend>
        {d.passi.map((p, i) => <div key={p.id} className="lv-passo"><input value={p.t} maxLength={TITOLO_MAX} aria-label={`${x.passo} ${i + 1}`} onChange={(e) => metti({ passi: d.passi.map((q) => (q.id === p.id ? { ...q, t: e.target.value } : q)) })} /><button type="button" className="lv-tondo" onClick={() => metti({ passi: d.passi.filter((q) => q.id !== p.id) })} aria-label={`${x.togli} ${p.t}`}><X size={18} aria-hidden="true" /></button></div>)}
        {d.passi.length < PASSI_MAX && <div className="lv-passo"><input value={passo} maxLength={TITOLO_MAX} placeholder={x.aggiungiPasso} aria-label={x.aggiungiPasso} onChange={(e) => setPasso(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); metti({ passi: conPasso() }); setPasso(''); } }} /><button type="button" className="lv-tondo" disabled={!passo.trim()} onClick={() => { metti({ passi: conPasso() }); setPasso(''); }} aria-label={x.aggiungi}><Plus size={19} aria-hidden="true" /></button></div>}
      </fieldset>
      <div className="lv-piede"><button type="button" className="az-bottone az-quieto lv-solo-pc" onClick={c.chiudi}>{x.annulla}</button><button type="submit" className="az-bottone" disabled={salva || !d.titolo.trim()}>{salva && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}{a ? x.salva : x.crea}</button></div>
    </form>
  );
}

const VISTA = 'palacan_lavoro_vista';
export default function PaginaLavoro({ lavoro, nomeStanza, nomeAzienda, amministra = false, showToast, inizio = null }) {
  const [x, lingua] = usaTesti();
  const n = useNomi();
  const [pagina, setPagina] = useState(inizio?.reparto || inizio?.filtro ? 'attivita' : 'oggi');
  const [filtro, setFiltro] = useState(inizio?.reparto ? 'reparto' : 'mie');
  const [reparto, setReparto] = useState(inizio?.reparto || '');
  const [aperta, setAperta] = useState(null);
  const [modulo, setModulo] = useState(null);  // null | { a } (modifica) | {} (nuova)
  const [cercando, setCercando] = useState(false);
  const [testo, setTesto] = useState('');
  const [fatta, setFatta] = useState(null);
  const [vista, setVistaOra] = useState(() => { try { return localStorage.getItem(VISTA) === 'colonne' ? 'colonne' : 'elenco'; } catch (_) { return 'elenco'; } });
  const setVista = (v) => { setVistaOra(v); try { localStorage.setItem(VISTA, v); } catch (_) { /* resta per questa volta */ } };
  const sporco = useRef(false);
  const corpo = useRef(null);
  useEffect(() => { if (!fatta) return undefined; const t = setTimeout(() => setFatta(null), 7000); return () => clearTimeout(t); }, [fatta]);
  useEffect(() => { if (corpo.current) corpo.current.scrollTop = 0; }, [pagina, aperta, modulo, filtro]);

  const nomi = useMemo(() => new Map(lavoro.reparti.map((r) => [String(r.id), nomeStanza(r)])), [lavoro.reparti, nomeStanza]);
  const visibili = reparto ? lavoro.attivita.filter((a) => a.stanza === reparto) : lavoro.attivita;
  const a = aperta ? lavoro.attivita.find((v) => v.id === aperta) : null;
  const cercato = testo.trim().toLowerCase();
  const prova = async (fn) => { try { await fn(); return true; } catch (e) { console.warn('[lavoro]', e?.message || e); showToast?.(e?.status === 403 && e?.message ? e.message : x.errore, 'error'); return false; } };
  const libera = async () => {
    if (!sporco.current) return true;
    if (!(await chiediConferma({ titolo: x.lasciaTitolo, messaggio: x.lasciaTesto, conferma: x.esci, annulla: x.annulla, pericolo: true }))) return false;
    sporco.current = false;
    return true;
  };
  const chiudi = async () => { if (await libera()) { if (modulo) setModulo(null); else setAperta(null); } };
  const vai = async (dove) => { if (await libera()) { setModulo(null); setAperta(null); setPagina(dove); } };
  const segna = async (v, si) => { const ok = await prova(() => lavoro.segna(v, si)); if (ok) setFatta(si ? v : null); return ok; };
  const c = {
    x, lingua, lavoro, visibili, cercato, amministra, sporco, prova, chiudi, vai, segna,
    nomeReparto: (id) => nomi.get(id) || '',
    ruolo: (v) => ({ io: lavoro.io, responsabile: lavoro.di(v.stanza).responsabile }),
    tuttoDi: (id) => lavoro.regole.registroTutti || lavoro.di(id).responsabile,
    apri: (id) => { setModulo(null); setAperta(id || null); },
    nuova: () => setModulo({}), modifica: (v) => setModulo({ a: v }),
    sposta: (v, dove) => {
      if (!possoSpuntare(v, { io: lavoro.io, responsabile: lavoro.di(v.stanza).responsabile })) return null;
      if (dove === 'fatta') return v.fatta ? null : segna(v, true);
      return prova(async () => {
        if (v.fatta) await lavoro.segna(v, false);
        if (!v.vecchia && v.inCorso !== (dove === 'inCorso')) await lavoro.scrivi(v.stanza, v.id, 'inizia', { si: dove === 'inCorso' });
      });
    },
  };
  const esc = useRef(null);
  esc.current = () => { if ((modulo || aperta) && !document.querySelector('[role="dialog"]')) chiudi(); };
  useEffect(() => { const t = (e) => { if (e.key === 'Escape') esc.current(); }; window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t); }, []);

  const cerca = (v) => !cercato || [v.titolo, v.descr, nomi.get(v.stanza), ...v.chi.map((u) => n(u))].some((t) => String(t || '').toLowerCase().includes(cercato));
  const ritardi = lavoro.mieAperte.filter((v) => inRitardo(v)).length;
  const oggi = maiuscola(new Date().toLocaleDateString(lingua, { weekday: 'long', day: 'numeric', month: 'long' }));
  const titolo = pagina === 'oggi' ? oggi : x.attivita;
  const dentro = Boolean(a || modulo);
  const voci = [['oggi', Sun, x.oggi, x.oggiNota], ['attivita', ListChecks, x.attivita, x.conta(lavoro.mieAperte.length, ritardi)]];
  const tastoNuova = (tondo = false) => (lavoro.reparti.length ? <button type="button" className={tondo ? 'lv-tondo lv-piu' : 'az-bottone'} onClick={c.nuova} aria-label={tondo ? x.nuova : undefined}><Plus size={tondo ? 24 : 20} aria-hidden="true" />{!tondo && x.nuova}</button> : null);
  const mostraCerca = pagina === 'attivita' && (cercando || testo);
  return (
    <div className="az-lavoro" data-dentro={dentro ? 'si' : undefined}>
      <aside className="az-elenco lv-menu">
        <p>{nomeAzienda}</p><h1>{x.lavoro}</h1>
        <nav aria-label={x.lavoro}>{voci.map(([k, Icona, nome, nota]) => <button key={k} type="button" aria-current={pagina === k ? 'page' : undefined} onClick={() => vai(k)}><span><Icona size={21} aria-hidden="true" /></span><span><b>{nome}</b>{nota}</span></button>)}</nav>
        {lavoro.reparti.length > 1 && <div role="group" aria-labelledby="lv-mostra"><p id="lv-mostra">{x.mostra}</p>{[['', x.tutti], ...nomi].map(([id, nome]) => <button key={id} type="button" aria-pressed={reparto === id} onClick={() => setReparto(id)}><i data-tinta={id ? quale(nome) : undefined} aria-hidden="true" />{nome}</button>)}</div>}
      </aside>
      <div className="az-foglio lv-foglio">
        {!dentro && (
          <header className="lv-tel">
            <div><h1 data-lungo={titolo.length > 14 ? 'si' : undefined}>{titolo}</h1>{pagina === 'attivita' && <button type="button" className="lv-tondo" aria-pressed={cercando} onClick={() => { setCercando(!cercando); setTesto(''); }} aria-label={x.cerca}><Search size={21} aria-hidden="true" /></button>}{tastoNuova(true)}</div>
            <nav aria-label={x.lavoro}>{voci.map(([k, Icona, nome]) => <button key={k} type="button" aria-current={pagina === k ? 'page' : undefined} onClick={() => vai(k)}><Icona size={20} aria-hidden="true" />{nome}</button>)}</nav>
          </header>
        )}
        <div className="az-spazio lv-spazio" ref={corpo} key={`${pagina}-${aperta || ''}-${modulo ? 'm' : ''}`}>
          {modulo ? <Modulo a={modulo.a} c={c} inizio={reparto || String(lavoro.reparti[0]?.id || '')} /> : a ? <Scheda a={a} c={c} /> : (
            <>
              <div className="lv-capo lv-solo-pc"><h1>{titolo}</h1><div>{pagina === 'attivita' && <button type="button" className="lv-tondo" aria-pressed={cercando} onClick={() => { setCercando(!cercando); setTesto(''); }} aria-label={x.cerca} title={x.cerca}><Search size={20} aria-hidden="true" /></button>}{tastoNuova()}</div></div>
              {lavoro.reparti.length > 1 && <select className="lv-solo-tel lv-scegli" value={reparto} onChange={(e) => setReparto(e.target.value)} aria-label={x.mostra}><option value="">{x.tutti}</option>{[...nomi].map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select>}
              {mostraCerca && <label className="az-cerca"><Search size={19} aria-hidden="true" /><input type="search" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={x.cerca} aria-label={x.cerca} autoComplete="off" autoFocus /></label>}
              {lavoro.errore && <p className="lv-stato" role="status">{x.rete}</p>}
              {lavoro.attesa && !lavoro.errore && <p className="lv-stato lv-piano" role="status"><Loader2 size={17} className="animate-spin" aria-hidden="true" />{x.attesa}</p>}
              {lavoro.illeggibili > 0 && <p className="lv-stato lv-piano" role="status">{x.illeggibili(lavoro.illeggibili)}</p>}
              {!lavoro.reparti.length ? <Vuoto titolo={x.senzaReparti} nota={x.senzaRepartiNota} /> : !lavoro.pronto ? <div className="az-attesa" role="status" aria-busy="true">{[70, 52, 61].map((l) => <i key={l} style={{ width: `${l}%` }} />)}</div>
                : pagina === 'oggi' ? <Oggi c={c} /> : <Attivita c={c} filtro={filtro} setFiltro={setFiltro} vista={vista} setVista={setVista} cerca={cerca} />}
            </>
          )}
        </div>
      </div>
      {fatta && <div className="az-avviso" role="status"><span>{x.fatta}: {fatta.titolo}</span><button type="button" onClick={() => { const f = fatta; setFatta(null); segna(f, false); }}>{x.annulla}</button></div>}
    </div>
  );
}
