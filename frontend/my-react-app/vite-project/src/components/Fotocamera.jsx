// src/components/Fotocamera.jsx  [palacan-camera1]
// La fotocamera dell'app: foto e video nello stesso posto. La X c'e' sempre, anche dopo lo scatto: si torna alla chat e non
// resta niente. Quello che si sceglie passa dalla solita anteprima (didascalia) e dal solito invio cifrato.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Camera, Play, RotateCcw, RotateCw, SwitchCamera, X } from 'lucide-react';
import { comeSiVede, MAX_VIDEO_S, registraVideo, scattaFoto, videoPossibile } from '../utils/registraVideo';
import { ruota, siRuota } from '../utils/ruotaMedia';  // [palacan-video1]
import { minutiSecondi, testoAllegato } from './testiAllegati';
import './fotocamera.css';

export const fotocameraPossibile = () => Boolean(navigator.mediaDevices?.getUserMedia);

const ferma = (e) => e.stopPropagation();  // un tocco qui non deve muovere la chat che sta sotto

function Anteprima({ file, nomi }) {
  const [url, setUrl] = useState(null);
  const [fermo, setFermo] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  if (!url) return null;
  if (!file.type.startsWith('video/')) return <img src={url} alt="" />;
  // [palacan-camera2] a tutto schermo la barra del lettore finirebbe sotto i comandi: un tocco ferma e fa ripartire
  const tocca = (e) => { const v = e.currentTarget.querySelector('video'); if (v.paused) v.play().catch(() => {}); else v.pause(); };
  return (
    <button type="button" className="fc-filmato" onClick={tocca} aria-label={fermo ? nomi.ascolta : nomi.pausa}>
      <video src={url} poster={file.primo} playsInline autoPlay loop onPause={() => setFermo(true)} onPlay={() => setFermo(false)} />
      {fermo && <i aria-hidden="true"><Play size={34} fill="currentColor" /></i>}
    </button>
  );
}

export default function Fotocamera({ azienda, onScelti, onChiudi, onTelefono }) {
  const { i18n } = useTranslation();
  const testi = testoAllegato(i18n?.language);
  const x = testi.camera;
  const [verso, setVerso] = useState('environment');
  const [modo, setModo] = useState('foto');
  const [stato, setStato] = useState('apro');  // apro | pronta | avvio | registro | errore
  const [fatto, setFatto] = useState(null);
  const [n, setN] = useState(0);
  const [avviso, setAvviso] = useState('');
  const [piuDiUna, setPiuDiUna] = useState(false);
  const video = useRef(null);
  const flusso = useRef(null);
  const reg = useRef(null);
  const giro = useRef(0);
  const riquadro = useRef(null);
  const massimo = MAX_VIDEO_S[azienda ? 'azienda' : 'free'];

  const spegni = useCallback(() => { giro.current += 1; flusso.current?.getTracks().forEach((t) => t.stop()); flusso.current = null; }, []);
  const apri = useCallback(async () => {
    spegni();
    const mio = giro.current;
    setStato('apro');
    try {
      const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: verso, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
      if (mio !== giro.current) { f.getTracks().forEach((t) => t.stop()); return; }  // chiusa o girata mentre si apriva
      flusso.current = f;
      video.current.srcObject = f;
      await video.current.play().catch(() => {});
      if (mio !== giro.current) return;
      setStato('pronta');
      const camere = await navigator.mediaDevices.enumerateDevices?.().catch(() => []);
      if (mio === giro.current) setPiuDiUna((camere || []).filter((d) => d.kind === 'videoinput').length > 1);
    } catch (_) {
      if (mio === giro.current) setStato('errore');
    }
  }, [spegni, verso]);

  // accesa solo mentre serve: spenta con la foto davanti, con l'app in secondo piano e alla chiusura
  useEffect(() => {
    if (fatto) return undefined;
    apri();
    const vista = () => {
      if (document.visibilityState === 'visible') { if (!reg.current && !flusso.current) apri(); }
      else if (reg.current) reg.current.ferma();
      else spegni();
    };
    document.addEventListener('visibilitychange', vista);
    return () => { document.removeEventListener('visibilitychange', vista); spegni(); };
  }, [apri, spegni, fatto]);
  // [palacan-camera2] l'inquadratura riempie lo schermo; dove taglierebbe troppo resta intera
  const [vista, setVista] = useState('intero');
  useEffect(() => {
    const v = video.current;
    if (fatto || !v) return undefined;
    const misura = () => setVista(comeSiVede(v, v.clientWidth, v.clientHeight));
    const eventi = ['loadedmetadata', 'resize'];
    eventi.forEach((e) => v.addEventListener(e, misura));
    window.addEventListener('resize', misura);
    misura();
    return () => { eventi.forEach((e) => v.removeEventListener(e, misura)); window.removeEventListener('resize', misura); };
  }, [fatto]);
  const [traverso, setTraverso] = useState(false);
  const [giro90, setGiro90] = useState(false);
  const gira90 = async () => {
    setGiro90(true);
    try { const f = await ruota(fatto); if (viva.current) { setFatto(f); setTraverso((v) => !v); } } catch (_) { if (viva.current) setAvviso(x.errore); }
    if (viva.current) setGiro90(false);
  };
  const viva = useRef(true);
  useEffect(() => {
    viva.current = true;
    riquadro.current?.focus();
    return () => { viva.current = false; reg.current?.annulla(); };
  }, []);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onChiudi(); } };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, [onChiudi]);
  // lo schermo non si spegne a meta' di un video lungo
  useEffect(() => {
    if (stato !== 'registro') return undefined;
    let sveglia = null;
    let via = false;
    navigator.wakeLock?.request('screen').then((s) => { if (via) s.release(); else sveglia = s; }).catch(() => {});
    return () => { via = true; sveglia?.release().catch(() => {}); };
  }, [stato]);

  const scatto = async () => {
    setAvviso('');
    if (stato === 'registro') { reg.current?.ferma(); return; }
    if (stato !== 'pronta' || !video.current?.videoWidth) return;
    if (modo === 'foto') {
      try { setFatto(await scattaFoto(video.current)); } catch (_) { setAvviso(x.errore); }
      return;
    }
    setStato('avvio');
    setN(0);
    try {
      const r = await registraVideo({
        video: video.current, azienda, secondi: setN,
        finito: (f) => { reg.current = null; if (!viva.current) return; setStato(f ? 'apro' : 'pronta'); if (f) setFatto(f); },
      });
      if (!viva.current) { r.annulla(); return; }
      reg.current = r;
      setStato('registro');
    } catch (e) {
      if (!viva.current) return;
      setAvviso(e?.message === 'microfono' ? x.microfono : x.errore);
      setStato('pronta');
    }
  };
  const gira = stato === 'registro' || stato === 'avvio';
  const filmato = fatto?.type.startsWith('video/');

  return createPortal(
    <div className="fc" role="dialog" aria-modal="true" aria-label={x.nome} tabIndex={-1} ref={riquadro} onClick={ferma} onPointerDown={ferma} onTouchStart={ferma} onTouchEnd={ferma}>
      <header>
        <button type="button" onClick={onChiudi} aria-label={x.torna} title={x.torna}><X size={24} aria-hidden="true" /></button>
        {gira && <p role="timer" data-fine={n >= massimo - 10 ? 'si' : undefined}><i aria-hidden="true" />{minutiSecondi(n)} <small>/ {minutiSecondi(massimo)}</small></p>}
        {!fatto && !gira && piuDiUna && <button type="button" onClick={() => setVerso((v) => (v === 'user' ? 'environment' : 'user'))} aria-label={x.gira} title={x.gira}><SwitchCamera size={22} aria-hidden="true" /></button>}
      </header>
      <div className="fc-scena" data-vista={fatto && traverso ? 'intero' : vista}>
        {fatto ? <Anteprima file={fatto} nomi={testi} /> : <video ref={video} muted playsInline autoPlay data-specchio={verso === 'user' ? 'si' : undefined} hidden={stato === 'errore'} />}
        {!fatto && stato === 'errore' && (
          <div className="fc-errore">
            <Camera size={30} aria-hidden="true" />
            <p>{x.negata}</p>
            <button type="button" onClick={apri}>{x.riprova}</button>
            {onTelefono && <button type="button" onClick={onTelefono}>{x.telefono}</button>}
          </div>
        )}
        {avviso && <p className="fc-avviso" role="alert">{avviso}</p>}
      </div>
      {fatto ? (
        <footer className="fc-scegli">
          <button type="button" onClick={() => { setFatto(null); setN(0); setTraverso(false); setAvviso(''); }}><RotateCcw size={18} aria-hidden="true" />{x.riprova}</button>
          {siRuota(fatto) && <button type="button" className="fc-ruota" disabled={giro90} onClick={gira90} aria-label={x.ruota} title={x.ruota}><RotateCw size={20} aria-hidden="true" /></button>}
          <button type="button" className="fc-usa" onClick={() => onScelti([fatto])}>{filmato ? x.usaVideo : x.usaFoto}</button>
        </footer>
      ) : stato !== 'errore' && (
        <footer>
          {videoPossibile() && <div className="fc-modo" role="radiogroup" aria-label={x.nome} data-ferma={gira ? 'si' : undefined}>
            {['foto', 'video'].map((m) => <button key={m} type="button" role="radio" aria-checked={modo === m} disabled={gira} onClick={() => setModo(m)}>{x[m]}</button>)}
          </div>}
          <button type="button" className="fc-scatto" data-modo={modo} data-gira={gira ? 'si' : undefined} disabled={stato === 'apro' || stato === 'avvio'} onClick={scatto} aria-label={gira ? x.ferma : modo === 'foto' ? x.scatta : x.avvia}><i aria-hidden="true" /></button>
          <small>{modo === 'video' && !gira ? x.durata.replace('{min}', massimo / 60) : ''}</small>
        </footer>
      )}
    </div>, document.body);
}
