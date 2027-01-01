// src/components/SchermataChiamata.jsx  [palacan-chiamate1]
//
// Schermata delle chiamate e videochiamate, nei colori Palacans (al posto del vecchio CallOverlay chiaro):
//   - in arrivo: tutto schermo, nome, tipo di chiamata, Rifiuta / Rispondi con le scritte, suoneria e vibrazione;
//   - in uscita e in corso (voce): avatar, nome, stato (Squilla... / Connessione... / 01:23 / Connessione instabile),
//     comandi grandi: microfono, vivavoce (dove il browser lo permette), chiudi; si puo' ridurre a una barra in alto
//     e tornare alla chat;
//   - video: video dell'altra persona a tutto schermo, il proprio in piccolo (a specchio con la fotocamera
//     anteriore), comandi: microfono, videocamera, cambia fotocamera, vivavoce, chiudi;
//   - iPhone: se il browser blocca l'avvio dell'audio, compare "Tocca per attivare l'audio";
//   - errori tradotti, spariscono da soli dopo 4 secondi.
// Tutti gli hook stanno prima di ogni "return" (prima c'erano useState/useEffect dopo un return anticipato).
import { useNomi } from './Nome';  // [palacan-nomiaz3]
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Volume2, Ear, SwitchCamera, ChevronDown, Lock,
} from 'lucide-react';
import { usaSuoniChiamata, usaTitoloLampeggiante } from '../utils/suoniChiamata';
import { registraLettore } from '../utils/audioCondiviso';  // [palacan-audio1]
import { diagnostica } from '../utils/diagnostica';  // [palacan-chiamate3]

const IN_CORSO = ['calling', 'connecting', 'connected', 'reconnecting'];

export function durata(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}

export function iniziale(nome) {
  const t = String(nome || '').trim();
  return t ? t[0].toUpperCase() : '?';
}

const vivavoceSupportato = () =>
  typeof window !== 'undefined' && 'setSinkId' in (window.HTMLMediaElement?.prototype || {});

async function trovaUscitaAudio(vivavoce, elemento) {
  const dispositivi = await navigator.mediaDevices.enumerateDevices();
  const uscite = dispositivi.filter((d) => d.kind === 'audiooutput');
  let scelta = uscite.find((d) =>
    vivavoce
      ? /speaker|altoparlante|haut-?parleur|lautsprecher|altavoz/i.test(d.label)
      : /earpiece|receiver|auricolare|ricevitore|écouteur|ohrhörer|auricular/i.test(d.label)
  );
  if (!scelta && uscite.length > 1 && elemento) {
    const attuale = uscite.findIndex((d) => d.deviceId === (elemento.sinkId || ''));
    scelta = uscite[(attuale + 1 + uscite.length) % uscite.length];
  }
  return scelta;
}

function Pulsante({ etichetta, attivo, pericolo, grande, onClick, children }) {
  return (
    <div className="pa-chiamata-comando">
      <button
        type="button"
        onClick={onClick}
        aria-label={etichetta}
        aria-pressed={attivo === undefined ? undefined : !!attivo}
        className={`pa-chiamata-tasto${attivo ? ' is-attivo' : ''}${pericolo ? ' is-pericolo' : ''}${grande ? ' is-grande' : ''}`}
      >
        {children}
      </button>
      <span className="pa-chiamata-etichetta">{etichetta}</span>
    </div>
  );
}

export default function SchermataChiamata({ callManager }) {
  const { t } = useTranslation();
  const audioRef = useRef(null);
  const videoRemotoRef = useRef(null);
  const videoLocaleRef = useRef(null);
  const [vivavoce, setVivavoce] = useState(false);
  const [ridotta, setRidotta] = useState(false);
  const [serveTocco, setServeTocco] = useState(false);
  const [ora, setOra] = useState(Date.now());
  const [erroreVisibile, setErroreVisibile] = useState(false);
  const [puoVivavoce] = useState(vivavoceSupportato);

  const cm = callManager || {};
  const stato = cm.callState || 'idle';
  const arrivo = stato === 'ringing' ? cm.incomingCall : null;
  const inCorso = IN_CORSO.includes(stato);
  const video = !!cm.isVideoCall;
  const nomi = useNomi();  // [palacan-nomiaz3]
  const nome = nomi(arrivo?.fromUsername || cm.peerName) || t('dashboard.call_screen.contact');

  usaSuoniChiamata(arrivo ? 'arrivo' : stato === 'calling' ? 'uscita' : null);
  usaTitoloLampeggiante(arrivo ? `📞 ${nome}` : null);

  // ogni secondo, solo a chiamata collegata: la durata
  useEffect(() => {
    if (stato !== 'connected') return undefined;
    const timer = setInterval(() => setOra(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [stato]);

  // [palacan-chiamate3] diagnostica delle chiamate (solo parole fisse, mai nomi o id): cosa ha visto il telefono e se
  // il blocco di Palacans era attivo. La schermata della chiamata sta SOPRA il blocco (come WhatsApp e Signal): si
  // risponde senza password, le chat restano coperte finche' non la si inserisce.
  useEffect(() => {
    if (stato === 'idle') return;
    let blocco = 'no';
    try { blocco = document.getElementById('blocco-titolo') ? 'si' : 'no'; } catch (_) { /* prove */ }
    const visibile = typeof document !== 'undefined' ? document.visibilityState : '-';
    diagnostica(`[DIAG] chiamata: stato=${stato} blocco_palacans=${blocco} pagina=${visibile}`);
  }, [stato]);

  // una chiamata nuova riparte sempre a schermo intero
  useEffect(() => {
    if (!inCorso) { setRidotta(false); setServeTocco(false); setVivavoce(false); }
  }, [inCorso]);

  // [palacan-qualita1] chiamata ridotta a barra o finestra nascosta: l'altro smette di mandare il video, e riprende al ritorno
  const { guardaVideo } = cm;
  useEffect(() => {
    if (!inCorso || !video || !guardaVideo) return undefined;
    const di = () => guardaVideo(!ridotta && document.visibilityState === 'visible');
    di();
    document.addEventListener('visibilitychange', di);
    return () => document.removeEventListener('visibilitychange', di);
  }, [inCorso, video, ridotta, guardaVideo]);

  const elementoAttivo = useCallback(
    () => (video ? videoRemotoRef.current : audioRef.current),
    [video]
  );

  const avvia = useCallback((el) => {
    if (!el || typeof el.play !== 'function') return;
    try {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.then(() => setServeTocco(false)).catch(() => setServeTocco(true));
    } catch (_) {
      setServeTocco(true);
    }
  }, []);

  // flussi collegati agli elementi (anche quando l'elemento compare dopo il flusso)
  useEffect(() => {
    const el = elementoAttivo();
    if (!el) return;
    const flusso = cm.remoteStream || null;
    if (el.srcObject !== flusso) el.srcObject = flusso;
    if (flusso) { registraLettore(el); avvia(el); }
  }, [cm.remoteStream, stato, ridotta, elementoAttivo, avvia]);

  useEffect(() => {
    const el = videoLocaleRef.current;
    if (el && el.srcObject !== (cm.localStream || null)) el.srcObject = cm.localStream || null;
    if (el && cm.localStream) registraLettore(el);  // [palacan-audio1]
  }, [cm.localStream, stato, ridotta, cm.cameraOff]);

  // uscita audio di default: auricolare nelle chiamate vocali, vivavoce nelle videochiamate (dove si puo' scegliere)
  useEffect(() => {
    const el = elementoAttivo();
    if (!puoVivavoce || !cm.remoteStream || !el) return;
    (async () => {
      try {
        const scelta = await trovaUscitaAudio(video, el);
        if (scelta) {
          await el.setSinkId(scelta.deviceId);
          setVivavoce(video);
        }
      } catch (_) { /* il telefono non espone le uscite: nessun effetto */ }
    })();
  }, [puoVivavoce, cm.remoteStream, video, elementoAttivo]);

  useEffect(() => {
    if (!cm.errorMessage) { setErroreVisibile(false); return undefined; }
    setErroreVisibile(true);
    const timer = setTimeout(() => setErroreVisibile(false), 4000);
    return () => clearTimeout(timer);
  }, [cm.errorMessage]);

  const cambiaVivavoce = async () => {
    const el = elementoAttivo();
    if (!puoVivavoce || !el) return;
    try {
      const scelta = await trovaUscitaAudio(!vivavoce, el);
      if (scelta) {
        await el.setSinkId(scelta.deviceId);
        setVivavoce(!vivavoce);
      }
    } catch (_) {}
  };

  if (!callManager || typeof document === 'undefined') return null;

  const statoTesto = {
    calling: t(cm.squilla ? 'dashboard.call_screen.ringing_there' : 'dashboard.call_screen.calling'),  // [palacan-chiamate5]
    connecting: t('dashboard.call_screen.connecting'),
    reconnecting: t('dashboard.call_screen.reconnecting'),
    connected: cm.connectedAt ? durata(ora - cm.connectedAt) : t('dashboard.call_screen.in_call'),
  }[stato] || '';

  const audioNascosto = !video && <audio ref={audioRef} autoPlay playsInline />;

  const tocco = serveTocco && (
    <button type="button" className="pa-chiamata-tocco" onClick={() => avvia(elementoAttivo())}>
      <Volume2 size={16} /> {t('dashboard.call_screen.tap_audio')}
    </button>
  );

  const comandi = (
    <div className="pa-chiamata-comandi">
      <Pulsante etichetta={cm.muted ? t('dashboard.call_screen.unmute') : t('dashboard.call_screen.mute')} attivo={cm.muted} onClick={() => cm.toggleMute?.()}>
        {cm.muted ? <MicOff size={24} /> : <Mic size={24} />}
      </Pulsante>
      {video && (
        <Pulsante etichetta={cm.cameraOff ? t('dashboard.call_screen.camera_on') : t('dashboard.call_screen.camera_off')} attivo={cm.cameraOff} onClick={() => cm.toggleCamera?.()}>
          {cm.cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
        </Pulsante>
      )}
      {video && cm.canSwitchCamera && (
        <Pulsante etichetta={t('dashboard.call_screen.switch_camera')} onClick={() => cm.switchCamera?.()}>
          <SwitchCamera size={24} />
        </Pulsante>
      )}
      {puoVivavoce && (
        <Pulsante etichetta={vivavoce ? t('dashboard.call_screen.speaker_on') : t('dashboard.call_screen.speaker_off')} attivo={vivavoce} onClick={cambiaVivavoce}>
          {vivavoce ? <Volume2 size={24} /> : <Ear size={24} />}
        </Pulsante>
      )}
      <Pulsante etichetta={t('dashboard.call_screen.end_call')} pericolo onClick={() => cm.endCall?.()}>
        <PhoneOff size={24} />
      </Pulsante>
    </div>
  );

  let contenuto = null;

  if (arrivo) {
    contenuto = (
      <div className="pa-chiamata" role="dialog" aria-modal="true" aria-label={arrivo.isVideo ? t('dashboard.call_screen.incoming_video') : t('dashboard.call_screen.incoming_voice')}>
        <p className="pa-chiamata-cifrata"><Lock size={12} /> {t('dashboard.call_screen.encrypted')}</p>
        <div className="pa-chiamata-centro">
          <div className="pa-chiamata-avatar is-squilla" aria-hidden="true">{iniziale(nome)}</div>
          <p className="pa-chiamata-nome">{nome}</p>
          <p className="pa-chiamata-stato">{arrivo.isVideo ? t('dashboard.call_screen.incoming_video') : t('dashboard.call_screen.incoming_voice')}</p>
        </div>
        <div className="pa-chiamata-comandi is-arrivo">
          <Pulsante etichetta={t('dashboard.call_screen.reject')} pericolo grande onClick={() => cm.rejectCall?.()}>
            <PhoneOff size={28} />
          </Pulsante>
          <Pulsante etichetta={t('dashboard.call_screen.answer')} grande attivo onClick={() => cm.acceptCall?.()}>
            {arrivo.isVideo ? <Video size={28} /> : <Phone size={28} />}
          </Pulsante>
        </div>
      </div>
    );
  } else if (inCorso && ridotta) {
    contenuto = (
      <>
        {audioNascosto}
        <button type="button" className="pa-chiamata-barra" onClick={() => setRidotta(false)} aria-label={t('dashboard.call_screen.back_to_call')}>
          <span className="pa-chiamata-punto" aria-hidden="true" />
          <span className="pa-chiamata-barra-nome">{nome}</span>
          <span className="pa-chiamata-barra-stato">{statoTesto}</span>
        </button>
        {video && <video ref={videoRemotoRef} autoPlay playsInline className="pa-chiamata-nascosto" />}
      </>
    );
  } else if (inCorso) {
    const remotoPronto = video && cm.remoteStream && stato !== 'calling';
    contenuto = (
      <div className={`pa-chiamata${video ? ' is-video' : ''}`} role="dialog" aria-modal="true" aria-label={nome}>
        {audioNascosto}
        {video && (
          <video ref={videoRemotoRef} autoPlay playsInline className={`pa-chiamata-remoto${remotoPronto ? '' : ' is-vuoto'}`} />
        )}
        <div className="pa-chiamata-alto">
          <button type="button" className="pa-chiamata-riduci" onClick={() => setRidotta(true)} aria-label={t('dashboard.call_screen.minimize')}>
            <ChevronDown size={22} />
          </button>
          {/* [palacan-vocevideo1] detto com'e': la nostra cifratura c'e' solo se la sanno fare tutti e due i dispositivi */}
          <p className="pa-chiamata-cifrata"><Lock size={12} aria-hidden="true" /> <span>{t(cm.protezione ? `dashboard.call_screen.encrypted_${cm.protezione === 'forte' ? 'strong' : 'base'}` : 'dashboard.call_screen.encrypted')}</span></p>
          <span className="pa-chiamata-spazio" />
        </div>
        {(!video || !remotoPronto) ? (
          <div className="pa-chiamata-centro">
            <div className={`pa-chiamata-avatar${stato === 'calling' ? ' is-squilla' : ''}`} aria-hidden="true">{iniziale(nome)}</div>
            <p className="pa-chiamata-nome">{nome}</p>
            <p className={`pa-chiamata-stato${stato === 'reconnecting' ? ' is-avviso' : ''}`} aria-live="polite">{statoTesto}</p>
          </div>
        ) : (
          <div className="pa-chiamata-intestazione">
            <p className="pa-chiamata-nome is-piccolo">{nome}</p>
            <p className={`pa-chiamata-stato${stato === 'reconnecting' ? ' is-avviso' : ''}`} aria-live="polite">{statoTesto}</p>
          </div>
        )}
        {video && (
          <video
            ref={videoLocaleRef}
            autoPlay
            playsInline
            muted
            className={`pa-chiamata-locale${cm.facingMode === 'user' ? ' is-specchio' : ''}${cm.cameraOff ? ' is-spenta' : ''}`}
          />
        )}
        {tocco}
        {comandi}
      </div>
    );
  }

  const errore = erroreVisibile && cm.errorMessage && stato === 'idle' && (
    <div className="pa-chiamata-errore" role="alert">{cm.errorMessage}</div>
  );

  if (!contenuto && !errore) return null;
  return createPortal(<>{contenuto}{errore}</>, document.body);
}
