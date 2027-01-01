import React, { useState, useCallback, useEffect } from 'react';
import { testoConNomi } from '../utils/nomiPersone';  // [palacan-nomiaz3]
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Plus, LayoutDashboard, Building2, ShieldOff, ScrollText, Users, KeyRound, UserPlus, BookOpen } from 'lucide-react';  // [palacan-ospiti2b] UserPlus [palacan-guida1] BookOpen
import GuidaPanel from './GuidaPanel';  // [palacan-guida1] scheda Guida
import OspitiPanel from './OspitiPanel';  // [palacan-ospiti2b] scheda Ospiti
import { T, EASE } from './theme';
import DashboardStats from './DashboardStats';
import RoomDetailPanel, { getSelectedRoomKey } from './RoomDetailPanel';
import SessionsPanel from './SessionsPanel';
import AuditLogPanel from './AuditLogPanel';
import UsersTable from './UsersTable';
import RolesPanel from './RolesPanel';
import { useTranslation } from 'react-i18next';
import { getPostiLicenza } from './adminApiService';  // [palacan-posti1]
import { ColoreAzienda } from '../components/SceltaColore';  // [palacan-colore1]
import RegoleMessaggi from '../components/RegoleMessaggi';  // [palacan-messaggi1]
import { getRegoleOspiti } from '../apiService';
import { testoCasa } from '../components/testiCasaAzienda';  // [palacan-azienda58]

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'rooms', label: 'Stanze', icon: Building2 },
  { key: 'users', label: 'Persone', icon: Users },
  { key: 'guests', label: 'Ospiti', icon: UserPlus },  // [palacan-ospiti2b]
  { key: 'roles', label: 'Ruoli', icon: KeyRound },
  { key: 'sessions', label: 'Sessioni', icon: ShieldOff },
  { key: 'audit', label: 'Audit', icon: ScrollText },
  { key: 'guide', label: 'Guida', icon: BookOpen },  // [palacan-guida1]
];

/* ── v1.12-B (fix "refresh dentro Amministrazione torna sempre alla tab
   Dashboard"): chiave localStorage per la tab attiva, per utente — stesso
   stile di getCurrentRoomKey/getLastReadKey in App.jsx. Richiede
   currentUsername come prop (passata da Dashboard.jsx). ────────────────── */
const getAdminActiveTabKey = (username) => `admin_active_tab_${username}`;

const isValidTabKey = (key) => TABS.some((t) => t.key === key);

// [palacan-posti1] "Posti usati: 6 su 10" sopra Nuova persona: l'amministratore sa quando chiedere altri posti.
function PostiLicenza({ authToken, versione, soloAvvisi = false }) {  // [palacan-azienda58] soloAvvisi: nella Panoramica i numeri ci sono gia'
  const { t } = useTranslation();
  const [posti, setPosti] = useState(null);
  useEffect(() => {
    if (!authToken) return undefined;
    let fermo = false;
    getPostiLicenza(authToken).then((p) => { if (!fermo) setPosti(p); }).catch(() => {});
    return () => { fermo = true; };
  }, [authToken, versione]);
  if (!posti || (!posti.massimo && !posti.scadenza)) return null;
  const pieni = posti.massimo ? Number(posti.usati) >= Number(posti.massimo) : false;
  // [palacan-scadenza1] fino a quando vale la licenza (23:59 del fuso dell'azienda) e avviso negli ultimi 30 giorni
  const giorni = posti.giorni_mancanti;
  const vicina = Boolean(posti.scadenza) && giorni != null && giorni <= 30;
  if (soloAvvisi && !pieni && !vicina) return null;
  const dataScadenza = posti.scadenza ? new Date(`${posti.scadenza}T12:00:00`).toLocaleDateString() : null;
  const avviso = !vicina ? '' : (giorni <= 0 ? t('dashboard.admin_panel.license_last_day') : t('dashboard.admin_panel.license_expiring_soon', { giorni }));
  return (
    <div className="az-licenza space-y-1">
      {posti.massimo ? (
        <p className={`text-xs ${pieni ? 'text-amber-300' : T.textFaint}`}>
          {t('dashboard.admin_panel.seats_used', { usati: posti.usati, massimo: posti.massimo })}
          {pieni ? ` · ${t('dashboard.admin_panel.seats_full')}` : ''}
        </p>
      ) : null}
      {dataScadenza && (
        <p className={`text-xs ${vicina && giorni <= 7 ? 'text-red-400' : vicina ? 'text-amber-300' : T.textFaint}`}>
          {t('dashboard.admin_panel.license_expires', { data: dataScadenza, fuso: posti.fuso })}
          {avviso ? ` · ${avviso}` : ''}
        </p>
      )}
    </div>
  );
}

// [palacan-azienda58] Panoramica: posti, ospiti e licenza in grande, con quanto ne resta.
function Cifre({ authToken, versione }) {
  const { i18n } = useTranslation();
  const x = testoCasa(i18n?.language);
  const [posti, setPosti] = useState(null);
  const [ospiti, setOspiti] = useState(null);
  useEffect(() => {
    if (!authToken) return undefined;
    let fermo = false;
    getPostiLicenza(authToken).then((p) => { if (!fermo) setPosti(p); }).catch(() => {});
    getRegoleOspiti(authToken).then((r) => { if (!fermo) setOspiti(r); }).catch(() => {});
    return () => { fermo = true; };
  }, [authToken, versione]);
  const parte = (usati, massimo) => ({ '--az-v': `${Math.min(100, Math.round((Number(usati) / Number(massimo)) * 100) || 0)}%` });
  const giorni = posti?.giorni_mancanti;
  if (!posti?.massimo && !posti?.scadenza && !Number(ospiti?.massimo)) return null;
  return (
    <div className="az-cifre">
      {posti?.massimo ? <div><b>{posti.usati} {x.su} {posti.massimo}</b><span>{x.posti}</span><i style={parte(posti.usati, posti.massimo)} aria-hidden="true" /></div> : null}
      {Number(ospiti?.massimo) > 0 ? <div><b>{ospiti.usati ?? 0} {x.su} {ospiti.massimo}</b><span>{x.ospiti}</span><i style={parte(ospiti.usati ?? 0, ospiti.massimo)} aria-hidden="true" /></div> : null}
      {posti?.scadenza && giorni != null ? <div data-vicina={giorni <= 30 ? 'si' : undefined}><b>{Math.max(0, giorni)} {giorni === 1 ? x.giorno : x.giorniN}</b><span>{x.giorni} {new Date(`${posti.scadenza}T12:00:00`).toLocaleDateString(i18n?.language, { day: 'numeric', month: 'long', year: 'numeric' })}</span></div> : null}
    </div>
  );
}

// [palacan-aziendaux2] nuovoReparto / nuovaPersona: i moduli di creazione (da Dashboard.jsx, dove vive la logica);
// versioneReparti / versionePersone cambiano dopo una creazione e fanno ricaricare l'elenco.
export default function AdminApp({ authToken, currentUsername, onClose, nuovoReparto = null, nuovaPersona = null, versioneReparti = 0, versionePersone = 0, nomeAzienda = '', creaReparto = false }) {
  const { t, i18n } = useTranslation();
  const x = testoCasa(i18n?.language);  // [palacan-azienda58]
  /* ── v1.12-B: lazy-init da localStorage invece del solito 'dashboard'
     fisso. Se non c'è username (non dovrebbe succedere: AdminApp viene
     montata solo da Dashboard.jsx quando l'utente è già autenticato) o il
     valore salvato non è più una tab valida (es. una futura rimozione di
     un tab), si ricade sul default 'dashboard' — nessun crash possibile. */
  const [activeTab, setActiveTab] = useState(() => {
    try {
      if (creaReparto) {  // [palacan-colori2] da "Nuovo reparto" del pulsante + della chat: si parte dal modulo, non dall'ultimo reparto
        localStorage.removeItem(getSelectedRoomKey(currentUsername));
        return 'rooms';
      }
      if (!currentUsername) return 'dashboard';
      const stored = localStorage.getItem(getAdminActiveTabKey(currentUsername));
      return stored && isValidTabKey(stored) ? stored : 'dashboard';
    } catch (_) {
      return 'dashboard';
    }
  });
  const [toast, setToast] = useState(null);
  // [palacan-azienda58] dal telefono: prima l'elenco delle sezioni, poi la sezione a tutto schermo. "giro" riporta una
  // sezione al suo elenco quando la si tocca di nuovo; "modulo" e' il riquadro per creare un reparto o una persona
  const [dentro, setDentro] = useState(creaReparto);
  const [giro, setGiro] = useState(0);
  const [modulo, setModulo] = useState(creaReparto);
  const vai = (chiave) => {
    setSessionsPreselectUserId(null);
    setModulo(false);
    // [palacan-colori2] toccare "Reparti" porta all'elenco: prima si riapriva l'ultimo reparto e "Nuovo reparto" non si trovava
    try { localStorage.removeItem(getSelectedRoomKey(currentUsername)); } catch (_) { /* niente da dimenticare */ }
    setGiro((g) => g + 1);
    setActiveTab(chiave);
    setDentro(true);
  };
  // Ponte "Vedi sessioni attive" da UsersTable → tab Sessioni, preselezionato
  const [sessionsPreselectUserId, setSessionsPreselectUserId] = useState(null);

  /* ── v1.12-B: persistenza della tab attiva ad ogni cambio. Non
     persistiamo sessionsPreselectUserId di proposito: è un ponte
     transitorio (da un click su "Vedi sessioni" in UsersTable), non uno
     stato di navigazione stabile — dopo un refresh è corretto che riparta
     vuoto anche se si riapre sulla tab Sessioni. ─────────────────────── */
  useEffect(() => {
    if (!currentUsername) return;
    try {
      localStorage.setItem(getAdminActiveTabKey(currentUsername), activeTab);
    } catch (_) {}
  }, [activeTab, currentUsername]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message: testoConNomi(message), type });  // [palacan-nomiaz3]
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const handleViewSessions = (userId) => {
    setSessionsPreselectUserId(userId);
    setModulo(false);
    setActiveTab('sessions');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className={`az-gestione ${T.text}`}
      data-dentro={dentro ? 'si' : undefined}
    >
      <aside className="az-elenco">
        <div className="az-capoelenco">
          <div className="az-capoelenco-riga">
            <p>{nomeAzienda}</p>
            <div className="az-tasti">
              <button type="button" onClick={onClose} aria-label={t('admin.app.close_aria')} title={t('admin.app.close_aria')}><X size={20} /></button>
            </div>
          </div>
          <h1 className="az-nomone" style={{ '--az-riga': 15 }}>{t('admin.app.title')}</h1>
        </div>
        <nav className="az-lista" aria-label={t('admin.app.title')}>
          {TABS.map((tab) => (
            <button key={tab.key} type="button" className="az-riga" onClick={() => vai(tab.key)} aria-current={activeTab === tab.key ? 'page' : undefined} aria-label={t(`admin.app.tabs.${tab.key}`)} aria-describedby={`az-sezione-${tab.key}`}>
              <span className="az-icona"><tab.icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="az-riga-testo"><b>{t(`admin.app.tabs.${tab.key}`)}</b><span id={`az-sezione-${tab.key}`}>{x.sezioni[tab.key]}</span></span>
              <ChevronRight size={20} className="az-solo-tel" aria-hidden="true" />
            </button>
          ))}
        </nav>
      </aside>

      <div className="az-foglio">
        <header className="az-capo-tel">
          <button type="button" onClick={() => setDentro(false)} aria-label={x.indietroA}><ChevronLeft size={24} /></button>
          <p>{t(`admin.app.tabs.${activeTab}`)}</p>
        </header>

        <main className="az-spazio az-pannello" key={`${activeTab}-${giro}`}>
          <header className="az-titolo">
            <div><h1>{t(`admin.app.tabs.${activeTab}`)}</h1><p>{x.sezioni[activeTab]}</p></div>
            {activeTab === 'rooms' && nuovoReparto && !modulo && <button type="button" className="az-bottone" onClick={() => { vai('rooms'); setModulo(true); }}><Plus size={20} aria-hidden="true" />{t('dashboard.admin_panel.new_room_title')}</button>}
            {activeTab === 'users' && nuovaPersona && !modulo && <button type="button" className="az-bottone" onClick={() => { vai('users'); setModulo(true); }}><Plus size={20} aria-hidden="true" />{t('dashboard.admin_panel.new_person_title')}</button>}
          </header>
          {modulo && (activeTab === 'rooms' || activeTab === 'users') && (
            <div className="az-crea">
              <button type="button" onClick={() => setModulo(false)} aria-label={x.chiudi} title={x.chiudi}><X size={20} /></button>
              {activeTab === 'rooms' ? nuovoReparto : nuovaPersona}
            </div>
          )}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">  {/* [palacan-azienda58] posti, ospiti e scadenza della licenza, poi il colore */}
              <Cifre authToken={authToken} versione={versionePersone} />
              <PostiLicenza authToken={authToken} versione={versionePersone} soloAvvisi />
              <ColoreAzienda authToken={authToken} showToast={showToast} />
              <RegoleMessaggi authToken={authToken} showToast={showToast} />
              <DashboardStats authToken={authToken} />
            </div>
          )}
          {activeTab === 'rooms' && (
            /* v1.12-C: currentUsername passato a RoomDetailPanel per
               permettere la persistenza della stanza selezionata al refresh. */
            <RoomDetailPanel key={`reparti-${versioneReparti}`} authToken={authToken} currentUsername={currentUsername} showToast={showToast} />
          )}
          {activeTab === 'users' && (
            <div className="space-y-5">
              <PostiLicenza authToken={authToken} versione={versionePersone} />  {/* [palacan-posti1] */}
              <UsersTable key={`persone-${versionePersone}`} authToken={authToken} showToast={showToast} onViewSessions={handleViewSessions} />
            </div>
          )}
          {activeTab === 'roles' && <RolesPanel authToken={authToken} showToast={showToast} />}
          {activeTab === 'guests' && <OspitiPanel authToken={authToken} showToast={showToast} senzaTitolo />}  {/* [palacan-ospiti2b] */}
          {activeTab === 'sessions' && (
            <SessionsPanel
              authToken={authToken}
              showToast={showToast}
              preselectedUserId={sessionsPreselectUserId}
            />
          )}
          {activeTab === 'audit' && <AuditLogPanel authToken={authToken} showToast={showToast} />}
          {activeTab === 'guide' && <GuidaPanel />}  {/* [palacan-guida1] */}
        </main>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -16, opacity: 0 }}
            className={`fixed left-1/2 top-6 z-[220] -translate-x-1/2 rounded-2xl border px-4 py-2.5 shadow-xl backdrop-blur-xl az-avviso-gestione ${
              toast.type === 'error'
                ? `${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger}`
                : `${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText}`
            }`}
          >
            <span className="text-sm font-medium">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}