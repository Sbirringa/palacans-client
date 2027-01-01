// src/components/Allegati.jsx  [palacan-allegati2]
//
// Come si vedono gli allegati: nella bolla, a tutto schermo, prima dell'invio, durante l'invio e mentre si registra.
// Solo aspetto: cifratura e rete stanno in utils/ (allegatiCifrati, invioFile, inviiInCorso, registraVoce).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Camera, ChevronLeft, ChevronRight, Download, File as IconaFile, FileText, Image as IconaFoto, MessageSquareText, Mic, Pause, Play, Plus, RotateCw, Send, Trash2, X } from 'lucide-react';
import { scaricaFile } from '../utils/invioFile';
import { annullaInvio, riprovaInvio } from '../utils/inviiInCorso';
import { pesoStimato, scegli, totaleMassimo, MB } from '../utils/preparaAllegati';
import { aggiornaLimiti, limiteMese, useLimitiFile } from '../utils/limitiFile';  // [palacan-limiti2]
import { inizioProssimoMese, useConsumo } from '../utils/consumoFile';  // [palacan-limiti1]
import { genereDi, MAX_AUDIO_S, nomePulito } from '../utils/allegatiMessaggio';
import { datiAperti, giaAperto, ricordaAperto, trattieni } from '../utils/fileAperti';
import { salvaSulDispositivo } from '../utils/salvaFile';  // [palacan-foto1]
import { useZoom } from '../utils/zoomFoto';
import { prossimaVelocita, useVelocita, velocita } from '../utils/velocitaVoce';
import Fotocamera, { fotocameraPossibile } from './Fotocamera';  // [palacan-camera1]
import { durataVera } from '../utils/registraVideo';
import { copertinaDaQui, fotogrammaDi } from '../utils/copertina';  // [palacan-video1]
import Nome from './Nome';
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

// [palacan-video1] la prima immagine di un video: quella arrivata col messaggio, oppure ricavata dal file se e' gia' qui
function useCopertina(voce, url, io, vicino) {
  const [qui, setQui] = useState(null);
  const serve = voce.genere === 'video' && !voce.copertina && vicino;
  useEffect(() => {
    if (!serve) return undefined;
    let via = false;
    const dati = datiAperti(voce.id);
    (dati ? fotogrammaDi(dati) : copertinaDaQui(voce, io)).then((u) => { if (!via && u) setQui(u); });
    return () => { via = true; };
  }, [serve, voce, url, io]);
  return voce.copertina ? `data:image/jpeg;base64,${voce.copertina}` : qui;
}
function useFotogramma(file, video) {
  const [u, setU] = useState(video ? file.primo || null : null);
  useEffect(() => {
    if (!video) return undefined;
    let via = false;
    fotogrammaDi(file).then((x) => { if (!via) setU(x); });
    return () => { via = true; };
  }, [file, video]);
  return u;
}

/** Un video nella bolla: copertina nitida e un tocco solo. Il lettore e' gia' nella pagina e si "accende" dentro il tocco: altrimenti
 *  l'iPhone, finito lo scaricamento, chiederebbe di toccare una seconda volta. */
function VideoBolla({ voce, forma, ...dove }) {
  const [x] = useTesti();
  const [ref, vicino] = useVicino();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, false);
  const [toccato, setToccato] = useState(false);
  const copertina = useCopertina(voce, s.url, dove.io, vicino);
  const lettore = useRef(null);
  const gira = toccato && Boolean(s.url);
  useEffect(() => { if (gira) lettore.current?.play()?.catch?.(() => {}); }, [gira]);
  const tocca = (e) => { e.stopPropagation(); setToccato(true); try { if (!s.url) lettore.current?.load(); } catch (_) { /* facoltativo */ } apri(); };
  return (
    <div ref={ref} className="al-media" style={forma}>
      {copertina ? <img src={copertina} alt="" /> : voce.mini ? <img className="al-mini" src={`data:image/jpeg;base64,${voce.mini}`} alt="" /> : <span className="al-mini" />}
      <video ref={lettore} className={gira ? undefined : 'al-pronto'} src={gira ? s.url : undefined} poster={copertina || undefined} controls={gira} autoPlay={gira} playsInline preload={gira ? 'auto' : 'none'} tabIndex={gira ? undefined : -1} aria-hidden={gira ? undefined : 'true'} onLoadedMetadata={durataVera(voce.tipo)} />
      {!gira && (
        <button type="button" className="al-sopra" onClick={tocca} aria-label={`${x.ascolta}: ${voce.nome}`}>
          <span className="al-centro">{s.errore ? <em>{x[s.errore] || x.errori.rete}<RotateCw size={15} aria-hidden="true" /></em> : s.parte != null ? <Anello parte={s.parte} /> : <b><Play size={22} fill="currentColor" aria-hidden="true" /></b>}</span>
          {voce.secondi ? <small>{minutiSecondi(voce.secondi)}</small> : null}
        </button>
      )}
    </div>
  );
}

/** Una foto o un video in piccolo. Nella chat il video parte li' dentro; nella sezione Media (quadrato) si apre a tutto schermo. */
export function Riquadro(tutto) {
  const { voce, quadrato = false, onApri: _, ...dove } = tutto;
  if (voce.genere === 'video' && !quadrato) return <VideoBolla voce={voce} forma={formaDi(voce)} {...dove} />;
  return <Tessera {...tutto} />;
}
const formaDi = (v, quadrato) => ({ aspectRatio: quadrato ? '1' : v.larga && v.alta ? `${Math.max(0.6, Math.min(1.9, v.larga / v.alta))}` : '4 / 3' });
function Tessera({ voce, onApri, quadrato = false, ...dove }) {
  const [x] = useTesti();
  const [ref, vicino] = useVicino();
  const foto = voce.genere === 'immagine';
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, foto && voce.byte <= DA_SOLE_MB * MB, vicino || !foto);
  const forma = formaDi(voce, quadrato);
  const copertina = useCopertina(voce, s.url, dove.io, vicino);
  const mostra = foto && vicino && s.url;
  const tocca = (e) => { e.stopPropagation(); if (foto || quadrato) onApri(voce); else apri(); };
  return (
    <button ref={ref} type="button" className="al-media" style={forma} onClick={tocca} aria-label={`${foto ? x.apri : x.ascolta}: ${voce.nome}`}>
      {copertina ? <img src={copertina} alt="" /> : voce.mini ? <img className="al-mini" src={`data:image/jpeg;base64,${voce.mini}`} alt="" /> : <span className="al-mini" />}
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
    if (await apri()) await salvaVoci([voce], dove).catch(() => {});  // [palacan-foto1] sul telefono: "Salva su File"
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
  const [x, lingua] = useTesti();
  const [box, vicino] = useVicino();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, voce.voce === true && voce.byte <= 2 * MB && vicino);
  const ref = useRef(null);
  const [va, setVa] = useState(false);
  const [ora, setOra] = useState(0);
  const v = useVelocita();  // [palacan-foto1]
  useEffect(() => { if (ref.current) ref.current.playbackRate = v; }, [v]);
  const totale = voce.secondi || (Number.isFinite(ref.current?.duration) ? ref.current.duration : 0);
  const tocca = async (e) => {
    e.stopPropagation();
    if (va) { ref.current.pause(); return; }
    const url = await apri();
    if (!url || !ref.current) return;
    if (ref.current.src !== url) ref.current.src = url;
    if (suona && suona !== ref.current) suona.pause();
    suona = ref.current;
    ref.current.playbackRate = velocita();
    ref.current.play().catch(() => setVa(false));
  };
  // onde finte ma sempre le stesse per lo stesso audio: quelle vere direbbero al codice com'e' fatta la voce prima di aprirla
  const onde = useMemo(() => Array.from({ length: 28 }, (_, i) => 0.28 + (parseInt(voce.id.slice(i * 2, i * 2 + 2), 16) / 255) * 0.72), [voce.id]);
  return (
    <div className="al-audio" ref={box}>
      <button type="button" onClick={tocca} aria-label={va ? x.pausa : `${x.ascolta}: ${x.vocale}`}>{s.parte != null ? <Anello parte={s.parte}>{' '}</Anello> : va ? <Pause size={19} aria-hidden="true" /> : <Play size={19} aria-hidden="true" />}</button>
      <span className="al-onde">
        {onde.map((h, i) => <i key={i} aria-hidden="true" className={totale && ora / totale > i / onde.length ? 'al-fatta' : ''} style={{ '--h': h }} />)}
        {s.url && totale > 0 && <input type="range" min={0} max={totale} step={0.1} value={Math.min(ora, totale)} aria-label={x.punto} aria-valuetext={minutiSecondi(ora)} onClick={(e) => e.stopPropagation()} onChange={(e) => { const t = Number(e.target.value); if (ref.current.src !== s.url) ref.current.src = s.url; ref.current.currentTime = t; setOra(t); }} />}
      </span>
      <small>{s.errore ? x[s.errore] || x.errori.rete : minutiSecondi(va || ora ? ora : totale)}</small>
      <button type="button" className="al-velocita" onClick={(e) => { e.stopPropagation(); prossimaVelocita(); }} aria-label={`${x.velocita}: ${new Intl.NumberFormat(lingua).format(v)}×`}>{new Intl.NumberFormat(lingua).format(v)}×</button>
      <audio ref={ref} onPlay={() => setVa(true)} onPause={() => setVa(false)} onEnded={() => { setVa(false); setOra(0); }} onTimeUpdate={(e) => setOra(e.currentTarget.currentTime)} />
    </div>
  );
}

/** [palacan-foto1] Salva una o piu' voci sul dispositivo (le apre, se serve). */
export async function salvaVoci(voci, { roomId, token, io }) {
  const elenco = [];
  for (const voce of voci) {
    if (!datiAperti(voce.id)) ricordaAperto(voce.id, await scaricaFile({ voce, roomId, token, io }));
    elenco.push({ blob: datiAperti(voce.id), nome: voce.nome });
  }
  return salvaSulDispositivo(elenco);
}

function FotoVisore({ url, nome, onZoom }) {
  const z = useZoom();
  useEffect(() => { onZoom(z.ingrandita); }, [z.ingrandita, onZoom]);
  return (
    <div className="al-scena al-foto" ref={z.box} data-zoom={z.ingrandita ? 'si' : undefined} {...z.gesti}>
      <img ref={z.foto} src={url} alt={nome} draggable={false} style={z.stile} />
    </div>
  );
}

function ContenutoVisore({ voce, onZoom, onPronto, ...dove }) {
  const [x] = useTesti();
  const [s, apri] = useFile(voce, dove.roomId, dove.token, dove.io, true);
  const copertina = useCopertina(voce, s.url, dove.io, true);
  useEffect(() => { onPronto(Boolean(s.url)); }, [s.url, onPronto]);
  if (s.url) return voce.genere === 'immagine' ? <FotoVisore url={s.url} nome={voce.nome} onZoom={onZoom} /> : <div className="al-scena"><video src={s.url} poster={copertina || undefined} controls autoPlay playsInline onLoadedMetadata={durataVera(voce.tipo)} /></div>;
  return (
    <div className="al-scena">
      {copertina ? <img src={copertina} alt="" /> : voce.mini && <img className="al-mini-grande" src={`data:image/jpeg;base64,${voce.mini}`} alt="" />}
      <span className="al-centro">{s.errore ? <button type="button" className="al-riprova" onClick={apri}>{x[s.errore] || x.errori.rete}<RotateCw size={16} aria-hidden="true" /></button> : <Anello parte={s.parte} />}</span>
    </div>
  );
}

/** Foto e video a tutto schermo. In alto chi l'ha mandata e quando, salva e chiudi; frecce, tasti o dito per le altre. */
export function Visore({ voci, inizio, onChiudi, onElimina, onVai, chi, ...dove }) {
  const [x, lingua] = useTesti();
  const [id, setId] = useState(inizio);
  const [zoom, setZoom] = useState(false);
  const [pronta, setPronta] = useState(false);
  const chiudi = useRef(null);
  const tocco = useRef(null);
  const i = voci.findIndex((v) => v.id === id);
  const passa = (n) => { if (voci[i + n]) { setZoom(false); setPronta(false); setId(voci[i + n].id); } };
  const ora = useRef(null);
  ora.current = { passa, onChiudi };
  useEffect(() => {
    const prima = document.activeElement;
    chiudi.current?.focus({ focusVisible: false });
    const tasto = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); ora.current.onChiudi(); } else if (e.key === 'ArrowLeft') ora.current.passa(-1); else if (e.key === 'ArrowRight') ora.current.passa(1);
    };
    document.addEventListener('keydown', tasto, true);
    return () => { document.removeEventListener('keydown', tasto, true); prima?.focus?.(); };
  }, []);
  useEffect(() => { if (i < 0) ora.current.onChiudi(); }, [i]);  // eliminato o scaduto mentre lo si guarda
  if (i < 0) return null;
  const voce = voci[i];
  const m = chi?.(voce);
  const quando = m?.created_at ? new Date(m.created_at) : null;
  return createPortal(
    <div
      className="al-visore" role="dialog" aria-modal="true" aria-label={voce.nome}
      onClick={(e) => { e.stopPropagation(); if (e.target.classList.contains('al-scena') && !zoom && voce.genere !== 'video' && window.matchMedia?.('(pointer: fine)').matches) onChiudi(); }}
      onPointerDown={(e) => { e.stopPropagation(); }}
      onTouchStart={(e) => { tocco.current = e.touches.length === 1 && !zoom && !e.target.closest('video') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
      onTouchEnd={(e) => {
        if (!tocco.current) return;
        const dx = e.changedTouches[0].clientX - tocco.current[0];
        const dy = e.changedTouches[0].clientY - tocco.current[1];
        tocco.current = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) passa(dx < 0 ? 1 : -1);
        else if (dy > 90 && dy > Math.abs(dx) * 1.5) onChiudi();
      }}
    >
      <header>
        <button ref={chiudi} type="button" onClick={onChiudi} aria-label={x.chiudi}><X size={22} aria-hidden="true" /></button>
        <p>
          {m && <strong>{m.type === 'self' ? x.sezione.io : <Nome di={m.sender || m.sender_username} />}</strong>}
          <small>{[quando && !Number.isNaN(quando.getTime()) ? new Intl.DateTimeFormat(lingua, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(quando) : '', voci.length > 1 ? `${i + 1} ${x.di} ${voci.length}` : ''].filter(Boolean).join(', ')}</small>
        </p>
        {onVai && <button type="button" onClick={() => onVai(voce)} aria-label={x.vaiMessaggio} title={x.vaiMessaggio}><MessageSquareText size={20} aria-hidden="true" /></button>}
        {onElimina && <button type="button" onClick={onElimina} aria-label={x.elimina.tasto} title={x.elimina.tasto}><Trash2 size={19} aria-hidden="true" /></button>}
        <button type="button" className="al-salva" disabled={!pronta} onClick={() => salvaVoci([voce], dove).catch(() => {})}><Download size={19} aria-hidden="true" /><span>{x.salvaFoto}</span></button>
      </header>
      <ContenutoVisore key={voce.id} voce={voce} onZoom={setZoom} onPronto={setPronta} {...dove} />
      {voci.length > 1 && !zoom && <>
        <button type="button" className="al-freccia al-prima" disabled={i === 0} onClick={() => passa(-1)} aria-label={x.precedente}><ChevronLeft size={24} aria-hidden="true" /></button>
        <button type="button" className="al-freccia al-dopo" disabled={i === voci.length - 1} onClick={() => passa(1)} aria-label={x.successivo}><ChevronRight size={24} aria-hidden="true" /></button>
      </>}
    </div>, document.body);
}

/** Gli allegati dentro la bolla. */
export function AllegatiBolla({ allegati, messaggio, onElimina, ...dove }) {
  const [aperta, setAperta] = useState(null);
  const media = allegati.voci.filter((v) => v.genere === 'immagine' || v.genere === 'video');
  const altri = allegati.voci.filter((v) => !media.includes(v));
  return (
    <div className="al-bolla">
      {media.length > 0 && <div className={`al-griglia al-n${Math.min(media.length, 4)}`}>{media.map((v) => <Riquadro key={v.id} voce={v} onApri={(q) => setAperta(q.id)} {...dove} />)}</div>}
      {altri.map((v) => (v.genere === 'audio' ? <Audio key={v.id} voce={v} {...dove} /> : <Documento key={v.id} voce={v} {...dove} />))}
      {aperta && <Visore voci={media} inizio={aperta} onChiudi={() => setAperta(null)} onElimina={onElimina && (() => { setAperta(null); onElimina(); })} chi={messaggio ? () => messaggio : undefined} {...dove} />}
    </div>
  );
}

// [palacan-video1] foto e video che partono si vedono gia' come nella chat, con l'anello sopra: prima compariva una scheda col nome del file
function CopertinaInvio({ file }) {
  const video = genereDi(file.type) === 'video';
  const fotogramma = useFotogramma(file, video);
  const [foto, setFoto] = useState(null);
  useEffect(() => {
    if (video) return undefined;
    const u = URL.createObjectURL(file);
    setFoto(u);
    return () => URL.revokeObjectURL(u);
  }, [file, video]);
  const u = video ? fotogramma : foto;
  return u ? <img src={u} alt="" /> : <span className="al-vuoto" />;
}

/** Un invio in corso, in fondo alla chat: percentuale, MB, annulla o riprova. */
export function InvioInCorso({ invio }) {
  const [x, lingua] = useTesti();
  const { chiave, nomi, stato, parte, totaleMb, motivo, vocale } = invio;
  const errore = stato === 'errore';
  const nome = vocale ? x.vocale : nomi.length > 1 ? `${nomi[0]} +${nomi.length - 1}` : nomi[0];
  const media = (invio.dati?.files || []).filter((f) => !f.vocale && ['immagine', 'video'].includes(genereDi(f.type)));
  if (media.length && media.length === nomi.length && !errore) {
    return (
      <div className="al-invio al-invio-media" role="group" aria-label={nome}>
        <CopertinaInvio file={media[0]} />
        <button type="button" onClick={() => annullaInvio(chiave)} aria-label={x.annulla} title={x.annulla}><Anello parte={parte}><X size={20} aria-hidden="true" /></Anello></button>
        <small>{stato === 'preparo' ? x.preparo : `${megabyte(parte * totaleMb * MB, lingua)} ${x.di} ${megabyte(totaleMb * MB, lingua)}`}</small>
        {media.length > 1 && <b>+{media.length - 1}</b>}
      </div>
    );
  }
  return (
    <div className={`al-invio ${errore ? 'al-errore' : ''}`} aria-live="polite">
      <span className="al-dati">
        <strong>{nome}</strong>
        {errore ? <small>{(x.errori[motivo] || x.errori.altro).replace('{gb}', limiteMese() / 1073741824)}</small> : <><Barra parte={parte} /><small>{stato === 'preparo' ? x.preparo : `${Math.round(parte * 100)}% · ${megabyte(parte * totaleMb * MB, lingua)} ${x.di} ${megabyte(totaleMb * MB, lingua)}`}</small></>}
      </span>
      {errore && !['foto_non_leggibile', 'file_troppo_grande', 'totale_troppo_grande', 'limite_mese', 'troppi_oggi'].includes(motivo) && <button type="button" onClick={() => riprovaInvio(chiave)} aria-label={x.riprova}><RotateCw size={17} aria-hidden="true" /></button>}
      <button type="button" onClick={() => annullaInvio(chiave)} aria-label={x.annulla}><X size={18} aria-hidden="true" /></button>
    </div>
  );
}

// [palacan-posizione1] si guarda cosa parte, si scrive, si manda. Pesi e limiti compaiono solo se impediscono l'invio.
function Scelto({ file, grande, onTogli, x, lingua }) {
  const genere = genereDi(file.type);
  const visibile = genere === 'immagine' || genere === 'video';
  const [url, setUrl] = useState(null);
  const fotogramma = useFotogramma(file, genere === 'video');  // [palacan-video1] su iPhone l'anteprima restava vuota
  useEffect(() => {
    if (!visibile) return undefined;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, visibile]);
  const nome = nomePulito(file.name);
  const togli = onTogli && <button type="button" onClick={onTogli} aria-label={`${x.annulla}: ${nome}`}><X size={17} aria-hidden="true" /></button>;
  if (!visibile) return <li className="al-riga"><span className="al-icona"><IconaFile size={20} aria-hidden="true" /></span><span className="al-dati"><strong>{nome}</strong><small>{megabyte(file.size, lingua)}</small></span>{togli}</li>;
  return (
    <li className={grande ? 'al-grande' : 'al-tessera'}>
      {url && (genere === 'video' ? <video src={url} poster={fotogramma || undefined} muted={!grande} controls={grande} playsInline preload="metadata" aria-label={nome} onLoadedMetadata={durataVera(file.type)} /> : <img src={url} alt={nome} />)}
      {!grande && genere === 'video' && <Play className="al-segno" size={20} aria-hidden="true" />}
      {togli}
    </li>
  );
}

/** Prima di inviare: cosa parte e la didascalia. */
export function AnteprimaInvio({ inizio, originale = false, azienda, io, titolo, onInvia, onChiudi }) {
  const [x, lingua] = useTesti();
  const [{ buoni, scartati }, setScelta] = useState(() => scegli(inizio, { azienda, originale }));
  const [dida, setDida] = useState('');
  const altro = useRef(null);
  const riquadro = useRef(null);
  useEffect(() => {
    riquadro.current?.focus();
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onChiudi]);
  const somma = (files) => files.reduce((t, f) => t + pesoStimato(f, originale), 0);
  const aggiungi = (nuovi) => setScelta((s) => { const n = scegli([...nuovi], { azienda, originale, gia: s.buoni.length, giaByte: somma(s.buoni) }); return { buoni: [...s.buoni, ...n.buoni], scartati: n.scartati }; });
  // [palacan-limiti1] tutto insieme, e per gli account personali quanto resta del mese
  const usati = useConsumo(azienda ? null : io);
  const { free } = useLimitiFile();
  useEffect(() => { aggiornaLimiti(); }, []);
  const totale = somma(buoni);
  const insieme = totale > totaleMassimo(azienda);
  const mese = !azienda && usati !== null && usati + totale > limiteMese();
  const giorno = new Intl.DateTimeFormat(lingua, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(inizioProssimoMese());
  const manda = (e) => { e.preventDefault(); if (buoni.length && !insieme && !mese) onInvia({ files: buoni, dida: dida.trim(), originale }); };
  const sola = buoni.length === 1 && !scartati.length;
  return createPortal(
    <div className="al-velo" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <form className="al-foglio" role="dialog" aria-modal="true" aria-label={`${x.invia}: ${titolo}`} tabIndex={-1} ref={riquadro} onSubmit={manda}>
        <header><h2>{titolo}</h2><button type="button" onClick={onChiudi} aria-label={x.chiudi}><X size={22} aria-hidden="true" /></button></header>
        <ul className="al-scelti">
          {buoni.map((f, i) => <Scelto key={`${f.name}-${f.size}-${i}`} file={f} grande={sola} x={x} lingua={lingua} onTogli={sola ? null : () => setScelta((s) => ({ ...s, buoni: s.buoni.filter((y) => y !== f) }))} />)}
          {scartati.map((s, i) => <li key={`no-${i}`} className="al-riga al-errore"><span className="al-icona"><IconaFile size={20} aria-hidden="true" /></span><span className="al-dati"><strong>{s.nome}</strong><small>{x[s.motivo].replace('{mb}', s.limiteMb)}</small></span></li>)}
        </ul>
        {insieme && <p className="al-attento" role="status">{x.insieme.replace('{mb}', totaleMassimo(azienda) / MB)}</p>}
        {mese && <p className="al-attento" role="status">{x.errori.limite_mese.replace('{gb}', free.mese_gb)} {x.mese.riparte.replace('{giorno}', giorno)}</p>}
        <input ref={altro} type="file" multiple hidden onChange={(e) => { aggiungi(e.target.files); e.target.value = ''; }} />
        <footer>
          <button type="button" className="al-piu" onClick={() => altro.current.click()} aria-label={x.aggiungi} title={x.aggiungi}><Plus size={21} aria-hidden="true" /></button>
          <input type="text" value={dida} maxLength={4000} onChange={(e) => setDida(e.target.value)} placeholder={x.didascalia} aria-label={x.didascalia} />
          <button type="submit" disabled={!buoni.length || insieme || mese} aria-label={x.invia}><Send size={18} aria-hidden="true" /></button>
        </footer>
      </form>
    </div>, document.body);
}

/** Il "+": fotocamera (foto e video insieme), libreria, file. */
export function BottoneAllega({ onScelti, spento, classe, azienda, inChiamata }) {
  const [x] = useTesti();
  const [aperto, setAperto] = useState(false);
  const box = useRef(null);
  const media = useRef(null);
  const file = useRef(null);
  const camera = useRef(null);
  const [ripresa, setRipresa] = useState(false);  // [palacan-camera1] la fotocamera dell'app; quella del telefono solo se non si apre
  const chiudiRipresa = useCallback(() => setRipresa(false), []);
  useEffect(() => {
    if (!aperto) return undefined;
    const fuori = (e) => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) setAperto(false); };
    document.addEventListener('pointerdown', fuori);
    document.addEventListener('keydown', fuori);
    return () => { document.removeEventListener('pointerdown', fuori); document.removeEventListener('keydown', fuori); };
  }, [aperto]);
  const presi = (e, originale = false) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onScelti(f, originale); };
  const voce = (Icona, testo, fai, no = false) => <button type="button" role="menuitem" disabled={no} onClick={() => { setAperto(false); fai(); }}><Icona size={19} aria-hidden="true" />{testo}</button>;
  return (
    <div className="al-allega" ref={box}>
      <button type="button" className={classe} disabled={spento} onClick={() => setAperto((a) => !a)} aria-label={x.allega} aria-haspopup="menu" aria-expanded={aperto}><Plus size={19} aria-hidden="true" /></button>
      {aperto && <div className="al-menu" role="menu">
        {voce(Camera, x.camera.nome, () => (fotocameraPossibile() ? setRipresa(true) : camera.current.click()), inChiamata)}
        {voce(IconaFoto, x.libreria, () => media.current.click())}
        {voce(IconaFile, x.file, () => file.current.click())}
      </div>}
      {ripresa && <Fotocamera azienda={azienda} onChiudi={chiudiRipresa} onScelti={(f) => { setRipresa(false); onScelti(f); }} onTelefono={window.matchMedia?.('(pointer: coarse)').matches ? () => { setRipresa(false); camera.current.click(); } : undefined} />}
      <input ref={camera} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => presi(e)} />
      <input ref={media} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => presi(e)} />
      <input ref={file} type="file" multiple hidden onChange={(e) => presi(e, true)} />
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
