// src/components/MediaChat.jsx  [palacan-media1]
// La sezione Media di una chat: foto e video insieme, oppure solo immagini, video, file o audio.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, FileText, Image as IconaFoto, Mic, Video } from 'lucide-react';
import { diSezione, mediaDellaChat, perMese, SEZIONI } from '../utils/mediaChat';
import { etichettaGiorno } from '../utils/giorniMessaggi';
import { Audio, Documento, Riquadro, Visore } from './Allegati';
import Nome from './Nome';
import { testoAllegato } from './testiAllegati';

const ICONE = { tutti: IconaFoto, immagine: IconaFoto, video: Video, file: FileText, audio: Mic };

export default function MediaChat({ messaggi, titolo, onChiudi, onVai, ...dove }) {
  const { t, i18n } = useTranslation();
  const lingua = i18n?.resolvedLanguage || i18n?.language || 'en';
  const x = testoAllegato(lingua);
  const s = x.sezione;
  const [sezione, setSezione] = useState('tutti');
  const [aperta, setAperta] = useState(null);
  const indietro = useRef(null);
  const schede = useRef(null);
  const tutto = useMemo(() => mediaDellaChat(messaggi), [messaggi]);
  const elenco = useMemo(() => diSezione(tutto, sezione), [tutto, sezione]);
  const mesi = useMemo(() => perMese(elenco), [elenco]);
  const griglia = sezione !== 'file' && sezione !== 'audio';
  useEffect(() => {
    const prima = document.activeElement;
    indietro.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('keydown', esc); prima?.focus?.(); };
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  const frecce = (e) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const n = (SEZIONI.indexOf(sezione) + passo + SEZIONI.length) % SEZIONI.length;
    setSezione(SEZIONI[n]);
    schede.current.children[n].focus();
    schede.current.children[n].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const mese = (d) => { const m = new Intl.DateTimeFormat(lingua, { month: 'long', year: 'numeric' }).format(d); return m[0].toUpperCase() + m.slice(1); };
  const vai = (voce) => onVai(tutto.find((q) => q.voce.id === voce.id)?.messaggio);
  const Icona = ICONE[sezione];
  return createPortal(
    <div className="al-sezione" role="dialog" aria-modal="true" aria-label={`${s.titolo}: ${titolo}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div>
        <header>
          <button ref={indietro} type="button" onClick={onChiudi} aria-label={x.chiudi}><ChevronLeft size={22} aria-hidden="true" /></button>
          <h2>{s.titolo}</h2>
        </header>
        <div className="al-schede" role="tablist" aria-label={s.titolo} ref={schede} onKeyDown={frecce}>
          {SEZIONI.map((k) => <button key={k} type="button" role="tab" id={`al-s-${k}`} aria-selected={sezione === k} aria-controls="al-s-corpo" tabIndex={sezione === k ? 0 : -1} onClick={() => setSezione(k)}>{s[k]}</button>)}
        </div>
        <div className="al-corpo" id="al-s-corpo" role="tabpanel" aria-labelledby={`al-s-${sezione}`} key={sezione}>
          {!elenco.length && <p className="al-vuoto"><Icona size={30} aria-hidden="true" />{s.vuoto[sezione]}</p>}
          {mesi.map((m, n) => (
            <section key={m.chiave || n}>
              {m.quando && <h3>{mese(m.quando)}</h3>}
              {griglia
                ? <div className="al-tante">{m.voci.map(({ voce }) => <Riquadro key={voce.id} voce={voce} quadrato onApri={(v) => setAperta(v.id)} {...dove} />)}</div>
                : <ul>{m.voci.map(({ voce, messaggio: g }) => (
                  <li key={voce.id}>
                    {sezione === 'audio' ? <Audio voce={voce} {...dove} /> : <Documento voce={voce} {...dove} />}
                    <button type="button" onClick={() => onVai(g)} aria-label={`${x.vaiMessaggio}: ${voce.nome}`}>
                      <span>{g.type === 'self' ? s.io : <Nome di={g.sender || g.sender_username} />}</span>
                      <span>{etichettaGiorno(g, { lingua, oggi: t('dashboard.timeline.today'), ieri: t('dashboard.timeline.yesterday') })}</span>
                    </button>
                  </li>))}
                </ul>}
            </section>
          ))}
        </div>
      </div>
      {aperta && <Visore voci={elenco.map((q) => q.voce)} inizio={aperta} onChiudi={() => setAperta(null)} onVai={vai} chi={(v) => tutto.find((q) => q.voce.id === v.id)?.messaggio} {...dove} />}
    </div>, document.body);
}
