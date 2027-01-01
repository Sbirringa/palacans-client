// src/callManager.js
//
// Fase 1 del piano chiamate (voce 1:1): logica WebRTC vera. Gestisce
// RTCPeerConnection, microfono, scambio SDP/ICE via signalCall
// (backend/routes/calls.py -> POST /calls/signal). Nessun dato media
// passa MAI dal server: solo i metadati di segnalazione (offerta/
// risposta SDP, candidati ICE). Il flusso audio vero e' peer-to-peer
// diretto tra i due browser, gia' cifrato da WebRTC stesso (DTLS-SRTP,
// obbligatorio nello standard) - coerente con l'approccio zero-knowledge
// del resto dell'app.
//
// [palacan-l4e] Offerta, risposta e candidati ICE partono SOLO cifrati end-to-end con la chiave Megolm della chat
// (cifraSegnale, da App.jsx; utils/segnaliChiamata.js): il server non vede SDP, impronte DTLS, indirizzi ne' il tipo
// di chiamata, e non puo' sostituirli. Senza cifratura non parte niente. Rifiuto e fine restano senza dati.
//
// [palacan-vocevideo1] Voce e video hanno anche la NOSTRA cifratura, sopra quella del browser: chiave nuova per ogni chiamata, scambiata
// nell'invito e nella risposta cifrati (ML-KEM-768, utils/chiaveChiamata.js) e applicata a ogni pezzo in un worker
// (utils/cifraFotogrammi.js). Se uno dei due dispositivi non sa farlo resta quella del browser, e la schermata lo dice.
//
// [palacan-chiamate1] Chiamate affidabili come in Signal/WhatsApp:
//   - stati: idle | calling (squilla dall'altra parte) | ringing (squilla qui) | connecting | connected | reconnecting;
//     "connected" solo quando audio e video passano davvero (prima: appena si toccava "rispondi");
//   - squillo con un tempo massimo (TEMPO_SQUILLO_MS): niente piu' "Chiamata in corso..." per sempre;
//   - un'interruzione breve della rete (cambio wifi/4G) non chiude la chiamata: si aspetta TEMPO_RIPRESA_MS;
//   - mai un server STUN di Google: senza il server TURN di Palacans la chiamata non puo' collegarsi (relay
//     obbligatorio) e lo si dice chiaramente invece di restare appesi;
//   - i segnali valgono solo per la chiamata in corso (stessa chat): un "fine" vecchio o di un'altra chat non chiude
//     la chiamata attiva;
//   - piu' dispositivi: quando si risponde o si rifiuta su uno, gli altri smettono di squillare (segnale "fine" a se
//     stessi con il segno del dispositivo, nessun dato della chiamata);
//   - videocamera spenta/accesa, fotocamera anteriore/posteriore, video 720p, audio con cancellazione dell'eco;
//   - messaggi di errore nelle 5 lingue (errorCode + errorMessage tradotto);
//   - registro chiamate senza doppioni: ogni chiamata la registra UN solo lato. Rifiutata: chi rifiuta. Collegata e
//     chiusa a mano: chi chiude. Persa, mai collegata o caduta la rete: chi ha chiamato.

import { useState, useRef, useEffect, useCallback } from 'react';
import * as apiService from './apiService';
import { inizioCattura, staccaAudio, zittisci } from './utils/audioCondiviso';  // [palacan-audio1]
import i18n from './i18n';

// [palacan-ios1] stato della chiamata leggibile fuori dall'hook: con una chiamata in corso (o che squilla) App non chiude
// il canale di presenza quando l'app va in sottofondo (servono i segnali della chiamata).
let statoChiamataCorrente = 'idle';
export function chiamataAttiva() {
  return statoChiamataCorrente !== 'idle';
}
import { chiaveRecapitoDi } from './utils/recapito';  // [palacan-chiamate2]
import { concludi, invitoValido, nuovoInvito, rispondi } from './utils/chiaveChiamata';  // [palacan-vocevideo1]
import { PROTEZIONE, creaMediaProtetta, formatoCifrabile, saCifrare } from './utils/mediaProtetta';
import { creaVista, descrizioneBuona, limitaInvio, preferisciVoceSicura, sorvegliaVideo } from './utils/qualitaChiamata';  // [palacan-qualita1]

export const TEMPO_SQUILLO_MS = 45 * 1000;          // chi chiama: poi "nessuna risposta"
export const TEMPO_SQUILLO_ARRIVO_MS = 60 * 1000;   // chi riceve: rete di sicurezza se il "fine" non arriva
export const TEMPO_COLLEGAMENTO_MS = 30 * 1000;     // da "rispondi" a voce che passa
export const TEMPO_RIPRESA_MS = 15 * 1000;          // rete caduta: si prova a riprendere, poi si chiude  [palacan-riconn1] 15 s
export const RIPETI_INVITO_MS = 4 * 1000;          // [palacan-chiamate2] l'altro non e' collegato: si ripete l'invito
export const RIPETIZIONI_SICURE = 3;                 // [palacan-chiamate5] arrivato al telefono ma nessun "sta squillando": si ripete ancora
export const ATTESA_RIAVVIO_MS = 1500;              // [palacan-riconn1] dopo 1,5 s ancora giu': nuovo percorso di rete (ICE restart)
export const VALIDITA_ICE_MS = 30 * 60 * 1000;      // [palacan-turn1] le credenziali TURN scadono: si richiedono dopo 30 minuti
const STATI_OCCUPATO = ['calling', 'connecting', 'connected', 'reconnecting'];

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const vincoliVideo = (verso = 'user') => ({
  facingMode: verso,
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 24, max: 30 },
});

// [palacan-errori1] video piu' fluido e nitido: H264 per primo (codifica hardware su iPhone e su molti telefoni),
// traccia segnata "movimento" (in caso di poca banda si abbassa la definizione, non i fotogrammi). Quanta banda usare
// lo decide utils/qualitaChiamata.js. Ogni passo e' facoltativo: se il browser non lo sa fare, si va avanti come prima.
export function preferisciH264(pc) {
  try {
    const capacita = typeof RTCRtpSender !== 'undefined' && RTCRtpSender.getCapabilities ? RTCRtpSender.getCapabilities('video') : null;
    if (!capacita || typeof pc.getTransceivers !== 'function') return;
    const h264 = capacita.codecs.filter((c) => /h264/i.test(c.mimeType));
    if (!h264.length && !saCifrare()) return;
    const ordine = [...h264, ...capacita.codecs.filter((c) => !/h264/i.test(c.mimeType) && (!saCifrare() || formatoCifrabile(c.mimeType)))];  // [palacan-vocevideo1]
    for (const tr of pc.getTransceivers()) {
      const video = (tr.sender && tr.sender.track && tr.sender.track.kind === 'video') || (tr.receiver && tr.receiver.track && tr.receiver.track.kind === 'video');
      if (video && typeof tr.setCodecPreferences === 'function') tr.setCodecPreferences(ordine);
    }
  } catch (_) { /* il browser sceglie da solo */ }
}

// Solo server TURN di Palacans: con iceTransportPolicy 'relay' uno STUN da solo non basta mai a collegarsi.
export function soloTurn(servers) {
  const lista = Array.isArray(servers) ? servers : [];
  return lista.some((s) => {
    const urls = Array.isArray(s?.urls) ? s.urls : [s?.urls];
    return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
  }) ? lista : null;
}

const stessaStanza = (a, b) => a != null && b != null && String(a) === String(b);
// [palacan-chiamate5] di quale chiamata e' un'offerta: il numero di sessione resta lo stesso anche quando si ripete con altri candidati
const superata = () => new Error('chiamata gia\' chiusa');
export const segnoOfferta = (offerta) => /^o=\S+ (\d+)/m.exec(offerta?.sdp || '')?.[1] || offerta?.sdp || null;
// segno di questo dispositivo (scheda): serve solo a riconoscere i propri segnali "risposto altrove"
const SEGNO_DISPOSITIVO = Math.random().toString(36).slice(2, 10);

export function useCallManager({ authToken, callSignalEvent, onCallEnded, cifraSegnale, io, preparaCifratura }) {  // [palacan-ios1] preparaCifratura
  /* ── nuovo (registro chiamate): traccia quando la chiamata si e'
     davvero connessa, per calcolare la durata all'esito. */
  const callConnectedAtRef = useRef(null);
  const onCallEndedRef = useRef(onCallEnded);
  onCallEndedRef.current = onCallEnded;
  const cifraSegnaleRef = useRef(cifraSegnale);  // [palacan-l4e]
  cifraSegnaleRef.current = cifraSegnale;
  const preparaCifraturaRef = useRef(preparaCifratura);  // [palacan-ios1] chiave della chat condivisa in anticipo
  preparaCifraturaRef.current = preparaCifratura;
  const ioRef = useRef(io);
  ioRef.current = io;
  const [callState, setCallStateVero] = useState('idle');
  const callStateRef = useRef('idle');
  const setCallState = useCallback((s) => { callStateRef.current = s; statoChiamataCorrente = s; setCallStateVero(s); }, []);  // [palacan-ios1] statoChiamataCorrente
  const [incomingCall, setIncomingCallVero] = useState(null); // {roomId, fromUserId, fromUsername, offer, isVideo}
  const incomingCallRef = useRef(null);
  const setIncomingCall = useCallback((c) => { incomingCallRef.current = c; setIncomingCallVero(c); }, []);
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const isVideoCallRef = useRef(false);
  const [isVideoCall, setIsVideoCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [connectedAt, setConnectedAt] = useState(null);
  const [peerName, setPeerName] = useState(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const roomIdRef = useRef(null);
  const targetUserIdRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const pendingRoomRef = useRef(null); // di quale chat sono i candidati in attesa (possono arrivare prima dell'invito)
  const remoteDescriptionSetRef = useRef(false);
  const iceServersRef = useRef(null);
  const iceServersPresiRef = useRef(0);  // [palacan-turn1] quando sono arrivate le credenziali TURN
  const fermaSorvegliaRef = useRef(null);  // [palacan-qualita1]
  const vistaRef = useRef(null);           // [palacan-qualita1] "sto guardando / non sto guardando"
  const guardoRef = useRef(true);
  const [squilla, setSquilla] = useState(false);  // [palacan-chiamate5] l'altro dispositivo ha detto "sto squillando"
  const squillaRef = useRef(false);
  const tentativoRef = useRef(0);  // [palacan-chiamate5] cambia a ogni chiusura: una preparazione rimasta indietro si ferma da sola
  const offertaAccettataRef = useRef(null);  // [palacan-chiamate5] di quale offerta e' la chiamata in corso (solo chi risponde)
  const prontiRef = useRef(null);          // [palacan-qualita1] preparati mentre squilla: { pc, media } (promesse)
  const mediaRef = useRef(null);          // [palacan-vocevideo1] la nostra cifratura di voce e video per questa chiamata
  const invitoMediaRef = useRef(null);    // chi chiama: il segreto usa e getta, fino alla risposta
  const [protezione, setProtezione] = useState(null);  // null finche' non si sa, poi 'forte' o 'base'
  const timerSquilloRef = useRef(null);
  const timerCollegamentoRef = useRef(null);
  const timerRipresaRef = useRef(null);
  const timerInvitoRef = useRef(null);  // [palacan-chiamate2] invito ripetuto mentre l'altro ha l'app chiusa
  const recapitoChiamataRef = useRef(null);  // [palacan-chiamate2] chiave di recapito di chi chiamiamo (sveglia push)
  // [palacan-chiamate2] opzioni del segnale con la chiave di recapito, solo se la conosciamo (altrimenti nessun argomento)
  const conRecapito = () => (recapitoChiamataRef.current ? [{ recapito: recapitoChiamataRef.current }] : []);
  const nomeContattoRef = useRef(null);
  const sonoChiamanteRef = useRef(false);
  const riavvioInCorsoRef = useRef(false);  // [palacan-riconn1] nuova offerta in preparazione
  const candidatiInUscitaRef = useRef([]);   // [palacan-riconn1] candidati nati prima che la nuova offerta parta

  const segnalaErrore = useCallback((codice) => {
    setErrorCode(codice);
    setErrorMessage(codice ? i18n.t(`dashboard.call_screen.err_${codice}`) : null);
  }, []);

  const fermaTimer = () => {
    for (const r of [timerSquilloRef, timerCollegamentoRef, timerRipresaRef, timerInvitoRef]) {  // [palacan-chiamate2] timerInvitoRef
      if (r.current) clearTimeout(r.current);
      r.current = null;
    }
  };

  const ensureIceServers = useCallback(async () => {
    if (iceServersRef.current && Date.now() - iceServersPresiRef.current < VALIDITA_ICE_MS) return iceServersRef.current;  // [palacan-turn1]
    let servers = null;
    try {
      servers = soloTurn(await apiService.getIceServers(authToken));
    } catch (e) {
      console.error('Errore recupero ICE servers:', e);
    }
    // [palacan-chiamate1] niente ripiego su STUN pubblici (Google): con il relay obbligatorio non collegherebbero mai,
    // e il telefono contatterebbe un server esterno. Non si ricorda il fallimento: si riprova alla chiamata dopo.
    if (!servers) {
      const errore = new Error('server TURN non disponibile');
      errore.palacanRete = true;
      throw errore;
    }
    iceServersRef.current = servers;
    iceServersPresiRef.current = Date.now();
    return servers;
  }, [authToken]);

  const reportCallEnded = (outcome) => {
    zittisci();  // [palacan-audio1]
    if (!onCallEndedRef.current || !roomIdRef.current) return;
    const durationSeconds = callConnectedAtRef.current
      ? Math.round((Date.now() - callConnectedAtRef.current) / 1000)
      : 0;
    try {
      onCallEndedRef.current({
        roomId: roomIdRef.current,
        targetUserId: targetUserIdRef.current,
        isVideo: isVideoCallRef.current,
        outcome,
        durationSeconds,
      });
    } catch (e) {
      console.error('Errore segnalazione fine chiamata (registro):', e);
    }
  };

  const fineCatturaRef = useRef(null);  // [palacan-audio1]
  const buttaPronti = () => {  // [palacan-qualita1] rifiutata, finita o mai usati
    const p = prontiRef.current;
    prontiRef.current = null;
    p?.pc.then((c) => c?.close()).catch(() => {});
    p?.media.then((m) => m?.chiudi()).catch(() => {});
  };

  const cleanup = useCallback(() => {
    staccaAudio();  // [palacan-audio1] per primi i lettori, poi il microfono, poi la connessione: a rovescio l'iPhone restava a ripetere l'ultimo suono
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    tentativoRef.current += 1;  // [palacan-chiamate5]
    buttaPronti();
    vistaRef.current = null;
    guardoRef.current = true;
    squillaRef.current = false;  // [palacan-chiamate5]
    setSquilla(false);
    offertaAccettataRef.current = null;
    fermaTimer();
    if (pcRef.current) {
      /* ── fix secondo doppione nel registro chiamate: chiudere la
         connessione con .close() fa scattare in automatico
         onconnectionstatechange con stato 'closed' - che a sua volta
         richiamava di nuovo reportCallEnded. Disattivando l'handler PRIMA di
         chiudere, la chiusura volontaria non genera piu' una seconda
         registrazione automatica. */
      try { pcRef.current.onconnectionstatechange = null; } catch (_) {}
      try { pcRef.current.close(); } catch (_) {}
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    fineCatturaRef.current?.();  // [palacan-audio1]
    fineCatturaRef.current = null;
    pendingIceCandidatesRef.current = [];
    pendingRoomRef.current = null;
    fermaSorvegliaRef.current?.();  // [palacan-qualita1]
    fermaSorvegliaRef.current = null;
    mediaRef.current?.chiudi();  // [palacan-vocevideo1] le chiavi spariscono con la chiamata
    mediaRef.current = null;
    invitoMediaRef.current = null;
    setProtezione(null);
    iceServersRef.current = null;  // [palacan-inoltro1] credenziale nuova per ogni chiamata: due chiamate non si collegano tra loro
    remoteDescriptionSetRef.current = false;
    riavvioInCorsoRef.current = false;  // [palacan-riconn1]
    candidatiInUscitaRef.current = [];
    roomIdRef.current = null;
    targetUserIdRef.current = null;
    isVideoCallRef.current = false;
    sonoChiamanteRef.current = false;
    setIsVideoCall(false);
    callConnectedAtRef.current = null;
    setConnectedAt(null);
    setMuted(false);
    setCameraOff(false);
    setFacingMode('user');
    setCanSwitchCamera(false);
    setPeerName(null);
    setRemoteStream(null);
    setLocalStream(null);
    setIncomingCall(null);
    setCallState('idle');
  }, [setCallState, setIncomingCall]);

  // [palacan-l4e] offerta, risposta e candidati: solo cifrati end-to-end, mai un ripiego in chiaro
  const inviaCifrato = useCallback(async (roomId, targetUserId, tipo, dati, opzioni = null) => {  // [palacan-chiamate2] opzioni
    const cifra = cifraSegnaleRef.current;
    let busta = null;
    try {
      busta = typeof cifra === 'function' ? await cifra(roomId, tipo, dati) : null;
    } catch (e) {
      console.error('[L4e] cifratura del segnale di chiamata non riuscita:', e);
    }
    if (!busta || typeof busta !== 'object' || typeof busta.ciphertext !== 'string' || !busta.ciphertext) {
      const errore = new Error('segnale di chiamata non cifrato: non parte');
      errore.palacanCifratura = true;
      throw errore;
    }
    return apiService.signalCall(roomId, targetUserId, tipo, busta, authToken, ...(opzioni ? [opzioni] : []));
  }, [authToken]);

  // [palacan-chiamate1] agli ALTRI nostri dispositivi: "ho gia' risposto/rifiutato qui", smettete di squillare.
  // Nessun dato della chiamata: solo il segno casuale di questo dispositivo, per non chiudere la chiamata appena presa.
  const avvisaAltriDispositivi = useCallback((roomId) => {
    const me = ioRef.current || {};
    const destinatario = me.id ? String(me.id) : (me.username ? `nome:${me.username}` : null);
    if (!roomId || !destinatario) return;
    Promise.resolve()
      .then(() => apiService.signalCall(roomId, destinatario, 'end', { altrove: SEGNO_DISPOSITIVO }, authToken))
      .catch(() => {});
  }, [authToken]);

  // errore o rete caduta: registra solo chi ha chiamato (l'altro lato vede la stessa voce, niente doppioni)
  const chiudiPerErrore = useCallback((codice, esito) => {
    if (sonoChiamanteRef.current) reportCallEnded(esito || (callConnectedAtRef.current ? 'answered' : 'missed'));
    segnalaErrore(codice);
    cleanup();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanup, segnalaErrore]);

  const segnaCollegata = useCallback(() => {
    if (timerCollegamentoRef.current) { clearTimeout(timerCollegamentoRef.current); timerCollegamentoRef.current = null; }
    if (timerRipresaRef.current) { clearTimeout(timerRipresaRef.current); timerRipresaRef.current = null; }
    if (!callConnectedAtRef.current) {
      callConnectedAtRef.current = Date.now();
      setConnectedAt(callConnectedAtRef.current);
    }
    setCallState('connected');
  }, [setCallState]);

  const avviaTimerCollegamento = useCallback(() => {
    if (timerCollegamentoRef.current) clearTimeout(timerCollegamentoRef.current);
    timerCollegamentoRef.current = setTimeout(() => {
      timerCollegamentoRef.current = null;
      if (callConnectedAtRef.current || !pcRef.current) return;
      const roomId = roomIdRef.current;
      const target = targetUserIdRef.current;
      if (roomId && target) apiService.signalCall(roomId, target, 'end', null, authToken).catch(() => {});
      chiudiPerErrore('connessione', 'missed');
    }, TEMPO_COLLEGAMENTO_MS);
  }, [authToken, chiudiPerErrore]);

  const createPeerConnection = useCallback(async () => {
    const tentativo = tentativoRef.current;  // [palacan-chiamate5]
    const iceServers = await ensureIceServers();
    const pronto = await prontiRef.current?.pc;  // [palacan-qualita1]
    if (prontiRef.current) prontiRef.current.pc = Promise.resolve(null);
    /* FIX (privacy): iceTransportPolicy: 'relay' forza OGNI candidato ICE
       a passare dal server TURN, mai una connessione diretta P2P - senza
       questo, WebRTC di default preferisce la connessione diretta, che
       rivela l'indirizzo IP reale di entrambi i partecipanti l'uno all'altro. */
    const pc = pronto || new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' });
    if (tentativo !== tentativoRef.current) { pc.close(); throw superata(); }  // [palacan-chiamate5]

    pc.onicecandidate = (event) => {
      if (event.candidate && roomIdRef.current && targetUserIdRef.current) {
        // [palacan-riconn1] durante il cambio di rete i candidati nuovi partono DOPO la nuova offerta (prima l'altro
        // dispositivo non saprebbe a quale percorso appartengono)
        if (riavvioInCorsoRef.current) {
          candidatiInUscitaRef.current.push(event.candidate.toJSON());
          return;
        }
        inviaCifrato(roomIdRef.current, targetUserIdRef.current, 'ice_candidate', event.candidate.toJSON())  // [palacan-l4e]
          .catch((e) => console.error('Errore invio candidato ICE:', e));
      }
    };

    pc.ontrack = (event) => {
      mediaRef.current?.arrivo(event.receiver);  // [palacan-vocevideo1] prima di mostrare o far sentire qualcosa
      setRemoteStream(event.streams[0]);
    };

    // [palacan-riconn1] cambio di rete (wifi -> 4G): chi ha chiamato prepara un nuovo percorso (ICE restart) e lo manda
    // cifrato come 'offer'; l'altro risponde con 'sdp_answer'. Solo chi ha chiamato, cosi' non si incrociano due offerte.
    const riavviaIce = async () => {
      if (!sonoChiamanteRef.current || pcRef.current !== pc || riavvioInCorsoRef.current) return;
      if (pc.connectionState === 'connected' || pc.signalingState !== 'stable') return;
      riavvioInCorsoRef.current = true;
      candidatiInUscitaRef.current = [];
      try {
        const offerta = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offerta);
        await inviaCifrato(roomIdRef.current, targetUserIdRef.current, 'offer', { sdp: offerta });
      } catch (e) {
        console.error('Errore nuovo percorso di rete (ICE restart):', e);
      } finally {
        riavvioInCorsoRef.current = false;
        const inAttesa = candidatiInUscitaRef.current;
        candidatiInUscitaRef.current = [];
        for (const c of inAttesa) {
          if (pcRef.current !== pc) break;
          inviaCifrato(roomIdRef.current, targetUserIdRef.current, 'ice_candidate', c).catch(() => {});
        }
      }
    };

    const aspettaRipresa = () => {
      setCallState('reconnecting');
      if (timerRipresaRef.current) return;
      timerRipresaRef.current = setTimeout(() => {
        timerRipresaRef.current = null;
        if (pcRef.current !== pc || pc.connectionState === 'connected') return;
        const roomId = roomIdRef.current;
        const target = targetUserIdRef.current;
        if (roomId && target) apiService.signalCall(roomId, target, 'end', null, authToken).catch(() => {});
        chiudiPerErrore('persa', 'answered');
      }, TEMPO_RIPRESA_MS);
    };

    pc.onconnectionstatechange = () => {
      const stato = pc.connectionState;
      if (pcRef.current !== pc) return;
      if (stato === 'connected') {
        segnaCollegata();
        if (isVideoCallRef.current && !fermaSorvegliaRef.current) fermaSorvegliaRef.current = sorvegliaVideo(pc);  // [palacan-qualita1]
      } else if (stato === 'disconnected') {
        // [palacan-chiamate1] spesso e' solo un attimo (cambio di rete, ascensore): si aspetta prima di chiudere
        if (!callConnectedAtRef.current) return;
        aspettaRipresa();
        // [palacan-riconn1] ancora giu' dopo un attimo: nuovo percorso di rete
        setTimeout(() => {
          if (pcRef.current === pc && pc.connectionState !== 'connected') riavviaIce();
        }, ATTESA_RIAVVIO_MS);
      } else if (stato === 'failed' && callConnectedAtRef.current) {
        // [palacan-riconn1] era collegata: non si chiude subito, si prova un percorso nuovo entro TEMPO_RIPRESA_MS
        aspettaRipresa();
        riavviaIce();
      } else if (stato === 'failed' || stato === 'closed') {
        const roomId = roomIdRef.current;
        const target = targetUserIdRef.current;
        if (roomId && target) apiService.signalCall(roomId, target, 'end', null, authToken).catch(() => {});
        chiudiPerErrore(callConnectedAtRef.current ? 'persa' : 'connessione');
      }
    };

    pcRef.current = pc;
    return pc;
  }, [authToken, ensureIceServers, inviaCifrato, segnaCollegata, chiudiPerErrore, setCallState]);

  const controllaPiuFotocamere = useCallback(async () => {
    try {
      const dispositivi = await navigator.mediaDevices.enumerateDevices();
      setCanSwitchCamera(dispositivi.filter((d) => d.kind === 'videoinput').length > 1);
    } catch (_) {
      setCanSwitchCamera(false);
    }
  }, []);

  const prendiMicrofonoEVideo = useCallback(async (isVideo) => {
    const tentativo = tentativoRef.current;
    fineCatturaRef.current ||= inizioCattura();  // [palacan-audio1]
    const stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: isVideo ? vincoliVideo('user') : false });
    if (tentativo !== tentativoRef.current) {  // [palacan-chiamate5] chiusa mentre si chiedeva il permesso: microfono e fotocamera si spengono
      stream.getTracks().forEach((t) => t.stop());
      throw superata();
    }
    localStreamRef.current = stream;
    setLocalStream(stream);
    if (isVideo) controllaPiuFotocamere();
    return stream;
  }, [controllaPiuFotocamere]);

  // [palacan-chiamate1] il nome del contatto da mostrare mentre squilla (lo passa la chat prima di startCall)
  const impostaContatto = useCallback((nome) => {
    nomeContattoRef.current = nome ? String(nome) : null;
  }, []);

  const startCall = useCallback(
    async (roomId, targetUserId, isVideo = false) => {
      if (callStateRef.current !== 'idle') return;
      const tentativo = tentativoRef.current;  // [palacan-chiamate5]
      try {
        segnalaErrore(null);
        roomIdRef.current = roomId;
        targetUserIdRef.current = targetUserId;
        sonoChiamanteRef.current = true;
        isVideoCallRef.current = isVideo;
        setIsVideoCall(isVideo);
        setPeerName(nomeContattoRef.current);
        recapitoChiamataRef.current = chiaveRecapitoDi(nomeContattoRef.current);  // [palacan-chiamate2]
        nomeContattoRef.current = null;
        setCallState('calling');

        /* [palacan-ios1] la chiamata arrivava all'altro dopo qualche secondo: microfono, server TURN e cifratura
           (condivisione della chiave della chat) andavano uno dopo l'altro. Ora partono insieme. */
        if (preparaCifraturaRef.current) Promise.resolve().then(() => preparaCifraturaRef.current(roomId)).catch(() => {});
        const [esitoMicrofono, esitoCollegamento, esitoMedia] = await Promise.allSettled([prendiMicrofonoEVideo(isVideo), createPeerConnection(), saCifrare() ? creaMediaProtetta() : null]);
        if (esitoMicrofono.status === 'rejected' || esitoCollegamento.status === 'rejected') esitoMedia.value?.chiudi();  // [palacan-vocevideo1]
        if (esitoMicrofono.status === 'rejected') throw esitoMicrofono.reason;
        if (esitoCollegamento.status === 'rejected') throw esitoCollegamento.reason;
        const stream = esitoMicrofono.value;
        const pc = esitoCollegamento.value;
        stream.getTracks().forEach((track) => {
          if (track.kind === 'video') { try { track.contentHint = 'motion'; } catch (_) { /* facoltativo */ } }  // [palacan-errori1]
          pc.addTrack(track, stream);
        });
        const protetta = esitoMedia.value || null;  // [palacan-vocevideo1] null: questo browser non sa farlo
        if (pcRef.current !== pc) { protetta?.chiudi(); return; }  // chiusa nel frattempo
        if (protetta) {
          invitoMediaRef.current = nuovoInvito(ioRef.current?.username);
          mediaRef.current = protetta;
          protetta.invii(pc);
        }
        const media = invitoMediaRef.current ? { media: invitoMediaRef.current.invito } : {};
        preferisciH264(pc);  // [palacan-errori1]
        preferisciVoceSicura(pc);  // [palacan-qualita1]

        if (isVideo) { vistaRef.current = creaVista(pc); vistaRef.current.apri(); vistaRef.current.guarda(guardoRef.current); }  // [palacan-qualita1]

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        limitaInvio(pc).catch(() => {});  // [palacan-qualita1]

        const inviteResult = await inviaCifrato(roomId, targetUserId, 'invite', { sdp: offer, video: isVideo, ...media }, ...conRecapito());  // [palacan-l4e] [palacan-chiamate2]

        if (pcRef.current !== pc) return; // chiusa nel frattempo
        /* [palacan-chiamate2] il backend restituisce `delivered`: false se l'altro non ha l'app collegata. Prima si
           chiudeva subito ("irraggiungibile"); ora il server lo sveglia con la notifica "Chiamata in arrivo" e qui si
           continua a squillare, ripetendo l'invito finche' la sua app si apre e lo riceve. Ogni invito ripetuto porta
           la descrizione con i candidati gia' raccolti (quelli mandati mentre era chiusa sono andati persi). */
        let consegnato = !(inviteResult && inviteResult.delivered === false);
        // [palacan-chiamate5] "consegnato" vuol dire solo che il server l'ha mandato: un telefono che cambia rete puo' non averlo
        // mai visto. Si ripete finche' l'altro non dice "sto squillando" (le app vecchie non lo dicono: al massimo 3 volte).
        let sicure = 0;
        const ripeti = () => {
          timerInvitoRef.current = setTimeout(async () => {
            timerInvitoRef.current = null;
            if (squillaRef.current || callStateRef.current !== 'calling' || pcRef.current !== pc) return;
            if (consegnato) sicure += 1;
            try {
              const r = await inviaCifrato(roomId, targetUserId, 'invite', { sdp: pc.localDescription || offer, video: isVideo, ...media }, ...conRecapito());
              if (r && r.delivered !== false) consegnato = true;
            } catch (_) { /* si riprova al giro dopo */ }
            if (!squillaRef.current && sicure < RIPETIZIONI_SICURE && callStateRef.current === 'calling' && pcRef.current === pc) ripeti();
          }, RIPETI_INVITO_MS);
        };
        ripeti();
        timerSquilloRef.current = setTimeout(() => {
          timerSquilloRef.current = null;
          if (callStateRef.current !== 'calling' || pcRef.current !== pc) return;
          apiService.signalCall(roomId, targetUserId, 'end', null, authToken, ...conRecapito()).catch(() => {});
          chiudiPerErrore(consegnato ? 'nessuna_risposta' : 'irraggiungibile', 'missed');  // mai arrivato: irraggiungibile
        }, TEMPO_SQUILLO_MS);
      } catch (e) {
        if (tentativo !== tentativoRef.current) return;  // [palacan-chiamate5] gia' chiusa: non si tocca quella nuova
        console.error('Errore avvio chiamata:', e);
        segnalaErrore(
          e?.palacanCifratura ? 'cifratura'
            : e?.palacanRete ? 'rete'
            : isVideo ? 'permessi_video' : 'permessi_audio'
        );
        cleanup();
      }
    },
    [authToken, createPeerConnection, cleanup, inviaCifrato, prendiMicrofonoEVideo, segnalaErrore, chiudiPerErrore, setCallState]
  );

  const acceptCall = useCallback(async () => {
    const chiamata = incomingCallRef.current;
    if (!chiamata || callStateRef.current !== 'ringing') return;
    const tentativo = tentativoRef.current;  // [palacan-chiamate5]
    try {
      segnalaErrore(null);
      fermaTimer();
      const { roomId, fromUserId, offer, isVideo, media } = chiamata;
      offertaAccettataRef.current = segnoOfferta(offer);  // [palacan-chiamate5]
      roomIdRef.current = roomId;
      targetUserIdRef.current = fromUserId;
      isVideoCallRef.current = !!isVideo;
      setIsVideoCall(!!isVideo);
      setPeerName(chiamata.fromUsername || null);
      setCallState('connecting');
      avvisaAltriDispositivi(roomId);

      const prendiMedia = async () => {  // [palacan-qualita1] quella preparata mentre squillava, oppure una nuova
        const pronta = await prontiRef.current?.media;
        if (prontiRef.current) prontiRef.current.media = Promise.resolve(null);
        return pronta || creaMediaProtetta();
      };
      // [palacan-ios1] microfono e collegamento insieme: la risposta parte prima e chi chiama smette prima di squillare
      const [esitoMicrofono, esitoCollegamento, esitoMedia] = await Promise.allSettled([prendiMicrofonoEVideo(!!isVideo), createPeerConnection(), saCifrare() && invitoValido(media) ? prendiMedia() : null]);
      if (esitoMicrofono.status === 'rejected' || esitoCollegamento.status === 'rejected') esitoMedia.value?.chiudi();  // [palacan-vocevideo1]
      if (esitoMicrofono.status === 'rejected') throw esitoMicrofono.reason;
      if (esitoCollegamento.status === 'rejected') throw esitoCollegamento.reason;
      const stream = esitoMicrofono.value;
      const pc = esitoCollegamento.value;
      stream.getTracks().forEach((track) => {
        if (track.kind === 'video') { try { track.contentHint = 'motion'; } catch (_) { /* facoltativo */ } }  // [palacan-errori1]
        pc.addTrack(track, stream);
      });

      let risposta = {};
      const protetta = esitoMedia.value || null;  // [palacan-vocevideo1]
      if (protetta) {
        const fatto = pcRef.current === pc ? await rispondi({ invito: media, stanza: roomId, io: ioRef.current?.username }) : null;
        if (pcRef.current !== pc) { protetta.chiudi(); return; }  // chiusa nel frattempo
        mediaRef.current = protetta;
        protetta.attiva(fatto.chiavi);
        protetta.invii(pc);
        risposta = { media: fatto.risposta };
      }
      setProtezione(mediaRef.current ? PROTEZIONE.forte : PROTEZIONE.base);

      if (isVideo) { vistaRef.current = creaVista(pc); vistaRef.current.aspetta(); vistaRef.current.guarda(guardoRef.current); }  // [palacan-qualita1]
      await pc.setRemoteDescription(new RTCSessionDescription(descrizioneBuona(offer)));
      remoteDescriptionSetRef.current = true;

      for (const candidate of pendingIceCandidatesRef.current) {
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (_) {}
      }
      pendingIceCandidatesRef.current = [];

      preferisciH264(pc);  // [palacan-errori1]
      preferisciVoceSicura(pc);  // [palacan-qualita1]
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      limitaInvio(pc).catch(() => {});  // [palacan-qualita1]

      await inviaCifrato(roomId, fromUserId, 'answer', { sdp: answer, ...risposta });  // [palacan-l4e]
      setIncomingCall(null);
      // [palacan-chiamate1] "connesso" arriva da onconnectionstatechange, quando la voce passa davvero
      if (pc.connectionState === 'connected') segnaCollegata();
      else avviaTimerCollegamento();
    } catch (e) {
      if (tentativo !== tentativoRef.current) return;  // [palacan-chiamate5]
      console.error('Errore accettazione chiamata:', e);
      segnalaErrore(
        e?.palacanCifratura ? 'cifratura'
          : e?.palacanRete ? 'rete'
          : chiamata?.isVideo ? 'permessi_video' : 'permessi_audio'
      );
      const { roomId, fromUserId } = chiamata;
      apiService.signalCall(roomId, fromUserId, 'end', null, authToken).catch(() => {});
      cleanup();
    }
  }, [authToken, createPeerConnection, cleanup, inviaCifrato, prendiMicrofonoEVideo, segnalaErrore, avvisaAltriDispositivi,
    segnaCollegata, avviaTimerCollegamento, setCallState, setIncomingCall]);

  const acceptCallRef = useRef(null);  // [palacan-chiamate5]
  acceptCallRef.current = acceptCall;

  const rejectCall = useCallback(async () => {
    const chiamata = incomingCallRef.current;
    if (!chiamata) return;
    const { roomId, fromUserId, isVideo } = chiamata;
    fermaTimer();
    buttaPronti();  // [palacan-qualita1]
    setIncomingCall(null);
    setCallState('idle');
    avvisaAltriDispositivi(roomId);
    try {
      await apiService.signalCall(roomId, fromUserId, 'reject', null, authToken);
    } catch (e) {
      console.error('Errore invio rifiuto:', e);
    }
    if (onCallEndedRef.current) {
      try {
        onCallEndedRef.current({
          roomId,
          targetUserId: fromUserId,
          isVideo: !!isVideo,
          outcome: 'rejected',
          durationSeconds: 0,
        });
      } catch (e) {
        console.error('Errore segnalazione rifiuto (registro):', e);
      }
    }
  }, [authToken, avvisaAltriDispositivi, setCallState, setIncomingCall]);

  const endCall = useCallback(async () => {
    const roomId = roomIdRef.current;
    const targetUserId = targetUserIdRef.current;
    const recapito = sonoChiamanteRef.current ? recapitoChiamataRef.current : null;  // [palacan-chiamate2] toglie "Chiamata in arrivo"
    if (!roomId && incomingCallRef.current) {
      await rejectCall();
      return;
    }
    // collegata: registra chi chiude. Mai collegata: registra chi ha chiamato
    if (callConnectedAtRef.current || sonoChiamanteRef.current) reportCallEnded(callConnectedAtRef.current ? 'answered' : 'missed');
    cleanup();
    if (roomId && targetUserId) {
      try {
        await apiService.signalCall(roomId, targetUserId, 'end', null, authToken, ...(recapito ? [{ recapito }] : []));
      } catch (e) {
        console.error('Errore invio fine chiamata:', e);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, cleanup, rejectCall]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return false;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (!audioTrack) return false;
    audioTrack.enabled = !audioTrack.enabled;
    setMuted(!audioTrack.enabled);
    return !audioTrack.enabled;
  }, []);

  const toggleCamera = useCallback(() => {
    const traccia = localStreamRef.current?.getVideoTracks?.()[0];
    if (!traccia) return false;
    traccia.enabled = !traccia.enabled;
    setCameraOff(!traccia.enabled);
    return !traccia.enabled;
  }, []);

  // [palacan-chiamate1] fotocamera anteriore/posteriore: nuova traccia, sostituita senza rinegoziare la chiamata
  const switchCamera = useCallback(async () => {
    const vecchia = localStreamRef.current?.getVideoTracks?.()[0];
    const pc = pcRef.current;
    if (!vecchia || !pc) return;
    const verso = facingMode === 'user' ? 'environment' : 'user';
    try {
      const nuovoFlusso = await navigator.mediaDevices.getUserMedia({ video: vincoliVideo(verso), audio: false });
      const nuova = nuovoFlusso.getVideoTracks()[0];
      nuova.enabled = vecchia.enabled;
      const mittente = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (mittente) await mittente.replaceTrack(nuova);
      const flusso = localStreamRef.current;
      flusso.removeTrack(vecchia);
      vecchia.stop();
      flusso.addTrack(nuova);
      const copia = new MediaStream(flusso.getTracks());
      localStreamRef.current = copia;
      setLocalStream(copia);
      setFacingMode(verso);
    } catch (e) {
      console.error('Errore cambio fotocamera:', e);
    }
  }, [facingMode]);

  useEffect(() => {
    if (!callSignalEvent) return;

    const { signal_type, room_id, from_user_id, from_username, data } = callSignalEvent;
    const stato = callStateRef.current;
    const inArrivo = incomingCallRef.current;
    const stanzaAttiva = roomIdRef.current || inArrivo?.roomId || null;

    if (signal_type === 'invite') {
      // [palacan-chiamate5] "sto squillando": cifrato e senza contenuto; chi chiama smette di ripetere e lo mostra
      const dilloAChiChiama = () => inviaCifrato(room_id, from_user_id, 'ice_candidate', null).catch(() => {});
      const nostra = stanzaAttiva && stessaStanza(stanzaAttiva, room_id);
      if (stato === 'ringing' && nostra) dilloAChiChiama();
      // stessa chiamata gia' in squillo (invito ripetuto): si aggiorna e basta
      if (stato === 'ringing' && inArrivo && stessaStanza(inArrivo.roomId, room_id)) {
        setIncomingCall({ ...inArrivo, offer: data?.sdp, isVideo: !!data?.video, media: data?.media });
        return;
      }
      let rispondiSubito = false;
      if (nostra && stato === 'calling') {
        // [palacan-chiamate5] ci siamo chiamati nello stesso momento: prima si rifiutavano a vicenda. Uno dei due (sempre lo
        // stesso, per nome) lascia la sua e risponde; l'altro continua. La fotocamera non si accende mai da sola.
        const nomeDi = (v) => String(v || '').trim().toLowerCase();
        if (nomeDi(ioRef.current?.username) < nomeDi(from_username)) return;
        rispondiSubito = !data?.video || isVideoCallRef.current;
        const suoi = pendingIceCandidatesRef.current;  // i suoi candidati possono essere arrivati prima dell'invito
        cleanup();
        pendingIceCandidatesRef.current = suoi;
        pendingRoomRef.current = room_id;
      } else if (nostra && stato !== 'idle' && stato !== 'ringing') {
        // la stessa chiamata ripetuta si ignora; un'offerta diversa dalla stessa persona vuol dire che la sua e' finita e il
        // "fine" non e' arrivato (pagina ricaricata, rete caduta): prima qui restava "occupato" e rifiutava da solo.
        if (offertaAccettataRef.current && offertaAccettataRef.current === segnoOfferta(data?.sdp)) return;
        if (callConnectedAtRef.current) reportCallEnded('answered');
        cleanup();
      } else if (stato !== 'idle') {
        /* ── occupati con un'altra chiamata: rifiuto automatico, e il tentativo resta nel registro. */
        apiService.signalCall(room_id, from_user_id, 'reject', null, authToken).catch(() => {});
        if (onCallEndedRef.current) {
          try {
            onCallEndedRef.current({
              roomId: room_id,
              targetUserId: from_user_id,
              isVideo: !!data?.video,
              outcome: 'rejected',
              durationSeconds: 0,
            });
          } catch (e) {
            console.error('Errore segnalazione rifiuto per occupato (registro):', e);
          }
        }
        return;
      }
      if (!stessaStanza(pendingRoomRef.current, room_id)) pendingIceCandidatesRef.current = [];
      pendingRoomRef.current = room_id;
      setIncomingCall({
        roomId: room_id,
        fromUserId: from_user_id,
        fromUsername: from_username,
        offer: data?.sdp,
        isVideo: !!data?.video,
        media: data?.media,  // [palacan-vocevideo1]
      });
      setCallState('ringing');
      dilloAChiChiama();  // [palacan-chiamate5]
      // [palacan-ios1] mentre squilla si preparano server TURN e cifratura della risposta: "rispondi" parte subito
      // [palacan-qualita1] e anche il posto sul nostro ponte e la cifratura di voce e video: a "rispondi" manca solo il microfono.
      // Il ponte e' lo stesso della chiamata (relay obbligatorio): chi chiama non vede niente finche' non si risponde.
      prontiRef.current = {
        pc: ensureIceServers().then((iceServers) => new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay', iceCandidatePoolSize: 1 })).catch(() => null),
        media: (saCifrare() && invitoValido(data?.media) ? creaMediaProtetta() : Promise.resolve(null)).catch(() => null),
      };
      if (preparaCifraturaRef.current) Promise.resolve().then(() => preparaCifraturaRef.current(room_id)).catch(() => {});
      // rete di sicurezza: se il "fine" di chi chiama non arriva, si smette di squillare e resta "persa"
      if (timerSquilloRef.current) clearTimeout(timerSquilloRef.current);
      timerSquilloRef.current = setTimeout(() => {
        timerSquilloRef.current = null;
        const ancora = incomingCallRef.current;
        if (callStateRef.current !== 'ringing' || !ancora || !stessaStanza(ancora.roomId, room_id)) return;
        cleanup(); // la voce "persa" la scrive chi ha chiamato
      }, TEMPO_SQUILLO_ARRIVO_MS);
      if (rispondiSubito) setTimeout(() => acceptCallRef.current?.(), 0);  // [palacan-chiamate5]
      return;
    }

    // i candidati ICE possono arrivare un attimo PRIMA dell'invito (partono in parallelo): si tengono da parte
    if (signal_type === 'ice_candidate' && data && !stanzaAttiva && stato === 'idle') {
      if (!stessaStanza(pendingRoomRef.current, room_id)) pendingIceCandidatesRef.current = [];
      pendingRoomRef.current = room_id;
      if (pendingIceCandidatesRef.current.length < 64) pendingIceCandidatesRef.current.push(data);
      return;
    }

    // [palacan-chiamate1] da qui in poi: solo segnali della chiamata in corso (stessa chat)
    if (!stessaStanza(stanzaAttiva, room_id)) return;

    if (signal_type === 'ice_candidate' && !data) {  // [palacan-chiamate5] l'altro dispositivo sta squillando
      if (stato === 'calling') { squillaRef.current = true; setSquilla(true); }
      return;
    }

    if (signal_type === 'answer') {
      const pc = pcRef.current;
      if (!pc || stato !== 'calling' || remoteDescriptionSetRef.current) return;
      if (timerSquilloRef.current) { clearTimeout(timerSquilloRef.current); timerSquilloRef.current = null; }
      setCallState('connecting');
      avviaTimerCollegamento();
      (async () => {
        try {
          if (mediaRef.current) {  // [palacan-vocevideo1]
            if (data.media) {
              // una risposta con una chiave sbagliata chiude la chiamata: mai tornare di nascosto alla sola cifratura del browser
              const chiavi = await concludi({ nostro: invitoMediaRef.current, risposta: data.media, stanza: room_id });
              if (pcRef.current !== pc) return;
              mediaRef.current.attiva(chiavi);
              setProtezione(PROTEZIONE.forte);
            } else {
              mediaRef.current.lasciaPassare();
              mediaRef.current = { ...mediaRef.current, arrivo: () => {} };
              setProtezione(PROTEZIONE.base);
            }
            invitoMediaRef.current = null;
          } else setProtezione(PROTEZIONE.base);
          await pc.setRemoteDescription(new RTCSessionDescription(descrizioneBuona(data.sdp)));
          remoteDescriptionSetRef.current = true;
          for (const candidate of pendingIceCandidatesRef.current) {
            try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (_) {}
          }
          pendingIceCandidatesRef.current = [];
          if (pc.connectionState === 'connected') segnaCollegata();
        } catch (e) {
          /* ── se l'elaborazione della risposta fallisce si pulisce tutto: mai uno stato bloccato. */
          console.error('Errore impostazione risposta remota:', e);
          const altro = targetUserIdRef.current;  // [palacan-vocevideo1] l'altro non resta su "collegamento" fino allo scadere del tempo
          if (altro) apiService.signalCall(room_id, altro, 'end', null, authToken).catch(() => {});
          chiudiPerErrore('connessione', 'missed');
        }
      })();
      return;
    }

    // [palacan-riconn1] cambio di rete: chi ha chiamato manda una nuova offerta, qui si risponde
    if (signal_type === 'offer' && data?.sdp) {
      const pc = pcRef.current;
      if (!pc || sonoChiamanteRef.current || !callConnectedAtRef.current) return;
      (async () => {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(descrizioneBuona(data.sdp)));
          const risposta = await pc.createAnswer();
          await pc.setLocalDescription(risposta);
          await inviaCifrato(room_id, targetUserIdRef.current, 'sdp_answer', { sdp: risposta });
        } catch (e) {
          console.error('Errore risposta al nuovo percorso di rete:', e);
        }
      })();
      return;
    }

    if (signal_type === 'sdp_answer' && data?.sdp) {
      const pc = pcRef.current;
      if (!pc || !sonoChiamanteRef.current || pc.signalingState !== 'have-local-offer') return;
      (async () => {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(descrizioneBuona(data.sdp)));
          const inAttesa = pendingIceCandidatesRef.current;
          pendingIceCandidatesRef.current = [];
          for (const c of inAttesa) {
            try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (_) {}
          }
        } catch (e) {
          console.error('Errore nuovo percorso di rete (risposta):', e);
        }
      })();
      return;
    }

    if (signal_type === 'ice_candidate' && data) {
      // [palacan-riconn1] nuova offerta partita e risposta non ancora arrivata: i candidati aspettano la risposta
      if (pcRef.current && remoteDescriptionSetRef.current && pcRef.current.signalingState !== 'have-local-offer') {
        pcRef.current.addIceCandidate(new RTCIceCandidate(data)).catch((e) =>
          console.error('Errore aggiunta candidato ICE:', e)
        );
      } else {
        pendingIceCandidatesRef.current.push(data);
      }
      return;
    }

    if (signal_type === 'reject') {
      if (stato !== 'calling') return;
      /* ── NON si registra qui: chi rifiuta lo fa gia' da se' in rejectCall(). Si avvisano pero' gli altri
         dispositivi del contatto (uno ha rifiutato o era occupato: gli altri non devono continuare a squillare). */
      const target = targetUserIdRef.current;
      if (target) apiService.signalCall(room_id, target, 'end', null, authToken).catch(() => {});
      segnalaErrore('rifiutata');
      cleanup();
      return;
    }

    if (signal_type === 'end') {
      // [palacan-chiamate1] "risposto/rifiutato su un altro dei miei dispositivi": qui si smette solo di squillare
      if (data && typeof data === 'object' && data.altrove) {
        if (data.altrove === SEGNO_DISPOSITIVO || stato !== 'ringing') return;
        cleanup();
        return;
      }
      /* ── registro senza doppioni: se era collegata registra chi ha chiuso (endCall dall'altra parte). Mai
         collegata: registra chi ha chiamato - quindi qui solo se siamo noi ad aver chiamato. */
      if (!callConnectedAtRef.current && sonoChiamanteRef.current) reportCallEnded('missed');
      cleanup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callSignalEvent]);

  // [palacan-qualita1] la schermata dice se il video dell'altro si sta guardando (non ridotta a barra, finestra visibile)
  const guardaVideo = useCallback((v) => { guardoRef.current = Boolean(v); vistaRef.current?.guarda(v); }, []);

  // niente timer lasciati accesi se il componente si smonta
  useEffect(() => () => fermaTimer(), []);

  return {
    callState,
    incomingCall,
    remoteStream,
    localStream,
    isVideoCall,
    errorMessage,
    errorCode,
    muted,
    cameraOff,
    facingMode,
    canSwitchCamera,
    connectedAt,
    peerName,
    protezione,  // [palacan-vocevideo1]
    impostaContatto,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    guardaVideo,  // [palacan-qualita1]
    squilla,  // [palacan-chiamate5]
  };
}
