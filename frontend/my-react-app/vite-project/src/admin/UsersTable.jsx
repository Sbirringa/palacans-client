// frontend/src/admin/UsersTable.jsx
//
// Fase G RBAC (piano v2): rubrica utenti del workspace, con
// blocca/sblocca e reset password (Fase G-bis backend, appena
// costruita). Stesso layout a due colonne di RoomDetailPanel.jsx e
// SessionsPanel.jsx (lista a sinistra, dettaglio/azioni a destra).
//
// ASSUNZIONE DA VERIFICARE: la lista utenti arriva da
// getWorkspaceColleagues(token) in apiService.js (nome citato in una
// conversazione precedente, mai visto il file per intero) — chiama
// GET /auth/colleagues, che risponde già con {id, username, role,
// is_me, is_active}. Se il nome reale della funzione è diverso, va
// corretto solo l'import qui sotto, nient'altro cambia.
//
// Collegamento a SessionsPanel ("vedi sessioni di questo utente"):
// esposto come prop opzionale onViewSessions(userId) — se AdminApp non
// la passa, il bottone semplicemente non appare. Il ponte vero e
// proprio (stato condiviso in AdminApp.jsx + SessionsPanel.jsx che
// accetta un utente preselezionato) richiede di vedere quei due file
// per un diff preciso, non ancora fatto.

import Nome from '../components/Nome';  // [palacan-nomiaz3]
import { testoConNomi } from '../utils/nomiPersone';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Search, ShieldCheck, ShieldOff, KeyRound, Loader2, Copy, Check,
  AlertCircle, ExternalLink, ChevronRight,
} from 'lucide-react';

import { T } from './theme';
import Volto from '../components/Volto';  // [palacan-azienda58]
import Indietro from './Indietro';
import { useTranslation } from 'react-i18next';
// [palacan-fuori1] i nomi dei ruoli: etichettaRuolo.js
import { getWorkspacePeople } from '../apiService';  // [palacan-fuori1] anche i bloccati: prima sparivano e non si potevano sbloccare
import { membriDaMostrare } from '../utils/nomiAziendaliApp';
import { etichettaRuolo } from './etichettaRuolo';
import { blockUser, unblockUser, resetUserPassword } from './adminApiService';
import RepartiPersona from './RepartiPersona';  // [palacan-persone1] i suoi reparti
import { leggiReparti, repartiDi } from './reparti';
import RuoloPersona from './RuoloPersona';  // [palacan-guida1] il ruolo globale della persona
import FinestraSblocco from './FinestraSblocco';  // [palacan-sblocco1] cosa potra' leggere dopo lo sblocco

export default function UsersTable({ authToken, showToast, onViewSessions }) {
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);
  const [reparti, setReparti] = useState([]);  // [palacan-persone1]
  const caricaReparti = async () => { try { setReparti(await leggiReparti(authToken)); } catch (_) { /* restano quelli di prima */ } };
  const suoiReparti = (u) => repartiDi(reparti, u.id).map((r) => r.name).filter(Boolean).join(', ');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  // La password temporanea va mostrata UNA SOLA VOLTA: non è mai
  // rileggibile dopo, né dal backend né riaprendo questo pannello.
  const [revealedPassword, setRevealedPassword] = useState(null);
  const [copied, setCopied] = useState(false);
  const [daSbloccare, setDaSbloccare] = useState(false);  // [palacan-sblocco1] finestra aperta

  const notify = (message, kind = 'info') => {
    if (typeof showToast === 'function') {
      showToast(message, kind);
    }
  };

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWorkspacePeople(authToken);
      const senzaNomi = data.map((u) => ({ ...u, global_role: null }));
      setUsers(await membriDaMostrare(data).catch(() => senzaNomi));  // [palacan-fuori1] nomi dei ruoli in chiaro
    } catch (e) {
      setError(e?.message || t('admin.users_table.error_loading'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    caricaReparti();  // [palacan-persone1]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => String(testoConNomi(u.username) || '').toLowerCase().includes(q));
  }, [users, search]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  const handleSelectUser = (user) => {
    setSelectedUserId(user.id);
    setDaSbloccare(false);  // [palacan-sblocco1]
    setActionError(null);
    setRevealedPassword(null);
    setCopied(false);
  };

  const handleToggleBlock = async (riparteDaAdesso = false) => {  // [palacan-sblocco1]
    if (!selectedUser) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const isCurrentlyActive = selectedUser.is_active;
      const result = isCurrentlyActive
        ? await blockUser(selectedUser.id, authToken)
        : await unblockUser(selectedUser.id, authToken, riparteDaAdesso);

      setUsers((prev) =>
        prev.map((u) => (u.id === selectedUser.id ? { ...u, is_active: result.is_active } : u))
      );
      notify(
        result.is_active ? `${selectedUser.username} ${t('admin.users_table.unblocked_suffix')}` : `${selectedUser.username} ${t('admin.users_table.blocked_suffix')}`,
        'success'
      );
    } catch (e) {
      setActionError(e?.message || t('admin.users_table.error_toggle_block'));
    } finally {
      setActionLoading(false);
      setDaSbloccare(false);  // [palacan-sblocco1]
    }
  };

  const handleResetPassword = async () => {
    if (!selectedUser) return;
    setActionLoading(true);
    setActionError(null);
    setRevealedPassword(null);
    setCopied(false);
    try {
      const result = await resetUserPassword(selectedUser.id, authToken);
      setRevealedPassword(result.temporary_password);
      notify(`${t('admin.users_table.password_reset_prefix')} ${selectedUser.username}`, 'success');
    } catch (e) {
      setActionError(e?.message || t('admin.users_table.error_reset_password'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!revealedPassword) return;
    try {
      await navigator.clipboard.writeText(revealedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API non disponibile (es. contesto non sicuro): la
      // password resta comunque visibile a schermo per copia manuale.
    }
  };

  // [palacan-azienda58] o l'elenco o la persona: ognuno con tutto lo spazio, uguale su telefono e computer
  return (
    <div>
      {!selectedUser && (
        <>
          <label className="az-cerca">
            <Search size={19} aria-hidden="true" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.users_table.search_placeholder')} aria-label={t('admin.users_table.search_placeholder')} autoComplete="off" />
          </label>
          {loading && <div className="flex justify-center py-10"><Loader2 size={22} className={`animate-spin ${T.textMuted}`} /></div>}
          {!loading && error && (
            <div className={`flex items-start gap-2 p-4 text-sm ${T.danger}`}><AlertCircle size={16} className="mt-0.5 flex-shrink-0" /><span>{error}</span></div>
          )}
          {!loading && !error && filteredUsers.length === 0 && <div className="az-vuoto">{t('admin.users_table.no_users_found')}</div>}
          {!loading && !error && filteredUsers.length > 0 && (
            <ul className="az-gruppo">
              {filteredUsers.map((user) => (
                <li key={user.id}>
                  <button type="button" className="az-riga" onClick={() => handleSelectUser(user)} data-spento={user.is_active ? undefined : 'si'}>
                    <Volto username={user.username} />
                    <span className="az-riga-testo">
                      <b><Nome di={user.username} />{user.is_me && ` ${t('admin.users_table.you_suffix')}`}</b>
                      <span>{etichettaRuolo(t, user)}{suoiReparti(user) ? `, ${suoiReparti(user)}` : ''}</span>
                    </span>
                    {!user.is_active && <span className="az-segno" data-tipo="no">{t('admin.users_table.status_blocked_badge')}</span>}
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div>
        {selectedUser && (
          <div className="az-dettaglio">
            <Indietro a={t('admin.users_table.title')} onClick={() => setSelectedUserId(null)} />
            <div className="az-persona"><Volto username={selectedUser.username} size={84} /></div>
            <div className="flex items-center gap-3 mb-1">
              <h2 className={`text-lg font-medium ${T.text}`}><Nome di={selectedUser.username} /></h2>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  selectedUser.is_active ? `${T.accentSoftBg} ${T.accentText}` : `${T.dangerSoftBg} ${T.danger}`
                }`}
              >
                {selectedUser.is_active ? t('admin.users_table.status_active') : t('admin.users_table.status_blocked')}
              </span>
            </div>
            <p className={`text-sm ${T.textMuted} mb-6`}>{etichettaRuolo(t, selectedUser)}</p>

            {actionError && (
              <div className={`flex items-start gap-2 p-3 mb-4 rounded-lg text-sm ${T.dangerSoftBg} ${T.danger}`}>
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                <span>{actionError}</span>
              </div>
            )}

            {revealedPassword && (
              <div className={`p-4 mb-4 rounded-lg ${T.warnSoftBg} border ${T.border}`}>
                <div className={`text-xs mb-2 ${T.warn}`}>
                  {t('admin.users_table.temp_password_warning')}
                </div>
                <div className="flex items-center gap-2">
                  <code className={`flex-1 px-3 py-2 rounded-md text-sm font-mono ${T.elevated} ${T.text}`}>
                    {revealedPassword}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyPassword}
                    className={`p-2 rounded-md ${T.surfaceHover} ${T.textMuted}`}
                    title={t('admin.users_table.copy_title')}
                  >
                    {copied ? <Check size={14} className={T.accentText} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            )}

            {selectedUser.role !== 'guest' && <RepartiPersona key={selectedUser.id} authToken={authToken} persona={selectedUser} reparti={reparti} ricarica={caricaReparti} notify={notify} />}  {/* [palacan-persone1] */}
            <RuoloPersona authToken={authToken} utente={selectedUser} notify={notify} />  {/* [palacan-guida1] */}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={actionLoading || selectedUser.is_me}
                onClick={() => (selectedUser.is_active ? handleToggleBlock() : setDaSbloccare(true))}
                title={selectedUser.is_me ? t('admin.users_table.cannot_block_self') : undefined}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm ${T.text} border ${T.border} ${T.surfaceHover} disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150`}
              >
                {selectedUser.is_active ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                {selectedUser.is_active ? t('admin.users_table.block_user_button') : t('admin.users_table.unblock_user_button')}
              </button>
              {selectedUser.is_active && !selectedUser.is_me && (
                <p className={`-mt-1 mb-1 px-1 text-xs ${T.textFaint}`}>{t('admin.users_table.block_user_hint')}</p>
              )}
              {daSbloccare && !selectedUser.is_active && (
                <FinestraSblocco
                  nome={testoConNomi(selectedUser.username)}
                  inCorso={actionLoading}
                  onAnnulla={() => setDaSbloccare(false)}
                  onSblocca={handleToggleBlock}
                />
              )}

              <button
                type="button"
                disabled={actionLoading}
                onClick={handleResetPassword}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm ${T.text} border ${T.border} ${T.surfaceHover} disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150`}
              >
                <KeyRound size={15} />
                {t('admin.users_table.reset_password_button')}
              </button>

              {typeof onViewSessions === 'function' && (
                <button
                  type="button"
                  onClick={() => onViewSessions(selectedUser.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm ${T.textMuted} ${T.surfaceHover} transition-colors duration-150`}
                >
                  <ExternalLink size={15} />
                  {t('admin.users_table.view_sessions_button')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
