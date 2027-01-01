import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';  // [palacan-vel3] useReducedMotion
import {
  LogOut, Plus, Send, Lock, CheckCircle2, AlertCircle, RefreshCw,
  Copy, UserPlus, X, Building2, MessageSquare, Search, MoreVertical,
  Sun, Moon, Info, Edit3, DoorOpen, ChevronRight, ChevronLeft, Hash,
  Paperclip, Smile, Camera, Loader2, Share2, Bell, BellOff, Check, Reply, Star, Tag, Pencil, Users, UserX, ShieldCheck, KeyRound,
  ListChecks, Trash2, Phone, Video, History, Flag, Ban, Smartphone, Timer, Mic, Image as ImageIcon,  // [palacan-chiamate1] icone della chiamata in SchermataChiamata
} from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';  // [palacan-l1a] sempre emojiStyle="native": niente immagini da cdn.jsdelivr.net
import DeviceManagementPanel from '../components/DeviceManagementPanel';
import AvvisoDispositivoDaApprovare from '../components/AvvisoDispositivoDaApprovare';  // [palacan-l4c5]
import IdentityChangeWarningBanner from '../components/IdentityChangeWarningBanner';
import SafetyNumberPanel from '../components/SafetyNumberPanel';
import EliminaAccountModal from '../components/EliminaAccountModal';  // [palacan-dic21]
import { useTestiEliminaAccount } from '../components/testiEliminaAccount';  // [palacan-dic21]
import * as apiService from '../apiService';
import { salvaTimerStanza, timerDellaStanza } from '../utils/timerStanza';  // [palacan-autoelim]
import { reazioniDel } from '../utils/reazioni';  // [palacan-metadati-3.6]
import * as olmService from '../olmService';
import { useTheme } from '../contexts/ThemeContext.jsx';
import AdminApp from '../admin/AdminApp.jsx';
import OspitiPanel from '../admin/OspitiPanel.jsx';  // [palacan-ospiti2b] ospiti: anche per chi ha il permesso
import { testiOspitiAdmin } from '../admin/testiOspitiAdmin';  // [palacan-ospiti2b]
import { linguaAttiva as linguaOspiti } from '../components/testiHome';  // [palacan-ospiti2b]
import { useTranslation } from 'react-i18next';
import { SCHEMA_NOME_UTENTE_HTML } from '../utils/nomeUtente';  // [palacan-dic7]
import i18n from '../i18n';
import '../styles/palacan-tema.css';
import { usaAltezzaSchermo } from '../utils/altezzaSchermo';  // [palacan-mobile1] l'app segue l'area visibile (tastiera del telefono)
import { usaIndietroDallaChat } from '../utils/indietroChat';  // [palacan-mobile1] "indietro" dalla chat torna all'elenco
import { usaGestiBolla } from '../utils/gestiBolla';  // [palacan-ui2] tieni premuto, scorri per rispondere, doppio tocco
import MenuMessaggio from '../components/MenuMessaggio';  // [palacan-ui2]
import { AllegatiBolla, AnteprimaInvio, BarraVoce, BottoneAllega, InvioInCorso, salvaVoci } from '../components/Allegati';  // [palacan-allegati2]
import { riassuntoAllegati, testoAllegato } from '../components/testiAllegati';  // [palacan-allegati2]
import { REGOLE_CAMBIATE } from '../components/RegoleMessaggi';  // [palacan-app74]
import PaginaLavoro from '../components/PaginaLavoro';  // [palacan-lavoro1]
import { usaLavoro } from '../components/usaLavoro';
import { testoReparti } from '../components/testiReparti';  // [palacan-reparti1]
import MediaChat from '../components/MediaChat';  // [palacan-media1]
import { useInvii } from '../utils/inviiInCorso';  // [palacan-allegati2]
import { modificabile } from '../utils/modifiche';  // [palacan-messaggi1]
import { vocaleDisponibile } from '../utils/registraVoce';  // [palacan-allegati2]
import SuggerimentoGesti from '../components/SuggerimentoGesti';  // [palacan-ui2]
import DialogoApp, { chiediTesto, chiediConferma } from '../components/DialogoApp';  // [palacan-ui2] niente piu' "palacans.com dice"
import SchermataChiamata from '../components/SchermataChiamata';  // [palacan-chiamate1] chiamate nei colori del marchio
import RegistroChiamate from '../components/RegistroChiamate';  // [palacan-rifiniture1] cronologia chiamate tradotta
import ImpostazioniSuoni from '../components/ImpostazioniSuoni';  // [palacan-suoni1] suoni e vibrazione dei messaggi
import ConsumoFile from '../components/ConsumoFile';  // [palacan-limiti1]
import ImpostazioniLingua from '../components/ImpostazioniLingua';  // [palacan-lingua1] lingua dell'account
import ImpostazioniNotifiche from '../components/ImpostazioniNotifiche';  // [palacan-push1] notifiche push
import { usaSuoniMessaggi } from '../utils/suoniMessaggi';  // [palacan-suoni1]
import { serveSeparatore, etichettaGiorno } from '../utils/giorniMessaggi';  // [palacan-errori1] separatori di giorno
import VoceChiamata from '../components/VoceChiamata';  // [palacan-chiamate5]
import { leggiVoceChiamata, testoVoceChiamata } from '../utils/registroChiamate';  // [palacan-rifiniture1]
import { usaAnteprime, ricordaAnteprima } from '../utils/anteprimeChat';  // [palacan-antep1] anteprima dell'ultimo messaggio
import { timerAttivo } from '../utils/timerStanza';  // [palacan-antep1]
import { eGruppoPrivato, imparaNomeStanza } from '../utils/nomiStanze';  // [palacan-metadati-a3.2a]
import { nomeLocale } from '../utils/nomiStanze';  // [palacan-correzioni-prove]
import { nomeChatOspite } from '../utils/nomeChatOspite';  // [palacan-rospiti1]
import { eNomeCifrato } from '../utils/chiaveAzienda';  // [palacan-chiaveaz3] mai mostrare un nome cifrato
import Nome, { useNomi } from '../components/Nome';  // [palacan-nomiaz3] codice -> nome della persona
import { testoConNomi } from '../utils/nomiPersone';
import { invitaConNome, apriNomiInviti } from '../utils/nomiInviti';  // [palacan-metadati-a3.2b2]
import { ruotaRecapito, segnaSbloccato } from '../utils/recapito';  // [palacan-metadati-a4.4c3]
import { leggiLocale, salvaLocale } from '../utils/datiLocaliCifrati';  // [palacan-9a2]
import { invioMandaMessaggio, schermoTouch, adattaAltezza } from '../utils/campoScrittura';  // [palacan-campo_scrittura]
import CampoSegreto, { NON_E_LA_PASSWORD } from '../components/CampoSegreto';  // [palacan-o1segreti] password e codici: mai scritti nella pagina
import AvvisoCodiceRecupero from '../components/AvvisoCodiceRecupero';  // [palacan-recupero1]
import { testoRecupero } from '../components/testiRecupero';
import PasswordRequirementsChecklist, { isPasswordValid } from '../components/PasswordRequirementsChecklist';  // [palacan-password1]
import { BarraAzienda, TestataAzienda, CasaAzienda, PaginaColleghi, IngressoAzienda, SceltaAspetto } from '../components/ImpiantoAzienda.jsx';  // [palacan-azienda58]
import { usaTemaAzienda, temaEmoji } from '../utils/temaAzienda';
import Volto from '../components/Volto';
import { testoCasa } from '../components/testiCasaAzienda';  // [palacan-chat60]
import AvvisoVersione from '../components/AvvisoVersione';  // [palacan-aggiorna1]
import '../styles/aziendaTema.css';
import '../styles/azienda.css';
import { useColoreAzienda } from '../utils/coloreAzienda';  // [palacan-colore1]
import PasswordDaConsegnare from '../components/PasswordDaConsegnare.jsx';  // [palacan-provv1]
import { testoProvvisoria } from '../components/testiProvvisoria';  // [palacan-provv1]
import { eCodicePersona, passwordProvvisoria } from '../utils/accessoAzienda';  // [palacan-provv1]

// [palacan-correzioni-prove] nome da mostrare: per un gruppo privato quello piu' recente conosciuto dal dispositivo
function nomeMostratoStanza(stanza) {
  if (!stanza) return '';
  return testoConNomi(nomeChatOspite(stanza, linguaOspiti(i18n))) || (eGruppoPrivato(stanza) && nomeLocale(stanza.id)) || stanza.name || '';  // [palacan-rospiti1]
}

// [palacan-rinomina_gruppo] Rinominare un gruppo privato: solo il creatore, secondo lo stato firmato del gruppo (il server non sa chi l'ha
// creato). Stanze aziendali: decide il server, come prima.
function puoRinominare(stanza, io) {
  if (!stanza || !eGruppoPrivato(stanza)) return true;
  return Boolean(io) && apiService.creatoreGruppoNoto(stanza.id) === io;
}

const T = {
  bg: 'bg-[#EEF4F4]',
  surface: 'bg-[#F7FBFB]',
  surfaceHover: 'hover:bg-[#E4EEEE]',
  elevated: 'bg-[#FFFFFF]',
  border: 'border-[#DCE6E6]',
  borderSoft: 'border-[#E3ECEC]',
  text: 'text-[#122023]',
  textMuted: 'text-[#5C6D6F]',
  textFaint: 'text-[#8CA0A2]',
  accent: '#0F766E',
  accentText: 'text-[#0F766E]',
  accentBg: 'bg-[#14B8A6]',
  accentBgHover: 'hover:bg-[#0F766E]',
  accentSoftBg: 'bg-[#14B8A6]/10',
  accentSoftBorder: 'border-[#14B8A6]/30',
  teal: '#0E7490',
  tealText: 'text-[#0E7490]',
  warn: 'text-[#B45309]',
  warnSoftBg: 'bg-[#FDF1E0]',
  danger: 'text-[#C2410C]',
  dangerSoftBg: 'bg-[#FCE9E0]',
  dangerSoftBorder: 'border-[#C2410C]/25',
};

const EASE = [0.4, 0, 0.2, 1];

export const normalizeRoomId = (value) => {
  if (value === null || value === undefined || value === '') return '';
  return String(value);
};

export const getRoomPasswordFlag = (room) =>
  Boolean(room?.has_password ?? room?.hasPassword ?? false);

export const getAdminPanelOpenKey = (username) => `admin_panel_open_${username}`;

export const getDraftsStorageKey = (username) => `chat_drafts_${username}`;
// [palacan-9a2] bozze CIFRATE con la chiave del dispositivo (utils/datiLocaliCifrati.js); qui si legge dalla
// memoria, caricata prima dell'uso da preparaDatiLocali (App, all'avvio e a ogni accesso).
export const loadDraftsFromStorage = (username) => {
  const salvate = leggiLocale(getDraftsStorageKey(username));
  return salvate && typeof salvate === 'object' ? { ...salvate } : {};
};
export const saveDraftsToStorage = (username, draftsMap) => {
  salvaLocale(getDraftsStorageKey(username), draftsMap);
};

export const resolveRoomMuted = (room, overrides) => {
  const key = normalizeRoomId(room?.id);
  if (key && overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
    return Boolean(overrides[key]);
  }
  return Boolean(room?.notifications_muted);
};

export const resolveRoomFavorite = (room, overrides) => {
  const key = normalizeRoomId(room?.id);
  if (key && overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
    return Boolean(overrides[key]);
  }
  return Boolean(room?.is_favorite);
};

export const formatTime = (msg) => {
  if (!msg) return '';
  const ts =
    msg.timestamp ?? msg.created_at ?? msg.createdAt ?? msg.createdat ?? msg.sent_at ??
    (typeof msg.id === 'number' && msg.id > 1000000 ? msg.id : null);
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
};

export const formatRelativeRoomTime = (room) => {
  const ts = room?.last_message_at ?? room?.updated_at ?? room?.created_at ?? room?.timestamp ?? null;
  if (!ts) return '';
  try {
    const date = new Date(ts);
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Ora';
    if (diffMin < 60) return `${diffMin}m`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h`;
    const diffD = Math.floor(diffH / 24);
    if (diffD < 7) return `${diffD}g`;
    return date.toLocaleDateString();
  } catch { return ''; }
};

export const getMessagePreview = (room) =>
  room?.last_message_preview ??
  room?.lastMessagePreview ??
  room?.last_message_text ??
  room?.lastMessageText ??
  room?.last_message ??
  room?.preview ??
  null;  // [palacan-grafica2] in azienda c'era un testo fisso: nascondeva l'anteprima del dispositivo e "N nuovi messaggi"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isRealMessageId = (id) => UUID_PATTERN.test(String(id || ''));

export const isCurrentRoom = (currentRoom, room) =>
  normalizeRoomId(currentRoom?.id) === normalizeRoomId(room?.id);

export const groupRoomsByTime = (rooms) => {
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const today = startOfDay(new Date());
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today); weekAgo.setDate(weekAgo.getDate() - 7);

  const buckets = { oggi: [], ieri: [], settimana: [], precedenti: [] };

  rooms.forEach((room) => {
    const ts = room?.last_message_at ?? room?.updated_at ?? room?.created_at ?? room?.timestamp;
    const d = ts ? new Date(ts) : null;
    if (!d || Number.isNaN(d.getTime())) { buckets.precedenti.push(room); return; }
    if (d >= today) buckets.oggi.push(room);
    else if (d >= yesterday) buckets.ieri.push(room);
    else if (d >= weekAgo) buckets.settimana.push(room);
    else buckets.precedenti.push(room);
  });

  return [
    { label: i18n.t('dashboard.timeline.today'), rooms: buckets.oggi },
    { label: i18n.t('dashboard.timeline.yesterday'), rooms: buckets.ieri },
    { label: i18n.t('dashboard.timeline.this_week'), rooms: buckets.settimana },
    { label: i18n.t('dashboard.timeline.earlier'), rooms: buckets.precedenti },
  ].filter((g) => g.rooms.length > 0);
};

export const avatarSeedHash = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(31, h) + str.charCodeAt(i) | 0;
  }
  return Math.abs(h);
};

const AVATAR_PALETTES = [
  { bg: '#14B8A6', text: '#0B0C11' },
  { bg: '#6FA8DC', text: '#0E2238' },
  { bg: '#B39DDB', text: '#241A38' },
  { bg: '#E0B97D', text: '#3A2A12' },
  { bg: '#E093A8', text: '#3A1320' },
  { bg: '#7FCDCD', text: '#102B2B' },
];

function UserAvatar({ username, size = 40, className = '' }) {
  const n = useNomi();  // [palacan-nomiaz3] colore dal codice (fisso), iniziale dal nome
  if (!username) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl ${T.elevated} flex items-center justify-center ${T.textFaint} shrink-0 ${className}`}
      >
        <span style={{ fontSize: size * 0.38, fontWeight: 600 }}>?</span>
      </div>
    );
  }
  const seed = avatarSeedHash(username);
  const palette = AVATAR_PALETTES[seed % AVATAR_PALETTES.length];
  const initial = n(username).trim().charAt(0).toUpperCase();
  const radius = Math.round(size * 0.3);
  return (
    <svg
      width={size} height={size} viewBox="0 0 40 40"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label={`Avatar di ${n(username)}`} role="img"
    >
      <rect width="40" height="40" rx={radius} fill={palette.bg} />
      <text
        x="20" y="20" dominantBaseline="central" textAnchor="middle"
        fill={palette.text} fontSize="16" fontWeight="600"
        fontFamily="Inter, system-ui, -apple-system, sans-serif"
      >
        {initial}
      </text>
    </svg>
  );
}

const SlideOver = ({ title, subtitle, onClose, children, width = 'max-w-md' }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.15, ease: EASE }}
    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
    onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
  >
    <motion.div
      initial={{ scale: 0.96, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.96, opacity: 0 }}
      transition={{ duration: 0.16, ease: EASE }}
      className={`relative max-h-[85vh] w-full ${width} overflow-y-auto rounded-3xl ${T.surface} border border-[#14B8A6]/25 shadow-[0_0_40px_-12px_rgba(20,184,166,0.35)] p-6`}
    >
      <button
        type="button" onClick={onClose}
        className={`absolute right-5 top-5 rounded-full border ${T.borderSoft} p-2 ${T.textFaint} transition-colors duration-150 hover:border-[#14B8A6]/40 hover:text-[#14B8A6]`}
        aria-label={i18n.t('dashboard.common.close')}
      >
        <X size={18} />
      </button>
      <div className="mb-6 pr-10">
        <h3 className="text-lg font-semibold bg-clip-text text-transparent bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)]">{title}</h3>
        {subtitle && <p className={`mt-1 text-sm ${T.textMuted}`}>{subtitle}</p>}
      </div>
      {children}
    </motion.div>
  </motion.div>
);

const BottomSheet = ({ title, subtitle, onClose, children }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.15, ease: EASE }}
    className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center"
    onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
  >
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 24, opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE }}
      className={`relative w-full max-w-md rounded-t-3xl sm:rounded-3xl ${T.surface} border border-[#14B8A6]/25 shadow-[0_0_40px_-12px_rgba(20,184,166,0.35)] p-6`}
    >
      <button
        type="button" onClick={onClose}
        className={`absolute right-5 top-5 rounded-full border ${T.borderSoft} p-2 ${T.textFaint} transition-colors duration-150 hover:border-[#14B8A6]/40 hover:text-[#14B8A6]`}
        aria-label={i18n.t('dashboard.common.close')}
      >
        <X size={18} />
      </button>
      <div className="mb-5 pr-10">
        <h3 className="text-lg font-semibold bg-clip-text text-transparent bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)]">{title}</h3>
        {subtitle && <p className={`mt-1 text-sm ${T.textMuted}`}>{subtitle}</p>}
      </div>
      {children}
    </motion.div>
  </motion.div>
);

/* ── nuovo (sessione corrente, Fase 1 chiamate): interfaccia della
   chiamata vocale 1:1 - squillo in arrivo, barra durante la chiamata,
   elemento audio nascosto per sentire l'altra persona. Riceve solo
   callManager (gia' esistente), nessuna modifica a componenti
   preesistenti. Renderizzato a livello del wrapper Dashboard cosi' e'
   visibile ovunque nell'app, non solo dentro la chat aperta. ────────── */
/* ── nuovo (schermata "Chiamate" dedicata): elenco di tutte le chiamate
   fatte/ricevute, raccolte via loadCallHistory (App.jsx) da tutte le
   stanze dirette - decifrate al volo ogni volta che si apre, mai salvate
   in chiaro da nessuna parte, coerente con l'approccio zero-knowledge
   del resto dell'app. ─────────────────────────────────────────────────── */
// [palacan-rifiniture1] cronologia nuova: src/components/RegistroChiamate.jsx
const CallHistoryScreen = (props) => <RegistroChiamate {...props} />;

// [palacan-chiamate1] schermata nuova: src/components/SchermataChiamata.jsx
const CallOverlay = ({ callManager }) => <SchermataChiamata callManager={callManager} />;

const StatusToast = ({ toast }) => (
  <AnimatePresence>
    {toast.show && (
      <motion.div
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -16, opacity: 0 }}
        transition={{ duration: 0.15, ease: EASE }}
        className={`fixed left-1/2 top-6 z-[120] -translate-x-1/2 rounded-2xl border px-4 py-2.5 shadow-xl backdrop-blur-xl ${
          toast.type === 'error'
            ? `${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger}`
            : `${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText}`
        }`}
      >
        <div className="flex items-center gap-2.5 text-sm font-medium">
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toast.message}</span>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

function AccountMenu({ username, userId, userRole, authToken, onLogout, onInvite, onOpenAdminApp, onGenerateRecoveryCode, onOpenBlockedUsers, onOpenDeviceManagement, onDeleteAccount, azienda = false, nomeAzienda = '', onClose }) {  // [palacan-push1] authToken [palacan-azienda58] azienda
  const { t } = useTranslation();
  const testiElimina = useTestiEliminaAccount();  // [palacan-dic21]

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const roleLabel = userRole === 'consumer' ? t('dashboard.account_menu.role_personal')  // [palacan-suoni1] tradotto
    : userRole === 'admin' ? t('dashboard.account_menu.role_admin')
    : t('dashboard.account_menu.role_workspace');
  // [palacan-aggiorna1] sotto il nome c'e' la propria azienda, non una parola generica
  const sottoIlNome = !nomeAzienda ? roleLabel : userRole === 'admin' ? `${roleLabel}, ${nomeAzienda}` : nomeAzienda;

  const normalActions = [
    { icon: Share2, label: t('dashboard.account_menu.invite_friend'), onClick: onInvite, show: Boolean(onInvite) },
    { icon: ShieldCheck, label: t('dashboard.account_menu.administration'), onClick: onOpenAdminApp, show: Boolean(onOpenAdminApp) },
    { icon: KeyRound, label: t('dashboard.account_menu.recovery_code'), onClick: onGenerateRecoveryCode, show: Boolean(onGenerateRecoveryCode) },
    { icon: Ban, label: t('dashboard.account_menu.blocked_users'), onClick: onOpenBlockedUsers, show: Boolean(onOpenBlockedUsers) },
    { icon: Smartphone, label: t('dashboard.account_menu.my_devices'), onClick: onOpenDeviceManagement, show: Boolean(onOpenDeviceManagement) },
  ].filter((a) => a.show);

  const handleActionClick = (action) => {
    action.onClick();
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className="fixed inset-0 z-[100] flex justify-end lg:bg-black/50 lg:backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 28 }}
        transition={{ duration: 0.18, ease: EASE }}
        className={`flex h-full w-full flex-col ${T.bg} lg:w-full lg:max-w-md lg:border-l lg:${T.border} lg:shadow-2xl`}
      >
        <div className={`flex items-center gap-3 border-b ${T.borderSoft} px-4 py-4`}>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl p-2 ${T.textMuted} transition-colors duration-150 hover:bg-white/5 hover:${T.text}`}
            aria-label={t('dashboard.common.close')}
          >
            <ChevronLeft size={20} />
          </button>
          <UserAvatar username={username} size={38} />
          <div className="min-w-0">
            <h3 className={`truncate text-base font-semibold ${T.text}`}>{username ? <Nome di={username} /> : t('dashboard.account_menu.default_username')}</h3>
            <p className={`text-xs ${T.textFaint}`}>{sottoIlNome}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="space-y-1">
            {normalActions.map((action, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleActionClick(action)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium ${T.text} transition-colors duration-150 hover:bg-white/5`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${T.accentSoftBg} ${T.accentText}`}>
                  <action.icon size={17} />
                </span>
                {action.label}
              </button>
            ))}
          </div>

          {azienda && <SceltaAspetto />}  {/* [palacan-azienda58] chiaro, scuro o come il sistema */}
          {userRole === 'consumer' ? <ConsumoFile username={username} /> : null}  {/* [palacan-limiti1] file mandati nel mese, in percentuale */}
          <ImpostazioniLingua username={username} />  {/* [palacan-lingua1] sotto "I miei dispositivi" */}
          <ImpostazioniSuoni />  {/* [palacan-suoni1] */}
          {userRole === 'consumer' ? <ImpostazioniNotifiche authToken={authToken} /> : null}  {/* [palacan-push1] solo Free: le sveglie partono dalle chat private */}

          <div className={`mt-4 space-y-1 border-t ${T.borderSoft} pt-4`}>
            <button
              type="button"
              onClick={() => handleActionClick({ onClick: onLogout })}
              className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium ${T.danger} transition-colors duration-150 hover:bg-white/5`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-400">
                <LogOut size={17} />
              </span>
              {t('dashboard.account_menu.logout')}
            </button>
            {/* [palacan-dic21] solo per gli account personali: apre la conferma in due passi */}
            {onDeleteAccount && (
              <button
                type="button"
                onClick={() => handleActionClick({ onClick: onDeleteAccount })}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium ${T.danger} transition-colors duration-150 hover:bg-white/5`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-400">
                  <Trash2 size={17} />
                </span>
                {testiElimina.menu}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function RecoveryCodeModal({ authToken, onClose, showToast }) {
  const { t } = useTranslation();
  const tr = (k) => testoRecupero(k, i18n.language);  // [palacan-recupero1] 5 lingue
  const [password, setPassword] = useState('');
  const [generatedCode, setGeneratedCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiService.generateRecoveryCode(password, authToken);
      setGeneratedCode(res.recovery_code);
      setPassword('');  // [palacan-o1segreti] la password ha fatto il suo lavoro: non resta nel campo
    } catch (err) {
      setError(err?.message || i18n.t('dashboard.recovery_code_panel.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDone = () => {
    if (showToast) showToast(tr('fatto'));
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[2px] px-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !loading && !generatedCode) onClose(); }}
    >
      <motion.div
        initial={{ y: 12, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 12, opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.18, ease: EASE }}
        className={`relative w-full max-w-sm rounded-2xl border ${T.border} ${T.surface} shadow-2xl overflow-hidden`}
      >
        <div className={`flex items-start justify-between border-b ${T.borderSoft} px-5 py-4`}>
          <div>
            <h3 className={`text-sm font-semibold ${T.text}`}>{t('dashboard.recovery_modal.title')}</h3>
            <p className={`mt-0.5 text-xs ${T.textFaint}`}>
              {generatedCode ? tr('ora') : tr('serve')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading || Boolean(generatedCode) /* [palacan-recupero1] prima "Ho salvato il codice": non si rivede piu' */}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${T.textFaint} transition-colors duration-150 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50`}
            aria-label={t('dashboard.common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-5">
          {!generatedCode ? (
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label htmlFor="recovery-confirm-password" className={`mb-2 block text-sm font-medium ${T.text}`}>
                  {t('dashboard.recovery_modal.confirm_password_label')}
                </label>
                <CampoSegreto
                  id="recovery-confirm-password"
                  valore={password}
                  onCambia={setPassword /* [palacan-o1segreti] */}
                  autoComplete="current-password"
                  disabled={loading}
                  className={`w-full rounded-xl border ${T.border} ${T.elevated} px-4 py-3 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40 disabled:cursor-not-allowed disabled:opacity-60`}
                />
              </div>

              {error && (
                <div className={`flex items-start gap-2.5 rounded-xl border ${T.dangerSoftBorder ?? T.border} ${T.dangerSoftBg ?? T.elevated} px-4 py-3 text-sm ${T.danger}`}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <p className={`text-xs ${T.textFaint}`}>
                {tr('annulla')}
              </p>

              <button
                type="submit"
                disabled={loading || !password}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl ${T.accentBg} ${T.accentBgHover} px-4 py-3 text-sm font-semibold text-[#0B0C11] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>{loading ? t('dashboard.recovery_modal.generating') : t('dashboard.recovery_modal.generate_button')}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className={`rounded-xl border ${T.border} ${T.elevated} px-4 py-4 text-center`}>
                <p className={`font-mono text-lg tracking-wider ${T.text}`}>{generatedCode}</p>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border ${T.border} px-4 py-2.5 text-sm font-medium ${T.text} transition-colors duration-150 hover:bg-white/5`}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? i18n.t('dashboard.recovery_code_panel.copied') : i18n.t('dashboard.recovery_code_panel.copy')}</span>
              </button>

              <div className={`flex items-start gap-2.5 rounded-xl border ${T.dangerSoftBorder ?? T.border} ${T.dangerSoftBg ?? T.elevated} px-4 py-3 text-xs ${T.danger}`}>
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t('dashboard.recovery_modal.save_warning')}</span>
              </div>

              <button
                type="button"
                onClick={handleDone}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl ${T.accentBg} ${T.accentBgHover} px-4 py-3 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}
              >
                <span>{t('dashboard.recovery_modal.saved_confirm')}</span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function TaskPanel({
  tasks,
  tasksLoading,
  onClose,
  onCreateTask,
  onToggleStatus,
  onDeleteTask,
  showToast,
  room,
  authToken,
}) {
  const n = useNomi();  // [palacan-nomiaz3]
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assignedToUserId, setAssignedToUserId] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [roomMembers, setRoomMembers] = useState([]);
  const menuRef = useRef(null);

  // Carica i membri della stanza per il selettore "Assegna a" -- stesso
  // pattern gia' usato da RosterPanel/ConversationInfoPanel, TaskPanel
  // non condivide il loro scope quindi si carica la lista da se'.
  useEffect(() => {
    if (!room?.id || !authToken) return;
    apiService.getRoomUsers(room.id, authToken)
      .then((data) => setRoomMembers(Array.isArray(data) ? data : []))
      .catch(() => setRoomMembers([]));
  }, [room?.id, authToken]);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      await onCreateTask({
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        assignedToUserId: assignedToUserId || null,
        assignedToUsername: (roomMembers.find((m) => String(m.id) === String(assignedToUserId)) || {}).username || null,  // [palacan-attivita1]
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setAssignedToUserId('');
      showToast && showToast('Task creato');
    } catch (err) {
      showToast && showToast(err?.message || i18n.t('dashboard.task_errors.create'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (task) => {
    setBusyId(task.id);
    try {
      await onToggleStatus(task);
    } catch (err) {
      showToast && showToast(err?.message || i18n.t('dashboard.task_errors.status'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (task) => {
    setBusyId(task.id);
    try {
      await onDeleteTask(task);
      showToast && showToast('Task eliminato');
    } catch (err) {
      showToast && showToast(err?.message || i18n.t('dashboard.task_errors.delete'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className="fixed inset-0 z-[100] flex justify-end bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        ref={menuRef}
        initial={{ x: 24, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 24, opacity: 0 }}
        transition={{ duration: 0.18, ease: EASE }}
        className={`relative h-full w-full max-w-md ${T.surface} border-l ${T.border} shadow-2xl overflow-y-auto p-6`}
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className={`text-lg font-semibold ${T.text}`}>{t('dashboard.task_panel.title')}</h3>
          <button type="button" onClick={onClose} className={`rounded-xl p-2 ${T.textFaint} hover:bg-white/5`}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mb-6 space-y-2.5">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('dashboard.task_panel.title_placeholder')}
            className={`w-full rounded-xl border ${T.border} ${T.elevated} px-3 py-2.5 text-sm ${T.text} outline-none`}
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('dashboard.task_panel.description_placeholder')}
            rows={2}
            className={`w-full rounded-xl border ${T.border} ${T.elevated} px-3 py-2.5 text-sm ${T.text} outline-none`}
          />
          <input
            type="datetime-local"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={`w-full rounded-xl border ${T.border} ${T.elevated} px-3 py-2.5 text-sm ${T.text} outline-none`}
          />
          <select
            value={assignedToUserId}
            onChange={(e) => setAssignedToUserId(e.target.value)}
            className={`w-full rounded-xl border ${T.border} ${T.elevated} px-3 py-2.5 text-sm ${T.text} outline-none`}
          >
            <option value="">{t('dashboard.task_panel.no_assignee')}</option>
            {roomMembers.map((m) => (
              <option key={m.id || m.username} value={m.id}>
                {n(m.username)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating || !title.trim()}
            className="w-full rounded-xl bg-[#5ED6A8] py-2.5 text-sm font-semibold text-[#0B2A20] disabled:opacity-50"
          >
            {creating ? t('dashboard.task_panel.creating') : t('dashboard.task_panel.add_task')}
          </button>
        </form>

        {tasksLoading ? (
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.task_panel.loading')}</p>
        ) : tasks.length === 0 ? (
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.task_panel.empty')}</p>
        ) : (
          <div className="space-y-2">
            {tasks.map((task) => {
              const isDone = task.status === 'done';
              const isBusy = busyId === task.id;
              return (
                <div
                  key={task.id}
                  className={`rounded-xl border ${T.border} ${T.elevated} p-3 flex items-start gap-3`}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggle(task)}
                    className={`mt-0.5 h-5 w-5 shrink-0 rounded-md border flex items-center justify-center ${
                      isDone ? 'bg-[#5ED6A8] border-transparent' : `${T.border} bg-transparent`
                    }`}
                  >
                    {isDone && <Check size={13} strokeWidth={3} className="text-[#0B2A20]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    {task.undecryptable ? (
                      <p className={`text-sm italic ${T.textFaint}`}>🔒 {t('dashboard.task_panel.undecryptable')}</p>
                    ) : (
                      <>
                        <p className={`text-sm font-medium ${isDone ? T.textFaint : T.text} ${isDone ? 'line-through' : ''}`}>
                          {task.title || t('dashboard.task_panel.untitled')}
                        </p>
                        {task.description && (
                          <p className={`mt-0.5 text-xs ${T.textFaint}`}>{task.description}</p>
                        )}
                        {task.assegnato && task.assegnato.username && (  /* [palacan-attivita1] dal contenuto cifrato */
                          <p className={`mt-0.5 text-[11px] ${T.textFaint}`}>→ <Nome di={task.assegnato.username} /></p>
                        )}
                      </>
                    )}
                    {task.due_date && (
                      <p className={`mt-1 text-[11px] ${T.textFaint}`}>
                        {t('dashboard.task_panel.due_date_prefix')} {new Date(task.due_date).toLocaleString('it-IT')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDelete(task)}
                    className={`shrink-0 rounded-lg p-1.5 ${T.textFaint} hover:bg-white/5 hover:text-red-400`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function ReportUserModal({ targetUserId, roomId, authToken, onClose, showToast }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('spam');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reasons = [
    { value: 'spam', label: t('dashboard.report_modal.reason_spam') },
    { value: 'molestie', label: t('dashboard.report_modal.reason_harassment') },
    { value: 'contenuto_inappropriato', label: t('dashboard.report_modal.reason_inappropriate') },
    { value: 'altro', label: t('dashboard.report_modal.reason_other') },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !targetUserId) return;
    setSubmitting(true);
    try {
      await apiService.reportUser(targetUserId, reason, description.trim() || undefined, roomId, authToken);
      showToast(t('dashboard.report_modal.success_toast'));
      onClose();
    } catch (err) {
      const status = err?.status;
      if (status === 400) {
        showToast(t('dashboard.report_modal.self_report_error'), 'error');
      } else if (status === 429) {
        showToast(t('dashboard.report_modal.rate_limit_error'), 'error');
      } else {
        showToast(t('dashboard.report_modal.error_toast'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SlideOver title={t('dashboard.report_modal.title')} subtitle={t('dashboard.report_modal.subtitle')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className={`mb-2 text-sm font-medium ${T.text}`}>{t('dashboard.report_modal.reason_label')}</p>
          <div className="space-y-2">
            {reasons.map((r) => (
              <label
                key={r.value}
                className={`flex items-center gap-2.5 rounded-xl border ${T.border} ${T.elevated} px-4 py-2.5 text-sm ${T.text} cursor-pointer transition-colors duration-150 hover:bg-white/5`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="h-[18px] w-[18px] shrink-0 appearance-auto accent-[#14B8A6]"  // [palacan-sblocco1] il cerchietto non si vedeva
                />
                {r.label}
              </label>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="report-description" className={`mb-2 block text-sm font-medium ${T.text}`}>
            {t('dashboard.report_modal.description_label')}
          </label>
          <textarea
            id="report-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('dashboard.report_modal.description_placeholder')}
            rows={3}
            maxLength={2000}
            className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] py-2.5 text-sm font-semibold text-[#0B0C11] disabled:opacity-50 transition-opacity duration-150 hover:opacity-90`}
        >
          <Flag size={15} />
          {t('dashboard.report_modal.submit_button')}
        </button>
      </form>
    </SlideOver>
  );
}

function BlockConfirmSheet({ username, onConfirm, onCancel }) {
  const n = useNomi();  // [palacan-nomiaz3]
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      title={t('dashboard.block_confirm.title', { username: n(username) || '' })}
      subtitle={t('dashboard.block_confirm.subtitle')}
      onClose={onCancel}
    >
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border ${T.borderSoft} ${T.surface} py-2.5 text-sm font-medium ${T.textMuted} transition-colors duration-150 hover:bg-white/5`}
        >
          {t('dashboard.block_confirm.cancel_button')}
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={submitting}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl ${T.dangerSoftBg} ${T.dangerSoftBorder} border py-2.5 text-sm font-medium ${T.danger} disabled:opacity-50 transition-colors duration-150 hover:bg-white/5`}
        >
          <Ban size={15} />
          {t('dashboard.block_confirm.confirm_button')}
        </button>
      </div>
    </BottomSheet>
  );
}

function BlockedUsersPanel({ authToken, onClose, onUnblocked, showToast }) {
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unblockingId, setUnblockingId] = useState(null);

  useEffect(() => {
    if (!authToken) return;
    setLoading(true);
    apiService.getBlockedUsers(authToken)
      .then((list) => setUsers(Array.isArray(list) ? list : []))
      .catch(() => setUsers([]))
      .finally(() => setLoading(false));
  }, [authToken]);

  const handleUnblock = async (userId) => {
    if (unblockingId) return;
    setUnblockingId(userId);
    try {
      await apiService.unblockUser(userId, authToken, users.find((u) => u.id === userId) || null);  // [palacan-m6e]
      segnaSbloccato(userId);  // [palacan-metadati-a4.4c3]
      window.dispatchEvent(new CustomEvent('palacan:blocchi-cambiati'));  // [palacan-metadati-3.4d-blocco]
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      if (typeof onUnblocked === 'function') onUnblocked(userId);
      showToast(t('dashboard.blocked_users_panel.unblock_success'));
    } catch (e) {
      console.error('Errore sblocco:', e);
      showToast(t('dashboard.blocked_users_panel.unblock_error'), 'error');
    } finally {
      setUnblockingId(null);
    }
  };

  return (
    <SlideOver title={t('dashboard.blocked_users_panel.title')} subtitle={t('dashboard.blocked_users_panel.subtitle')} onClose={onClose}>
      {loading ? (
        <div className={`text-xs ${T.textFaint} py-2`}>{t('dashboard.blocked_users_panel.loading')}</div>
      ) : users.length > 0 ? (
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className={`flex items-center gap-2.5 rounded-2xl border ${T.border} ${T.elevated} px-4 py-2.5`}>
              <UserAvatar username={u.username} size={32} />
              <span className={`flex-1 truncate text-sm ${T.text}`}><Nome di={u.username} /></span>
              <button
                type="button"
                onClick={() => handleUnblock(u.id)}
                disabled={unblockingId === u.id}
                className={`shrink-0 rounded-xl border ${T.borderSoft} px-3 py-1.5 text-xs font-medium ${T.textMuted} disabled:opacity-50 transition-colors duration-150 hover:bg-white/5`}
              >
                {t('dashboard.blocked_users_panel.unblock_button')}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className={`text-xs ${T.textFaint}`}>{t('dashboard.blocked_users_panel.empty_state')}</p>
      )}
    </SlideOver>
  );
}

function ConversationActionsMenu({ onAddFriend, onCopyId, onMedia, onInfo, onRename, onLeave, onOpenTasks, onOpenAutoDelete, onToggleMute, isMuted, onToggleFavorite, isFavorite, onReport, onBlock, onRemoveContact, onVerifyIdentity, isDirect, isBlocked, onClose }) {
  const { t } = useTranslation();

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const actions = [
    { icon: UserPlus, label: t('dashboard.actions_menu.add_participant'), onClick: onAddFriend, show: Boolean(onAddFriend) },
    { icon: ImageIcon, label: testoAllegato(i18n?.language).sezione.titolo, onClick: onMedia, show: Boolean(onMedia) },  // [palacan-media1]
    { icon: Info, label: t('dashboard.actions_menu.info'), onClick: onInfo, show: true },
    { icon: Edit3, label: t('dashboard.actions_menu.rename'), onClick: onRename, show: Boolean(onRename) && !isDirect },
    { icon: ListChecks, label: t('dashboard.actions_menu.tasks'), onClick: onOpenTasks, show: Boolean(onOpenTasks) },
    { icon: Timer, label: t('dashboard.actions_menu.auto_delete'), onClick: onOpenAutoDelete, show: Boolean(onOpenAutoDelete) },
    // [palacan-avanzi-id] 'Copia ID conversazione' tolto: in un gruppo si entra solo su invito
    { icon: ShieldCheck, label: t('dashboard.actions_menu.verify_identity', 'Verifica identità'), onClick: onVerifyIdentity, show: Boolean(onVerifyIdentity) && isDirect },
    { icon: isMuted ? Bell : BellOff, label: isMuted ? t('dashboard.actions_menu.unmute') : t('dashboard.actions_menu.mute'), onClick: onToggleMute, show: Boolean(onToggleMute) },
    { icon: Star, label: isFavorite ? t('dashboard.actions_menu.remove_favorite') : t('dashboard.actions_menu.add_favorite'), onClick: onToggleFavorite, show: Boolean(onToggleFavorite) },
    { icon: Flag, label: t('dashboard.actions_menu.report'), onClick: onReport, show: Boolean(onReport) && isDirect, danger: true },
    { icon: Ban, label: isBlocked ? t('dashboard.actions_menu.unblock') : t('dashboard.actions_menu.block'), onClick: onBlock, show: Boolean(onBlock) && isDirect, danger: true },
    {
      icon: isDirect ? Trash2 : DoorOpen,
      label: isDirect ? t('dashboard.actions_menu.delete_conversation', 'Elimina conversazione') : t('dashboard.actions_menu.leave'),
      onClick: onLeave,
      show: Boolean(onLeave),
      danger: true,
      confirmMessage: isDirect
        ? t('dashboard.actions_menu.delete_conversation_confirm', 'Eliminare questa conversazione? Resterà visibile solo all\'altro utente.')
        : t('dashboard.actions_menu.leave_confirm', 'Sei sicuro di voler uscire da questo gruppo?'),
    },
  ].filter((a) => a.show);

  const normalActions = actions.filter((a) => !a.danger);
  const dangerActions = actions.filter((a) => a.danger);

  const handleActionClick = async (action) => {
    if (action.confirmMessage && !(await chiediConferma({  // [palacan-ui2]
      messaggio: action.confirmMessage,
      conferma: action.label,
      annulla: t('dashboard.chat_layout.dialog_cancel', 'Cancel'),
      pericolo: Boolean(action.danger),
    }))) return;
    action.onClick();
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className="fixed inset-0 z-[100] flex justify-end lg:bg-black/50 lg:backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 28 }}
        transition={{ duration: 0.18, ease: EASE }}
        className={`flex h-full w-full flex-col ${T.bg} lg:w-full lg:max-w-md lg:border-l lg:${T.border} lg:shadow-2xl`}
      >
        <div className={`flex items-center gap-3 border-b ${T.borderSoft} px-4 py-4`}>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl p-2 ${T.textMuted} transition-colors duration-150 hover:bg-white/5 hover:${T.text}`}
            aria-label={t('dashboard.common.close')}
          >
            <ChevronLeft size={20} />
          </button>
          <h3 className={`text-base font-semibold ${T.text}`}>{t('dashboard.actions_menu.panel_title', 'Opzioni conversazione')}</h3>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="space-y-1">
            {normalActions.map((action, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleActionClick(action)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium ${T.text} transition-colors duration-150 hover:bg-white/5`}
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${T.accentSoftBg} ${T.accentText}`}>
                  <action.icon size={17} />
                </span>
                {action.label}
              </button>
            ))}
          </div>
          {dangerActions.length > 0 && (
            <div className={`mt-4 space-y-1 border-t ${T.borderSoft} pt-4`}>
              {dangerActions.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleActionClick(action)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium ${T.danger} transition-colors duration-150 hover:bg-white/5`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-red-400">
                    <action.icon size={17} />
                  </span>
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// v-next (timer di auto-cancellazione, richiesta esplicita di prodotto):
// pannello di scelta, SOLO stanze non aziendali (mai renderizzato per
// una stanza aziendale - vedi onOpenAutoDelete in ConversationActionsMenu,
// passato come undefined se isEnterprise). Il backend rifiuta comunque
// la richiesta anche se qualcuno bypassasse l'interfaccia - mai una
// sola barriera.
const AUTO_DELETE_OPTIONS = [
  { minutes: null, labelKey: 'dashboard.auto_delete_panel.option_never' },
  { minutes: 5, labelKey: 'dashboard.auto_delete_panel.option_5_min' },
  { minutes: 30, labelKey: 'dashboard.auto_delete_panel.option_30_min' },
  { minutes: 60, labelKey: 'dashboard.auto_delete_panel.option_1_hour' },
  { minutes: 1440, labelKey: 'dashboard.auto_delete_panel.option_1_day' },
  { minutes: 10080, labelKey: 'dashboard.auto_delete_panel.option_1_week' },
];

// [palacan-autoelim] "valore": il timer da mostrare (con quello appena salvato); "inCorso": il valore in salvataggio
// (pulsanti fermi, niente doppi invii); "errore": il server non l'ha accettato (resta il valore di prima)
export function AutoDeleteSettingsPanel({ room, valore, inCorso = undefined, errore = null, onClose, onSelect }) {
  const { t } = useTranslation();
  const currentValue = valore !== undefined ? valore : (room?.auto_delete_after_minutes ?? null);
  const salvando = inCorso !== undefined;

  return (
    <SlideOver title={t('dashboard.auto_delete_panel.title')} onClose={onClose}>
      <p className={`text-xs ${T.textFaint} mb-4`}>
        {t('dashboard.auto_delete_panel.description')}
      </p>
      {errore && (  /* [palacan-autoelim] */
        <p role="alert" data-testid="errore-timer" className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {t('dashboard.auto_delete_panel.error', 'Non è stato possibile salvare il timer. Riprova.')}
        </p>
      )}
      <div className="space-y-1">
        {AUTO_DELETE_OPTIONS.map((option) => {
          const isSelected = currentValue === option.minutes;
          const questo = salvando && inCorso === option.minutes;  // [palacan-autoelim]
          return (
            <button
              key={String(option.minutes)}
              type="button"
              disabled={salvando}
              aria-pressed={isSelected}
              onClick={() => { if (!salvando && !isSelected) onSelect(option.minutes); }}
              className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-medium transition-colors duration-150 disabled:cursor-wait ${
                isSelected
                  ? `${T.accentSoftBg} ${T.accentText} ring-1 ${T.accentSoftBorder}`
                  : `${T.text} hover:bg-white/5`
              } ${salvando && !questo ? 'opacity-60' : ''}`}
            >
              {t(option.labelKey)}
              {questo ? <span className="text-xs opacity-80">{t('dashboard.auto_delete_panel.saving', 'Salvataggio…')}</span>
                : isSelected && <Check size={16} />}
            </button>
          );
        })}
      </div>
    </SlideOver>
  );
}


// [palacan-metadati-2a] Nome mostrato di una stanza. Per le chat dirette il server non conserva piu' i nomi
// degli utenti nel nome della stanza: il nome si ricava dai partecipanti che il server fornisce
// (participant_usernames). Il vecchio formato "a, b" resta leggibile finche' la migrazione non lo svuota.
function altriPartecipantiDiretta(room, currentUsername) {
  if (!room) return [];
  const elenco = Array.isArray(room.participant_usernames)
    ? room.participant_usernames
    : Array.isArray(room.participantUsernames) ? room.participantUsernames : [];
  const altri = elenco.filter((u) => u && u !== currentUsername);
  if (altri.length) return altri;
  return String(room.name || '').split(',').map((s) => s.trim()).filter((n) => n && n !== currentUsername);
}

function nomeVisibileStanza(room, currentUsername) {
  if (!room) return '';
  if (room.room_kind === 'direct' || room.roomKind === 'direct') {
    return altriPartecipantiDiretta(room, currentUsername).map(testoConNomi).join(', ');  // [palacan-nomiaz3]
  }
  return testoConNomi(nomeChatOspite(room, linguaOspiti(i18n))) || room.name || '';  // [palacan-rospiti1]
}

function ConversationInfoPanel({ room, authToken, currentUsername, onClose, onAddFriend, onRename, onLeave, showToast }) {
  const { t } = useTranslation();
  useNomi();  // [palacan-nomiaz3]
  const [participants, setParticipants] = useState([]);
  const [loadingPart, setLoadingPart] = useState(true);

  useEffect(() => {
    if (!room?.id || !authToken) return;
    setLoadingPart(true);
    apiService.getRoomUsers(room.id, authToken)
      .then((data) => setParticipants(Array.isArray(data) ? data : []))
      .catch(() => setParticipants([]))
      .finally(() => setLoadingPart(false));
  }, [room?.id, authToken]);

  // [palacan-avanzi-id] copia del 'codice d'invito' (era l'identificativo della stanza) tolta

  const createdAt = room?.created_at
    ? new Date(room.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  return (
    <SlideOver title={t('dashboard.info_panel.title')} onClose={onClose}>
      <div className="flex items-center gap-3 mb-6">
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${T.accentSoftBg} ${T.accentText} ring-1 ${T.accentSoftBorder} text-lg font-semibold`}>
          {(nomeVisibileStanza(room, currentUsername) || '?').charAt(0).toUpperCase()}
        </div>
        <div>
          <p className={`font-medium ${T.text}`}>{nomeVisibileStanza(room, currentUsername) || t('dashboard.info_panel.default_room_name')}</p>
          {createdAt && <p className={`text-xs ${T.textFaint}`}>{t('dashboard.info_panel.created_on_prefix')} {createdAt}</p>}
        </div>
      </div>

      {/* [palacan-avanzi-id] riquadro 'codice d'invito' tolto: in un gruppo si entra solo su invito dal menu */}

      <div className="mb-6">
        <p className={`text-[11px] font-medium uppercase tracking-wider ${T.textFaint} mb-2.5`}>
          {t('dashboard.info_panel.participants_label')} {!loadingPart && `(${participants.length})`}
        </p>
        {loadingPart ? (
          <div className={`text-xs ${T.textFaint} py-2`}>{t('dashboard.info_panel.loading')}</div>
        ) : participants.length > 0 ? (
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {participants.map((p) => (
              <div key={p?.id || p?.username} className="flex items-center gap-2.5">
                <UserAvatar username={p?.username} size={28} />
                <span className={`text-sm ${T.text} truncate`}><Nome di={p?.username} /></span>
                {p?.username === currentUsername && (
                  <span className={`text-[10px] ${T.accentText} font-medium`}>{t('dashboard.info_panel.you_badge')}</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className={`text-xs ${T.textFaint}`}>{t('dashboard.info_panel.no_participants')}</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {onAddFriend && (
          <button
            type="button"
            onClick={() => { onAddFriend(); onClose(); }}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl ${T.accentBg} ${T.accentBgHover} py-2.5 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}
          >
            <UserPlus size={15} />
            {t('dashboard.info_panel.add_friend_button')}
          </button>
        )}

        {/* [palacan-avanzi-id] pulsante 'Copia codice d'invito' tolto */}
        {onRename && (
          <button
            type="button"
            onClick={() => { onRename(); onClose(); }}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border ${T.border} ${T.elevated} py-2.5 text-sm font-medium ${T.text} transition-colors duration-150 hover:bg-white/5`}
          >
            <Edit3 size={15} />
            {t('dashboard.info_panel.rename_button')}
          </button>
        )}

        {onLeave && (
          <button
            type="button"
            onClick={() => { onLeave(); onClose(); }}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl border ${T.dangerSoftBorder} ${T.dangerSoftBg} py-2.5 text-sm font-medium ${T.danger} transition-colors duration-150 hover:opacity-90`}
          >
            <DoorOpen size={15} />
            {t('dashboard.info_panel.leave_button')}
          </button>
        )}
      </div>
    </SlideOver>
  );
}

function RenamePanel({ room, authToken, currentUsername, onClose, onSuccess, showToast }) {  // [palacan-rinomina_gruppo] currentUsername
  const { t } = useTranslation();
  const [value, setValue] = useState(nomeMostratoStanza(room));  // [palacan-rinomina_gruppo] il nome che si vede (gruppo privato: dal dispositivo)
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!value.trim() || !room?.id) return;
    setLoading(true);
    try {
      if (typeof apiService.renameRoom !== 'function') throw new Error(t('dashboard.rename_panel.error_endpoint_unavailable'));
      // [palacan-rinomina_gruppo] gruppo privato: il server non sa chi l'ha creato (Blocco M), quindi non gli si chiede il permesso:
      // decide lo stato firmato del gruppo (solo il creatore). Il nome nuovo resta sul dispositivo e va ai membri cifrato.
      const privato = eGruppoPrivato(room);
      if (privato && apiService.creatoreGruppoNoto(room.id) !== currentUsername) throw new Error(t('account.group_rename_only_creator'));
      if (!privato) await apiService.renameRoom(room.id, value.trim(), authToken);
      if (privato) imparaNomeStanza(room.id, value.trim());
      if (privato) window.dispatchEvent(new CustomEvent('palacan:rinomina-gruppo', { detail: { roomId: room.id, nome: value.trim() } }));  // [palacan-metadati-a3.2b1]
      showToast(t('dashboard.rename_panel.success'));
      onSuccess?.(value.trim());
      onClose();
    } catch (err) {
      showToast(err?.message || t('dashboard.rename_panel.error_generic'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SlideOver title={t('dashboard.rename_panel.title')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          autoFocus value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t('dashboard.rename_panel.placeholder')}
          className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
          required
        />
        <button
          type="submit" disabled={loading || !value.trim()}
          className={`w-full rounded-2xl ${T.accentBg} ${T.accentBgHover} py-3 text-sm font-semibold text-[#0B0C11] disabled:opacity-50 transition-colors duration-150`}
        >
          {loading ? t('dashboard.rename_panel.submitting') : t('dashboard.rename_panel.submit_button')}
        </button>
      </form>
    </SlideOver>
  );
}

// [palacan-azienda58] in azienda la testata dell'elenco e' TestataAzienda, nell'app personale resta la riga di sempre
const InvolucroTestata = ({ azienda, children, ...resto }) => (azienda
  ? <TestataAzienda {...resto}>{children}</TestataAzienda>
  : <div className="flex items-center justify-between gap-2">{children}</div>);

function ContactsListPanel({ authToken, onClose, showToast }) {
  const { t } = useTranslation();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingUsername, setRemovingUsername] = useState(null);

  useEffect(() => {
    if (!authToken) return;
    setLoading(true);
    apiService.getContacts(authToken)
      .then((list) => setContacts(Array.isArray(list) ? list : []))
      .catch(() => setContacts([]))
      .finally(() => setLoading(false));
  }, [authToken]);

  const handleRemove = async (username) => {
    const confirmMsg = t(
      'dashboard.contacts_list.remove_confirm',
      `Rimuovere ${testoConNomi(username)} dai tuoi amici? Potrete tornare amici in futuro se vi ri-inviterete.`
    );
    if (!(await chiediConferma({  // [palacan-ui2]
      messaggio: confirmMsg,
      conferma: t('dashboard.chat_layout.dialog_remove', 'Remove'),
      annulla: t('dashboard.chat_layout.dialog_cancel', 'Cancel'),
      pericolo: true,
    }))) return;

    setRemovingUsername(username);
    try {
      await apiService.removeContact(username, authToken);
      setContacts((prev) => prev.filter((c) => c.username !== username));
      showToast?.(t('dashboard.contacts_list.removed', 'Contatto rimosso'));
    } catch (e) {
      console.error('Errore rimozione contatto:', e);
      showToast?.(t('dashboard.contacts_list.remove_error', 'Errore rimozione contatto'), 'error');
    } finally {
      setRemovingUsername(null);
    }
  };

  return (
    <SlideOver title={t('dashboard.contacts_list.title', 'I miei contatti')} onClose={onClose}>
      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className={`animate-spin ${T.textFaint}`} size={24} />
        </div>
      ) : contacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <Users size={32} className={T.textFaint} />
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.contacts_list.empty', 'Nessun contatto ancora')}</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {contacts.map((c) => (
            <div
              key={c.username}
              className={`flex items-center gap-3 rounded-2xl border ${T.borderSoft} ${T.surface} p-3`}
            >
              <UserAvatar username={c.username} size={40} />
              <p className={`flex-1 truncate text-sm font-medium ${T.text}`}><Nome di={c.username} /></p>
              <button
                type="button"
                onClick={() => handleRemove(c.username)}
                disabled={removingUsername === c.username}
                className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-500 transition-colors duration-150 hover:bg-red-100 disabled:opacity-50"
              >
                {removingUsername === c.username ? '...' : t('dashboard.contacts_list.remove', 'Rimuovi')}
              </button>
            </div>
          ))}
        </div>
      )}
    </SlideOver>
  );
}

// [palacan-colori2] onNuovoReparto: solo per l'amministratore di un'azienda; dal computer il menu si apre sotto il pulsante
const NewConversationTrigger = ({ onCreate, onJoin, onNuovoReparto = null, sottoIlPulsante = false, variant = 'full' }) => {
  const { t, i18n: lingua } = useTranslation();
  const [open, setOpen] = useState(false);
  const [posto, setPosto] = useState(null);
  const apriQui = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPosto(sottoIlPulsante && window.innerWidth >= 860 ? { left: Math.max(16, r.right - 300), top: r.bottom + 10, bottom: 'auto' } : null);
    setOpen(true);
  };
  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button" onClick={apriQui}
          className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)]"
          aria-label={t('dashboard.new_conversation.aria_label')}
        >
          <span className="ct-shine-sweep pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.35)_50%,transparent_65%)]" />
          <Plus size={18} className="relative text-[#0B0C11]" />
        </button>
      ) : variant === 'full' ? (
        <button
          type="button" onClick={() => setOpen(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-2xl ${T.accentBg} ${T.accentBgHover} px-5 py-2.5 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}
        >
          <Plus size={16} />
          {t('dashboard.new_conversation.button_full')}
        </button>
      ) : (
        <button
          type="button" onClick={() => setOpen(true)}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl ${T.accentBg} ${T.accentBgHover} px-4 py-2.5 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}
          aria-label={t('dashboard.new_conversation.aria_label')}
        >
          <Plus size={15} />
          {t('dashboard.new_conversation.button_full')}
        </button>
      )}
      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
              />
              <motion.div
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.15, ease: EASE }}
                style={posto || undefined}
                className={`fixed bottom-4 left-4 z-50 w-[300px] max-w-[calc(100vw-2rem)] rounded-3xl border border-[#14B8A6]/25 ${T.surface} shadow-[0_0_40px_-12px_rgba(20,184,166,0.35)] p-3`}
              >
                <button
                  type="button"
                  onClick={() => { setOpen(false); onCreate && onCreate(); }}
                  className="flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition-colors duration-150 hover:bg-white/5"
                >
                  <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${T.elevated}`}>
                    <MessageSquare size={19} className={T.accentText} />
                  </div>
                  <div>
                    <p className={`text-sm font-medium ${T.text}`}>{t('dashboard.new_conversation.dropdown_new_title')}</p>
                    <p className={`text-xs ${T.textFaint}`}>{t('dashboard.new_conversation.dropdown_new_subtitle')}</p>
                  </div>
                </button>
                {onNuovoReparto && (
                  <button
                    type="button"
                    onClick={() => { setOpen(false); onNuovoReparto(); }}
                    className="flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition-colors duration-150 hover:bg-white/5"
                  >
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${T.elevated}`}>
                      <Building2 size={19} className={T.accentText} />
                    </div>
                    <div>
                      <p className={`text-sm font-medium ${T.text}`}>{t('dashboard.admin_panel.new_room_title')}</p>
                      <p className={`text-xs ${T.textFaint}`}>{testoCasa(lingua?.language).repartoCosa}</p>
                    </div>
                  </button>
                )}
                {/* [palacan-gruppi-solo-invito] 'Entra con ID' tolto: in un gruppo si entra solo su invito */}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};

const EmptyConversationState = ({ currentUsername, isEnterprise, isAdmin, onCreate, onJoin }) => (
  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
    <div className={`mb-5 flex h-16 w-16 items-center justify-center rounded-3xl border ${T.border} ${T.surface}`}>
      <MessageSquare size={26} className={T.textMuted} />
    </div>
    <h3 className={`text-lg font-medium tracking-tight ${T.text}`}>
      {isEnterprise ? (isAdmin ? i18n.t('dashboard.empty_states.no_conversation_selected') : i18n.t('dashboard.empty_states.select_conversation')) : i18n.t('dashboard.empty_states.choose_who')}
    </h3>
    <p className={`mt-2.5 max-w-sm text-sm leading-7 ${T.textMuted}`}>
      {isEnterprise
        ? isAdmin
          ? i18n.t('dashboard.empty_states.workspace_hint')
          : i18n.t('dashboard.empty_states.workspace_hint')
        : i18n.t('dashboard.empty_states.personal_hint')}
    </p>
    {!isEnterprise && (onCreate || onJoin) && (
      <div className="mt-6 flex flex-col gap-2 w-full max-w-[220px]">
        {onCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] px-4 py-2.5 text-sm font-semibold text-[#0B0C11] transition-opacity duration-150 hover:opacity-90"
          >
            {i18n.t('dashboard.new_conversation.dropdown_new_title')}
          </button>
        )}
        {onJoin && (
          <button
            type="button"
            onClick={onJoin}
            className={`rounded-2xl border ${T.border} ${T.surface} px-4 py-2.5 text-sm font-semibold ${T.text} transition-colors duration-150 hover:bg-white/5`}
          >
            {i18n.t('dashboard.new_conversation.dropdown_join_title')}
          </button>
        )}
      </div>
    )}
  </div>
);

// [palacan-chat60] in azienda: chi c'e' dall'altra parte e un saluto pronto da mandare o cambiare
const ChatNuovaAzienda = ({ nome, seme, reparto, onSaluta }) => {
  const x = testoCasa(i18n.language);
  return (
    <div className="az-inizio">
      <Volto username={seme} size={104} reparto={reparto} />
      <b>{nome}</b>
      <p>{x.primoMessaggio}</p>
      <button type="button" className="az-bottone" onClick={() => onSaluta(x.ciao)}>{x.saluta}</button>
    </div>
  );
};

const EmptyMessagesState = () => (
  <div className={`flex min-h-[280px] items-center justify-center rounded-3xl border ${T.borderSoft} ${T.surface}/40 px-6 text-center`}>
    <div className="max-w-md">
      <h4 className={`text-base font-medium ${T.text}`}>{i18n.t('dashboard.empty_states.ready_title')}</h4>
      <p className={`mt-2 text-sm leading-7 ${T.textMuted}`}>
        {i18n.t('dashboard.empty_states.ready_subtitle')}
      </p>
    </div>
  </div>
);

// [palacan-vel3] scheletri al posto della rotella: la forma della chat e dell'elenco compare subito, poi i contenuti veri
const LoadingMessagesState = () => (
  <div className="pa-scheletro-chat" role="status" aria-busy="true">
    <span className="sr-only">{i18n.t('dashboard.empty_states.loading_conversation')}</span>
    {[['sx', 62], ['sx', 40], ['dx', 54], ['sx', 70], ['dx', 36], ['dx', 58]].map(([lato, larghezza], i) => (
      <div key={i} className={`pa-scheletro-bolla pa-scheletro-${lato}`} style={{ width: `${larghezza}%` }} />
    ))}
  </div>
);

const ScheletroElenco = () => (
  <div className="pa-scheletro-elenco" role="status" aria-busy="true">
    <span className="sr-only">{i18n.t('dashboard.info_panel.loading')}</span>
    {[64, 48, 72, 56, 40].map((larghezza, i) => (
      <div key={i} className="pa-scheletro-riga">
        <div className="pa-scheletro-avatar" />
        <div className="pa-scheletro-testi">
          <div className="pa-scheletro-linea" style={{ width: `${larghezza}%` }} />
          <div className="pa-scheletro-linea pa-scheletro-linea-piccola" style={{ width: `${larghezza - 18}%` }} />
        </div>
      </div>
    ))}
  </div>
);

const ChatBubble = ({ onRichiama, msg, isDirect, onDelete, onEdit, onHideForMe, onReply, selectionMode, selected, onLongPressStart, onToggleSelect, roomId, authToken, currentUsername, encryptReaction, decryptReaction, reactionLiveEvent, wsReconnectCount }) => {
  const { t } = useTranslation();
  const isSystem = msg?.type === 'system';
  const xa = testoAllegato(i18n?.language);  // [palacan-allegati2]

  if (isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15, ease: EASE }}
        className="flex w-full justify-center"
      >
        <span className={`rounded-full px-3 py-1 text-[11px] ${T.textFaint} ${T.elevated}`}>
          <Nome di={msg?.text} />{/* [palacan-nomiaz3] avviso scritto dal server: "<codice> si e' unito" */}
        </span>
      </motion.div>
    );
  }

  const isSelf = msg?.type === 'self';
  const isFailed = Boolean(msg?.failed);
  const chiamata = msg?.allegati || msg?.undecryptable ? null : leggiVoceChiamata(msg?.text);  // [palacan-chiamate5]
  const daSalvare = (msg?.allegati?.voci || []).filter((v) => !v.voce);  // [palacan-foto1]
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [azioniAperte, setAzioniAperte] = useState(false);  // [palacan-ui1] azioni della bolla aperte con un tocco (telefono)
  const bollaRef = useRef(null);  // [palacan-ui1]
  useEffect(() => {  // [palacan-ui1] un tocco fuori dalla bolla chiude le sue azioni
    if (!azioniAperte) return undefined;
    const fuori = (e) => { if (bollaRef.current && !bollaRef.current.contains(e.target)) setAzioniAperte(false); };
    document.addEventListener('pointerdown', fuori);
    return () => document.removeEventListener('pointerdown', fuori);
  }, [azioniAperte]);
  const confirmDeleteRef = useRef(null); // [palacan-messaggi]
  useEffect(() => { // [palacan-messaggi] chiude la conferma di eliminazione con clic fuori o Esc
    if (!confirmingDelete) return undefined;
    const fuori = (e) => { if (confirmDeleteRef.current && !confirmDeleteRef.current.contains(e.target)) setConfirmingDelete(false); };
    const esc = (e) => { if (e.key === 'Escape') setConfirmingDelete(false); };
    document.addEventListener('mousedown', fuori);
    document.addEventListener('touchstart', fuori);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fuori);
      document.removeEventListener('touchstart', fuori);
      document.removeEventListener('keydown', esc);
    };
  }, [confirmingDelete]);
  /* Reazioni REALI: cifrate con Megolm (stessa sessione dei messaggi),
     salvate/lette dal backend (endpoint gia' pronti). reactions = elenco
     grezzo decifrato [{id, username, emoji}]; localReactions (sotto) e'
     derivato per il rendering (raggruppato per emoji con conteggio). */
  const [reactions, setReactions] = useState([]);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const reactionPickerRef = useRef(null);
  const reactionPopupRef = useRef(null);
  const [showFullReactionPicker, setShowFullReactionPicker] = useState(false);
  const [reactionPickerPos, setReactionPickerPos] = useState(null);

  useEffect(() => {
    if (!showReactionPicker) setShowFullReactionPicker(false);
  }, [showReactionPicker]);

  useEffect(() => {
    if (!showReactionPicker) return undefined;
    const handleClickOutside = (e) => {
      const insideTrigger = reactionPickerRef.current && reactionPickerRef.current.contains(e.target);
      const insidePopup = reactionPopupRef.current && reactionPopupRef.current.contains(e.target);
      if (!insideTrigger && !insidePopup) {
        setShowReactionPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showReactionPicker]);
  const [reactionBusy, setReactionBusy] = useState(false);

  // [palacan-metadati-3.6] reazioni come messaggi cifrati: arrivano con la cronologia e dal vivo e sono raccolte in
  // src/utils/reazioni.js. La bolla non scarica piu' nulla dal server (prima: una richiesta per messaggio).
  useEffect(() => {
    const aggiorna = () => setReactions(reazioniDel(roomId, [msg?.id, msg?.client_msg_id]));
    aggiorna();
    window.addEventListener('palacan:reazioni-cambiate', aggiorna);
    return () => window.removeEventListener('palacan:reazioni-cambiate', aggiorna);
  }, [roomId, msg?.id, msg?.client_msg_id]);

  const localReactions = useMemo(() => {
    const byEmoji = new Map();
    for (const r of reactions) {
      const entry = byEmoji.get(r.emoji) || { emoji: r.emoji, count: 0, reactedByMe: false };
      entry.count += 1;
      if (r.username === currentUsername) entry.reactedByMe = true;
      byEmoji.set(r.emoji, entry);
    }
    return Array.from(byEmoji.values());
  }, [reactions, currentUsername]);

  const toggleLocalReaction = async (emoji) => {
    // [palacan-metadati-3.6] bersaglio: l'id del server (lo conoscono tutti); per un messaggio appena inviato, quello provvisorio
    const bersaglio = isRealMessageId(msg?.id) ? msg.id : msg?.client_msg_id;
    if (!roomId || !bersaglio || typeof encryptReaction !== 'function' || reactionBusy) return;
    const myExisting = reactions.find((r) => r.username === currentUsername);
    const removingSame = myExisting && myExisting.emoji === emoji;
    setReactionBusy(true);
    try {
      await encryptReaction(roomId, bersaglio, removingSame ? null : emoji);
    } catch (e) {
      console.error('Errore reazione:', e);
    } finally {
      setReactionBusy(false);
    }
  };
  // [palacan-ui2] gesti sulla bolla (utils/gestiBolla.js): tieni premuto -> menu del messaggio, scorri a destra ->
  // rispondi, doppio tocco -> cuore. Prima: tenere premuto entrava subito nella selezione (ora e' la voce "Seleziona").
  const [menuAperto, setMenuAperto] = useState(null);  // rettangolo della bolla mentre il menu e' aperto
  const puoEliminare = isSelf && isRealMessageId(msg?.id) && typeof onDelete === 'function';
  // [palacan-elimina1] i propri messaggi: per me o per tutti. Quelli ricevuti: solo per me (prima non si poteva affatto)
  const quantiFile = msg?.allegati?.voci?.length || 0;
  const elimina = typeof onDelete === 'function' && isRealMessageId(msg?.id) && !selectionMode ? {
    titolo: xa.elimina.titolo,
    nota: quantiFile > 1 ? xa.elimina.tanti.replace('{n}', quantiFile) : '',
    perMe: typeof onHideForMe === 'function' ? onHideForMe : undefined,
    perTutti: puoEliminare ? onDelete : undefined,
  } : undefined;
  const puoSelezionare = isSelf && isRealMessageId(msg?.id) && typeof onLongPressStart === 'function';
  const reazioneMia = (reactions.find((r) => r.username === currentUsername) || {}).emoji || null;
  const gesti = usaGestiBolla({
    attivo: !selectionMode && !isFailed,
    onTieniPremuto: (rettangolo) => setMenuAperto(rettangolo || {}),
    onRispondi: typeof onReply === 'function' ? onReply : undefined,
    onDoppioTocco: () => toggleLocalReaction('❤️'),
  });
  const apriTutteLeEmoji = () => {
    const r = menuAperto || {};
    setReactionPickerPos({ top: r.top ?? 200, left: isSelf ? (r.right ?? 300) : (r.left ?? 20) });
    setShowFullReactionPicker(true);
    setShowReactionPicker(true);
  };
  const testoDaCopiare = String((msg?.allegati ? msg.allegati.dida : msg?.text) || '');  // [palacan-elimina1] di una foto si copia la didascalia, non il nome del file
  const copiaTesto = () => {
    try {
      if (navigator.clipboard && testoDaCopiare) navigator.clipboard.writeText(testoDaCopiare);
    } catch (_) {
      /* appunti non disponibili */
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className={`flex w-full ${isSelf ? 'justify-end' : 'justify-start'}`}
    >
      <div
        className={`group max-w-[88%] px-3.5 py-2.5 md:max-w-[68%] transition-all duration-200 relative overflow-hidden ${
          isFailed
            ? `rounded-3xl border ${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.text}`
            : isSelf
              ? `rounded-t-3xl rounded-bl-3xl rounded-br-lg bg-[linear-gradient(160deg,#5AA3F0_0%,#3878D4_100%)] text-white shadow-[0_8px_20px_-6px_rgba(56,120,212,0.45)] hover:shadow-[0_14px_30px_-8px_rgba(56,120,212,0.55)] hover:-translate-y-0.5 before:content-[''] before:absolute before:inset-x-0 before:top-0 before:h-1/2 before:bg-[linear-gradient(180deg,rgba(255,255,255,0.25)_0%,rgba(255,255,255,0)_100%)] before:pointer-events-none`
              : `rounded-t-3xl rounded-br-3xl rounded-bl-lg border ${T.borderSoft} bg-white ${T.text} shadow-[0_4px_16px_-4px_rgba(28,37,48,0.12)] hover:shadow-[0_10px_26px_-6px_rgba(28,37,48,0.18)] hover:-translate-y-0.5 before:content-[''] before:absolute before:inset-x-0 before:top-0 before:h-1/2 before:bg-[linear-gradient(180deg,rgba(255,255,255,0.7)_0%,rgba(255,255,255,0)_100%)] before:pointer-events-none`
        } ${selectionMode && isSelf ? (selected ? 'ring-2 ring-red-400 cursor-pointer' : 'ring-1 ring-white/20 cursor-pointer') : ''}`}
        ref={bollaRef} /* [palacan-ui1] [palacan-ui2] gesti: tieni premuto, scorri a destra, doppio tocco */
        data-menu={menuAperto ? 'aperto' : undefined}
        style={gesti.stile}
        onClick={selectionMode && isSelf ? onToggleSelect : gesti.onClick}
        onClickCapture={selectionMode ? (e) => { if (!e.target.closest?.('.al-bolla')) return; e.preventDefault(); e.stopPropagation(); if (isSelf) onToggleSelect(); } : gesti.onClickCapture}  /* [palacan-elimina1] scegliendo i messaggi, una foto si seleziona invece di aprirsi */
        onPointerDown={gesti.onPointerDown}
        onPointerMove={gesti.onPointerMove}
        onPointerUp={gesti.onPointerUp}
        onPointerCancel={gesti.onPointerCancel}
        onContextMenu={gesti.onContextMenu}
      >
        {gesti.spostamento > 8 && (
          <span className="pa-freccia-risposta" style={{ opacity: Math.min(1, gesti.spostamento / 64) }} aria-hidden="true">
            <Reply size={15} />
          </span>
        )}
        <MenuMessaggio
          aperto={Boolean(menuAperto)}
          rettangolo={menuAperto}
          isSelf={isSelf}
          testo={testoDaCopiare.slice(0, 240)}
          reazioneMia={reazioneMia}
          t={t}
          onReagisci={typeof encryptReaction === 'function' ? (emoji) => toggleLocalReaction(emoji) : undefined}
          onAltreEmoji={apriTutteLeEmoji}
          onRispondi={typeof onReply === 'function' ? onReply : undefined}
          onCopia={copiaTesto}
          onSeleziona={puoSelezionare ? onLongPressStart : undefined}
          onModifica={typeof onEdit === 'function' && isRealMessageId(msg?.id) && modificabile(msg) ? onEdit : undefined}  /* [palacan-messaggi1] */
          testoModifica={xa.modifica}
          onSalva={daSalvare.length ? () => salvaVoci(daSalvare, { roomId, token: authToken, io: currentUsername }).catch(() => {}) : undefined}  /* [palacan-foto1] */
          testoSalva={xa.salvaFoto}
          elimina={elimina}  /* [palacan-elimina1] */
          onChiudi={() => setMenuAperto(null)}
        />
                {!isSelf && !isDirect && (
          <p className={`mb-1 text-[11px] font-medium ${T.accentText}`}>
            {(msg?.sender || msg?.sender_username) ? <Nome di={msg.sender || msg.sender_username} /> : t('dashboard.chat_bubble.default_sender')}
          </p>
        )}
        {msg?.replyTo && (
          <div className={`mb-1 border-l-2 pl-2 ${
            isSelf ? 'border-[#0B0C11]/40' : T.accentSoftBorder
          }`}>
            {!msg.replyTo.scaduto && (  /* [palacan-autoelim3] citazione di un messaggio scaduto: niente autore ne' testo */
              <p className={`truncate text-[10px] font-semibold leading-tight ${isSelf ? 'text-[#0B0C11]/70' : T.accentText}`}>
                <Nome di={msg.replyTo.sender} />
              </p>
            )}
            <p className={`truncate text-[11px] leading-tight ${isSelf ? 'text-[#0B0C11]/55' : T.textFaint} ${msg.replyTo.scaduto ? 'italic' : ''}`}>
              {msg.replyTo.scaduto ? t('dashboard.chat_bubble.reply_expired', 'Messaggio scaduto') : msg.replyTo.text}
            </p>
          </div>
        )}
        {msg?.undecryptable ? (
          <p className={`flex items-center gap-1.5 break-words text-[15px] italic leading-7 ${isSelf ? 'text-[#0B0C11]/70' : T.textFaint}`}>
            🔒 {t('dashboard.chat_bubble.undecryptable')}
          </p>
        ) : (
          <>
            {!isSelf && isDirect && (
              <p className="mb-0.5 text-xs font-semibold text-[#0F766E]">
                {(msg?.sender || msg?.sender_username) ? <Nome di={msg.sender || msg.sender_username} /> : t('dashboard.chat_bubble.default_sender')}
              </p>
            )}
            {chiamata && <VoceChiamata voce={chiamata} mia={isSelf} onRichiama={selectionMode ? undefined : onRichiama} />}  {/* [palacan-chiamate5] */}
            {msg?.allegati && <AllegatiBolla onElimina={elimina ? () => setMenuAperto({ ...(bollaRef.current?.getBoundingClientRect().toJSON?.() || {}), elimina: true }) : undefined} messaggio={msg} allegati={msg.allegati} roomId={roomId} token={authToken} io={currentUsername} />}  {/* [palacan-allegati2] */}
            {!chiamata && (!msg?.allegati || msg.allegati.dida) && <p className={`break-words [overflow-wrap:anywhere] text-[15px] leading-[1.85] tracking-[-0.15px] ${isSelf ? 'font-medium' : 'font-normal'}`}>
              {msg?.allegati?.dida || testoVoceChiamata(msg?.text, t) || msg?.text || msg?.body || t('dashboard.chat_bubble.unreadable')}  {/* [palacan-rifiniture1] registro chiamate nella lingua di chi legge */}
            </p>}
          </>
        )}
        <div className="mt-0.5 flex justify-end">
          {isFailed ? (
            <p className={`text-[11px] font-medium ${isSelf ? T.danger : T.danger}`}>
              ⚠ {t('dashboard.chat_bubble.not_sent')}{msg?.failReason === 'muted' ? ` · ${t('dashboard.chat_bubble.muted_suffix')}` : ''}
              {/* [palacan-metadati-3.4d-ter] nuovo tentativo di un messaggio in coda di uscita */}
              {msg?.failReason === 'offline' && (
                <button
                  type="button"
                  aria-label={t('dashboard.chat_bubble.retry', { defaultValue: 'Retry' })}
                  title={t('dashboard.chat_bubble.retry', { defaultValue: 'Retry' })}
                  className="ml-2 font-semibold"
                  onClick={() => window.dispatchEvent(new CustomEvent('palacan:riprova-messaggio', { detail: { id: msg?.id } }))}
                >
                  ↻
                </button>
              )}
            </p>
          ) : (
            <p className={`text-[11px] ${isSelf ? 'text-[#0B0C11]/60' : T.textFaint}`}>
              {msg?.modificato ? `${xa.modificato} · ` : ''}{formatTime(msg)}
            </p>
          )}
        </div>

        {localReactions.length > 0 && (
          <div className={`mt-1 flex flex-wrap items-center gap-1 ${isSelf ? 'justify-end' : 'justify-start'}`}>
            {localReactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => toggleLocalReaction(r.emoji)}
                className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors duration-150 ${
                  r.reactedByMe ? 'border-[#14B8A6]' : T.borderSoft
                } ${T.surface}`}
                style={r.reactedByMe ? { background: 'rgba(20,184,166,0.12)' } : undefined}
              >
                <span>{r.emoji}</span>
                <span className={T.textFaint}>{r.count}</span>
              </button>
            ))}
          </div>
        )}
        {!isFailed && !selectionMode && (typeof onReply === 'function' || (isSelf && isRealMessageId(msg?.id) && typeof onDelete === 'function')) && (
          <div className={`mt-0.5 flex items-center gap-2 ${isSelf ? 'justify-end' : 'justify-start'}`}>
            {typeof onReply === 'function' && (
              <button
                type="button"
                onClick={onReply}
                className={`flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium ${T.text} opacity-60 transition-all duration-150 hover:opacity-100 hover:bg-black/10 hover:scale-105 active:scale-95`}
                aria-label={t('dashboard.chat_bubble.reply_aria')}
              >
                <Reply size={11} />
                {t('dashboard.chat_bubble.reply_button')}
              </button>
            )}
            {isSelf && isRealMessageId(msg?.id) && typeof onDelete === 'function' && (
              confirmingDelete ? (
                <div ref={confirmDeleteRef} className="flex items-center gap-1.5 rounded-lg bg-black/20 px-1.5 py-0.5">
                  {typeof onHideForMe === 'function' && (
                    <button
                      type="button"
                      onClick={() => { setConfirmingDelete(false); onHideForMe(); }}
                      className={`rounded px-1.5 py-0.5 text-[10px] ${T.text} opacity-80 hover:bg-white/10`}
                    >
                      {t('dashboard.chat_bubble.delete_for_me')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setConfirmingDelete(false); onDelete(); }}
                    className="rounded-full px-2 py-1 text-[10px] font-medium text-red-400 transition-all duration-150 hover:bg-white/10 hover:scale-105 active:scale-95"
                  >
                    {t('dashboard.chat_bubble.delete_for_all')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className={`rounded px-1.5 py-0.5 text-[10px] ${T.text} opacity-70 hover:bg-white/10`}
                  >
                    {t('dashboard.chat_bubble.cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className={`flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] ${T.text} opacity-60 transition-opacity duration-150 hover:opacity-100`}
                  aria-label={t('dashboard.chat_bubble.delete_aria')}
                >
                  <Trash2 size={11} />
                  {t('dashboard.chat_bubble.delete_button')}
                </button>
              )
            )}
            <div className="relative" ref={reactionPickerRef}>
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setReactionPickerPos({ top: rect.top, left: isSelf ? rect.right : rect.left });
                  setShowReactionPicker((v) => !v);
                }}
                className={`flex h-5 w-5 items-center justify-center rounded-full border ${isSelf ? 'border-black/15 bg-black/[0.06]' : `${T.borderSoft} ${T.surface}`} opacity-60 transition-opacity duration-150 hover:opacity-100`}  /* [palacan-mobile1] visibile anche sulla bolla chiara */
                aria-label={t('dashboard.chat_bubble.react_aria', 'React')}
              >
                <Smile size={11} className={isSelf ? 'text-[#0B0C11]/70' : T.textFaint} />
              </button>
              {showReactionPicker && reactionPickerPos && createPortal(
                <div
                  ref={reactionPopupRef}
                  style={{
                    position: 'fixed',
                    top: reactionPickerPos.top,
                    left: reactionPickerPos.left,
                    transform: isSelf ? 'translate(-100%, calc(-100% - 8px))' : 'translate(0, calc(-100% - 8px))',
                  }}
                  className={
                    showFullReactionPicker
                      ? 'z-[200]'
                      : `z-[200] flex gap-1 rounded-full border ${T.border} bg-white p-1.5 shadow-[0_8px_24px_-4px_rgba(23,23,43,0.25)]`
                  }
                >
                  {showFullReactionPicker ? (
                    <EmojiPicker emojiStyle="native" theme={temaEmoji()}
                      onEmojiClick={(emojiData) => { toggleLocalReaction(emojiData.emoji); setShowReactionPicker(false); }}
                      width={270}
                      height={330}
                      previewConfig={{ showPreview: false }}
                      searchPlaceholder={i18n.t('dashboard.chat_layout.emoji_search')}
                      skinTonesDisabled
                    />
                  ) : (
                    <>
                      {['👍', '❤️', '😂', '😮', '😢'].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => { toggleLocalReaction(emoji); setShowReactionPicker(false); }}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform duration-150 hover:scale-125"
                        >
                          {emoji}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setShowFullReactionPicker(true)}
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${T.textFaint} transition-transform duration-150 hover:scale-110`}
                        aria-label={t('dashboard.chat_bubble.more_emoji_aria', 'More emoji')}  /* [palacan-mobile1] */
                      >
                        +
                      </button>
                    </>
                  )}
                </div>,
                document.body
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const getDirectRoomOthers = (room) =>
  (Array.isArray(room?.participant_usernames) && room.participant_usernames) ||
  (Array.isArray(room?.participantUsernames) && room.participantUsernames) ||
  [];

const ConversationListItem = ({ room, currentRoom, onClick, draftText, isMuted, isFavorite }) => {
  const { t } = useTranslation();
  const active = isCurrentRoom(currentRoom, room);
  const roomId = normalizeRoomId(room?.id);
  const hasPassword = getRoomPasswordFlag(room);
  const relativeTime = formatRelativeRoomTime(room);
  const unread = Number(room?.unread_count ?? room?.unreadCount ?? 0);
  // [palacan-antep1] il server non conosce i messaggi (cifrati): l'anteprima viene dal dispositivo; con messaggi nuovi
  // non ancora aperti si dice quanti sono, invece di mostrare una riga vecchia
  const anteprimaDi = usaAnteprime();
  const locale = anteprimaDi(room?.id);
  const preview = getMessagePreview(room)
    || (unread > 0 ? t('dashboard.list_item.new_messages', { count: unread }) : null)
    || (locale ? `${locale.mio ? `${t('dashboard.list_item.you_prefix')} ` : ''}${locale.testo}` : null);

  const isDirect = room?.room_kind === 'direct';
  const isDepartment = room?.room_kind === 'department' || (room?.is_corporate && !room?.room_kind);
  const others = isDirect ? getDirectRoomOthers(room) : [];
  const n = useNomi();  // [palacan-nomiaz3]
  const directDisplayName = isDirect && others.length > 0 ? others.map(n).join(', ') : null;
  const avatarSeed = isDirect ? (others[0] || room?.name || roomId) : (room?.name || roomId);
  const displayName = directDisplayName || n(nomeChatOspite(room, linguaOspiti(i18n))) || room?.name || t('dashboard.list_item.default_room_name');  // [palacan-rospiti1]

  return (
    <button
      type="button" onClick={() => onClick(room)}
      data-attiva={active ? 'si' : undefined} /* [palacan-ui1] */
      data-tipo={isDirect ? 'persona' : 'reparto'}  /* [palacan-azienda58] */
      data-non-letti={unread > 0 ? 'si' : undefined}
      className={`pa-riga-chat w-full rounded-2xl border p-3 text-left transition-colors duration-150 ${
        active
          ? `${T.accentSoftBorder} ${T.accentSoftBg}`
          : `${T.borderSoft} ${T.surfaceHover}`
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <UserAvatar username={avatarSeed} size={44} />
          {isDepartment && (
            <div className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-lg bg-[#4FC3F7] ring-2 ring-[#0B0C11]">
              <Building2 size={9} className="text-[#0B0C11]" />
            </div>
          )}
          {room?.is_corporate && !isDepartment && (
            <div className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-lg bg-white/20 ring-2 ring-[#0B0C11]">
              <MessageSquare size={9} className="text-white" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className={`truncate text-base font-semibold ${active ? T.accentText : T.text}`}>
                  {displayName}
                </p>
                {hasPassword && <Lock size={10} className={`shrink-0 ${T.textFaint}`} />}
                {isMuted && <BellOff size={10} className={`shrink-0 ${T.textFaint}`} />}
                {isFavorite && <Star size={10} className={`shrink-0 fill-current ${T.accentText}`} />}
              </div>
              {draftText ? (  /* [palacan-e2e1] data-anteprima: le prove end-to-end distinguono l'anteprima dalla bolla */
                <p data-anteprima="si" className={`mt-1 line-clamp-1 text-sm ${T.textFaint}`}>
                  <span className="font-medium text-[#14B8A6]">{t('dashboard.list_item.draft_label')}</span> {draftText}
                </p>
              ) : (
                <p data-anteprima="si" className={`mt-1 line-clamp-1 text-sm ${T.textFaint}`}>
                  {preview || t('dashboard.list_item.no_message')}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              {relativeTime && (
                <span className={`pa-riga-ora text-[11px] ${T.textFaint}`}>{relativeTime}</span>
              )}
              {unread > 0 && (
                <span className={`pa-badge inline-flex min-w-[1.3rem] items-center justify-center rounded-full ${T.accentBg} px-1.5 py-0.5 text-[10px] font-semibold text-[#0B0C11]`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </button>
  );
};

export const splitRoomsByKind = (rooms) => {
  const departments = [];
  const directs = [];
  rooms.forEach((r) => {
    if (r?.room_kind === 'direct') directs.push(r);
    else departments.push(r);
  });
  return { departments, directs };
};

const ConversationTimeline = ({ rooms, currentRoom, onRoomClick, drafts, mutedOverrides, favoriteOverrides }) => {
  const { t } = useTranslation();
  if (!rooms.length) {
    return (
      <div className={`rounded-2xl border border-dashed ${T.borderSoft} p-4 text-sm ${T.textFaint}`}>
        {t('dashboard.timeline.empty')}
      </div>
    );
  }

  const favoriteRooms = rooms.filter((r) => resolveRoomFavorite(r, favoriteOverrides));
  const restRooms = rooms.filter((r) => !resolveRoomFavorite(r, favoriteOverrides));
  const groups = groupRoomsByTime(restRooms);

  return (
    <div className="space-y-4">
      {favoriteRooms.length > 0 && (
        <div>
          <p className={`mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
            {t('dashboard.timeline.favorites_label')}
          </p>
          <div className="space-y-1">
            {favoriteRooms.map((room) => (
              <ConversationListItem
                key={normalizeRoomId(room?.id) || room?.name}
                room={room}
                currentRoom={currentRoom}
                onClick={onRoomClick}
                draftText={drafts?.[normalizeRoomId(room?.id)]}
                isMuted={resolveRoomMuted(room, mutedOverrides)}
                isFavorite={true}
              />
            ))}
          </div>
        </div>
      )}
      {groups.map((group) => (
        <div key={group.label}>
          <p className={`mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
            {group.label}
          </p>
          <div className="space-y-1">
            {group.rooms.map((room) => (
              <ConversationListItem
                key={normalizeRoomId(room?.id) || room?.name}
                room={room}
                currentRoom={currentRoom}
                onClick={onRoomClick}
                draftText={drafts?.[normalizeRoomId(room?.id)]}
                isMuted={resolveRoomMuted(room, mutedOverrides)}
                isFavorite={false}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

// [palacan-aziendaux2] I due moduli dell'amministratore: prima nella colonna stretta a destra (che ora non c'e' piu'),
// adesso in cima alle sezioni Reparti e Persone dell'Amministrazione. Stessa logica di prima; in piu' l'esito
// (riuscito o errore) si vede sotto il pulsante: prima un errore finiva solo nella console del browser.
const EsitoModulo = ({ esito }) => (esito && esito.testo ? (
  <p role={esito.errore ? 'alert' : 'status'} className={`text-xs leading-relaxed ${esito.errore ? 'text-red-400' : 'text-[#14B8A6]'}`}>
    {esito.testo}
  </p>
) : null);

const NuovoRepartoForm = ({ handleCreateCorporateRoom, roomNameInput, setRoomNameInput, roomPwdInput, setRoomPwdInput, loadingAdmin, esito, conMe, setConMe }) => {
  const { t, i18n } = useTranslation();
  const xr = testoReparti(i18n?.language);  // [palacan-persone1]
  return (
    <div className={`rounded-3xl border ${T.border} ${T.surface} p-4`}>
      <h3 className={`mb-3 text-sm font-medium ${T.text}`}>{t('dashboard.admin_panel.new_room_title')}</h3>
      <form onSubmit={handleCreateCorporateRoom} className="space-y-2.5">
        <input
          type="text"
          value={roomNameInput}
          onChange={(e) => setRoomNameInput(e.target.value)}
          placeholder={t('dashboard.admin_panel.room_name_placeholder')}
          required
          className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-2.5 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
        />
        <CampoSegreto
          {...NON_E_LA_PASSWORD /* [palacan-o1segreti] password della stanza, non dell'account */}
          autoComplete="new-password"  /* [palacan-fuori1] "off" Chrome lo ignora e ci mette la password salvata */
          valore={roomPwdInput}
          onCambia={setRoomPwdInput}
          placeholder={t('dashboard.admin_panel.room_password_placeholder')}
          aria-label={t('dashboard.admin_panel.room_password_placeholder')}
          className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-2.5 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
        />
        <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border ${T.border} ${T.elevated} p-3`}>  {/* [palacan-persone1] */}
          <input
            type="checkbox" checked={conMe} onChange={(e) => setConMe(e.target.checked)} aria-describedby="pa-con-me"
            style={{ appearance: 'auto', WebkitAppearance: 'checkbox', opacity: 1 }} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#14B8A6]"
          />
          <span>
            <span className={`block text-sm font-medium ${T.text}`}>{xr.conMe}</span>
            <span id="pa-con-me" className={`mt-0.5 block text-[13px] leading-relaxed ${T.textMuted}`}>{xr.conMeNota}</span>
          </span>
        </label>
        <button
          type="submit"
          disabled={loadingAdmin}
          className={`w-full rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] px-4 py-2.5 text-sm font-medium text-[#0B0C11] transition-opacity duration-150 hover:opacity-90 disabled:opacity-50`}
        >
          {t('dashboard.admin_panel.create_room_button')}
        </button>
        <EsitoModulo esito={esito} />
      </form>
    </div>
  );
};

const NuovaPersonaForm = ({
  handleCreateEmployee, newEmpUser, setNewEmpUser, newEmpPass, setNewEmpPass, loadingAdmin,
  corporateRooms, selectedRoomIds, onToggleRoomSelection, esito, senzaNomi, onConsegnata,
}) => {
  const { t, i18n } = useTranslation();
  return (
    <div className={`rounded-3xl border ${T.border} ${T.surface} p-4`}>
      <h3 className={`mb-3 text-sm font-medium ${T.text}`}>{t('dashboard.admin_panel.new_person_title')}</h3>
      <form onSubmit={handleCreateEmployee} className="space-y-2.5">
        <input
          autoComplete="off" name="nuova-persona" required value={newEmpUser}  /* [palacan-fuori1] non e' il nome di chi accede: Chrome ci metteva quello dell'amministratore */
          onChange={(e) => setNewEmpUser(e.target.value.toLowerCase())}
          pattern={SCHEMA_NOME_UTENTE_HTML /* [palacan-dic7] nome NUOVO del dipendente: il browser blocca l'invio se non va bene */}
          title={t('account.username_rules')}
          placeholder={t('dashboard.admin_panel.username_placeholder')}
          className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-2.5 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
        />
        {senzaNomi ? (  /* [palacan-provv1] azienda nuova: la password provvisoria la genera l'app */
          <p className={`text-xs leading-relaxed ${T.textMuted}`}>{testoProvvisoria(i18n.language).spiega}</p>
        ) : (<>
        <CampoSegreto
          {...NON_E_LA_PASSWORD /* [palacan-o1segreti] password TEMPORANEA del dipendente: Chrome non deve salvarla al posto di quella dell'amministratore */}
          required
          autoComplete="new-password"  /* [palacan-fuori1] "off" Chrome lo ignora e ci mette la password salvata */
          valore={newEmpPass}
          onCambia={setNewEmpPass}
          placeholder={t('dashboard.admin_panel.temp_password_placeholder')}
          aria-label={t('dashboard.admin_panel.temp_password_placeholder')}
          className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-2.5 text-sm ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
        />
        {/* [palacan-password1] le regole della password provvisoria, colorate come nella registrazione: ✓ verde quando la
            regola e' rispettata (le stesse che controlla il server); il pulsante si attiva solo con tutte verdi */}
        <PasswordRequirementsChecklist password={newEmpPass} />
        </>)}

        <div className={`rounded-2xl border ${T.border} ${T.elevated} p-3`}>
          <p className={`mb-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
            {t('dashboard.admin_panel.rooms_to_associate_label')}
          </p>
          {corporateRooms.length > 0 ? (
            <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {corporateRooms.map((room) => {
                const roomId = normalizeRoomId(room?.id);
                const checked = Array.isArray(selectedRoomIds) && selectedRoomIds.includes(roomId);
                return (
                  <label
                    key={roomId || room?.name}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2 py-1.5 transition-colors duration-150 ${checked ? 'border-[#14B8A6]/50 bg-[#14B8A6]/10' : 'border-transparent hover:bg-white/5'}`}
                  >
                    {/* [palacan-pannello1] casella sempre visibile (prima il tema la rendeva invisibile: non si capiva se il reparto era scelto) */}
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleRoomSelection?.(roomId)}
                      style={{ appearance: 'auto', WebkitAppearance: 'checkbox', opacity: 1, colorScheme: 'dark' }}
                      className={`h-4 w-4 shrink-0 cursor-pointer accent-[#14B8A6]`}
                    />
                    <span className={`truncate text-sm ${T.text}`}>{nomeVisibileStanza(room, null) || t('dashboard.admin_panel.default_room_name')}</span>
                    {checked && <Check size={14} className="ml-auto shrink-0 text-[#14B8A6]" aria-hidden="true" />}
                  </label>
                );
              })}
            </div>
          ) : (
            <p className={`text-xs ${T.textFaint}`}>
              {t('dashboard.admin_panel.no_workspace_rooms')}
            </p>
          )}
          {corporateRooms.length > 0 && !(Array.isArray(selectedRoomIds) && selectedRoomIds.length > 0) && (  /* [palacan-pannello1] avviso: senza reparto */
            <p className="mt-2 text-[11px] leading-relaxed text-amber-300/90">{t('dashboard.admin_panel.no_room_selected_hint')}</p>
          )}
        </div>

        <button
          disabled={loadingAdmin || !isPasswordValid(newEmpPass)} type="submit"
          className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] py-2.5 text-sm font-semibold text-[#0B0C11] disabled:opacity-50 transition-opacity duration-150 hover:opacity-90`}
        >
          {loadingAdmin ? <RefreshCw className="animate-spin" size={16} /> : t('dashboard.admin_panel.add_person_button')}
        </button>
        <EsitoModulo esito={esito} />
        {esito?.password && <PasswordDaConsegnare key={esito.password} nome={esito.nome} password={esito.password} onFatto={onConsegnata} />}
      </form>
    </div>
  );
};

const InvitePanel = ({
  onClose, creatingInvite, generatedInviteLink, inviteLinkCreateError, onCopy,
}) => {
  const { t } = useTranslation();
  const linkUrl = (generatedInviteLink?.invite_path || generatedInviteLink?.invitePath)
    ? `${window.location.origin}${generatedInviteLink.invite_path || generatedInviteLink.invitePath}`
    : (generatedInviteLink?.url || '');

  return (
    <SlideOver
      title={t('dashboard.invite_panel.title')}
      subtitle={t('dashboard.invite_panel.subtitle')}
      onClose={onClose}
    >
      {creatingInvite ? (
        <div className="flex flex-col items-center gap-3 py-10">
          <Loader2 size={20} className={`${T.textFaint} animate-spin`} />
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.invite_panel.generating')}</p>
        </div>
      ) : inviteLinkCreateError ? (
        <div className={`rounded-2xl border ${T.dangerSoftBorder} ${T.dangerSoftBg} p-4 text-sm ${T.danger}`}>
          {inviteLinkCreateError}
        </div>
      ) : linkUrl ? (
        <div className="space-y-4">
          <div className={`rounded-2xl border ${T.border} ${T.elevated} px-4 py-3`}>
            <p className={`text-[11px] font-medium uppercase tracking-wider ${T.textFaint} mb-1.5`}>
              {t('dashboard.invite_panel.link_label')}
            </p>
            <p className={`break-all text-sm font-mono ${T.accentText}`}>{linkUrl}</p>
          </div>

          <button
            type="button" onClick={onCopy}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl ${T.accentBg} ${T.accentBgHover} py-2.5 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}
          >
            <Copy size={15} />
            {t('dashboard.invite_panel.copy_button')}
          </button>

          <p className={`text-center text-xs ${T.textFaint}`}>
            {t('dashboard.invite_panel.disclaimer')}
          </p>
        </div>
      ) : (
        <p className={`text-sm ${T.textFaint}`}>{t('dashboard.invite_panel.no_link')}</p>
      )}
    </SlideOver>
  );
};

const AddFriendPanel = ({ roomId, roomName, onClose, onSearch, onInvite, showToast }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [invitedUsernames, setInvitedUsernames] = useState(() => new Set());
  const [invitingUsername, setInvitingUsername] = useState(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }

    setSearching(true);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = typeof onSearch === 'function' ? await onSearch(trimmed) : [];
        setResults(Array.isArray(res) ? res : []);
      } catch (_) {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => { if (debounceRef.current) window.clearTimeout(debounceRef.current); };
  }, [query, onSearch]);

  const handleInviteClick = async (user) => {
    if (!user?.username || invitedUsernames.has(user.username)) return;
    if (typeof onInvite !== 'function' || !roomId) return;

    setInvitingUsername(user.username);
    try {
      await onInvite(roomId, user.username);
      setInvitedUsernames((prev) => new Set(prev).add(user.username));
      showToast(`${t('dashboard.add_friend_panel.invite_sent_prefix')} ${user.username}`);
      if (typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] invito fatto: il pannello si chiude
    } catch (err) {
      showToast(err?.message || t('dashboard.add_friend_panel.error_invite'), 'error');
    } finally {
      setInvitingUsername(null);
    }
  };

  return (
    <SlideOver
      title={t('dashboard.add_friend_panel.title')}
      subtitle={roomName ? `${t('dashboard.add_friend_panel.subtitle_with_room')} "${roomName}"` : t('dashboard.add_friend_panel.subtitle_generic')}
      onClose={onClose}
    >
      <div className={`mb-4 flex items-center gap-2 rounded-2xl border ${T.borderSoft} ${T.elevated} px-3 py-2.5 transition-colors duration-150 focus-within:border-[#14B8A6] focus-within:ring-2 focus-within:ring-[#14B8A6]/20`}>
        <Search size={15} className={`${T.textFaint} shrink-0`} />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('dashboard.add_friend_panel.search_placeholder')}
          name="cerca_utente"
          autoComplete="off"
          className={`w-full bg-transparent text-sm ${T.text} outline-none placeholder:${T.textFaint}`}
        />
        {searching && <Loader2 size={14} className={`${T.textFaint} animate-spin shrink-0`} />}
      </div>
      <p className={`-mt-2 mb-4 px-1 text-[11px] leading-snug ${T.textFaint}`}>
        {t('dashboard.add_friend_panel.exact_name_hint')}{/* [palacan-ricerca_passphrase] */}
      </p>

      {query.trim().length < 2 ? (
        <p className={`py-6 text-center text-sm ${T.textFaint}`}>
          {t('dashboard.add_friend_panel.min_chars_hint')}
        </p>
      ) : searching ? (
        <div className="flex flex-col items-center gap-3 py-8">
          <Loader2 size={18} className={`${T.textFaint} animate-spin`} />
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.add_friend_panel.searching')}</p>
        </div>
      ) : results.length === 0 ? (
        <p className={`py-6 text-center text-sm ${T.textFaint}`}>{t('dashboard.add_friend_panel.no_users_found')}</p>
      ) : (
        <div className="space-y-2">
          {results.map((user) => {
            const already = invitedUsernames.has(user.username);
            const inviting = invitingUsername === user.username;
            return (
              <div
                key={user.id || user.username}
                className={`flex items-center gap-3 rounded-2xl border ${T.borderSoft} ${T.elevated} p-3`}
              >
                <UserAvatar username={user.username} size={34} />
                <span className={`flex-1 truncate text-sm font-medium ${T.text}`}><Nome di={user.username} /></span>
                <button
                  type="button"
                  disabled={already || inviting}
                  onClick={() => handleInviteClick(user)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    already
                      ? `${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText} border cursor-default`
                      : `${T.accentBg} ${T.accentBgHover} text-[#0B0C11] disabled:opacity-50`
                  }`}
                >
                  {already ? t('dashboard.add_friend_panel.already_invited') : inviting ? '…' : t('dashboard.add_friend_panel.invite_button')}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </SlideOver>
  );
};

const RosterPanel = ({ room, authToken, currentUsername, onClose, onStartDirectChat, showToast }) => {
  const { t } = useTranslation();
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingUsername, setStartingUsername] = useState(null);

  useEffect(() => {
    if (!room?.id || !authToken) return;
    setLoading(true);
    apiService.getRoomUsers(room.id, authToken)
      .then((data) => setParticipants(Array.isArray(data) ? data : []))
      .catch(() => setParticipants([]))
      .finally(() => setLoading(false));
  }, [room?.id, authToken]);

  const handleStartChat = async (username) => {
    if (!username || username === currentUsername) return;
    if (typeof onStartDirectChat !== 'function') return;
    setStartingUsername(username);
    try {
      await onStartDirectChat(username);
      onClose();
    } catch (err) {
      showToast(err?.message || t('dashboard.roster_panel.error_open_chat'), 'error');
    } finally {
      setStartingUsername(null);
    }
  };

  return (
    <SlideOver
      title={t('dashboard.roster_panel.title')}
      subtitle={nomeVisibileStanza(room, currentUsername) ? `${t('dashboard.roster_panel.subtitle_with_room')} "${nomeVisibileStanza(room, currentUsername)}"` : t('dashboard.roster_panel.subtitle_generic')}
      onClose={onClose}
    >
      {loading ? (
        <div className="flex flex-col items-center gap-3 py-10">
          <Loader2 size={20} className={`${T.textFaint} animate-spin`} />
          <p className={`text-sm ${T.textFaint}`}>{t('dashboard.roster_panel.loading')}</p>
        </div>
      ) : participants.length === 0 ? (
        <p className={`py-8 text-center text-sm ${T.textFaint}`}>{t('dashboard.roster_panel.no_colleagues')}</p>
      ) : (
        <div className="space-y-2">
          {participants.map((p) => {
            const isSelf = p?.username === currentUsername;
            const starting = startingUsername === p?.username;
            return (
              <div
                key={p?.id || p?.username}
                className={`flex items-center gap-3 rounded-2xl border ${T.borderSoft} ${T.elevated} p-3`}
              >
                <UserAvatar username={p?.username} size={34} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${T.text}`}><Nome di={p?.username} /></p>
                  {isSelf && <p className={`text-[11px] ${T.accentText}`}>{t('dashboard.roster_panel.you_badge')}</p>}
                </div>
                {!isSelf && (
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => handleStartChat(p?.username)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${T.accentBg} ${T.accentBgHover} text-[#0B0C11] disabled:opacity-50`}
                  >
                    {starting ? '…' : t('dashboard.roster_panel.write_button')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SlideOver>
  );
};

const IncomingInvitesPanel = ({ invites, onClose, onAccept, onReject, showToast }) => {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState(null);

  const handleAccept = async (invite) => {
    setBusyId(invite.id);
    try {
      await onAccept(invite);
      if (typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] accettato: il pannello si chiude
      showToast(`${t('dashboard.incoming_invites.joined_prefix')} "${invite.room_name || invite.roomName || t('dashboard.incoming_invites.default_room_name_lower')}"`);
    } catch (err) {
      showToast(err?.message || t('dashboard.incoming_invites.error_accept'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (invite) => {
    setBusyId(invite.id);
    try {
      await onReject(invite);
      if ((invites || []).filter((x) => x.id !== invite.id).length === 0 && typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] era l'ultimo
    } catch (err) {
      showToast(err?.message || t('dashboard.incoming_invites.error_reject'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SlideOver title={t('dashboard.incoming_invites.title')} subtitle={t('dashboard.incoming_invites.subtitle')} onClose={onClose}>
      {!invites || invites.length === 0 ? (
        <p className={`py-8 text-center text-sm ${T.textFaint}`}>{t('dashboard.incoming_invites.empty')}</p>
      ) : (
        <div className="space-y-2.5">
          {invites.map((invite) => {
            const busy = busyId === invite.id;
            const roomName = invite.room_name || invite.roomName || t('dashboard.incoming_invites.default_room_name');
            const senderUsername = invite.sender_username || invite.senderUsername || t('dashboard.incoming_invites.default_username');
            return (
              <div key={invite.id} className={`rounded-2xl border ${T.borderSoft} ${T.elevated} p-3.5`}>
                <div className="mb-3 flex items-center gap-3">
                  <UserAvatar username={senderUsername} size={32} />
                  <div className="min-w-0">
                    <p className={`truncate text-sm font-medium ${T.text}`}>{roomName}</p>
                    <p className={`text-xs ${T.textFaint}`}>{t('dashboard.incoming_invites.invited_by_prefix')} <Nome di={senderUsername} /></p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button" disabled={busy} onClick={() => handleAccept(invite)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl ${T.accentBg} ${T.accentBgHover} py-2 text-xs font-semibold text-[#0B0C11] disabled:opacity-50 transition-colors duration-150`}
                  >
                    <Check size={13} /> {t('dashboard.incoming_invites.accept_button')}
                  </button>
                  <button
                    type="button" disabled={busy} onClick={() => handleReject(invite)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border ${T.borderSoft} ${T.surface} py-2 text-xs font-medium ${T.textMuted} disabled:opacity-50 transition-colors duration-150 hover:bg-white/5`}
                  >
                    <X size={13} /> {t('dashboard.incoming_invites.reject_button')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SlideOver>
  );
};

const IncomingContactRequestsPanel = ({ requests, onClose, onAccept, onReject, onSearch, onSendRequest, showToast }) => {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [sentUsernames, setSentUsernames] = useState(() => new Set());
  const [sendingUsername, setSendingUsername] = useState(null);
  const searchDebounceRef = useRef(null);

  useEffect(() => {
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    searchDebounceRef.current = window.setTimeout(async () => {
      try {
        const res = typeof onSearch === 'function' ? await onSearch(trimmed) : [];
        setResults(Array.isArray(res) ? res : []);
      } catch (_) {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => { if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current); };
  }, [query, onSearch]);

  const handleSendClick = async (user) => {
    if (!user?.username || sentUsernames.has(user.username)) return;
    if (typeof onSendRequest !== 'function') return;
    setSendingUsername(user.username);
    try {
      await onSendRequest(user.username);
      setSentUsernames((prev) => new Set(prev).add(user.username));
      showToast(`${t('dashboard.contact_requests.request_sent_prefix')} ${user.username}`);
      if (typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] richiesta inviata: il pannello si chiude
    } catch (err) {
      showToast(err?.message || t('dashboard.contact_requests.error_send'), 'error');
    } finally {
      setSendingUsername(null);
    }
  };
  const handleAccept = async (request) => {
    setBusyId(request.id);
    try {
      await onAccept(request);
      showToast(`${request.sender_username || t('dashboard.contact_requests.default_username')} ${t('dashboard.contact_requests.now_in_contacts_suffix')}`);
      if (typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] accettato: il pannello si chiude (si apre la chat)
    } catch (err) {
      showToast(err?.message || t('dashboard.contact_requests.error_accept'), 'error');
    } finally {
      setBusyId(null);
    }
  };
  const handleReject = async (request) => {
    setBusyId(request.id);
    try {
      await onReject(request);
      if ((requests || []).filter((r) => r.id !== request.id).length === 0 && typeof onClose === 'function') onClose();  // [palacan-pannelli-chiusura] era l'ultima
    } catch (err) {
      showToast(err?.message || t('dashboard.contact_requests.error_reject'), 'error');
    } finally {
      setBusyId(null);
    }
  };
  return (
    <SlideOver title={t('dashboard.contact_requests.title')} subtitle={t('dashboard.contact_requests.subtitle')} onClose={onClose}>
      <p className={`mb-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
        {t('dashboard.contact_requests.pending_label')}
      </p>
      {!requests || requests.length === 0 ? (
        <p className={`py-6 text-center text-sm ${T.textFaint}`}>{t('dashboard.contact_requests.no_pending')}</p>
      ) : (
        <div className="mb-2 space-y-2.5">
          {requests.map((request) => {
            const busy = busyId === request.id;
            const senderUsername = request.sender_username || t('dashboard.contact_requests.default_username');
            return (
              <div key={request.id} className={`rounded-2xl border ${T.borderSoft} ${T.elevated} p-3.5`}>
                <div className="mb-3 flex items-center gap-3">
                  <UserAvatar username={senderUsername} size={32} />
                  <div className="min-w-0">
                    <p className={`truncate text-sm font-medium ${T.text}`}><Nome di={senderUsername} /></p>
                    <p className={`text-xs ${T.textFaint}`}>{t('dashboard.contact_requests.wants_to_add')}</p>
                    {/* [palacan-invito-richiesta] */}
                    {request.via_invito && <p className={`text-xs ${T.textFaint}`}>{t('dashboard.contact_requests.via_invite')}</p>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button" disabled={busy} onClick={() => handleAccept(request)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl ${T.accentBg} ${T.accentBgHover} py-2 text-xs font-semibold text-[#0B0C11] disabled:opacity-50 transition-colors duration-150`}
                  >
                    <Check size={13} /> {t('dashboard.contact_requests.accept_button')}
                  </button>
                  <button
                    type="button" disabled={busy} onClick={() => handleReject(request)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border ${T.borderSoft} ${T.surface} py-2 text-xs font-medium ${T.textMuted} disabled:opacity-50 transition-colors duration-150 hover:bg-white/5`}
                  >
                    <X size={13} /> {t('dashboard.contact_requests.reject_button')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className={`my-5 border-t ${T.borderSoft}`} />

      <p className={`mb-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
        {t('dashboard.contact_requests.find_people_label')}
      </p>
      <div className={`mb-4 flex items-center gap-2 rounded-2xl border ${T.borderSoft} ${T.elevated} px-3 py-2.5 transition-colors duration-150 focus-within:border-[#14B8A6] focus-within:ring-2 focus-within:ring-[#14B8A6]/20`}>
        <Search size={15} className={`${T.textFaint} shrink-0`} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('dashboard.contact_requests.search_placeholder')}
          name="cerca_richieste"
          autoComplete="off"
          className={`w-full bg-transparent text-sm ${T.text} outline-none placeholder:${T.textFaint}`}
        />
        {searching && <Loader2 size={14} className={`${T.textFaint} animate-spin shrink-0`} />}
      </div>
      <p className={`-mt-2 mb-4 px-1 text-[11px] leading-snug ${T.textFaint}`}>
        {t('dashboard.contact_requests.exact_name_hint')}{/* [palacan-ricerca_passphrase] */}
      </p>
      {query.trim().length >= 2 && (
        <div className="space-y-2">
          {searching ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <Loader2 size={18} className={`${T.textFaint} animate-spin`} />
            </div>
          ) : results.length === 0 ? (
            <p className={`py-4 text-center text-sm ${T.textFaint}`}>{t('dashboard.contact_requests.no_users_found')}</p>
          ) : (
            results.map((user) => {
              const sent = sentUsernames.has(user.username);
              const sending = sendingUsername === user.username;
              return (
                <div
                  key={user.id || user.username}
                  className={`flex items-center justify-between gap-3 rounded-2xl border ${T.borderSoft} ${T.elevated} p-3`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar username={user.username} size={30} />
                    <p className={`truncate text-sm font-medium ${T.text}`}><Nome di={user.username} /></p>
                  </div>
                  <button
                    type="button"
                    disabled={sent || sending}
                    onClick={() => handleSendClick(user)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-60 ${
                      sent ? `${T.surface} ${T.textFaint}` : `${T.accentBg} ${T.accentBgHover} text-[#0B0C11]`
                    }`}
                  >
                    {sent ? t('dashboard.contact_requests.sent_status') : sending ? '...' : t('dashboard.contact_requests.add_button')}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </SlideOver>
  );
};
const ManageListPanel = ({ list, rooms, onRename, onDelete, onToggleRoom }) => {
  const { t } = useTranslation();
  const [nameInput, setNameInput] = useState(list?.name || '');
  if (!list) return null;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <input
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          className={`flex-1 rounded-xl border ${T.borderSoft} ${T.surface} px-3 py-2 text-sm ${T.text} outline-none`}
        />
        <button
          type="button"
          onClick={() => onRename(nameInput)}
          className={`shrink-0 rounded-xl ${T.accentBg} px-3 py-2 text-sm font-medium text-[#0B0C11]`}
        >
          {t('dashboard.manage_list.save_button')}
        </button>
      </div>
      <div className="max-h-64 space-y-1.5 overflow-y-auto">
        {rooms.map((room) => {
          const roomId = normalizeRoomId(room?.id);
          const checked = (list.room_ids || []).includes(roomId);
          return (
            <button
              key={roomId || room?.name}
              type="button"
              onClick={() => onToggleRoom(roomId)}
              className={`flex w-full items-center justify-between rounded-xl border ${T.borderSoft} ${T.surface} px-3 py-2 text-sm ${T.text}`}
            >
              <span className="truncate">{nomeVisibileStanza(room, null) || t('dashboard.manage_list.default_room_name')}</span>
              {checked && <Check size={16} className={T.accentText} />}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onDelete}
        className="w-full rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400"
      >
        {t('dashboard.manage_list.delete_button')}
      </button>
    </div>
  );
};
const ChatLayout = ({
  onAccountEliminato,  // [palacan-dic21]
  currentUsername, currentUserRole, currentWorkspaceId, currentUserId,
  recentRooms, elencoPronto = true, currentRoom, messages, messagesLoading,  // [palacan-vel3] elencoPronto
  onSelectChat, onCreateRoom, onJoinRoom, onSendMessage, onEditMessage, onSendFiles, onDeleteMessage, onHideMessageForMe, onLogout,  // [palacan-allegati2]
  onLeaveRoom, onBack,
  sidebarOpen, setSidebarOpen,
  adminPanel, isEnterprise, isAdmin,
  onOpenAdminApp, onNuovoReparto, onCloseAdminApp, amministrazioneAperta = false,  // [palacan-azienda58]
  authToken,
  onCreateInviteLink, generatedInviteLink, inviteLinkCreateError, onClearGeneratedInviteLink,
  pendingInvites, onAcceptInvite, onRejectInvite, onSearchContacts, onInviteUserToRoom,
  pendingContactRequests, showContactRequestsPanel, setShowContactRequestsPanel,
  handleAcceptContactRequest, handleRejectContactRequest,
  contactLiveEvent,
  sendRejectedEvent,
  currentWorkspaceName, onStartDirectChat,
  onCreateTask, decryptTaskList,
  refreshRooms,
  encryptReaction, decryptReaction,
  reactionLiveEvent,
  wsReconnectCount,
  callManager,
  onOpenCallHistory,
  olmAccount, // [palacan-sicurezza] serve al pannello "Verifica identita'" (numero di sicurezza)
}) => {
  const [safetyNumberPanelOpen, setSafetyNumberPanelOpen] = useState(false);
  const { t } = useTranslation();
  const [msgInput, setMsgInput] = useState('');
  const [showComposerEmojiPicker, setShowComposerEmojiPicker] = useState(false);
  const composerEmojiPickerRef = useRef(null);
  const composerInputRef = useRef(null); // [palacan-messaggi]
  // [palacan-campo_scrittura] il campo cresce con il testo (fino a circa 6 righe), poi scorre al suo interno; torna a una riga dopo l'invio
  useEffect(() => { adattaAltezza(composerInputRef.current); }, [msgInput]);

  useEffect(() => {
    if (!showComposerEmojiPicker) return undefined;
    const handleClickOutside = (e) => {
      if (composerEmojiPickerRef.current && !composerEmojiPickerRef.current.contains(e.target)) {
        setShowComposerEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showComposerEmojiPicker]);
  /* ── nuovo (sessione corrente, Fase 1 chiamate): recupera l'ID
     dell'altro partecipante nelle chat 1:1, serve a callManager.startCall
     (che ha bisogno di un user_id, non solo dello username gia'
     disponibile su currentRoom.participant_usernames). Stesso pattern
     di TaskPanel (apiService.getRoomUsers), nessuna riga esistente
     toccata. */
  const [callTargetUser, setCallTargetUser] = useState(null);
  useEffect(() => {
    if (!currentRoom?.id || !authToken || currentRoom.room_kind !== 'direct') {
      setCallTargetUser(null);
      return undefined;
    }
    let cancelled = false;
    apiService
      .getRoomUsers(currentRoom.id, authToken)
      .then((members) => {
        if (cancelled) return;
        const list = Array.isArray(members) ? members : [];
        const other = list.find(
          (m) => (m.username || '').toLowerCase() !== (currentUsername || '').toLowerCase()
        );
        setCallTargetUser(other ? { id: other.id, username: other.username } : null);
      })
      .catch((e) => {
        console.error('Errore recupero membri stanza per chiamata:', e);
        if (!cancelled) setCallTargetUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentRoom?.id, currentRoom?.room_kind, authToken, currentUsername]);
  const [drafts, setDrafts] = useState(() => loadDraftsFromStorage(currentUsername));
  useEffect(() => {  // [palacan-reparti1] le chat aziendali si aprono o si chiudono: cosi' anche le loro bozze
    const rileggi = () => setDrafts((prima) => ({ ...loadDraftsFromStorage(currentUsername), ...prima }));
    const via = () => setDrafts({});
    window.addEventListener('palacan:dati-riaperti', rileggi);
    window.addEventListener('palacan:stanze-chiuse', via);
    return () => { window.removeEventListener('palacan:dati-riaperti', rileggi); window.removeEventListener('palacan:stanze-chiuse', via); };
  }, [currentUsername]);
  const [mutedOverrides, setMutedOverrides] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [favoriteOverrides, setFavoriteOverrides] = useState({});
  const [blockedUserIds, setBlockedUserIds] = useState(new Set());
  const [showReportModal, setShowReportModal] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showBlockedUsersPanel, setShowBlockedUsersPanel] = useState(false);
  const [showContactsListPanel, setShowContactsListPanel] = useState(false);
  // [palacan-aziendaux1] rubrica dell'azienda: tocchi un collega, il server crea (o ritrova) la chat diretta nella stessa
  // azienda e la si apre. Niente richieste di amicizia tra colleghi.
  const [sezione, setSezione] = useState('chat');  // [palacan-azienda58] chat, fare (Lavoro), colleghi (Gestione e' l'Amministrazione)
  const [lavoroInizio, setLavoroInizio] = useState(null);  // [palacan-lavoro1] da dove si apre: un reparto, o niente
  // [palacan-ospiti2b] Ospiti per chi non e' amministratore ma ha il permesso "Invitare utenti" (es. una recruiter)
  const [showOspitiPanel, setShowOspitiPanel] = useState(false);
  const [puoInvitareOspiti, setPuoInvitareOspiti] = useState(false);
  useEffect(() => {
    if (!authToken || !isEnterprise || isAdmin) {
      setPuoInvitareOspiti(false);
      return undefined;
    }
    let fermo = false;
    apiService.getRegoleOspiti(authToken)
      .then((r) => { if (!fermo) setPuoInvitareOspiti(Boolean(r?.puo_invitare) && Number(r?.massimo || 0) > 0); })
      .catch(() => {});
    return () => { fermo = true; };
  }, [authToken, isEnterprise, isAdmin]);
  const apriChatCollega = async (username) => {
    try {
      const creata = await apiService.creaDirettaAziendale(username, authToken);
      await refreshRooms?.();
      const stanze = await apiService.getRooms(authToken);
      const diretta = (Array.isArray(stanze) ? stanze : []).find((x) => creata && String(x?.id) === String(creata.id)) || creata;
      if (diretta && typeof onSelectChat === 'function') await onSelectChat(diretta);
      setSezione('chat');
    } catch (e) {
      showToast(e?.message || t('dashboard.chat_layout.colleagues_error', 'Could not open the chat'), 'error');
    }
  };

  useEffect(() => {
    if (!authToken) return;
    apiService.getBlockedUsers(authToken)
      .then((list) => setBlockedUserIds(new Set((Array.isArray(list) ? list : []).map((u) => u.id))))
      .catch(() => {});
  }, [authToken]);

  const handleSearchOwnContacts = useCallback(async (query) => {
    if (!authToken) return [];
    try {
      // [palacan-ricerca_passphrase] solo il nome esatto (maiuscole a parte), come la ricerca delle persone: niente nomi simili
      return await apiService.cercaTraIContatti(query, authToken);
    } catch (e) {
      console.error('Errore ricerca contatti:', e);
      return [];
    }
  }, [authToken]);

  const handleSendContactRequest = useCallback(async (username) => {
    if (!authToken) return;
    await apiService.sendContactRequest(username, authToken);
    await refreshRooms();
  }, [authToken]);
  const [customLists, setCustomLists] = useState([]);
  const [activeListFilter, setActiveListFilter] = useState(null);

  const loadCustomLists = useCallback(async () => {
    if (!authToken) return;
    try {
      const lists = await apiService.getCustomLists(authToken);
      setCustomLists(Array.isArray(lists) ? lists : []);
    } catch (e) {
      console.error('Errore caricamento liste personalizzate:', e);
    }
  }, [authToken]);

  useEffect(() => {
    loadCustomLists();
  }, [loadCustomLists]);

  const handleCreateCustomList = useCallback(async () => {
    const name = await chiediTesto({  // [palacan-ui2]
      titolo: t('dashboard.chat_layout.new_list_title', 'New list'),
      etichetta: t('dashboard.chat_layout.new_list_prompt'),
      segnaposto: t('dashboard.chat_layout.new_list_placeholder', 'Friends, work, family'),
      conferma: t('dashboard.chat_layout.new_list_create', 'Create'),
      annulla: t('dashboard.chat_layout.dialog_cancel', 'Cancel'),
    });
    if (!name || !name.trim()) return;
    try {
      const created = await apiService.createCustomList(name.trim(), authToken);
      setCustomLists((prev) => [...prev, created]);
      setActiveListFilter(created.id);
    } catch (e) {
      console.error('Errore creazione lista:', e);
    }
  }, [authToken]);

  const [managingListId, setManagingListId] = useState(null);

  const handleToggleRoomInList = useCallback(async (listId, roomId) => {
    const list = customLists.find((l) => l.id === listId);
    if (!list) return;
    const isInList = (list.room_ids || []).includes(roomId);
    try {
      if (isInList) {
        await apiService.removeRoomFromList(listId, roomId, authToken);
      } else {
        await apiService.addRoomToList(listId, roomId, authToken);
      }
      setCustomLists((prev) => prev.map((l) => (
        l.id === listId
          ? { ...l, room_ids: isInList ? l.room_ids.filter((id) => id !== roomId) : [...l.room_ids, roomId] }
          : l
      )));
    } catch (e) {
      console.error('Errore aggiornamento lista:', e);
    }
  }, [customLists, authToken]);

  const handleRenameList = useCallback(async (listId, newName) => {
    const trimmed = (newName || '').trim();
    if (!trimmed) return;
    try {
      await apiService.renameCustomList(listId, trimmed, authToken);
      setCustomLists((prev) => prev.map((l) => (l.id === listId ? { ...l, name: trimmed } : l)));
      showToast(t('dashboard.chat_layout.list_renamed'));
      setManagingListId(null);
    } catch (e) {
      console.error('Errore rinomina lista:', e);
      showToast(t('dashboard.chat_layout.error_rename_list'), 'error');
    }
  }, [authToken]);

  const handleDeleteList = useCallback(async (listId) => {
    try {
      await apiService.deleteCustomList(listId, authToken);
      setCustomLists((prev) => prev.filter((l) => l.id !== listId));
      setActiveListFilter((prev) => (prev === listId ? null : prev));
      setManagingListId(null);
    } catch (e) {
      console.error('Errore eliminazione lista:', e);
    }
  }, [authToken]);

  const handleToggleMuteNotifications = useCallback(async () => {
    if (!authToken || !currentRoom?.id) return;
    const roomId = normalizeRoomId(currentRoom.id);
    const nextMuted = !resolveRoomMuted(currentRoom, mutedOverrides);
    try {
      if (nextMuted) {
        await apiService.muteRoomNotifications(roomId, authToken);
      } else {
        await apiService.unmuteRoomNotifications(roomId, authToken);
      }
      setMutedOverrides((prev) => ({ ...prev, [roomId]: nextMuted }));
    } catch (e) {
      console.error('Errore toggle mute notifiche:', e);
    }
  }, [authToken, currentRoom, mutedOverrides]);

  const [showAutoDeletePanel, setShowAutoDeletePanel] = useState(false);

  // v-next (timer di auto-cancellazione, richiesta esplicita di
  // prodotto): SOLO stanze non aziendali - la voce di menu stessa non
  // viene nemmeno mostrata per le stanze aziendali (vedi
  // onOpenAutoDelete piu' sotto, passato come undefined se isEnterprise),
  // e il backend rifiuta comunque la richiesta anche se qualcuno
  // provasse a bypassare l'interfaccia (doppia barriera, mai una sola).
  // [palacan-autoelim] Prima qui si chiamava setRecentRooms, che in ChatLayout non esiste: il server salvava il timer, poi
  // l'errore (nascosto in console) lasciava il pannello aperto senza nessun segno, e la spunta restava sul valore vecchio.
  // Ora: pulsanti fermi durante il salvataggio, il valore salvato dal server si ricorda su questo dispositivo (come per
  // silenziate e preferite) e il pannello si chiude; se il server rifiuta, lo si dice nel pannello, che resta aperto.
  const [timerSalvati, setTimerSalvati] = useState({});
  const [timerInCorso, setTimerInCorso] = useState(undefined);
  const [timerErrore, setTimerErrore] = useState(null);
  const handleSetAutoDelete = useCallback(async (minutes) => {
    if (!authToken || !currentRoom?.id) return;
    const roomId = normalizeRoomId(currentRoom.id);
    setTimerErrore(null);
    setTimerInCorso(minutes ?? null);
    try {
      const salvato = await salvaTimerStanza(roomId, minutes, authToken);
      setTimerSalvati((prev) => ({ ...prev, [roomId]: salvato }));
      setShowAutoDeletePanel(false);
    } catch (e) {
      console.error('Errore impostazione auto-cancellazione:', e);
      setTimerErrore(e && (e.status || e.message) ? String(e.status || e.message) : 'errore');
    } finally {
      setTimerInCorso(undefined);
    }
  }, [authToken, currentRoom]);

  const handleToggleFavorite = useCallback(async () => {
    if (!authToken || !currentRoom?.id) return;
    const roomId = normalizeRoomId(currentRoom.id);
    const nextFavorite = !resolveRoomFavorite(currentRoom, favoriteOverrides);
    try {
      if (nextFavorite) {
        await apiService.favoriteRoom(roomId, authToken);
      } else {
        await apiService.unfavoriteRoom(roomId, authToken);
      }
      setFavoriteOverrides((prev) => ({ ...prev, [roomId]: nextFavorite }));
    } catch (e) {
      console.error('Errore toggle preferiti:', e);
    }
  }, [authToken, currentRoom, favoriteOverrides]);

  const isCurrentRoomDirect = currentRoom?.room_kind === 'direct';
  const isCallTargetBlocked = callTargetUser?.id ? blockedUserIds.has(callTargetUser.id) : false;

  const handleToggleBlock = useCallback(async () => {
    if (!callTargetUser?.id) return;
    if (isCallTargetBlocked) {
      try {
        await apiService.unblockUser(callTargetUser.id, authToken, callTargetUser);  // [palacan-m6e]
        segnaSbloccato(callTargetUser.id);  // [palacan-metadati-a4.4c3]
        window.dispatchEvent(new CustomEvent('palacan:blocchi-cambiati'));  // [palacan-metadati-3.4d-blocco]
        setBlockedUserIds((prev) => {
          const next = new Set(prev);
          next.delete(callTargetUser.id);
          return next;
        });
        showToast(t('dashboard.block_confirm.user_unblocked'));
      } catch (e) {
        console.error('Errore sblocco:', e);
        showToast(t('dashboard.block_confirm.block_error'), 'error');
      }
    } else {
      setShowBlockConfirm(true);
    }
  }, [authToken, callTargetUser, isCallTargetBlocked, t]);

  const handleRemoveContact = useCallback(async () => {
    if (!callTargetUser?.username) return;
    try {
      await apiService.removeContact(callTargetUser.username, authToken);
      showToast(t('dashboard.actions_menu.contact_removed', 'Amicizia rimossa'));
    } catch (e) {
      console.error('Errore rimozione contatto:', e);
      showToast(t('dashboard.actions_menu.remove_contact_error', 'Errore rimozione contatto'), 'error');
    }
  }, [authToken, callTargetUser, t]);

  const confirmBlockUser = useCallback(async () => {
    if (!callTargetUser?.id) return;
    try {
      await apiService.blockUser(callTargetUser.id, authToken, callTargetUser);  // [palacan-m6e] il blocco resta sul dispositivo
      ruotaRecapito(authToken, callTargetUser).catch(() => {});  // [palacan-metadati-a4.4c3] chiave di recapito nuova
      window.dispatchEvent(new CustomEvent('palacan:blocchi-cambiati'));  // [palacan-metadati-3.4d-blocco]
      setBlockedUserIds((prev) => new Set(prev).add(callTargetUser.id));
      showToast(t('dashboard.block_confirm.user_blocked'));
    } catch (e) {
      console.error('Errore blocco:', e);
      showToast(t('dashboard.block_confirm.block_error'), 'error');
    } finally {
      setShowBlockConfirm(false);
    }
  }, [authToken, callTargetUser, t]);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState(() => new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);

  const handleEnterSelectionMode = useCallback((messageId) => {
    setSelectionMode(true);
    setSelectedMessageIds(new Set([messageId]));
  }, []);

  const handleToggleMessageSelection = useCallback((messageId) => {
    setSelectedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId); else next.add(messageId);
      return next;
    });
  }, []);

  const handleCancelSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
    setConfirmingBulkDelete(false);
  }, []);

  const handleBulkDelete = useCallback(async () => {
    if (typeof onDeleteMessage !== 'function') return;
    const ids = Array.from(selectedMessageIds);
    for (const id of ids) {
      const msgToDelete = messages.find((m) => String(m.id) === String(id));
      if (msgToDelete) {
        try {
          await onDeleteMessage(msgToDelete);
        } catch (e) {
          console.error('Errore eliminazione multipla:', e);
        }
      }
    }
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
    setConfirmingBulkDelete(false);
  }, [selectedMessageIds, messages, onDeleteMessage]);

  const handleSetReplyingTo = useCallback((msg) => {
    setReplyingTo({
      id: msg?.id,
      text: (msg?.allegati ? riassuntoAllegati(msg.allegati, i18n.language) : msg?.text) || t('dashboard.chat_layout.default_message_text'),  // [palacan-video1]
      sender: msg?.type === 'self' ? (currentUsername || t('dashboard.chat_layout.you')) : (msg?.sender || msg?.sender_username || t('dashboard.chat_layout.default_sender')),
    });
    requestAnimationFrame(() => composerInputRef.current?.focus()); // [palacan-messaggi] dopo "Rispondi" si scrive subito
  }, [currentUsername]);
  const [searchQuery, setSearchQuery] = useState('');

  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [showJoinPanel, setShowJoinPanel] = useState(false);
  const [showPasswordSheet, setShowPasswordSheet] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [showRenamePanel, setShowRenamePanel] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showDeviceManagementPanel, setShowDeviceManagementPanel] = useState(false);
  const [showRecoveryCodeModal, setShowRecoveryCodeModal] = useState(false);
  const [showEliminaAccount, setShowEliminaAccount] = useState(false);  // [palacan-dic21]
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [showAddFriendPanel, setShowAddFriendPanel] = useState(false);
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [openTasksCount, setOpenTasksCount] = useState(0);

  const loadTasks = useCallback(async () => {
    if (!currentRoom?.id || !authToken) return;
    setTasksLoading(true);
    try {
      const raw = await apiService.getRoomTasks(currentRoom.id, authToken);
      const decrypted = typeof decryptTaskList === 'function' ? decryptTaskList(raw) : raw;
      setTasks(decrypted);
      setOpenTasksCount(decrypted.filter((t) => t.status === 'open').length);
    } catch (err) {
      console.error('Errore caricamento task:', err);
    } finally {
      setTasksLoading(false);
    }
  }, [currentRoom?.id, authToken, apiService, decryptTaskList]);

  useEffect(() => {
    if (showTaskPanel) loadTasks();
  }, [showTaskPanel, loadTasks]);

  const handleTaskCreate = useCallback(
    async ({ title, description, dueDate, assignedToUserId, assignedToUsername }) => {  // [palacan-attivita1]
      if (!currentRoom?.id || typeof onCreateTask !== 'function') {
        throw new Error(t('dashboard.chat_layout.error_task_unavailable'));
      }
      const created = await onCreateTask(currentRoom.id, { title, description, dueDate, assignedToUserId, assignedToUsername });

      /* -- Fix: il creatore ha solo la sessione OUTBOUND per il proprio
         task, non una inbound per se stesso -- decryptTaskList fallirebbe
         sempre per lui. Lo aggiungiamo localmente col testo gia' noto,
         stesso principio dei messaggi (il mittente vede il proprio testo
         perche' lo conosce, non perche' lo decifra da server). Un
         successivo loadTasks() (es. riapertura pannello) lo sostituira'
         con la versione dal server, che a quel punto sara' comunque
         corretta per lui essendo lui stesso il creatore. ---------------- */
      if (created && created.id) {
        setTasks((prev) => {
          if (prev.some((t) => String(t.id) === String(created.id))) return prev;
          return [
            { ...created, title, description, undecryptable: false },
            ...prev,
          ];
        });
        setOpenTasksCount((prev) => prev + 1);
      } else {
        await loadTasks();
      }
    },
    [currentRoom?.id, onCreateTask, loadTasks]
  );

  const handleTaskToggle = useCallback(
    async (task) => {
      const nextStatus = task.status === 'done' ? 'open' : 'done';
      const { gettoneAttivita } = await import('../utils/gettoniAttivita');  // [palacan-attivita1]
      await apiService.updateTaskStatus(task.id, nextStatus, authToken, await gettoneAttivita(task, 'stato'));
      await loadTasks();
    },
    [apiService, authToken, loadTasks]
  );

  const handleTaskDelete = useCallback(
    async (task) => {
      const { gettoneAttivita } = await import('../utils/gettoniAttivita');  // [palacan-attivita1]
      await apiService.deleteTask(task.id, authToken, await gettoneAttivita(task, 'modifica'));
      await loadTasks();
    },
    [apiService, authToken, loadTasks]
  );
  const [showInvitesPanel, setShowInvitesPanel] = useState(false);
  const [showRosterPanel, setShowRosterPanel] = useState(false);

  const [pendingRoom, setPendingRoom] = useState(null);
  const [sheetPasswordInput, setSheetPasswordInput] = useState('');
  const [createRoomNameInput, setCreateRoomNameInput] = useState('');
  const [createRoomPwdInput, setCreateRoomPwdInput] = useState('');
  const [joinIdInput, setJoinIdInput] = useState('');
  const [joinPwdInput, setJoinPwdInput] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);

  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const toastTimeoutRef = useRef(null);
  const messagesEndRef = useRef(null);
  const contenitoreMessaggiRef = useRef(null);  // [palacan-chat-offline]
  const inFondoRef = useRef(true);
  useEffect(() => {  // [palacan-mobile1] tastiera aperta o chiusa: chi era in fondo alla chat resta in fondo (l'ultimo messaggio resta visibile)
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return undefined;
    const restaInFondo = () => {
      const box = contenitoreMessaggiRef.current;
      if (box && inFondoRef.current) requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
    };
    vv.addEventListener('resize', restaInFondo);
    return () => vv.removeEventListener('resize', restaInFondo);
  }, []);
  const ultimaStanzaMostrataRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
    setToast({ show: true, message: testoConNomi(message), type });  // [palacan-nomiaz3]
    toastTimeoutRef.current = window.setTimeout(
      () => setToast({ show: false, message: '', type: 'success' }),
      2600
    );
  }, []);

  // [palacan-invito-richiesta] avviso a chi ha usato un link d'invito: richiesta inviata, la chat nasce quando l'invitante la accetta.
  // L'avviso aspetta in sessionStorage: arriva anche se la Dashboard si apre dopo l'accesso.
  useEffect(() => {
    const mostraAvvisoInvito = () => {
      let nome = null;
      try {
        nome = window.sessionStorage.getItem('palacan_avviso_invito');
        window.sessionStorage.removeItem('palacan_avviso_invito');
      } catch (_) { /* niente avviso */ }
      if (nome !== null) showToast(i18n.t('dashboard.contact_requests.invite_request_sent', { name: nome }));
    };
    mostraAvvisoInvito();
    window.addEventListener('palacan:invito-richiesta', mostraAvvisoInvito);
    return () => window.removeEventListener('palacan:invito-richiesta', mostraAvvisoInvito);
  }, [showToast]);

  useEffect(() => () => { if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current); }, []);

  // [palacan-chat-offline] all'apertura di una chat si parte dagli ultimi messaggi (salto immediato, come WhatsApp e Signal);
  // con un messaggio nuovo si scende solo se si era gia' in fondo o se il messaggio e' proprio.
  useEffect(() => {
    const box = contenitoreMessaggiRef.current;
    if (!box) return;
    const stanza = currentRoom?.id || null;
    const nuovaStanza = ultimaStanzaMostrataRef.current !== stanza;
    ultimaStanzaMostrataRef.current = stanza;
    const ultimo = Array.isArray(messages) && messages.length ? messages[messages.length - 1] : null;
    if (nuovaStanza || inFondoRef.current || ultimo?.type === 'self') {
      box.scrollTo({ top: box.scrollHeight, behavior: nuovaStanza ? 'auto' : 'smooth' });
      inFondoRef.current = true;
    }
  }, [messages, currentRoom?.id]);

  // il contenuto cresce dopo il caricamento (reazioni, testi decifrati): se si e' in fondo, si resta in fondo
  useEffect(() => {
    const box = contenitoreMessaggiRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const contenuto = box.firstElementChild;
    const osservatore = new ResizeObserver(() => {
      if (inFondoRef.current) box.scrollTop = box.scrollHeight;
    });
    if (contenuto) osservatore.observe(contenuto);
    return () => osservatore.disconnect();
  }, [currentRoom?.id]);

  // [palacan-chiamate5] dai tasti in alto e da "Richiama" nella chat: stessi controlli
  const chiama = (video) => {
    if (!callTargetUser?.id) {
      showToast(t('dashboard.call_screen.not_ready'), 'error');
      return;
    }
    // [palacan-l4d] contatto verificato con una chiave mai vista: niente chiamata finche' non si conferma
    if (callTargetUser?.username && olmService.invioBloccatoPerIdentita(currentUsername, callTargetUser.username)) {
      showToast(t('dashboard.chat_layout.identity_changed_blocked_call', 'Chiamata bloccata: controlla il numero di sicurezza e conferma nel banner rosso.'), 'error');
      return;
    }
    callManager?.impostaContatto?.(callTargetUser.username);
    callManager?.startCall(currentRoom.id, callTargetUser.id, Boolean(video));
  };

  useEffect(() => {
    if (!contactLiveEvent) return;

    switch (contactLiveEvent.type) {
      case 'room_invite_received':
        showToast(
          `${contactLiveEvent.from_username || t('dashboard.chat_layout.someone')} ${t('dashboard.chat_layout.invited_you_to')} "${
            (eNomeCifrato(contactLiveEvent.room_name) ? '' : contactLiveEvent.room_name) || t('dashboard.chat_layout.default_room_name_event')
          }"`
        );
        break;
      case 'room_invite_accepted':
        showToast(`${contactLiveEvent.by_username || t('dashboard.chat_layout.default_sender')} ${t('dashboard.chat_layout.accepted_your_invite')}`);
        break;
      case 'room_invite_rejected':
        showToast(`${contactLiveEvent.by_username || t('dashboard.chat_layout.default_sender')} ${t('dashboard.chat_layout.rejected_your_invite')}`, 'error');
        break;
      case 'friend_request':
        showToast(`${contactLiveEvent.from_username || t('dashboard.chat_layout.someone')} ${t('dashboard.chat_layout.sent_contact_request')}`);
        break;
      case 'friend_request_response':
        if (contactLiveEvent.status === 'accepted') {
          showToast(`${contactLiveEvent.from_username || t('dashboard.chat_layout.default_sender')} ${t('dashboard.chat_layout.accepted_your_contact_request')}`);
        } else if (contactLiveEvent.status === 'rejected') {
          showToast(`${contactLiveEvent.from_username || t('dashboard.chat_layout.default_sender')} ${t('dashboard.chat_layout.rejected_your_contact_request')}`, 'error');
        }
        break;
      default:
        break;
    }
  }, [contactLiveEvent, showToast]);

  useEffect(() => {
    if (!sendRejectedEvent) return;
    const reasonLabel =
      sendRejectedEvent.reason === 'muted'
        ? t('dashboard.chat_layout.muted_not_sent')
        : sendRejectedEvent.reason === 'tolto' ? testoReparti(i18n?.language).tolto  // [palacan-reparti1]
        : sendRejectedEvent.reason === 'cambiato' ? testoReparti(i18n?.language).cambiato  // [palacan-sposta1]
        : testoAllegato(i18n?.language).avvisi[sendRejectedEvent.reason]  // [palacan-messaggi1]
        || t('dashboard.chat_layout.generic_not_sent');
    showToast(reasonLabel, 'error');
  }, [sendRejectedEvent, showToast]);

  const safeRooms = Array.isArray(recentRooms) ? recentRooms : [];

  const displayedRooms = useMemo(() => {
    const visibili = safeRooms.filter((r) => !r?.nascosta);  // [palacan-ospiti2] chat ospite senza segreto: non si mostra
    const corporateRooms = visibili.filter((r) => r?.is_corporate === true || r?.ospite === true);  // [palacan-ospiti2] con l'ospite: tra le aziendali
    const nonCorporateRooms = visibili.filter((r) => r?.is_corporate !== true && r?.ospite !== true);
    let base = isEnterprise
      ? (corporateRooms.length > 0 ? corporateRooms : visibili)
      : (nonCorporateRooms.length > 0 ? nonCorporateRooms : visibili);

    if (activeListFilter) {
      const activeList = customLists.find((l) => l.id === activeListFilter);
      const idsInList = new Set(activeList?.room_ids || []);
      base = base.filter((r) => idsInList.has(normalizeRoomId(r?.id)));
    }

    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((r) => {
      const name = `${r?.name || ''} ${nomeVisibileStanza(r, currentUsername)}`.toLowerCase();  // [palacan-nomiaz3] anche il nome che si vede
      const id = normalizeRoomId(r?.id).toLowerCase();
      return name.includes(q) || id.includes(q);
    });
  }, [safeRooms, isEnterprise, searchQuery, activeListFilter, customLists, currentUsername]);

  const openCreatePanel = () => { setCreateRoomNameInput(''); setCreateRoomPwdInput(''); setShowCreatePanel(true); };
  const openJoinPanel = () => { setJoinIdInput(''); setJoinPwdInput(''); setShowJoinPanel(true); };

  const handleInviteClick = async () => {
    setShowInvitePanel(true);
    if (typeof onCreateInviteLink !== 'function') return;
    setCreatingInvite(true);
    try {
      await onCreateInviteLink();
    } catch (err) {
      showToast(err?.message || t('dashboard.chat_layout.error_create_invite'), 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const closeInvitePanel = () => {
    setShowInvitePanel(false);
    if (typeof onClearGeneratedInviteLink === 'function') onClearGeneratedInviteLink();
  };

  const handleCopyInviteLink = async () => {
    const link = (generatedInviteLink?.invite_path || generatedInviteLink?.invitePath)
      ? `${window.location.origin}${generatedInviteLink.invite_path || generatedInviteLink.invitePath}`
      : (generatedInviteLink?.url || '');
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      showToast(t('dashboard.chat_layout.invite_link_copied'));
      closeInvitePanel();  // [palacan-pannelli-chiusura] link copiato: il pannello si chiude
    } catch {
      showToast(t('dashboard.chat_layout.copy_failed'), 'error');
    }
  };

  // [palacan-allegati2] file da mandare, registrazione, modifica. Tutto si chiude cambiando chat.
  const xa = testoAllegato(i18n?.language);
  const invii = useInvii().filter((x) => x.roomId === String(currentRoom?.id));
  const [daMandare, setDaMandare] = useState(null);
  const [registra, setRegistra] = useState(false);
  const [inModifica, setInModifica] = useState(null);
  const [sopra, setSopra] = useState(false);
  const [mediaAperti, setMediaAperti] = useState(false);  // [palacan-media1]
  const vaiAlMessaggio = (msg) => {
    setMediaAperti(false);
    setTimeout(() => {
      const riga = [...(contenitoreMessaggiRef.current?.querySelectorAll('[data-messaggio]') || [])].find((q) => q.dataset.messaggio === String(msg?.id));
      if (!riga) return;
      riga.scrollIntoView({ block: 'center' });
      riga.classList.add('al-trovato');
      setTimeout(() => riga.classList.remove('al-trovato'), 1700);
    }, 60);
  };
  const [eliminabili, setEliminabili] = useState(true);
  useEffect(() => { if (invii.length) messagesEndRef.current?.scrollIntoView({ block: 'end' }); }, [invii.length]);
  useEffect(() => { setDaMandare(null); setRegistra(false); setInModifica(null); setSopra(false); setMediaAperti(false); }, [currentRoom?.id]);
  const inChiamata = Boolean(callManager) && callManager.callState !== 'idle';
  useEffect(() => { if (inChiamata) setRegistra(false); }, [inChiamata]);  // arriva una chiamata: la registrazione si annulla
  useEffect(() => {
    if (!isEnterprise || !authToken) return undefined;
    let via = false;
    // [palacan-app74] la regola si rilegge anche tornando nell'app, e vale subito nella chat aperta quando la cambia l'amministratore
    const leggi = () => { apiService.getRegoleAzienda(authToken).then((r) => { if (!via) setEliminabili(r?.messaggi_eliminabili !== false); }).catch(() => {}); };
    const torna = () => { if (document.visibilityState === 'visible') leggi(); };
    leggi();
    window.addEventListener(REGOLE_CAMBIATE, leggi);
    document.addEventListener('visibilitychange', torna);
    return () => { via = true; window.removeEventListener(REGOLE_CAMBIATE, leggi); document.removeEventListener('visibilitychange', torna); };
  }, [isEnterprise, authToken, currentRoom?.id]);
  useEffect(() => { if (sendRejectedEvent?.reason === 'elimina_spenta') setEliminabili(false); }, [sendRejectedEvent]);  // [palacan-app74] il server ha detto no
  const identitaBloccata = () => {
    if (!(isCurrentRoomDirect && otherParticipantNameFromRoomName && olmService.invioBloccatoPerIdentita(currentUsername, otherParticipantNameFromRoomName))) return false;
    showToast(t('dashboard.chat_layout.identity_changed_blocked', 'Invio bloccato: controlla il numero di sicurezza e conferma nel banner rosso.'), 'error');
    return true;
  };
  const scelti = (files, originale = false) => { if (typeof onSendFiles === 'function' && currentRoom?.id && !currentRoom.chiusa && !isCallTargetBlocked && files?.length && !identitaBloccata()) setDaMandare({ files: [...files], originale }); };  // [palacan-posizione1] "File": qualita' originale
  const mandaFile = (cosa) => {
    const altro = isCurrentRoomDirect ? otherParticipantNameFromRoomName : null;
    onSendFiles({ ...cosa, bloccato: () => Boolean(altro) && olmService.invioBloccatoPerIdentita(currentUsername, altro) }, replyingTo); setReplyingTo(null); setDaMandare(null); };
  const iniziaModifica = (msg) => {
    setInModifica(msg);
    setReplyingTo(null);
    setMsgInput(msg.allegati ? msg.allegati.dida : msg.text || '');
    setTimeout(() => composerInputRef.current?.focus(), 60);
  };
  const lasciaModifica = () => { setInModifica(null); setMsgInput(drafts[normalizeRoomId(currentRoom?.id)] || ''); };

  const handleSend = async (e) => {
    e.preventDefault();
    if (inModifica && currentRoom?.id && !isCallTargetBlocked) {  // [palacan-messaggi1]
      const nuovo = msgInput.trim();
      const prima = inModifica.allegati ? inModifica.allegati.dida : inModifica.text;
      if ((!nuovo && !inModifica.allegati) || identitaBloccata()) return;
      if (nuovo === prima || await onEditMessage?.(inModifica, nuovo)) lasciaModifica();
      return;
    }
    if (!msgInput.trim() || !currentRoom?.id || isCallTargetBlocked) return;
    // [palacan-l4a] contatto verificato con una chiave mai vista: niente invio finche' non si conferma (banner rosso)
    if (isCurrentRoomDirect && otherParticipantNameFromRoomName
      && olmService.invioBloccatoPerIdentita(currentUsername, otherParticipantNameFromRoomName)) {
      showToast(t('dashboard.chat_layout.identity_changed_blocked', 'Invio bloccato: controlla il numero di sicurezza e conferma nel banner rosso.'), 'error');
      return;
    }
    onSendMessage(msgInput.trim(), replyingTo);
    setMsgInput('');
    setReplyingTo(null);
    const sentRoomId = normalizeRoomId(currentRoom?.id);
    if (sentRoomId) {
      setDrafts((prev) => {
        if (!(sentRoomId in prev)) return prev;
        const next = { ...prev };
        delete next[sentRoomId];
        saveDraftsToStorage(currentUsername, next);
        return next;
      });
    }
  };

  const handleRoomClick = async (room) => {
    const alreadyOpen = normalizeRoomId(currentRoom?.id) === normalizeRoomId(room?.id) && Boolean(room?.id);

    if (alreadyOpen) {
      setShowAccountMenu(false);
      setShowActionsMenu(false);
      if (isEnterprise && window.innerWidth < 1024) setSidebarOpen(false);
      return;
    }

    // [palacan-gruppi-solo-invito] nessuna password all'apertura: chi e' membro del gruppo lo apre
    try {
      await onSelectChat(room);
      const nextRoomId = normalizeRoomId(room?.id);
      setMsgInput(nextRoomId ? (drafts[nextRoomId] || '') : '');
      if (!isEnterprise) return;
      if (window.innerWidth < 1024) setSidebarOpen(false);
    } catch (err) {
      showToast(err?.message || t('dashboard.chat_layout.error_open_conversation'), 'error');
    }
  };

  const submitCreateRoom = async (e) => {
    e.preventDefault();
    if (!createRoomNameInput.trim()) { showToast(t('dashboard.chat_layout.enter_name'), 'error'); return; }
    setCreatingRoom(true);
    try {
      const created = await onCreateRoom(createRoomNameInput.trim(), createRoomPwdInput || '');
      setCreateRoomNameInput(''); setCreateRoomPwdInput('');
      setShowCreatePanel(false);
      showToast(t('dashboard.chat_layout.room_created'));
      if (created) await onSelectChat(created);
    } catch (err) {
      showToast(err?.message || t('dashboard.chat_layout.error_create'), 'error');
    } finally { setCreatingRoom(false); }
  };

  const submitJoinRoom = async (e) => {
    e.preventDefault();
    if (!joinIdInput.trim()) { showToast(t('dashboard.chat_layout.enter_id'), 'error'); return; }
    setJoiningRoom(true);
    try {
      const joined = await onJoinRoom(joinIdInput.trim(), joinPwdInput || '');
      setJoinIdInput(''); setJoinPwdInput('');
      setShowJoinPanel(false);
      showToast(t('dashboard.chat_layout.access_completed'));
      if (joined) await onSelectChat(joined);
    } catch (err) {
      showToast(err?.message || t('dashboard.chat_layout.error_access'), 'error');
    } finally { setJoiningRoom(false); }
  };

  const handleLeaveRoom = async () => {
    if (!currentRoom?.id) return;
    const roomId = currentRoom.id;
    try {
      if (typeof onLeaveRoom === 'function') {
        await onLeaveRoom(roomId);
      } else if (typeof apiService.leaveRoom === 'function' && authToken) {
        await apiService.leaveRoom(roomId, authToken);
      }
      showToast(t('dashboard.chat_layout.left_conversation'));
    } catch (err) {
      showToast(err?.message || t('dashboard.chat_layout.error_leave'), 'error');
    }
  };

  const handleBack = () => {
    if (typeof onBack === 'function') onBack();
  };

  // [palacan-grafica2] azienda, senza una chat aperta: la schermata dell'azienda (insegna, conversazioni, da fare), uguale per
  // dipendenti e amministratori. Con una chat aperta, dal computer l'elenco resta a sinistra; sul telefono c'e' solo la chat
  const casa = isEnterprise && !currentRoom?.id;
  const coloreAzienda = useColoreAzienda(isEnterprise ? authToken : null, apiService.getColoreAzienda);  // [palacan-colore1] [palacan-aggiorna1] anche con una chat aperta
  usaTemaAzienda(isEnterprise, coloreAzienda);  // [palacan-azienda58] colori, chiaro o scuro: solo in azienda
  const nomeAzienda = currentWorkspaceName || t('dashboard.chat_layout.default_workspace_name');
  const lavoro = usaLavoro({ attivo: isEnterprise, stanze: safeRooms, authToken, io: currentUsername, decifra: decryptTaskList });  // [palacan-lavoro1]
  // [palacan-azienda58] dalle sezioni si lascia la chat aperta: un messaggio non risulta letto se la chat non si vede
  const vaiASezione = (dove) => {
    if (dove === 'gestione') { onOpenAdminApp?.(); return; }
    onCloseAdminApp?.();
    setLavoroInizio(null);  // [palacan-lavoro1]
    setSezione(dove);
    if (currentRoom?.id && (dove !== 'chat' || !amministrazioneAperta)) handleBack();  // [palacan-chat60] "Chat" chiude quella aperta
  };

  // [palacan-chat60] Esc chiude la chat, ma solo se non c'e' altro da chiudere prima (finestre, menu, faccine, risposta)
  const escRef = useRef(null);
  escRef.current = () => {
    if (document.querySelector('.fixed.inset-0, [role="dialog"], .EmojiPickerReact, .al-menu')) return;
    if (inModifica) { lasciaModifica(); return; }  // [palacan-messaggi1] anche nell'app personale
    if (registra) { setRegistra(false); return; }  // [palacan-allegati2] Esc = cestino
    if (!isEnterprise || !currentRoom?.id || amministrazioneAperta || showActionsMenu || showComposerEmojiPicker || selectionMode) return;
    if (replyingTo) { setReplyingTo(null); return; }
    handleBack();
  };
  useEffect(() => {
    const tasto = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) escRef.current?.(); };
    window.addEventListener('keydown', tasto, true);  // prima degli altri: chi e' aperto adesso e' ancora sulla pagina
    return () => window.removeEventListener('keydown', tasto, true);
  }, []);

  // [palacan-vel3] Apertura di una chat: i messaggi entrano una volta sola, con una dissolvenza breve; si anima solo un
  // messaggio che arriva DOPO (prima ogni bolla entrava da sola: con tanti messaggi tutta la chat "saltava"). Niente
  // animazioni per chi le ha ridotte nelle impostazioni del sistema.
  const riduciMovimento = useReducedMotion();
  const bolleVisteRef = useRef({ stanza: null, chiavi: null });
  const chiaveBolla = (msg, idx) => msg?.client_msg_id || msg?.clientMsgId || msg?.id || `${msg?.sender}-${idx}`;
  if (bolleVisteRef.current.stanza !== (currentRoom?.id ?? null)) {
    bolleVisteRef.current = { stanza: currentRoom?.id ?? null, chiavi: null };
  }
  if (!bolleVisteRef.current.chiavi && !messagesLoading && Array.isArray(messages) && messages.length > 0) {
    bolleVisteRef.current.chiavi = new Set(messages.map(chiaveBolla));
  }
  const bollaNuova = (msg, idx) => {
    const viste = bolleVisteRef.current.chiavi;
    return Boolean(!riduciMovimento && viste && !viste.has(chiaveBolla(msg, idx)));
  };
  usaIndietroDallaChat({ attivo: true, aperta: Boolean(currentRoom?.id), onIndietro: onBack });  // [palacan-mobile1] "indietro" del telefono: dalla chat all'elenco

  const asideClasses = isEnterprise
    ? 'az-elenco'  // [palacan-azienda58]
    : currentRoom?.id
      ? 'hidden'
      : 'flex w-full flex-col pa-entra-elenco';  // [palacan-vel3] ritorno all'elenco: ingresso breve

  const sectionClasses = !currentRoom?.id
    ? 'hidden'
    : isEnterprise
      ? 'az-foglio az-chat'  // [palacan-azienda58]
      : 'flex h-full w-full min-h-0 flex-col pa-entra-chat';  // [palacan-vel3] apertura della chat: ingresso breve da destra

  const nomi = useNomi();  // [palacan-nomiaz3]
  const otherParticipantNameFromRoomName = (() => {
    // [palacan-metadati-2a] il contatto dai partecipanti forniti dal server (UN solo nome: serve anche al numero di sicurezza)
    if (!isCurrentRoomDirect) return null;
    return altriPartecipantiDiretta(currentRoom, currentUsername)[0] || null;
  })();

  const headerTitle = currentRoom?.id
    ? (isCurrentRoomDirect
        ? (nomi(otherParticipantNameFromRoomName || callTargetUser?.username) || currentRoom.name || t('dashboard.chat_layout.default_room_name_header'))
        : (nomeMostratoStanza(currentRoom) || t('dashboard.chat_layout.default_room_name_header')))
    : isEnterprise
      ? (currentWorkspaceName || t('dashboard.chat_layout.default_workspace_name'))
      : t('dashboard.chat_layout.conversations_title');

  const headerSubtitle = currentRoom?.id
    ? (currentRoom.storico ? testoReparti(i18n?.language).storico  /* [palacan-reparti1] */
      : currentRoom.chiusa ? testiOspitiAdmin(linguaOspiti(i18n)).chiusaSolaLettura  /* [palacan-ospiti2b] conversazione con ospite finita */
      : currentRoom.room_kind === 'direct' ? t('dashboard.chat_layout.private_chat_protected') : t('dashboard.chat_layout.protected'))
    : isEnterprise
      ? (currentWorkspaceName ? `@${nomi(currentUsername) || ''} · ${currentWorkspaceName}` : `@${nomi(currentUsername) || ''}`)
      : `@${nomi(currentUsername) || ''}`;

  return (
    <div
      className={`app-shell flex overflow-hidden ${T.bg} ${T.text} ${isEnterprise ? 'az-guscio' : ''}`}
      data-gestione={isEnterprise && amministrazioneAperta ? 'si' : undefined}
      data-lavoro={isEnterprise && !currentRoom?.id && sezione === 'fare' ? 'si' : undefined}  /* [palacan-lavoro1] */
      data-vista={isEnterprise ? (currentRoom?.id ? 'chat' : sezione === 'chat' ? 'elenco' : 'pagina') : undefined}  /* [palacan-azienda58] dal telefono si vede una cosa alla volta */
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
    >

      {isEnterprise && (  /* [palacan-azienda58] */
        <>
          <div className="az-luci" aria-hidden="true"><span className="az-luce az-luce-a" /><span className="az-luce az-luce-b" /></div>
          <IngressoAzienda nomeAzienda={currentWorkspaceName || ''} nome={nomi(currentUsername)} />
          <BarraAzienda
            sezione={amministrazioneAperta ? 'gestione' : currentRoom?.id ? 'chat' : sezione}
            onVai={vaiASezione}
            amministra={isAdmin && Boolean(onOpenAdminApp)}
            etichettaAmministra={t('dashboard.chat_layout.admin_aria', 'Administration')}
            stanze={safeRooms}
            urgenti={lavoro.urgenti}  /* [palacan-lavoro1] */
            io={<Volto username={currentUsername} size={44} />}
            onProfilo={() => setShowAccountMenu(true)}
          />
        </>
      )}

      <aside className={asideClasses} inert={isEnterprise && amministrazioneAperta ? '' : undefined}>

        <div className={isEnterprise ? 'contents' : `relative border-b ${T.borderSoft} px-4 py-4`}>
          <InvolucroTestata azienda={isEnterprise} nomeAzienda={nomeAzienda} nome={nomi(currentUsername)} io={<Volto username={currentUsername} size={44} />} onProfilo={() => setShowAccountMenu(true)}>
            {!isEnterprise && (
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setShowAccountMenu((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1.5 transition-colors duration-150 hover:bg-white/[0.03]"
              aria-label={t('dashboard.chat_layout.account_menu_aria')}
            >
              <div
                className="shrink-0 rounded-2xl p-[2px]"
                style={{
                  background: 'linear-gradient(135deg, #14B8A6 0%, #7F77DD 100%)',
                  boxShadow: '0 0 12px rgba(20,184,166,0.45)',
                }}
              >
                <UserAvatar username={currentUsername} size={32} />
              </div>
              <div className="min-w-0 text-left">
                <p className={`truncate text-sm font-medium ${T.text}`}>{nomi(currentUsername) || t('dashboard.chat_layout.default_sender')}</p>
                <p className={`text-xs ${T.textFaint}`}>
                  {currentUserRole === 'consumer' ? t('dashboard.chat_layout.personal_area')
                    : currentUserRole === 'admin' ? t('dashboard.chat_layout.admin_role')
                    : t('dashboard.chat_layout.default_workspace_name')}
                </p>
              </div>
            </button>
            )}

            {(!isEnterprise || (Array.isArray(pendingContactRequests) && pendingContactRequests.length > 0)) && (  /* [palacan-aziendaux1] in azienda: solo con una richiesta in attesa */
            <button
              type="button"
              onClick={() => setShowContactRequestsPanel(true)}
              className={`relative shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
              aria-label={t('dashboard.chat_layout.contacts_aria', 'Contatti')}
              title={t('dashboard.chat_layout.contacts_aria', 'Contatti')}
            >
              <UserPlus size={17} />
              {Array.isArray(pendingContactRequests) && pendingContactRequests.length > 0 && (
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full ${T.accentBg} px-1 text-[10px] font-semibold text-[#0B0C11] ring-2 ring-[#EEF4F4]`}
                >
                  {pendingContactRequests.length > 9 ? '9+' : pendingContactRequests.length}
                </span>
              )}
            </button>
            )}

            {!isEnterprise && (  /* [palacan-azienda58] in azienda i colleghi hanno la loro sezione */
            <button
              type="button"
              onClick={() => setShowContactsListPanel(true)}
              className={`relative shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
              aria-label={t('dashboard.chat_layout.contacts_list_aria', 'I miei contatti')}
              title={t('dashboard.chat_layout.contacts_list_aria', 'I miei contatti')}
            >
              <Users size={17} />
            </button>
            )}

            {isEnterprise && !isAdmin && puoInvitareOspiti && (  /* [palacan-ospiti2b] Ospiti, per chi ha il permesso */
              <button
                type="button"
                onClick={() => setShowOspitiPanel(true)}
                className={`shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
                aria-label={testiOspitiAdmin(linguaOspiti(i18n)).titolo}
                title={testiOspitiAdmin(linguaOspiti(i18n)).titolo}
              >
                <UserPlus size={17} />
              </button>
            )}

            {onOpenCallHistory && (
              <button
                type="button"
                onClick={onOpenCallHistory}
                className={`shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
                aria-label={t('dashboard.chat_layout.call_history_aria', 'Cronologia chiamate')}
                title={t('dashboard.chat_layout.call_history_aria', 'Cronologia chiamate')}
              >
                <History size={17} />
              </button>
            )}

            {(!isEnterprise || (Array.isArray(pendingInvites) && pendingInvites.length > 0)) && (  /* [palacan-aziendaux1] in azienda: solo con un invito in attesa */
            <button
              type="button"
              onClick={() => setShowInvitesPanel(true)}
              className={`relative shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
              aria-label={t('dashboard.chat_layout.invites_aria', 'Notifiche')}
              title={t('dashboard.chat_layout.invites_aria', 'Notifiche')}
            >
              <Bell size={17} />
              {Array.isArray(pendingInvites) && pendingInvites.length > 0 && (
                <span
                  className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full ${T.accentBg} px-1 text-[10px] font-semibold text-[#0B0C11] ring-2 ring-[#EEF4F4]`}
                >
                  {pendingInvites.length > 9 ? '9+' : pendingInvites.length}
                </span>
              )}
            </button>
            )}

            {!isEnterprise && (
              <button
                type="button"
                onClick={handleInviteClick}
                className={`shrink-0 rounded-full p-2.5 ${T.textMuted} ${T.surface} border ${T.borderSoft} transition-all duration-150 hover:${T.text} hover:scale-105 active:scale-95`}
                aria-label={t('dashboard.chat_layout.invite_palacan_aria')}
                title={t('dashboard.chat_layout.invite_palacan_aria')}
              >
                <Share2 size={17} />
              </button>
            )}

          </InvolucroTestata>

          {createPortal(  /* [palacan-azienda58] fuori dalla colonna: prende i colori del foglio, non quelli dell'elenco */
          <AnimatePresence>
            {showAccountMenu && (
              <AccountMenu
                username={currentUsername}
                userId={currentUserId}
                userRole={currentUserRole}
                authToken={authToken}  // [palacan-push1]
                onLogout={onLogout}
                onInvite={!isEnterprise ? handleInviteClick : undefined}
                onOpenAdminApp={isEnterprise && isAdmin ? onOpenAdminApp : undefined}
                onGenerateRecoveryCode={() => setShowRecoveryCodeModal(true)}
                onOpenBlockedUsers={() => setShowBlockedUsersPanel(true)}
                onOpenDeviceManagement={() => setShowDeviceManagementPanel(true)}
                onDeleteAccount={currentUserRole === 'consumer' && onAccountEliminato ? () => setShowEliminaAccount(true) : undefined}  // [palacan-dic21]
                azienda={isEnterprise}  // [palacan-azienda58]
                nomeAzienda={isEnterprise ? currentWorkspaceName || '' : ''}  // [palacan-aggiorna1]
        onClose={() => setShowAccountMenu(false)}
              />
            )}
          </AnimatePresence>,
            document.body
          )}

          <AnimatePresence>
            {managingListId && (
              <BottomSheet title={t('dashboard.chat_layout.manage_list_title')} onClose={() => setManagingListId(null)}>
                <ManageListPanel
                  list={customLists.find((l) => l.id === managingListId)}
                  rooms={safeRooms}
                  onRename={(name) => handleRenameList(managingListId, name)}
                  onDelete={() => handleDeleteList(managingListId)}
                  onToggleRoom={(roomId) => handleToggleRoomInList(managingListId, roomId)}
                />
              </BottomSheet>
            )}
          </AnimatePresence>

          {/* [palacan-primo1] fuori dalla colonna: li' dentro (transform) "fixed" valeva per la colonna e la finestra restava schiacciata */}
          {createPortal(
          <AnimatePresence>
            {showRecoveryCodeModal && (
              <RecoveryCodeModal
                authToken={authToken}
                onClose={() => setShowRecoveryCodeModal(false)}
                showToast={showToast}
              />
            )}
          </AnimatePresence>,
            document.body
          )}

          {createPortal(
          <AnimatePresence>
            {showEliminaAccount && (
              <EliminaAccountModal
                authToken={authToken}
                username={currentUsername}
                onClose={() => setShowEliminaAccount(false)}
                onEliminato={onAccountEliminato}
              />
            )}
          </AnimatePresence>,
            document.body
          )}
        </div>

        <div className={isEnterprise ? 'az-cerca-riga' : 'contents'}>
        <div className="flex items-center gap-2 px-4 pt-3 pb-1">
          <div className={`flex flex-1 items-center gap-2 rounded-2xl border ${T.borderSoft} ${T.surface} px-3 py-2 transition-colors duration-150 focus-within:border-[#14B8A6] focus-within:ring-2 focus-within:ring-[#14B8A6]/20`}>
            <Search size={14} className={`${T.textFaint} shrink-0`} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('dashboard.chat_layout.search_placeholder')}
              name="cerca_chat"
              autoComplete="off"
              className={`w-full bg-transparent text-sm ${T.text} outline-none placeholder:${T.textFaint}`}
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className={`${T.textFaint} hover:${T.text}`}>
                <X size={13} />
              </button>
            )}
          </div>
          <NewConversationTrigger onCreate={openCreatePanel} onNuovoReparto={isEnterprise && isAdmin ? onNuovoReparto : null} sottoIlPulsante={isEnterprise} variant="icon" />
        </div>
        </div>

        <div className={isEnterprise ? 'az-lista' : 'contents'}>
        <div className="flex items-center gap-1.5 overflow-x-auto px-4 pb-2">
          <button
            type="button"
            onClick={() => setActiveListFilter(null)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 ${
              !activeListFilter ? 'bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] text-[#0B0C11]' : `${T.surface} ${T.textFaint} hover:bg-white/5`
            }`}
          >
            {t('dashboard.chat_layout.all_lists')}
          </button>
          {customLists.map((list) => {
            const isActiveList = activeListFilter === list.id;
            return (
              <div
                key={list.id}
                className={`flex shrink-0 items-center rounded-full transition-colors duration-150 ${
                  isActiveList ? `${T.accentBg} text-[#0B0C11]` : `${T.surface} ${T.textFaint} hover:bg-white/5`
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveListFilter(list.id)}
                  className={`rounded-full py-1 text-xs font-medium ${isActiveList ? 'pl-3 pr-1.5' : 'px-3'}`}
                >
                  {list.name}
                </button>
                {isActiveList && (
                  <button
                    type="button"
                    onClick={() => setManagingListId(list.id)}
                    className="rounded-full p-1 pr-2.5 opacity-80 hover:opacity-100"
                    aria-label={t('dashboard.chat_layout.manage_list_title')}
                    title={t('dashboard.chat_layout.manage_list_title')}
                  >
                    <Pencil size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleCreateCustomList}
            className={`shrink-0 rounded-full border border-dashed ${T.borderSoft} p-1.5 ${T.textFaint} hover:${T.text} hover:bg-white/5`}
            aria-label={t('dashboard.chat_layout.new_list_aria')}
            title={t('dashboard.chat_layout.new_list_aria')}
          >
            <Tag size={13} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {searchQuery.trim() && displayedRooms.length === 0 ? (
            <div className={`rounded-2xl border border-dashed ${T.borderSoft} p-4 text-sm ${T.textFaint}`}>
              {t('dashboard.chat_layout.no_results_for')} &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : displayedRooms.length === 0 && !elencoPronto ? (
            <ScheletroElenco />  /* [palacan-vel3] elenco non ancora noto: mai "nessuna chat" per un attimo */
          ) : displayedRooms.length === 0 ? (
            <EmptyConversationState
              currentUsername={currentUsername}
              isEnterprise={isEnterprise}
              onCreate={openCreatePanel}
              isAdmin={isAdmin}
            />
          ) : (
            <motion.div  /* [palacan-vel3] l'elenco entra con una dissolvenza breve, una volta sola */
              initial={riduciMovimento ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18, ease: EASE }}
            >
              <ConversationTimeline
                rooms={displayedRooms}
                currentRoom={currentRoom}
                onRoomClick={handleRoomClick}
                drafts={drafts}
                mutedOverrides={mutedOverrides}
                favoriteOverrides={favoriteOverrides}
              />
            </motion.div>
          )}
        </div>
        </div>

      </aside>

      {isEnterprise && !currentRoom?.id && sezione === 'fare' && (  /* [palacan-lavoro1] */
        <div className="contents" inert={amministrazioneAperta ? '' : undefined}>
          <PaginaLavoro key={lavoroInizio?.reparto || 'tutto'} lavoro={lavoro} inizio={lavoroInizio} nomeStanza={nomeMostratoStanza} nomeAzienda={nomeAzienda} amministra={isAdmin} showToast={showToast} />
        </div>
      )}
      {isEnterprise && !currentRoom?.id && sezione !== 'fare' && (  /* [palacan-azienda58] il foglio quando non c'e' una chat aperta */
        <div className="az-foglio" key={sezione} inert={amministrazioneAperta ? '' : undefined}>
          {(() => {
            if (sezione === 'colleghi') return <PaginaColleghi authToken={authToken} onOpen={apriChatCollega} Volto={Volto} />;
            return <CasaAzienda lavoro={lavoro} stanze={safeRooms} nomeStanza={nomeMostratoStanza} showToast={showToast} nomeAzienda={nomeAzienda} nome={nomi(currentUsername)} onScrivi={() => setSezione('colleghi')} onVediTutte={() => vaiASezione('fare')} />;
          })()}
        </div>
      )}

      <section className={sectionClasses}>

        <header className={`relative flex h-14 shrink-0 items-center justify-between border-b ${T.borderSoft} ${T.bg} px-4 shadow-sm`}>
          <div className="flex min-w-0 flex-1 items-center gap-3">

            {currentRoom?.id ? (
              <button
                type="button" onClick={handleBack}
                className={`rounded-xl p-2 ${T.textMuted} transition-colors duration-150 hover:bg-white/5 hover:${T.text}`}
                aria-label={t('dashboard.chat_layout.back_to_conversations_aria')}
                title={t('dashboard.chat_layout.back_to_conversations_aria')}  /* [palacan-freccia1] anche dal computer si esce con la freccia */
                data-freccia="si"
              >
                <ChevronLeft size={18} />
              </button>
            ) : null}

            <div
              className={`min-w-0 flex-1 ${currentRoom?.id ? `-mx-2 -my-1 cursor-pointer rounded-xl border ${T.borderSoft} px-2 py-2 transition-colors duration-150 hover:bg-white/10 active:bg-white/15` : ''}`}
              onClick={currentRoom?.id ? () => setShowActionsMenu((v) => !v) : undefined}
              role={currentRoom?.id ? 'button' : undefined}
              tabIndex={currentRoom?.id ? 0 : undefined}
              aria-label={currentRoom?.id ? t('dashboard.chat_layout.actions_aria') : undefined}
            >
              <div className="flex items-center gap-2">
                <h2 className={`truncate text-sm font-medium ${T.text}`}>{headerTitle}</h2>
                {currentRoom?.is_corporate && (
                  <span className={`rounded-full ${T.elevated} px-2 py-0.5 text-[10px] font-medium ${T.textMuted}`}>
                    {t('dashboard.chat_layout.default_workspace_name')}
                  </span>
                )}
              </div>
              <p className={`flex items-center gap-1 text-xs ${T.textFaint} truncate`}>
                {currentRoom?.id && (
                  <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: T.accent }} />
                )}
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* [palacan-chiamate1] nei gruppi le chiamate non ci sono ancora: lo si dice, invece di un errore fuorviante */}
            {currentRoom?.id && currentRoom?.room_kind !== 'direct' && (
              <button
                type="button"
                data-gruppo="si"
                onClick={() => showToast(t('dashboard.call_screen.group_unavailable'), 'error')}
                className="pa-tasto-chiamata"
                aria-label={t('dashboard.call_screen.voice_call_aria')}
              >
                <Phone size={17} />
              </button>
            )}
            {currentRoom?.id && currentRoom?.room_kind === 'direct' && (
              <>
                <button
                  type="button"
                  onClick={() => chiama(false)}
                  className="pa-tasto-chiamata"
                  aria-label={t('dashboard.call_screen.voice_call_aria')}
                >
                  <Phone size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => chiama(true)}
                  className="pa-tasto-chiamata"
                  aria-label={t('dashboard.call_screen.video_call_aria')}
                >
                  <Video size={17} />
                </button>
              </>
            )}

          </div>

          <AnimatePresence>
            {showActionsMenu && currentRoom?.id && (
              <ConversationActionsMenu
                /* FIX (UX): "Aggiungi partecipante" non ha senso in una
                   chat 1:1 - una chat diretta e' pensata per restare
                   sempre tra esattamente due persone (vedi Room.direct_key
                   lato backend). Non passando la funzione, i componenti
                   figli (gia' pronti per questo: "show: Boolean(onAddFriend)"
                   e "{onAddFriend && (...)}") nascondono la voce da soli,
                   invece di mostrarla e poi rifiutarla con un errore. */
                onAddFriend={isCurrentRoomDirect ? undefined : () => setShowAddFriendPanel(true)}
                onVerifyIdentity={isCurrentRoomDirect ? () => setSafetyNumberPanelOpen(true) : undefined}
                onMedia={() => setMediaAperti(true)}  /* [palacan-media1] */
                onInfo={() => setShowInfoPanel(true)}
                onRename={puoRinominare(currentRoom, currentUsername) ? () => setShowRenamePanel(true) : undefined}  /* [palacan-rinomina_gruppo] */
                onOpenTasks={!isEnterprise ? undefined : currentRoom?.room_kind === 'department' ? () => { const r = String(currentRoom.id); vaiASezione('fare'); setLavoroInizio({ reparto: r }); } : () => setShowTaskPanel(true)}  /* [palacan-lavoro1] nei reparti si va in Lavoro */
                onOpenAutoDelete={!isEnterprise ? () => setShowAutoDeletePanel(true) : undefined}
                onToggleMute={handleToggleMuteNotifications}
                isMuted={resolveRoomMuted(currentRoom, mutedOverrides)}
                onToggleFavorite={handleToggleFavorite}
                isFavorite={resolveRoomFavorite(currentRoom, favoriteOverrides)}
                onReport={() => setShowReportModal(true)}
                onBlock={handleToggleBlock}
                onRemoveContact={handleRemoveContact}
                isDirect={isCurrentRoomDirect}
                isBlocked={isCallTargetBlocked}
                onLeave={handleLeaveRoom}
                onClose={() => setShowActionsMenu(false)}
              />
            )}
          </AnimatePresence>
        </header>

        {mediaAperti && <MediaChat messaggi={messages} titolo={currentRoom?.name || ''} roomId={currentRoom?.id} token={authToken} io={currentUsername} onChiudi={() => setMediaAperti(false)} onVai={vaiAlMessaggio} />}  {/* [palacan-media1] */}
        {isCurrentRoomDirect && otherParticipantNameFromRoomName && (
          <IdentityChangeWarningBanner
            username={currentUsername}
            peerUsername={otherParticipantNameFromRoomName}
            authToken={authToken}  /* [palacan-vel2] controllo della firma del dispositivo nuovo */
            onVerifica={() => setSafetyNumberPanelOpen(true)}
          />
        )}

        {/* Pannello "Verifica identità" (numero di sicurezza) - difesa
            contro un MITM attivo al PRIMISSIMO scambio di chiavi, prima
            che TOFU abbia una storia da confrontare. Vedi
            SafetyNumberPanel.jsx per la spiegazione completa. */}
        {safetyNumberPanelOpen && isCurrentRoomDirect && otherParticipantNameFromRoomName && (
          <SafetyNumberPanel
            username={currentUsername}
            peerUsername={otherParticipantNameFromRoomName}
            myIdentityKey={(() => {
              try {
                return olmAccount ? JSON.parse(olmAccount.identity_keys()).curve25519 : null;
              } catch (e) {
                return null;
              }
            })()}
            onClose={() => setSafetyNumberPanelOpen(false)}
          />
        )}

        <div className="flex min-h-0 flex-1">
          <main
            className={`relative flex min-w-0 flex-1 flex-col ${T.bg}`}
            onDragOver={(e) => { if (currentRoom?.id && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); setSopra(true); } }}  /* [palacan-allegati2] trascina i file sulla chat */
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSopra(false); }}
            onDrop={(e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); setSopra(false); scelti(e.dataTransfer.files); } }}
          >
            {sopra && <div className="al-lascia">{xa.trascina}</div>}

            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-6"  /* [palacan-mobile1] scorre solo la lista, mai la pagina */
              ref={contenitoreMessaggiRef} /* [palacan-chat-offline] */
              onScroll={(evento) => {
                const box = evento.currentTarget;
                inFondoRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
              }}
              style={{
                background: '#EEF1F5',
                backgroundImage:
                  'radial-gradient(circle at 10% 6%, rgba(24,97,196,0.04) 0%, transparent 40%), radial-gradient(circle at 90% 94%, rgba(24,97,196,0.04) 0%, transparent 40%)',
              }}
            >
              {currentRoom?.id ? (
                <motion.div  /* [palacan-vel3] la chat aperta entra una volta sola */
                  key={`stanza-${currentRoom.id}`}
                  className="mx-auto flex w-full max-w-3xl flex-col gap-1.5"
                  initial={riduciMovimento ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE }}
                >
                  {messagesLoading && !(Array.isArray(messages) && messages.length > 0) ? (
                    <LoadingMessagesState />
                  ) : Array.isArray(messages) && messages.length > 0 ? (
                    <motion.div  /* [palacan-vel3] dallo scheletro ai messaggi: dissolvenza breve */
                      className="flex flex-col gap-1.5"
                      initial={riduciMovimento ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.16, ease: EASE }}
                    >
                    {messages.map((msg, idx) => (
                      <motion.div
                        key={/* [palacan-ios1] stessa chiave prima e dopo la conferma del server */ msg?.client_msg_id || msg?.clientMsgId || msg?.id || `${msg?.sender}-${idx}`}
                        data-messaggio={msg?.id}  /* [palacan-media1] */
                        initial={bollaNuova(msg, idx) ? (isEnterprise ? { opacity: 0, y: msg?.type === 'self' ? 64 : 14, scale: msg?.type === 'self' ? 0.86 : 0.94 } : { opacity: 0, y: 10, scale: 0.98 }) : false}  /* [palacan-vel3] solo i nuovi [palacan-azienda58] il mio parte dal campo */
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        style={isEnterprise ? { transformOrigin: msg?.type === 'self' ? '100% 100%' : '0% 100%' } : undefined}
                        transition={isEnterprise ? { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 } : { duration: 0.22, ease: EASE }}
                      >
                        {serveSeparatore(messages, idx) ? (  /* [palacan-errori1] dove cambia il giorno */
                          <div className="pa-giorno" role="separator">
                            <span>{etichettaGiorno(msg, { lingua: i18n.resolvedLanguage || i18n.language || 'en', oggi: i18n.t('dashboard.timeline.today'), ieri: i18n.t('dashboard.timeline.yesterday') })}</span>
                          </div>
                        ) : null}
                        {msg?.eliminato ? (  /* [palacan-messaggi1] nelle aziende resta il posto vuoto */
                          <div className={`flex w-full ${msg.type === 'self' ? 'justify-end' : 'justify-start'}`}>
                            <p className={`al-eliminato rounded-2xl border border-dashed px-3.5 py-2 ${T.borderSoft} ${T.textMuted}`}>{xa.eliminato}</p>
                          </div>
                        ) : (
                        <ChatBubble
                          msg={msg}
                          onRichiama={currentRoom?.room_kind === 'direct' && !currentRoom?.chiusa && !isCallTargetBlocked ? chiama : undefined}  /* [palacan-chiamate5] */
                          isDirect={currentRoom?.room_kind === 'direct'}
                          roomId={currentRoom?.id}
                          authToken={authToken}
                          currentUsername={currentUsername}
                          encryptReaction={currentRoom?.chiusa ? undefined : encryptReaction}  /* [palacan-reparti1] sola lettura */
                          decryptReaction={decryptReaction}
                          reactionLiveEvent={reactionLiveEvent}
                          wsReconnectCount={wsReconnectCount}
                          onDelete={eliminabili && !currentRoom?.chiusa ? () => {  /* [palacan-messaggi1] spento dall'amministratore: il pulsante non c'e' */
                            if (typeof onDeleteMessage === 'function') onDeleteMessage(msg);
                          } : undefined}
                          onEdit={typeof onEditMessage === 'function' && !isCallTargetBlocked && !currentRoom?.chiusa ? () => iniziaModifica(msg) : undefined}
                          onHideForMe={() => {
                            if (typeof onHideMessageForMe === 'function') onHideMessageForMe(msg);
                          }}
                          onReply={currentRoom?.chiusa ? undefined : () => handleSetReplyingTo(msg)}
                          selectionMode={selectionMode}
                          selected={selectedMessageIds.has(msg?.id)}
                          onLongPressStart={currentRoom?.chiusa ? undefined : () => handleEnterSelectionMode(msg?.id)}
                          onToggleSelect={() => handleToggleMessageSelection(msg?.id)}
                        />
                        )}
                      </motion.div>
                    ))}
                    </motion.div>
                  ) : (
                    isEnterprise
                      ? <ChatNuovaAzienda nome={headerTitle} seme={isCurrentRoomDirect ? otherParticipantNameFromRoomName || headerTitle : currentRoom?.name || headerTitle} reparto={!isCurrentRoomDirect} onSaluta={(testo) => { setMsgInput((p) => p || testo); composerInputRef.current?.focus(); }} />
                      : <EmptyMessagesState />
                  )}
                  {invii.length > 0 && <div className="mt-1.5 flex flex-col items-end gap-1.5">{invii.map((x) => <InvioInCorso key={x.chiave} invio={x} />)}</div>}  {/* [palacan-allegati2] */}
                  <div ref={messagesEndRef} />
                </motion.div>
              ) : (
                <EmptyConversationState
                  currentUsername={currentUsername}
                  isEnterprise={isEnterprise}
                  onCreate={openCreatePanel}
                  isAdmin={isAdmin}
                />
              )}
            </div>

            {currentRoom?.id && (
              <>
              {selectionMode && (
                <div className={`border-t ${T.borderSoft} ${T.bg} px-4 py-3 flex items-center justify-between gap-3`}>
                  <button type="button" onClick={handleCancelSelection} className={`text-sm ${T.textMuted}`}>
                    {t('dashboard.chat_layout.cancel_selection')}
                  </button>
                  <span className={`text-sm ${T.text}`}>
                    {selectedMessageIds.size} {selectedMessageIds.size === 1 ? t('dashboard.chat_layout.selected_one') : t('dashboard.chat_layout.selected_other')}
                  </span>
                  {confirmingBulkDelete ? (
                    <div className="flex items-center gap-2">
                      <span className={`text-xs ${T.textFaint}`}>{t('dashboard.chat_layout.confirm_delete_all')}</span>
                      <button
                        type="button"
                        onClick={() => { setConfirmingBulkDelete(false); handleBulkDelete(); }}
                        className="text-xs font-medium text-red-400"
                      >
                        {t('dashboard.chat_layout.yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingBulkDelete(false)}
                        className={`text-xs ${T.text} opacity-70`}
                      >
                        {t('dashboard.chat_layout.no')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={selectedMessageIds.size === 0}
                      onClick={() => setConfirmingBulkDelete(true)}
                      className={`flex items-center gap-1 rounded-xl ${T.dangerSoftBg} px-3 py-1.5 text-sm font-medium text-red-400 disabled:opacity-40`}
                    >
                      <Trash2 size={14} />
                      {t('dashboard.chat_layout.delete_button')} ({selectedMessageIds.size})
                    </button>
                  )}
                </div>
              )}
              {replyingTo && !selectionMode && (
                <div className={`border-t ${T.borderSoft} ${T.bg} px-4 py-2 flex items-center justify-between gap-3`}>
                  <div className="min-w-0 flex-1 border-l-2 border-[#14B8A6] pl-2">
                    <p className={`truncate text-xs font-medium ${T.accentText}`}><Nome di={replyingTo.sender} /></p>
                    <p className={`truncate text-xs ${T.textFaint}`}>{replyingTo.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className={`shrink-0 ${T.textFaint} hover:${T.text}`}
                    aria-label={t('dashboard.chat_layout.cancel_reply_aria')}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              {isCallTargetBlocked && (
                <div className="bg-[#FCE9E0] px-4 py-2 text-center text-xs font-medium text-[#C2410C]">
                  {t('dashboard.chat_layout.blocked_composer_notice')}
                </div>
              )}
              {daMandare && <AnteprimaInvio inizio={daMandare.files} originale={daMandare.originale} azienda={isEnterprise} io={currentUsername} titolo={isCurrentRoomDirect ? xa.invia : (currentRoom?.name || xa.invia)} onInvia={mandaFile} onChiudi={() => setDaMandare(null)} />}
              {currentRoom?.chiusa ? <p className="al-sola-lettura" role="note">{currentRoom.storico ? testoReparti(i18n?.language).solaLettura : testoReparti(i18n?.language).finita}</p> : (  /* [palacan-reparti1] */
              <form onSubmit={handleSend} className={`border-t ${T.borderSoft} ${T.bg} p-4`}>
                {inModifica && <div className="al-modifica"><span>{xa.modificando}</span><button type="button" onClick={lasciaModifica} aria-label={xa.annulla}><X size={17} aria-hidden="true" /></button></div>}
                <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
                  <motion.div
                    className={`flex flex-1 items-center gap-2 rounded-full border ${T.borderSoft} ${T.surface} px-3.5 py-2 transition-all duration-200 focus-within:border-[#7F77DD]/40 focus-within:shadow-[0_0_0_3px_rgba(127,119,221,0.12)]`}
                  >
                    {registra ? <BarraVoce onVoce={(v) => mandaFile({ files: [{ vocale: true, nome: `${xa.vocale}.${v.blob.type.includes('mp4') ? 'm4a' : v.blob.type.includes('ogg') ? 'ogg' : 'webm'}`, ...v }] })} onFine={() => setRegistra(false)} onErrore={(testo) => showToast(testo, 'error')} /> : (<>  {/* [palacan-allegati2] */}
                    {typeof onSendFiles === 'function' && !inModifica && <BottoneAllega azienda={isEnterprise} inChiamata={inChiamata} onScelti={scelti} spento={isCallTargetBlocked} classe={`shrink-0 rounded-full p-1.5 ${T.textFaint} transition-colors duration-150 hover:${T.text}`} />}
                    {!isEnterprise && (
                    <div className="flex shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] p-1.5" aria-hidden="true">
                      <Lock size={11} className="text-white" />
                    </div>
                    )}
                    <textarea
                      ref={composerInputRef} // [palacan-messaggi]
                      rows={1} /* [palacan-campo_scrittura] cresce con il testo */
                      autoComplete="off"
                      disabled={isCallTargetBlocked}
                      value={msgInput}
                      onChange={(e) => {
                        const value = e.target.value;
                        setMsgInput(value);
                        const roomId = normalizeRoomId(currentRoom?.id);
                        if (roomId && !inModifica) {  // [palacan-messaggi1] la bozza resta quella di prima
                          setDrafts((prev) => {
                            const next = { ...prev, [roomId]: value };
                            if (!value) delete next[roomId];
                            saveDraftsToStorage(currentUsername, next);
                            return next;
                          });
                        }
                      }}
                      onKeyDown={(e) => {
                        // [palacan-campo_scrittura] Invio manda (tranne sui telefoni), Maiusc+Invio va a capo
                        if (!invioMandaMessaggio(e, schermoTouch())) return;
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit?.();
                      }}
                      onPaste={(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !inModifica) { e.preventDefault(); scelti(f); } }}  /* [palacan-allegati2] incolla un'immagine */
                      onFocus={() => window.scrollTo(0, 0)}
                      onBlur={() => window.scrollTo(0, 0)}
                      placeholder={t('dashboard.chat_layout.message_placeholder')}
                      className={`block w-full resize-none border-none bg-transparent py-1.5 text-sm leading-5 ${T.text} outline-none placeholder:${T.textFaint}`}
                      autoFocus={!schermoTouch()}  /* [palacan-video1] sul telefono aprire una chat apriva anche la tastiera */
                    />
                    <div className="relative shrink-0" ref={composerEmojiPickerRef}>
                      <button
                        type="button"
                        onClick={() => setShowComposerEmojiPicker((v) => !v)}
                        className={`rounded-full p-1.5 ${T.textFaint} transition-colors duration-150 hover:${T.text}`}
                        aria-label={t('dashboard.chat_layout.emoji_aria')}
                      >
                        <Smile size={16} />
                      </button>
                      {showComposerEmojiPicker && (
                        <div className="absolute bottom-full right-0 z-20 mb-2">
                          <EmojiPicker emojiStyle="native" theme={temaEmoji()}
                            onEmojiClick={(emojiData) => setMsgInput((prev) => prev + emojiData.emoji)}
                            width={280}
                            height={340}
                            previewConfig={{ showPreview: false }}
                            searchPlaceholder={i18n.t('dashboard.chat_layout.emoji_search')}
                            skinTonesDisabled
                          />
                        </div>
                      )}
                    </div>
                    </>)}
                  </motion.div>
                  {!registra && (!msgInput.trim() && !inModifica && typeof onSendFiles === 'function' && vocaleDisponibile() ? (  /* [palacan-allegati2] campo vuoto: il tasto registra */
                  <button
                    type="button" disabled={isCallTargetBlocked} onClick={() => { if (!identitaBloccata()) setRegistra(true); }}
                    className="al-mic shrink-0 rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] p-3 text-white disabled:cursor-not-allowed disabled:opacity-40 transition-colors duration-150"
                    aria-label={xa.registra}
                  >
                    <Mic size={17} />
                  </button>
                  ) : (
                  <button
                    // [palacan-errori1] il tocco non toglie il campo di scrittura: la tastiera resta su e la pagina non si
                    // sposta sotto il dito (prima il primo tocco chiudeva solo la tastiera e bisognava toccare di nuovo)
                    onPointerDown={(e) => e.preventDefault()}
                    onMouseDown={(e) => e.preventDefault()}
                    type="submit" disabled={(!msgInput.trim() && !inModifica?.allegati) || isCallTargetBlocked}
                    className="shrink-0 rounded-2xl bg-[linear-gradient(135deg,#14B8A6_0%,#7F77DD_100%)] p-3 text-white disabled:cursor-not-allowed disabled:opacity-40 transition-colors duration-150"
                    aria-label={inModifica ? xa.salva : t('dashboard.chat_layout.send_aria')}
                  >
                    {inModifica ? <Check size={17} /> : <Send size={17} />}
                  </button>
                  ))}
                </div>
              </form>
              )}
              </>
            )}
          </main>

        </div>
      </section>

      <AnimatePresence>
        {showCreatePanel && (
          <SlideOver title={t('dashboard.chat_layout.new_conversation_title')} subtitle={t('dashboard.chat_layout.new_conversation_subtitle')} onClose={() => setShowCreatePanel(false)}>
            <form onSubmit={submitCreateRoom} className="space-y-4">
              <input
                autoFocus autoComplete="off" required
                value={createRoomNameInput}
                onChange={(e) => setCreateRoomNameInput(e.target.value)}
                placeholder={t('dashboard.chat_layout.room_name_placeholder')}
                className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
              />
              <button
                disabled={creatingRoom} type="submit"
                className={`w-full rounded-2xl ${T.accentBg} ${T.accentBgHover} py-3 text-sm font-semibold text-[#0B0C11] disabled:opacity-50 transition-colors duration-150`}
              >
                {creatingRoom ? t('dashboard.chat_layout.creating_room') : t('dashboard.chat_layout.create_room_button')}
              </button>
            </form>
          </SlideOver>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showJoinPanel && (
          <SlideOver key="entra" title={t('dashboard.chat_layout.join_with_id_title')} subtitle={t('dashboard.chat_layout.join_with_id_subtitle')} onClose={() => setShowJoinPanel(false)}>
            <form onSubmit={submitJoinRoom} className="space-y-4">
              <input
                autoFocus autoComplete="off" required
                value={joinIdInput}
                onChange={(e) => setJoinIdInput(e.target.value)}
                placeholder={t('dashboard.chat_layout.room_id_placeholder')}
                className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
              />
              <CampoSegreto
                {...NON_E_LA_PASSWORD /* [palacan-o1segreti] password della stanza, non dell'account */}
                valore={joinPwdInput}
                onCambia={setJoinPwdInput}
                placeholder={t('dashboard.chat_layout.password_if_required_placeholder')}
                aria-label={t('dashboard.chat_layout.password_if_required_placeholder')}
                className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
              />
              <button
                disabled={joiningRoom} type="submit"
                className={`w-full rounded-2xl ${T.accentBg} ${T.accentBgHover} py-3 text-sm font-semibold text-[#0B0C11] disabled:opacity-50 transition-colors duration-150`}
              >
                {joiningRoom ? t('dashboard.chat_layout.joining_room') : t('dashboard.chat_layout.enter_room_button')}
              </button>
            </form>
          </SlideOver>
        )}

      {showReportModal && callTargetUser && (
        <ReportUserModal key="segnala"
          targetUserId={callTargetUser.id}
          roomId={currentRoom?.id}
          authToken={authToken}
          onClose={() => setShowReportModal(false)}
          showToast={showToast}
        />
      )}

      {showBlockConfirm && callTargetUser && (
        <BlockConfirmSheet key="blocca"
          username={callTargetUser.username}
          onConfirm={confirmBlockUser}
          onCancel={() => setShowBlockConfirm(false)}
        />
      )}

      {/* [palacan-ospiti11] figli diretti di AnimatePresence con la key: due senza (due avvisi sempre presenti) valevano come la stessa */}
      {/* [palacan-recupero1] amministratore senza codice di recupero: con la chiave dell'azienda si perderebbero i nomi */}
      <AvvisoCodiceRecupero key="avviso-codice" onApri={() => setShowRecoveryCodeModal(true)} />

      {/* [palacan-l4c5] questo dispositivo aspetta l'approvazione: si dice subito, con il codice di confronto */}
      <AvvisoDispositivoDaApprovare onApri={() => setShowDeviceManagementPanel(true)} />

      {showDeviceManagementPanel && (
        <div key="dispositivi"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setShowDeviceManagementPanel(false); }}
        >
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-[#0E1018] p-5 shadow-2xl">  {/* [palacan-mobile2] pannello dei dispositivi */}
            <button
              type="button"
              onClick={() => setShowDeviceManagementPanel(false)}
              className="mb-2 ml-auto flex rounded-full px-3 py-1.5 text-sm text-[#F3F1EC]/65 transition-colors hover:bg-white/5 hover:text-[#F3F1EC]"
            >
              {t('dashboard.common.close')}
            </button>
            <DeviceManagementPanel token={authToken} />
          </div>
        </div>
      )}

      {showBlockedUsersPanel && (
        <BlockedUsersPanel key="bloccati"
          authToken={authToken}
          onClose={() => setShowBlockedUsersPanel(false)}
          onUnblocked={(uid) => setBlockedUserIds((prev) => {
            const next = new Set(prev);
            next.delete(uid);
            return next;
          })}
          showToast={showToast}
        />
      )}
      {showContactsListPanel && (
        <ContactsListPanel key="contatti"
          authToken={authToken}
          onClose={() => setShowContactsListPanel(false)}
          showToast={showToast}
        />
      )}
      {showOspitiPanel && (  /* [palacan-ospiti2b] */
        <SlideOver key="ospiti" title={testiOspitiAdmin(linguaOspiti(i18n)).titolo} onClose={() => setShowOspitiPanel(false)}>
          <OspitiPanel authToken={authToken} senzaTitolo />  {/* [palacan-rospiti1] il titolo e' gia' quello del riquadro */}
        </SlideOver>
      )}
      </AnimatePresence>

      <AnimatePresence>
        {showPasswordSheet && pendingRoom && (
          <BottomSheet title={t('dashboard.chat_layout.protected_room_title')} subtitle={t('dashboard.chat_layout.protected_room_subtitle')} onClose={() => setShowPasswordSheet(false)}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await onSelectChat(pendingRoom, sheetPasswordInput);
                  setShowPasswordSheet(false);
                  setPendingRoom(null);
                  setSheetPasswordInput('');
                } catch (err) {
                  showToast(err?.message || 'Password errata', 'error');
                }
              }}
              className="space-y-4"
            >
              <CampoSegreto
                {...NON_E_LA_PASSWORD /* [palacan-o1segreti] password della stanza, non dell'account */}
                autoFocus
                autoComplete="new-password"  /* [palacan-fuori1] "off" Chrome lo ignora e ci mette la password salvata */
                valore={sheetPasswordInput}
                onCambia={setSheetPasswordInput}
                placeholder={t('dashboard.chat_layout.room_password_placeholder')}
                aria-label={t('dashboard.chat_layout.room_password_placeholder')}
                className={`w-full rounded-2xl border ${T.border} ${T.elevated} px-4 py-3 ${T.text} outline-none transition-colors duration-150 focus:border-[#14B8A6]/40`}
              />
              <button type="submit" className={`w-full rounded-2xl ${T.accentBg} ${T.accentBgHover} py-3 text-sm font-semibold text-[#0B0C11] transition-colors duration-150`}>
                {t('dashboard.chat_layout.unlock_room_button')}
              </button>
              <button
                type="button"
                onClick={() => { setShowPasswordSheet(false); setPendingRoom(null); setSheetPasswordInput(''); }}
                className={`w-full py-2 text-xs font-medium ${T.textFaint} hover:${T.text} transition-colors duration-150`}
              >
                {t('dashboard.chat_layout.cancel_selection')}
              </button>
            </form>
          </BottomSheet>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInfoPanel && currentRoom?.id && (
          <ConversationInfoPanel
            room={currentRoom}
            authToken={authToken}
            currentUsername={currentUsername}
            onClose={() => setShowInfoPanel(false)}
            onAddFriend={isCurrentRoomDirect ? undefined : () => { setShowInfoPanel(false); setShowAddFriendPanel(true); }}
            onRename={puoRinominare(currentRoom, currentUsername) ? () => { setShowInfoPanel(false); setShowRenamePanel(true); } : undefined}
            onLeave={handleLeaveRoom}
            showToast={showToast}
          />
        )}
        {showAutoDeletePanel && currentRoom?.id && !isEnterprise && (
          <AutoDeleteSettingsPanel
            room={currentRoom}
            valore={timerDellaStanza({ ...currentRoom, id: normalizeRoomId(currentRoom.id) }, timerSalvati)}  /* [palacan-autoelim] */
            inCorso={timerInCorso}
            errore={timerErrore}
            onClose={() => { setShowAutoDeletePanel(false); setTimerErrore(null); }}
            onSelect={handleSetAutoDelete}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showTaskPanel && currentRoom?.id && (
          <TaskPanel
            tasks={tasks}
            tasksLoading={tasksLoading}
            onClose={() => setShowTaskPanel(false)}
            onCreateTask={handleTaskCreate}
            onToggleStatus={handleTaskToggle}
            onDeleteTask={handleTaskDelete}
            showToast={showToast}
            room={currentRoom}
            authToken={authToken}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showRenamePanel && currentRoom?.id && (
          <RenamePanel
            room={currentRoom}
            authToken={authToken}
            currentUsername={currentUsername}  /* [palacan-rinomina_gruppo] */
            onClose={() => setShowRenamePanel(false)}
            onSuccess={() => {}}
            showToast={showToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInvitePanel && (
          <InvitePanel
            onClose={closeInvitePanel}
            creatingInvite={creatingInvite}
            generatedInviteLink={generatedInviteLink}
            inviteLinkCreateError={inviteLinkCreateError}
            onCopy={handleCopyInviteLink}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAddFriendPanel && currentRoom?.id && (
          <AddFriendPanel
            roomId={currentRoom.id}
            roomName={nomeVisibileStanza(currentRoom, currentUsername)}
            onClose={() => setShowAddFriendPanel(false)}
            onSearch={handleSearchOwnContacts}
            onInvite={onInviteUserToRoom}
            showToast={showToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInvitesPanel && (
          <IncomingInvitesPanel
            invites={pendingInvites}
            onClose={() => setShowInvitesPanel(false)}
            onAccept={onAcceptInvite}
            onReject={onRejectInvite}
            showToast={showToast}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showContactRequestsPanel && (
          <IncomingContactRequestsPanel
            requests={pendingContactRequests}
            onClose={() => setShowContactRequestsPanel(false)}
            onSearch={onSearchContacts}
            onSendRequest={handleSendContactRequest}
            onAccept={handleAcceptContactRequest}
            onReject={handleRejectContactRequest}
            showToast={showToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showRosterPanel && currentRoom?.id && (
          <RosterPanel
            room={currentRoom}
            authToken={authToken}
            currentUsername={currentUsername}
            onClose={() => setShowRosterPanel(false)}
            onStartDirectChat={onStartDirectChat}
            showToast={showToast}
          />
        )}
      </AnimatePresence>

      <StatusToast toast={toast} />
      <SuggerimentoGesti attivo={Boolean(currentRoom?.id)} t={t} />  {/* [palacan-ui2] una volta sola per dispositivo */}
    </div>
  );
};

export default function Dashboard({
  onAccountEliminato,  // [palacan-dic21]
  authToken, currentUsername, currentUserRole, currentWorkspaceId, currentWorkspaceName, currentUserId,
  recentRooms, elencoPronto = true, currentRoom, messages, messagesLoading,  // [palacan-vel3] elencoPronto
  onSelectChat, onCreateRoom, onJoinRoom, onSendMessage, onEditMessage, onSendFiles, onDeleteMessage, onHideMessageForMe, onLogout,
  onLeaveRoom, onBack,
  sidebarOpen, setSidebarOpen,
  setRecentRooms, persistRooms,
  peerSessions, olmAccount,
  onCreateInviteLink, generatedInviteLink, inviteLinkCreateError, onClearGeneratedInviteLink,
  contactLiveEvent,
  sendRejectedEvent,
  onCreateTask,
  decryptTaskList,
  encryptReaction,
  decryptReaction,
  reactionLiveEvent,
  wsReconnectCount,
  callManager,
  loadCallHistory,
}) {
  // Tema Palacans: attivo solo mentre la Dashboard e' aperta (vedi src/styles/palacan-tema.css).
  useEffect(() => {
    document.documentElement.classList.add('palacan-app');
    return () => document.documentElement.classList.remove('palacan-app');
  }, []);
  usaAltezzaSchermo();  // [palacan-mobile1] --app-height e --app-top per il tema: l'app resta nell'area visibile anche con la tastiera
  usaSuoniMessaggi({ stanze: recentRooms, messaggi: messages, stanzaAperta: currentRoom?.id, io: currentUsername });  // [palacan-suoni1]
  const { t } = useTranslation();
  // [palacan-antep1] l'ultima riga della chat aperta diventa la sua anteprima nell'elenco (cifrata, solo su questo dispositivo)
  useEffect(() => {
    if (!currentRoom?.id || messagesLoading) return;
    const lista = Array.isArray(messages) ? messages : [];
    const trovato = [...lista].reverse().find((m) => m && (m.text || m.body)) || null;
    const ultimo = trovato?.allegati ? { ...trovato, text: riassuntoAllegati(trovato.allegati, i18n.language) } : trovato;  // [palacan-video1] "Video", non il nome del file
    const suaChat = ultimo && (ultimo.room_id || ultimo.roomId);
    if (suaChat && normalizeRoomId(suaChat) !== normalizeRoomId(currentRoom.id)) return;  // messaggi della chat di prima
    const mio = Boolean(ultimo && (ultimo.type === 'self' || String(ultimo.sender || '').toLowerCase() === String(currentUsername || '').toLowerCase()));
    ricordaAnteprima(currentRoom.id, ultimo, {
      minuti: timerAttivo(currentRoom),
      mio,
      traduci: (testo) => testoVoceChiamata(testo, t),
    }).catch(() => {});
  }, [messages, messagesLoading, currentRoom, currentUsername, t]);

  const isEnterprise = currentWorkspaceId !== null && currentWorkspaceId !== undefined;
  const isAdmin = currentUserRole === 'admin';
  const isEmployee = currentUserRole === 'employee';

  /* ── nuovo (schermata "Chiamate" dedicata): stato apertura/chiusura,
     stesso schema di showAdminApp qui sotto. ─────────────────────────── */
  const [showCallsScreen, setShowCallsScreen] = useState(false);

  const [creaReparto, setCreaReparto] = useState(false);  // [palacan-colori2]
  const [showAdminApp, setShowAdminApp] = useState(() => {
    try {
      return currentUsername
        ? localStorage.getItem(getAdminPanelOpenKey(currentUsername)) === '1'
        : false;
    } catch (_) {
      return false;
    }
  });

  useEffect(() => {
    if (!currentUsername) return;
    try {
      if (showAdminApp) {
        localStorage.setItem(getAdminPanelOpenKey(currentUsername), '1');
      } else {
        localStorage.removeItem(getAdminPanelOpenKey(currentUsername));
      }
    } catch (_) {}
  }, [showAdminApp, currentUsername]);

  const [employees, setEmployees] = useState([]);
  const [adminTab, setAdminTab] = useState('rooms');
  const [newEmpUser, setNewEmpUser] = useState('');
  const [newEmpPass, setNewEmpPass] = useState('');
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [roomNameInput, setRoomNameInput] = useState('');
  const [roomPwdInput, setRoomPwdInput] = useState('');
  const [esitoPersona, setEsitoPersona] = useState(null);  // [palacan-aziendaux2] { testo, errore } sotto il modulo
  // [palacan-provv1] azienda nuova: una password provvisoria generata qui, diversa per ogni persona
  const senzaNomi = eCodicePersona(currentUsername);
  useEffect(() => { if (senzaNomi && !newEmpPass) setNewEmpPass(passwordProvvisoria()); }, [senzaNomi, newEmpPass]);
  const [esitoReparto, setEsitoReparto] = useState(null);

  const [selectedEmpRoomIds, setSelectedEmpRoomIds] = useState([]);

  const handleToggleEmpRoomSelection = useCallback((roomId) => {
    const id = normalizeRoomId(roomId);
    if (!id) return;
    setSelectedEmpRoomIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const [pendingInvites, setPendingInvites] = useState([]);

  const refreshInvites = useCallback(async () => {
    if (!authToken) return;
    try {
      const invites = await apiService.getRoomInvites(authToken);
      setPendingInvites(await apriNomiInviti(Array.isArray(invites) ? invites : []));  // [palacan-metadati-a3.2b2]
    } catch (e) {
      console.error('Errore refresh inviti stanza:', e);
    }
  }, [authToken]);

  useEffect(() => {
    refreshInvites();
    // [palacan-m6a5d2a] invito arrivato in busta (anche senza invito del server): la lista si aggiorna subito
    const aggiorna = () => { refreshInvites(); };
    window.addEventListener('palacan:inviti-cambiati', aggiorna);
    return () => window.removeEventListener('palacan:inviti-cambiati', aggiorna);
  }, [refreshInvites]);
  const [pendingContactRequests, setPendingContactRequests] = useState([]);
  const [showContactRequestsPanel, setShowContactRequestsPanel] = useState(false);
  const refreshContactRequests = useCallback(async () => {
    if (!authToken) return;
    try {
      const requests = await apiService.getIncomingContactRequests(authToken);
      setPendingContactRequests(Array.isArray(requests) ? requests : []);
    } catch (e) {
      console.error('Errore refresh richieste di contatto:', e);
    }
  }, [authToken]);
  useEffect(() => {
    refreshContactRequests();
  }, [refreshContactRequests]);
  const handleAcceptContactRequest = useCallback(async (request) => {
    const esitoAccetta = await apiService.acceptContactRequest(request.sender_username, authToken);
    const creata = esitoAccetta && esitoAccetta.chat ? esitoAccetta.chat : null;  // [palacan-m6a5d2b1] chat creata dall'app
    setPendingContactRequests((prev) => prev.filter((r) => r.id !== request.id));
    await refreshRooms();
    // [palacan-pannelli-chiusura] si apre subito la chat con la persona appena accettata (la crea il server all'accettazione)
    try {
      const stanze = await apiService.getRooms(authToken);
      const diretta = (Array.isArray(stanze) ? stanze : []).find((x) => (creata && String(x?.id) === String(creata.id)) || (x?.room_kind === 'direct' && (x?.participant_usernames || x?.participantUsernames || []).includes(request.sender_username))) || creata;
      if (diretta && typeof onSelectChat === 'function') await onSelectChat(diretta);
    } catch (_) { /* la chat resta comunque nell'elenco */ }
  }, [authToken]);
  const handleRejectContactRequest = useCallback(async (request) => {
    await apiService.rejectContactRequest(request.sender_username, authToken);
    setPendingContactRequests((prev) => prev.filter((r) => r.id !== request.id));
  }, [authToken]);

  const refreshRooms = useCallback(async () => {
    if (!authToken) return;
    try {
      const updated = await apiService.getRooms(authToken);
      const safe = Array.isArray(updated) ? updated : [];
      if (typeof setRecentRooms === 'function') setRecentRooms(safe);
      if (typeof persistRooms === 'function' && currentUsername) persistRooms(currentUsername, safe);
    } catch (e) { console.error('Errore refresh rooms:', e); }
  }, [authToken, setRecentRooms, persistRooms, currentUsername]);

  // [palacan-correzioni-prove] un nome di gruppo imparato (rinomina, chiave di stanza, stato del gruppo): elenco e intestazione subito
  const [, setVersioneNomi] = useState(0);
  useEffect(() => {
    const aggiornaNomi = () => { setVersioneNomi((v) => v + 1); refreshRooms(); };
    window.addEventListener('palacan:stanze-cambiate', aggiornaNomi);
    return () => window.removeEventListener('palacan:stanze-cambiate', aggiornaNomi);
  }, [refreshRooms]);

  useEffect(() => {
    if (!contactLiveEvent) return;
    const type = contactLiveEvent.type;

    if (
      type === 'room_invite_received' ||
      type === 'room_invite_accepted' ||
      type === 'room_invite_rejected'
    ) {
      refreshInvites();
    }

    if (type === 'room_invite_accepted') {
      refreshRooms();
    }
    if (type === 'friend_request') {
      refreshContactRequests();
    }
    if (type === 'direct_room_created') {
      refreshRooms();
    }
  }, [contactLiveEvent, refreshInvites, refreshRooms, refreshContactRequests]);

  // [palacan-propri1] richiesta di contatto gestita su un mio altro dispositivo: elenco riletto, nessun avviso
  useEffect(() => {
    if (contactLiveEvent && contactLiveEvent.type === 'friend_request_sync') refreshContactRequests();
  }, [contactLiveEvent, refreshContactRequests]);

  const handleSearchContacts = useCallback(
    async (query) => {
      if (!authToken) return [];
      return apiService.searchContacts(query, authToken);
    },
    [authToken]
  );

  const handleInviteUserToRoom = useCallback(
    async (roomId, username) => {
      if (!authToken) throw new Error(t('dashboard.wrapper.not_authenticated'));
      return invitaConNome(roomId, username, authToken);  // [palacan-metadati-a3.2b2] nome sigillato per l'invitato
    },
    [authToken]
  );

  const handleAcceptInvite = useCallback(
    async (invite) => {
      if (!authToken || !invite?.id) return;

      await apiService.acceptRoomInvite(invite.id, authToken);
      setPendingInvites((prev) => prev.filter((i) => i.id !== invite.id));

      try {
        const updated = await apiService.getRooms(authToken);
        const safe = Array.isArray(updated) ? updated : [];
        if (typeof setRecentRooms === 'function') setRecentRooms(safe);
        if (typeof persistRooms === 'function' && currentUsername) persistRooms(currentUsername, safe);

        const targetRoomId = invite.room_id || invite.roomId;
        const room = safe.find((r) => String(r?.id ?? '') === String(targetRoomId ?? ''));
        if (room && typeof onSelectChat === 'function') {
          await onSelectChat(room);
        }
      } catch (e) {
        console.error('Errore apertura stanza dopo accettazione invito:', e);
      }
    },
    [authToken, currentUsername, setRecentRooms, persistRooms, onSelectChat]
  );

  const handleRejectInvite = useCallback(
    async (invite) => {
      if (!authToken || !invite?.id) return;
      try {
        await apiService.rejectRoomInvite(invite.id, authToken);
      } finally {
        setPendingInvites((prev) => prev.filter((i) => i.id !== invite.id));
      }
    },
    [authToken]
  );

  const safeRooms = Array.isArray(recentRooms) ? recentRooms : [];
  const corporateRooms = useMemo(
    () => safeRooms.filter((r) => r?.is_corporate === true && r?.room_kind !== 'direct' && !r?.chiusa),  // [palacan-persone1] tutti: prima solo i primi 12
    [safeRooms]
  );
  const [conMe, setConMe] = useState(false);
  const [repartiCreati, setRepartiCreati] = useState(0);  // fa rileggere gli elenchi anche per i reparti di cui non fa parte
  const [tuttiReparti, setTuttiReparti] = useState(null);  // [palacan-persone1] per "Nuova persona": anche quelli di cui chi amministra non fa parte
  useEffect(() => {
    if (!authToken || !currentWorkspaceId || !isAdmin || !showAdminApp) return undefined;
    let fermo = false;
    import('../admin/reparti').then((m) => m.leggiReparti(authToken).then((r) => { if (!fermo) setTuttiReparti(r.filter(m.attivo)); })).catch(() => {});
    return () => { fermo = true; };
  }, [authToken, currentWorkspaceId, isAdmin, showAdminApp, corporateRooms.length, repartiCreati]);

  useEffect(() => {
    if (!authToken || !currentWorkspaceId || !isAdmin) return;
    const load = async () => {
      try {
        const data = await apiService.getWorkspaceColleagues(authToken);
        setEmployees(Array.isArray(data) ? data : []);
      } catch (e) { console.error('Errore colleghi:', e); }
    };
    load();
    const interval = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);  // [palacan-metadati-a1]
    return () => window.clearInterval(interval);
  }, [authToken, currentWorkspaceId, isAdmin]);

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    if (!newEmpUser.trim() || !newEmpPass.trim()) return;
    setLoadingAdmin(true);
    setEsitoPersona(null);  // [palacan-aziendaux2]
    const tempUsername = `${newEmpUser.trim()}_temp`;
    let tempAccount = null;
    try {
      tempAccount = olmService.createOlmAccount(tempUsername);
      const idKeys = olmService.getIdentityKeys(tempAccount);
      const regId = Math.floor(Math.random() * 1000000) + 1;
      await apiService.createEmployee(
        newEmpUser.trim(),
        newEmpPass,
        idKeys?.curve25519,
        regId,
        authToken,
        selectedEmpRoomIds
      );
      setNewEmpUser(''); setNewEmpPass('');
      setSelectedEmpRoomIds([]);
      setEsitoPersona({ testo: `${newEmpUser.trim()} ${t('dashboard.admin_panel.person_created_suffix')}`, ...(senzaNomi ? { nome: newEmpUser.trim(), password: newEmpPass } : {}) });  // [palacan-aziendaux2] [palacan-provv1]
      const data = await apiService.getWorkspaceColleagues(authToken);
      setEmployees(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Errore creazione dipendente:', err);
      setEsitoPersona({ testo: err?.message || t('dashboard.admin_panel.error_creating_person'), errore: true });  // [palacan-aziendaux2]
    } finally {
      try { tempAccount?.free?.(); } catch {}
      localStorage.removeItem(`olm_account_${tempUsername}`);
      setLoadingAdmin(false);
    }
  };

  const handleCreateCorporateRoom = async (e) => {
    e.preventDefault();
    if (!roomNameInput.trim()) return;
    try {
      // Punto di creazione dedicato admin: unico posto che chiede
      // as_department=true. Il server lo onora solo se davvero admin/owner
      // (validato in routes/rooms.py), mai fidandosi ciecamente di questo flag.
      setEsitoReparto(null);  // [palacan-aziendaux2]
      if (conMe) await onCreateRoom(roomNameInput.trim(), roomPwdInput || '', true);
      else await apiService.createRoom(roomNameInput.trim(), roomPwdInput || '', authToken, true, false);  // [palacan-persone1] lo gestisce, non entra nella chat
      setConMe(false);
      setRepartiCreati((n) => n + 1);
      setRoomNameInput(''); setRoomPwdInput('');
      await refreshRooms();
      setEsitoReparto({ testo: t('dashboard.admin_panel.department_created') });
    } catch (e) {
      console.error('Errore create corporate room:', e);
      setEsitoReparto({ testo: e?.message || t('dashboard.admin_panel.error_creating_department'), errore: true });
    }
  };

  // [palacan-aziendaux2] niente colonna a destra neanche per l'amministratore: Nuovo reparto e Nuova persona sono
  // nell'Amministrazione (pulsante con lo scudo, in alto), insieme a reparti, persone, ruoli, sessioni e registro.
  const adminPanelForAdmin = null;
  const moduloNuovoReparto = isAdmin && isEnterprise ? (
    <NuovoRepartoForm
      handleCreateCorporateRoom={handleCreateCorporateRoom}
      roomNameInput={roomNameInput} setRoomNameInput={setRoomNameInput}
      roomPwdInput={roomPwdInput} setRoomPwdInput={setRoomPwdInput}
      loadingAdmin={loadingAdmin}
      esito={esitoReparto}
      conMe={conMe} setConMe={setConMe}
    />
  ) : null;
  const moduloNuovaPersona = isAdmin && isEnterprise ? (
    <NuovaPersonaForm
      handleCreateEmployee={handleCreateEmployee}
      newEmpUser={newEmpUser} setNewEmpUser={setNewEmpUser}
      newEmpPass={newEmpPass} setNewEmpPass={setNewEmpPass}
      loadingAdmin={loadingAdmin}
      corporateRooms={tuttiReparti || corporateRooms}
      selectedRoomIds={selectedEmpRoomIds}
      onToggleRoomSelection={handleToggleEmpRoomSelection}
      esito={esitoPersona}
      senzaNomi={senzaNomi} onConsegnata={() => setEsitoPersona(null)}  /* [palacan-provv1] */
    />
  ) : null;

  // [palacan-aziendaux1] niente colonna a destra per il dipendente: ripeteva l'elenco dei reparti, gia' a sinistra.
  const adminPanelForEmployee = null;

  return (
    <>
      <CallOverlay callManager={callManager} />
      <DialogoApp />  {/* [palacan-ui2] finestre di domanda e conferma dell'app */}
      <CallHistoryScreen
        open={showCallsScreen}
        onClose={() => setShowCallsScreen(false)}
        loadCallHistory={loadCallHistory}
      />
      <ChatLayout
        olmAccount={olmAccount} // [palacan-sicurezza]
        authToken={authToken}
        callManager={callManager}
        currentUsername={currentUsername}
        currentUserRole={currentUserRole}
        currentWorkspaceId={currentWorkspaceId}
        currentWorkspaceName={currentWorkspaceName}
        currentUserId={currentUserId}
        recentRooms={recentRooms}
        elencoPronto={elencoPronto}  // [palacan-vel3]
        currentRoom={currentRoom}
        messages={messages}
        messagesLoading={messagesLoading}
        onSelectChat={onSelectChat}
        onCreateRoom={onCreateRoom}
        onJoinRoom={onJoinRoom}
        onSendMessage={onSendMessage}
        onEditMessage={onEditMessage}
        onSendFiles={onSendFiles}
        onDeleteMessage={onDeleteMessage}
        onHideMessageForMe={onHideMessageForMe}
        onLogout={onLogout}
        onAccountEliminato={onAccountEliminato}  // [palacan-dic21]
        onLeaveRoom={onLeaveRoom}
        onBack={onBack}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        isEnterprise={isEnterprise}
        isAdmin={isAdmin}
        adminPanel={adminPanelForAdmin || adminPanelForEmployee}
        onOpenAdminApp={() => { setCreaReparto(false); setShowAdminApp(true); }}
        onNuovoReparto={() => { setCreaReparto(true); setShowAdminApp(true); }}  // [palacan-colori2]
        onCloseAdminApp={() => setShowAdminApp(false)}  // [palacan-azienda58]
        amministrazioneAperta={showAdminApp}
        onOpenCallHistory={() => setShowCallsScreen(true)}
        onCreateInviteLink={onCreateInviteLink}
        generatedInviteLink={generatedInviteLink}
        inviteLinkCreateError={inviteLinkCreateError}
        onClearGeneratedInviteLink={onClearGeneratedInviteLink}
        contactLiveEvent={contactLiveEvent}
        sendRejectedEvent={sendRejectedEvent}
        pendingInvites={pendingInvites}
        onAcceptInvite={handleAcceptInvite}
        pendingContactRequests={pendingContactRequests}
        showContactRequestsPanel={showContactRequestsPanel}
        setShowContactRequestsPanel={setShowContactRequestsPanel}
        handleAcceptContactRequest={handleAcceptContactRequest}
        handleRejectContactRequest={handleRejectContactRequest}
        onRejectInvite={handleRejectInvite}
        onSearchContacts={handleSearchContacts}
        onInviteUserToRoom={handleInviteUserToRoom}
        onCreateTask={onCreateTask}
        decryptTaskList={decryptTaskList}
        refreshRooms={refreshRooms}
        encryptReaction={encryptReaction}
        decryptReaction={decryptReaction}
        reactionLiveEvent={reactionLiveEvent}
        wsReconnectCount={wsReconnectCount}
      />
      <AvvisoVersione />  {/* [palacan-aggiorna1] */}
      {showAdminApp && (
        <AdminApp
          authToken={authToken}
          currentUsername={currentUsername}
          onClose={() => setShowAdminApp(false)}
          creaReparto={creaReparto}
          nuovoReparto={moduloNuovoReparto}  /* [palacan-aziendaux2] */
          nuovaPersona={moduloNuovaPersona}
          versioneReparti={`${corporateRooms.length}-${repartiCreati}`}
          versionePersone={employees.length}
          nomeAzienda={currentWorkspaceName || ''}  /* [palacan-colore1] */
        />
      )}
    </>
  );
}
