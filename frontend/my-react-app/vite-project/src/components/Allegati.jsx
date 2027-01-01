// src/components/Allegati.jsx  [palacan-allegati2]
//
// Come si vedono gli allegati: nella bolla, a tutto schermo, prima dell'invio, durante l'invio e mentre si registra.
// Solo aspetto: cifratura e rete stanno in utils/ (allegatiCifrati, invioFile, inviiInCorso, registraVoce).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Camera, ChevronLeft, ChevronRight, Download, File as IconaFile, FileText, Image as IconaFoto, MapPinOff, MessageSquareText, Mic, Pause, Play, Plus, RotateCw, Send, Trash2, X } from 'lucide-react';
import { scaricaFile } from '../utils/invioFile';
import { annullaInvio, riprovaInvio } from '../utils/inviiInCorso';
import { limiteByte, pesoStimato, scegli, totaleMassimo, MB } from '../utils/preparaAllegati';
import { aggiornaLimiti, limiteMese, useLimitiFile } from '../utils/limitiFile';  // [palacan-limiti2]
import { inizioProssimoMese, useConsumo } from '../utils/consumoFile';  // [palacan-limiti1]
import { genereDi, MAX_AUDIO_S, nomePulito } from '../utils/allegatiMessaggio';
import { giaAperto, ricordaAperto, trattieni } from '../utils/fileAperti';
import { registraVoce } from '../utils/registraVoce';
import { megabyte, minutiSecondi, testoAllegato } from './testiAllegati';
import './allegati.css';

const DA_SOLE_MB = 8;  // le foto fino a qui si scaricano da sole; il resto quando si tocca
const useTesti = () => { const { i18n } = useTranslation(); return [testoAllegato(i18n?.language), i18n?.language]; };

// Vicino allo schermo? Una chat con centinaia di foto non le scarica tutte insieme: solo quelle che si stanno guardando.
function useVicino() {
  const ref = useRef(null);
  const [vicino, setVicino] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !ref.current) return undefined;
    const o = new IntersectionObserver((v) => setVicino(v[v.length - 1].isIntersecting), { rootMargin: '500px' });
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, vicino];
}

function useFile(voce, roomId, token, io, subito, vicino = true) {
  const [s, setS] = useState(() => ({ url: giaAperto(voce.id), parte: null, errore: null }));
  const fermo = useRef(null);
  const apri = useCallback(async () => {
    if (giaAperto(voce.id)) { setS({ url: giaAperto(voce.id), parte: null, errore: null }); return giaAperto(voce.id); }
    if (fermo.current) return null;
    fermo.current = new AbortController();
    setS({ url: null, parte: 0, errore: null });
    try {
      const url = ricordaAperto(voce.id, await scaricaFile({ voce, roomId, token, io, segnale: fermo.current.signal, avanza: (parte) => setS((v) => ({ ...v, parte })) }));
      setS({ url, parte: null, errore: null });
      return url;
    } catch (e) {
      if (e.codice !== 'annullato') setS({ url: null, parte: null, errore: e.stato === 404 ? 'nonCe' : e.name === 'FileNonIntegro' ? 'nonApre' : 'rete' });
      return null;
    } finally {
      fermo.current = null;
    }
  }, [voce, roomId, token, io]);
  useEffect(() => { if (subito && vicino) apri(); }, [voce.id, subito, vicino]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (s.url && vicino ? trattieni(voce.id) : undefined), [s.url, vicino, voce.id]);
  useEffect(() => () => fermo.current?.abort(), []);
  return [s, apri];
}

export function Anello({ parte, children }) {
  const p = Math.max(0.03, Math.min(1, parte || 0));
  return (
    <span className="al-anello" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((parte || 0) * 100)} style={{ '--p': p }}>
      <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="19" pathLength="1" /></svg>
      <span>{children ?? `${Math.round((parte || 0) * 100)}%`}</span>
    </span>
  );
}
const Barra = ({ parte, rossa = false }) => <span className={`al-barra ${rossa ? 'al-rossa' : ''}`} style={{ '--p': Math.max(0, Math.min(1, parte)) }}><i /></span>;

/** Una foto o un video in piccolo. Nella chat il video parte li' dentro; nella sezione Media (quadrato) si apre a tutto schermo. */
export function Riquadro({ voce, onApri, quadrato = false, ...dove }) {
  const [x] = useTesti();
  const [ref, vicino] = useVicino();
  const foto = voce.genere === 'immagine';
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, foto && voce.byte <= DA_SOLE_MB * MB, vicino || !foto);
  const forma = { aspectRatio: quadrato ? '1' : voce.larga && voce.alta ? `${Math.max(0.6, Math.min(1.9, voce.larga / voce.alta))}` : '4 / 3' };
  if (s.url && !foto && !quadrato) return <div className="al-media" style={forma}><video src={s.url} controls playsInline preload="metadata" /></div>;
  const mostra = foto && vicino && s.url;
  const tocca = (e) => { e.stopPropagation(); if (foto || quadrato) onApri(voce); else apri(); };
  return (
    <button ref={ref} type="button" className="al-media" style={forma} onClick={tocca} aria-label={`${foto ? x.apri : x.ascolta}: ${voce.nome}`}>
      {voce.mini ? <img className="al-mini" src={`data:image/jpeg;base64,${voce.mini}`} alt="" /> : <span className="al-mini" />}
      {mostra && <img src={s.url} alt={voce.nome} />}
      {!mostra && <span className="al-centro">{s.errore ? <em>{x[s.errore] || x.errori.rete}<RotateCw size={15} aria-hidden="true" /></em> : s.parte != null ? <Anello parte={s.parte} /> : (!foto || voce.byte > DA_SOLE_MB * MB) && <b>{foto ? <Download size={20} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}</b>}</span>}
      {!foto && voce.secondi ? <small>{minutiSecondi(voce.secondi)}</small> : null}
    </button>
  );
}

export function Documento({ voce, ...dove }) {
  const [x, lingua] = useTesti();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, false);
  const salva = async (e) => {
    e.stopPropagation();
    const url = await apri();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = voce.nome;
    a.click();
  };
  return (
    <button type="button" className="al-documento" onClick={salva} aria-label={`${x.scarica}: ${voce.nome}`}>
      <span className="al-icona">{/\.(pdf|docx?|txt|odt|rtf)$/i.test(voce.nome) ? <FileText size={20} aria-hidden="true" /> : <IconaFile size={20} aria-hidden="true" />}</span>
      <span className="al-dati"><strong>{voce.nome}</strong><small>{s.errore ? x[s.errore] || x.errori.rete : megabyte(voce.byte, lingua)}{s.parte != null ? ` · ${Math.round(s.parte * 100)}%` : ''}</small>{s.parte != null && <Barra parte={s.parte} />}</span>
      <Download size={17} aria-hidden="true" />
    </button>
  );
}

let suona = null;  // un audio alla volta
export function Audio({ voce, ...dove }) {
  const [x] = useTesti();
  const [box, vicino] = useVicino();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, voce.voce === true && voce.byte <= 2 * MB && vicino);
  const ref = useRef(null);
  const [va, setVa] = useState(false);
  const [ora, setOra] = useState(0);
  const totale = voce.secondi || (Number.isFinite(ref.current?.duration) ? ref.current.duration : 0);
  const tocca = async (e) => {
    e.stopPropagation();
    if (va) { ref.current.pause(); return; }
    const url = await apri();
    if (!url || !ref.current) return;
    if (ref.current.src !== url) ref.current.src = url;
    if (suona && suona !== ref.current) suona.pause();
    suona = ref.current;
    ref.current.play().catch(() => setVa(false));
  };
  // onde finte ma sempre le stesse per lo stesso audio: quelle vere direbbero al codice com'e' fatta la voce prima di aprirla
  const onde = useMemo(() => Array.from({ length: 28 }, (_, i) => 0.28 + (parseInt(voce.id.slice(i * 2, i * 2 + 2), 16) / 255) * 0.72), [voce.id]);
  return (
    <div className="al-audio" ref={box}>
      <button type="button" onClick={tocca} aria-label={va ? x.pausa : `${x.ascolta}: ${x.vocale}`}>{s.parte != null ? <Anello parte={s.parte}>{' '}</Anello> : va ? <Pause size={19} aria-hidden="true" /> : <Play size={19} aria-hidden="true" />}</button>
      <span className="al-onde" aria-hidden="true">{onde.map((h, i) => <i key={i} className={totale && ora / totale > i / onde.length ? 'al-fatta' : ''} style={{ '--h': h }} />)}</span>
      <small>{s.errore ? x[s.errore] || x.errori.rete : minutiSecondi(va || ora ? ora : totale)}</small>
      <audio ref={ref} onPlay={() => setVa(true)} onPause={() => setVa(false)} onEnded={() => { setVa(false); setOra(0); }} onTimeUpdate={(e) => setOra(e.currentTarget.currentTime)} />
    </div>
  );
}

function ContenutoVisore({ voce, ...dove }) {
  const [x] = useTesti();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, true);
  const foto = voce.genere === 'immagine';
  return (
    <>
      {s.url ? (foto ? <img src={s.url} alt={voce.nome} /> : <video src={s.url} controls autoPlay playsInline />)
        : voce.mini ? <img className="al-mini-grande" src={`data:image/jpeg;base64,${voce.mini}`} alt="" /> : null}
      {!s.url && <span className="al-centro">{s.errore ? <button type="button" className="al-riprova" onClick={apri}>{x[s.errore] || x.errori.rete}<RotateCw size={16} aria-hidden="true" /></button> : <Anello parte={s.parte} />}</span>}
      {s.url && <a className="al-scarica" href={s.url} download={voce.nome} aria-label={x.scarica}><Download size={20} aria-hidden="true" /></a>}
    </>
  );
}

/** Foto e video a tutto schermo: frecce, tasti e scorrimento col dito per passare agli altri. */
export function Visore({ voci, inizio, onChiudi, onVai, ...dove }) {
  const [x] = useTesti();
  const [id, setId] = useState(inizio);
  const chiudi = useRef(null);
  const tocco = useRef(null);
  const i = voci.findIndex((v) => v.id === id);
  const passa = (n) => { if (voci[i + n]) setId(voci[i + n].id); };
  const ora = useRef(null);
  ora.current = { passa, onChiudi };
  useEffect(() => {
    const prima = document.activeElement;
    chiudi.current?.focus();
    const tasto = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); ora.current.onChiudi(); } else if (e.key === 'ArrowLeft') ora.current.passa(-1); else if (e.key === 'ArrowRight') ora.current.passa(1);
    };
    document.addEventListener('keydown', tasto, true);
    return () => { document.removeEventListener('keydown', tasto, true); prima?.focus?.(); };
  }, []);
  useEffect(() => { if (i < 0) ora.current.onChiudi(); }, [i]);  // eliminato o scaduto mentre lo si guarda
  if (i < 0) return null;
  const voce = voci[i];
  return createPortal(
    <div
      className="al-visore" role="dialog" aria-modal="true" aria-label={voce.nome}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onChiudi(); }}
      onPointerDown={(e) => { e.stopPropagation(); }}
      onTouchStart={(e) => { tocco.current = e.touches.length === 1 && !e.target.closest('video') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
      onTouchEnd={(e) => {
        if (!tocco.current) return;
        const dx = e.changedTouches[0].clientX - tocco.current[0];
        const dy = e.changedTouches[0].clientY - tocco.current[1];
        tocco.current = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) passa(dx < 0 ? 1 : -1);
      }}
    >
      <ContenutoVisore key={voce.id} voce={voce} {...dove} />
      {voci.length > 1 && <>
        <button type="button" className="al-freccia al-prima" disabled={i === 0} onClick={() => passa(-1)} aria-label={x.precedente}><ChevronLeft size={24} aria-hidden="true" /></button>
        <button type="button" className="al-freccia al-dopo" disabled={i === voci.length - 1} onClick={() => passa(1)} aria-label={x.successivo}><ChevronRight size={24} aria-hidden="true" /></button>
      </>}
      <div>
        {onVai && <button type="button" onClick={() => onVai(voce)} aria-label={x.vaiMessaggio} title={x.vaiMessaggio}><MessageSquareText size={20} aria-hidden="true" /></button>}
        <button ref={chiudi} type="button" onClick={onChiudi} aria-label={x.chiudi}><X size={22} aria-hidden="true" /></button>
      </div>
    </div>, document.body);
}

/** Gli allegati dentro la bolla. */
export function AllegatiBolla({ allegati, ...dove }) {
  const [aperta, setAperta] = useState(null);
  const media = allegati.voci.filter((v) => v.genere === 'immagine' || v.genere === 'video');
  const altri = allegati.voci.filter((v) => !media.includes(v));
  return (
    <div className="al-bolla" onPointerDown={(e) => { if (e.target.closest('video, audio')) e.stopPropagation(); }}>
      {media.length > 0 && <div className={`al-griglia al-n${Math.min(media.length, 4)}`}>{media.map((v) => <Riquadro key={v.id} voce={v} onApri={(q) => setAperta(q.id)} {...dove} />)}</div>}
      {altri.map((v) => (v.genere === 'audio' ? <Audio key={v.id} voce={v} {...dove} /> : <Documento key={v.id} voce={v} {...dove} />))}
      {aperta && <Visore voci={media} inizio={aperta} onChiudi={() => setAperta(null)} {...dove} />}
    </div>
  );
}

/** Un invio in corso, in fondo alla chat: percentuale, MB, annulla o riprova. */
export function InvioInCorso({ invio }) {
  const [x, lingua] = useTesti();
  const { chiave, nomi, stato, parte, totaleMb, motivo, vocale } = invio;
  const errore = stato === 'errore';
  const nome = vocale ? x.vocale : nomi.length > 1 ? `${nomi[0]} +${nomi.length - 1}` : nomi[0];
  return (
    <div className={`al-invio ${errore ? 'al-errore' : ''}`} aria-live="polite">
      <span className="al-dati">
        <strong>{nome}</strong>
        {errore ? <small>{(x.errori[motivo] || x.errori.altro).replace('{gb}', limiteMese() / 1073741824)}</small> : <><Barra parte={parte} /><small>{stato === 'preparo' ? x.preparo : `${Math.round(parte * 100)}% · ${megabyte(parte * totaleMb * MB, lingua)} ${x.di} ${megabyte(totaleMb * MB, lingua)}`}</small></>}
        {errore && motivo === 'foto_non_leggibile' && <button type="button" className="al-testo" onClick={() => riprovaInvio(chiave, { comeFile: true })}>{x.comeFile}</button>}
      </span>
      {errore && motivo !== 'foto_non_leggibile' && !['file_troppo_grande', 'totale_troppo_grande', 'limite_mese', 'troppi_oggi'].includes(motivo) && <button type="button" onClick={() => riprovaInvio(chiave)} aria-label={x.riprova}><RotateCw size={17} aria-hidden="true" /></button>}
      <button type="button" onClick={() => annullaInvio(chiave)} aria-label={x.annulla}><X size={18} aria-hidden="true" /></button>
    </div>
  );
}

const Miniatura = ({ file }) => {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!['immagine', 'video'].includes(genereDi(file.type))) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  if (!url) return <span className="al-icona"><IconaFile size={20} aria-hidden="true" /></span>;
  return genereDi(file.type) === 'video' ? <video src={url} muted playsInline preload="metadata" /> : <img src={url} alt="" />;
};

/** Prima di inviare: cosa parte, quanto pesa rispetto al limite, didascalia. */
export function AnteprimaInvio({ inizio, azienda, io, titolo, onInvia, onChiudi }) {
  const [x, lingua] = useTesti();
  const [{ buoni, scartati }, setScelta] = useState(() => scegli(inizio, { azienda }));
  const [dida, setDida] = useState('');
  const [comeFile, setComeFile] = useState(false);
  const altro = useRef(null);
  const riquadro = useRef(null);
  useEffect(() => {
    riquadro.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onChiudi]);
  const foto = buoni.some((f) => genereDi(f.type) === 'immagine');
  const aggiungi = (nuovi) => setScelta((s) => { const n = scegli([...nuovi], { azienda, gia: s.buoni.length, giaByte: s.buoni.reduce((t, f) => t + pesoStimato(f, comeFile), 0) }); return { buoni: [...s.buoni, ...n.buoni], scartati: n.scartati }; });
  // [palacan-limiti1] tutto insieme, e per gli account personali quanto resta del mese
  const usati = useConsumo(azienda ? null : io);
  const { free } = useLimitiFile();
  useEffect(() => { aggiornaLimiti(); }, []);
  const totale = buoni.reduce((t, f) => t + pesoStimato(f, comeFile), 0);
  const insieme = totale > totaleMassimo(azienda);
  const mese = !azienda && usati !== null && usati + totale > limiteMese();
  const giorno = new Intl.DateTimeFormat(lingua, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(inizioProssimoMese());
  const manda = (e) => { e.preventDefault(); if (buoni.length && !insieme && !mese) onInvia({ files: buoni, dida: dida.trim(), comeFile }); };
  return createPortal(
    <div className="al-velo" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <form className="al-foglio" role="dialog" aria-modal="true" aria-label={`${x.invia}: ${titolo}`} tabIndex={-1} ref={riquadro} onSubmit={manda}>
        <header><h2>{titolo}</h2><button type="button" onClick={onChiudi} aria-label={x.chiudi}><X size={20} aria-hidden="true" /></button></header>
        <ul>
          {buoni.map((f, i) => {
            const limite = limiteByte(comeFile ? '' : f.type, azienda);
            return (
              <li key={`${f.name}-${i}`}>
                <Miniatura file={f} />
                <span className="al-dati"><strong>{nomePulito(f.name)}</strong><Barra parte={f.size / limite} /><small>{megabyte(f.size, lingua)} {x.di} {limite / MB} MB</small></span>
                <button type="button" onClick={() => setScelta((s) => ({ ...s, buoni: s.buoni.filter((y) => y !== f) }))} aria-label={`${x.annulla}: ${nomePulito(f.name)}`}><X size={17} aria-hidden="true" /></button>
              </li>
            );
          })}
          {scartati.map((s, i) => <li key={`no-${i}`} className="al-errore"><span className="al-icona"><IconaFile size={20} aria-hidden="true" /></span><span className="al-dati"><strong>{s.nome}</strong><Barra parte={1} rossa /><small>{x[s.motivo].replace('{mb}', s.limiteMb)}</small></span></li>)}
        </ul>
        <button type="button" className="al-testo" onClick={() => altro.current.click()}><Plus size={17} aria-hidden="true" />{x.aggiungi}</button>
        <input ref={altro} type="file" multiple hidden onChange={(e) => { aggiungi(e.target.files); e.target.value = ''; }} />
        {buoni.length > 1 && <div className={`al-totale ${insieme ? 'al-errore' : ''}`}><small>{x.insiemeTotale} {megabyte(totale, lingua)} {x.di} {totaleMassimo(azienda) / MB} MB</small><Barra parte={totale / totaleMassimo(azienda)} rossa={insieme} /></div>}
        {mese && <p className="al-attento" role="status">{x.errori.limite_mese.replace('{gb}', free.mese_gb)} {x.mese.riparte.replace('{giorno}', giorno)}</p>}
        {foto && <label className="al-scelta"><input type="checkbox" checked={comeFile} onChange={(e) => setComeFile(e.target.checked)} />{x.comeFile}</label>}
        {foto && <p className={comeFile ? 'al-attento' : ''}>{!comeFile && <MapPinOff size={15} aria-hidden="true" />}{comeFile ? x.comeFileNota : x.posizione}</p>}
        <footer>
          <input type="text" value={dida} maxLength={4000} onChange={(e) => setDida(e.target.value)} placeholder={x.didascalia} aria-label={x.didascalia} />
          <button type="submit" disabled={!buoni.length || insieme || mese} aria-label={x.invia}><Send size={18} aria-hidden="true" /></button>
        </footer>
      </form>
    </div>, document.body);
}

/** Graffetta con il menu, e fotocamera sul telefono. */
export function BottoneAllega({ onScelti, spento, classe }) {
  const [x] = useTesti();
  const [aperto, setAperto] = useState(false);
  const box = useRef(null);
  const media = useRef(null);
  const file = useRef(null);
  const camera = useRef(null);
  useEffect(() => {
    if (!aperto) return undefined;
    const fuori = (e) => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) setAperto(false); };
    document.addEventListener('pointerdown', fuori);
    document.addEventListener('keydown', fuori);
    return () => { document.removeEventListener('pointerdown', fuori); document.removeEventListener('keydown', fuori); };
  }, [aperto]);
  const presi = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onScelti(f); };
  const voce = (r, Icona, testo, classeVoce = '') => <button type="button" role="menuitem" className={classeVoce} onClick={() => { setAperto(false); r.current.click(); }}><Icona size={19} aria-hidden="true" />{testo}</button>;
  return (
    <div className="al-allega" ref={box}>
      <button type="button" className={classe} disabled={spento} onClick={() => setAperto((a) => !a)} aria-label={x.allega} aria-haspopup="menu" aria-expanded={aperto}><Plus size={19} aria-hidden="true" /></button>
      {aperto && <div className="al-menu" role="menu">{voce(camera, Camera, x.scatta, 'al-solo-tel')}{voce(media, IconaFoto, x.media)}{voce(file, IconaFile, x.file)}</div>}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={presi} />
      <input ref={media} type="file" accept="image/*,video/*" multiple hidden onChange={presi} />
      <input ref={file} type="file" multiple hidden onChange={presi} />
    </div>
  );
}

/** Registrazione: prende il posto del campo di scrittura. Invia parte subito; a 60 secondi parte da solo. */
export function BarraVoce({ onVoce, onFine, onErrore }) {
  const [x] = useTesti();
  const [n, setN] = useState(0);
  const reg = useRef(null);
  const ultimi = useRef({ onVoce, onFine, onErrore });
  ultimi.current = { onVoce, onFine, onErrore };
  useEffect(() => {
    let via = false;
    registraVoce({ secondi: setN, finito: (v) => { if (v && !via) ultimi.current.onVoce(v); if (!via) ultimi.current.onFine(); } })
      .then((r) => { if (via) r.annulla(); else reg.current = r; })
      .catch(() => { if (!via) { ultimi.current.onErrore(x.microfono); ultimi.current.onFine(); } });
    return () => { via = true; reg.current?.annulla(); };  // chat chiusa o cambiata: non parte niente
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  const fine = n >= MAX_AUDIO_S - 10;
  return (
    <div className={`al-registra ${fine ? 'al-fine' : ''}`} role="group" aria-label={x.vocale}>
      <button type="button" onClick={() => reg.current?.annulla()} aria-label={x.cestino}><Trash2 size={19} aria-hidden="true" /></button>
      <Anello parte={n / MAX_AUDIO_S}><Mic size={16} aria-hidden="true" /></Anello>
      <span className="al-secondi">{minutiSecondi(n)} <small>/ {minutiSecondi(MAX_AUDIO_S)}</small></span>
      <button type="button" className="al-invia" onClick={() => reg.current?.invia()} aria-label={x.invia}><Send size={18} aria-hidden="true" /></button>
    </div>
  );
}
