import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Nome from '../components/Nome';  // [palacan-nomiaz3]
import { testoConNomi } from '../utils/nomiPersone';
import { getWorkspacePeople } from '../apiService';  // [palacan-persone1]
import { leggiReparti, personeDi } from './reparti';
import FinestraTogli from './FinestraTogli';  // [palacan-reparti1]
import { testoReparti } from '../components/testiReparti';
import {
  Loader2, RefreshCw, Lock, Archive, CheckCircle2, ChevronRight,
  VolumeX, Volume2, UserCog, UserPlus, UserMinus, ArrowRightLeft,  // [palacan-pannello1] UserPlus [palacan-reparti1] UserMinus
} from 'lucide-react';
import { T } from './theme';
import Volto from '../components/Volto';  // [palacan-azienda58]
import Indietro from './Indietro';
import { useTranslation } from 'react-i18next';
import {
  getRoomAdminDetail,
  updateRoomAdminDetail,
  getRoomAdminMembersDetail,
  muteMember,
  unmuteMember,
  getRoles,
  assignLocalRole,
  addEmployeeToDepartment,  // [palacan-pannello1]
  removeEmployeeFromDepartment,  // [palacan-reparti1]
  moveEmployeeToDepartment,  // [palacan-sposta1]
} from './adminApiService';
import { membriDaMostrare, ruoliDaMostrare } from '../utils/nomiAziendaliApp';  // [palacan-chiaveaz3] ruoli leggibili
import { eNomeCifrato } from '../utils/chiaveAzienda';  // [palacan-chiaveaz3]
import { etichettaRuolo } from './etichettaRuolo';  // [palacan-fuori1]

const STATUS_OPTIONS = [
  { value: 'active', label: 'Attiva', icon: CheckCircle2 },
  { value: 'archived', label: 'Archiviata', icon: Archive },
  { value: 'locked', label: 'Bloccata', icon: Lock },
];

const STATUS_BADGE = {
  active: `${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText}`,
  archived: `${T.borderSoft} ${T.elevated} ${T.textFaint}`,
  locked: `${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger}`,
};

const formatDateTime = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('it-IT');
  } catch {
    return '—';
  }
};

// [palacan-persone1] sotto al nome del reparto: quante persone ci sono e chi sono
function ChiCe({ reparto, persone, x }) {
  const quanti = reparto.persone.length;
  const nomi = personeDi(reparto, persone).map((p) => testoConNomi(p.username)).filter(Boolean).join(', ');
  return <span>{quanti === 0 ? x.nessuno : `${quanti} ${quanti === 1 ? x.persone1 : x.persone}${nomi ? `: ${nomi}` : ''}`}</span>;
}

/* ── v1.12-C (fix "refresh dentro Amministrazione → Stanze perde il
   dettaglio aperto"): chiave localStorage per la stanza selezionata,
   per utente — stesso stile di getCurrentRoomKey in App.jsx e
   getAdminActiveTabKey in AdminApp.jsx. Richiede currentUsername come
   prop (nuova, passata da AdminApp.jsx). ────────────────────────────── */
export const getSelectedRoomKey = (username) => `admin_selected_room_${username}`;

export default function RoomDetailPanel({ authToken, currentUsername, showToast }) {
  const { t, i18n } = useTranslation();
  const [daSpostare, setDaSpostare] = useState(null);  // [palacan-sposta1]
  const [daTogliere, setDaTogliere] = useState(null);  // [palacan-reparti1] la persona della finestra aperta
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);

  /* ── v1.12-C: lazy-init da localStorage. A questo punto non abbiamo
     ancora la lista stanze dal server, quindi il valore letto qui è
     "ottimista" — non sappiamo ancora se quella stanza esiste/è ancora
     visibile in questo workspace. La validazione vera avviene sotto,
     dentro il .then() del fetch di getRooms, l'unico posto in cui
     abbiamo la lista aggiornata per confrontarla. */
  const [selectedRoomId, setSelectedRoomId] = useState(() => {
    try {
      if (!currentUsername) return null;
      return localStorage.getItem(getSelectedRoomKey(currentUsername)) || null;
    } catch (_) {
      return null;
    }
  });

  const [detail, setDetail] = useState(null);
  const [members, impostaMembri] = useState([]);
  // [palacan-chiaveaz3] i ruoli dei membri arrivano cifrati con la chiave dell'azienda: leggibili da qualunque punto si carichino
  const setMembers = useCallback((lista) => {
    const sicura = Array.isArray(lista) ? lista : [];
    membriDaMostrare(Array.isArray(lista) ? lista : []).then(impostaMembri).catch(() => impostaMembri(sicura));
  }, []);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState(null);

  // Fase G-bis: catalogo ruoli locali (scope='room') per il selettore
  // di assegnazione sotto ogni membro, e stato dropdown pendente prima
  // di premere "Assegna" (non scriviamo ad ogni onChange, solo alla conferma).
  const [roomScopedRoles, impostaRuoliLocali] = useState([]);
  const setRoomScopedRoles = useCallback((lista) => {  // [palacan-chiaveaz3] nomi dei ruoli leggibili
    const sicura = Array.isArray(lista) ? lista : [];
    ruoliDaMostrare(sicura).then(impostaRuoliLocali).catch(() => impostaRuoliLocali(sicura));
  }, []);
  const [pendingRoleByUser, setPendingRoleByUser] = useState({});
  const [busyAssignUserId, setBusyAssignUserId] = useState(null);

  // [palacan-pannello1] aggiungere al reparto un dipendente gia' creato (prima mancava: chi nasceva senza reparto ci restava)
  const [employees, setEmployees] = useState([]);
  const [toAdd, setToAdd] = useState('');
  const [busyAdd, setBusyAdd] = useState(false);
  useEffect(() => {
    if (!authToken) return;
    getWorkspacePeople(authToken)  // [palacan-persone1] anche gli amministratori: tolto da un reparto, un amministratore non si poteva rimettere
      .then((data) => setEmployees((Array.isArray(data) ? data : []).filter((p) => p.role !== 'guest')))
      .catch(() => setEmployees([]));
  }, [authToken, selectedRoomId]);

  useEffect(() => {
    if (!authToken) return;
    if (selectedRoomId && rooms.length > 0) return;  // [palacan-persone1] si rilegge a ogni ritorno all'elenco
    leggiReparti(authToken)  // [palacan-persone1] tutti i reparti dell'azienda, non solo quelli di cui fa parte chi amministra
      .then((list) => {
        setRooms(list);

        /* ── v1.12-C: validazione della stanza ripristinata da
           localStorage contro la lista reale appena arrivata dal
           server. Se non c'è più (eliminata, o non più corporate/
           visibile in questo workspace), puliamo sia lo state sia la
           chiave — meglio tornare alla lista vuota che mostrare un
           pannello agganciato a un room_id fantasma. Se il fetch
           fallisce (vedi .catch sotto) NON tocchiamo la selezione:
           un errore di rete non è prova che la stanza non esista più. */
        setSelectedRoomId((prev) => {
          if (!prev) return prev;
          const stillExists = list.some((r) => String(r.id) === String(prev));
          if (!stillExists) {
            try {
              if (currentUsername) localStorage.removeItem(getSelectedRoomKey(currentUsername));
            } catch (_) {}
            return null;
          }
          return prev;
        });
      })
      .catch(() => {})  // resta l'elenco di prima
      .finally(() => setLoadingRooms(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, currentUsername, selectedRoomId]);

  const loadRoomDetail = useCallback(async (roomId) => {
    if (!roomId || !authToken) return;
    setLoadingDetail(true);
    try {
      const [detailRes, membersRes, rolesRes] = await Promise.all([
        getRoomAdminDetail(roomId, authToken),
        getRoomAdminMembersDetail(roomId, authToken),
        getRoles(authToken),
      ]);
      setDetail(detailRes || null);
      setMembers(Array.isArray(membersRes) ? membersRes : []);
      const allRoles = Array.isArray(rolesRes) ? rolesRes : [];
      setRoomScopedRoles(allRoles.filter((r) => r?.scope === 'room'));
    } catch (e) {
      showToast?.(e.message || t('admin.room_detail.error_loading_detail'), 'error');
      setDetail(null);
      setMembers([]);
      setRoomScopedRoles([]);
    } finally {
      setLoadingDetail(false);
    }
  }, [authToken, showToast]);

  /* ── v1.12-C: persistenza della stanza selezionata ad ogni cambio
     (scrittura se selezionata, rimozione se deselezionata/azzerata dalla
     validazione sopra). ─────────────────────────────────────────────── */
  useEffect(() => {
    if (!currentUsername) return;
    try {
      if (selectedRoomId) {
        localStorage.setItem(getSelectedRoomKey(currentUsername), selectedRoomId);
      } else {
        localStorage.removeItem(getSelectedRoomKey(currentUsername));
      }
    } catch (_) {}
  }, [selectedRoomId, currentUsername]);

  /* ── v1.12-C: il caricamento del dettaglio ora è centralizzato qui,
     agganciato a selectedRoomId invece che chiamato a mano dentro
     handleSelectRoom. Così sia il click dell'utente sia il ripristino
     da localStorage al mount passano dallo stesso identico percorso —
     nessuna logica duplicata, nessun rischio che i due casi si
     disallineino in futuro. */
  useEffect(() => {
    if (!selectedRoomId) {
      setDetail(null);
      setMembers([]);
      setRoomScopedRoles([]);
      return;
    }
    loadRoomDetail(selectedRoomId);
  }, [selectedRoomId, loadRoomDetail]);

  const handleSelectRoom = (roomId) => {
    setPendingRoleByUser({});
    setSelectedRoomId(roomId);
  };

  const handleChangeStatus = async (newStatus) => {
    if (!selectedRoomId || !detail || detail.status === newStatus) return;
    setBusyStatus(true);
    try {
      await updateRoomAdminDetail(selectedRoomId, { status: newStatus }, authToken);
      showToast?.(t('admin.room_detail.status_updated'));
      await loadRoomDetail(selectedRoomId);
    } catch (e) {
      showToast?.(e.message || t('admin.room_detail.error_updating_status'), 'error');
    } finally {
      setBusyStatus(false);
    }
  };

  const handleToggleMute = async (member) => {
    const userId = member.user_id || member.userId;
    if (!userId || !selectedRoomId) return;
    setBusyMemberId(userId);
    try {
      if (member.muted) {
        await unmuteMember(selectedRoomId, userId, authToken);
        showToast?.(`${member.username} ${t('admin.room_detail.unmuted_suffix')}`);
      } else {
        await muteMember(selectedRoomId, userId, authToken);
        showToast?.(`${member.username} ${t('admin.room_detail.muted_suffix')}`);
      }
      const membersRes = await getRoomAdminMembersDetail(selectedRoomId, authToken);
      setMembers(Array.isArray(membersRes) ? membersRes : []);
    } catch (e) {
      showToast?.(e.message || t('admin.room_detail.error_updating_mute'), 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  // Fase G-bis: assegna (o rimuove, se selezionato "Nessuno" → roleId null)
  // il ruolo locale al membro, poi ricarica solo i membri — stesso pattern
  // già collaudato di handleToggleMute, nessuna nuova strategia introdotta.
  const handleAssignLocalRole = async (member) => {
    const userId = member.user_id || member.userId;
    if (!userId || !selectedRoomId) return;
    const selectedValue = pendingRoleByUser[userId];
    const roleId = selectedValue ? selectedValue : null;
    setBusyAssignUserId(userId);
    try {
      await assignLocalRole(selectedRoomId, userId, roleId, authToken);
      showToast?.(
        roleId
          ? `${t('admin.room_detail.role_assigned_prefix')} ${member.username}`
          : `${t('admin.room_detail.role_removed_prefix')} ${member.username}`
      );
      const membersRes = await getRoomAdminMembersDetail(selectedRoomId, authToken);
      setMembers(Array.isArray(membersRes) ? membersRes : []);
    } catch (e) {
      showToast?.(e.message || t('admin.room_detail.error_assigning_role'), 'error');
    } finally {
      setBusyAssignUserId(null);
    }
  };

  const candidates = useMemo(() => {  // [palacan-pannello1] dipendenti attivi non ancora nel reparto
    const dentro = new Set(members.map((m) => String(m.user_id || m.userId)));
    return employees
      .filter((e) => e && e.is_active !== false && e.username && !dentro.has(String(e.id)))
      .sort((a, b) => String(testoConNomi(a.username)).localeCompare(String(testoConNomi(b.username))));
  }, [employees, members]);

  // [palacan-reparti1] togli dal reparto: la sua chiave si distrugge subito, o gli resta lo storico in sola lettura
  const togliDalReparto = async (storico) => {
    const x = testoReparti(i18n?.language);
    setBusyMemberId(daTogliere.user_id || daTogliere.userId);
    try {
      await removeEmployeeFromDepartment(selectedRoomId, daTogliere.user_id || daTogliere.userId, storico, authToken);
      setDaTogliere(null);
      showToast?.(storico ? x.fattoStorico : x.fatto);
      await loadRoomDetail(selectedRoomId);
    } catch (e) {
      showToast?.(x.errore, 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  // [palacan-sposta1] tutto insieme sul server: se qualcosa non riesce la persona resta dov'era
  const destinazioni = rooms.filter((r) => String(r?.id) !== String(selectedRoomId) && (!r.status || r.status === 'active')).map((r) => ({ id: String(r.id), name: testoConNomi(r.name || '') || t('admin.room_detail.default_room_name') }));
  const spostaDiReparto = async (storico, verso) => {
    const x = testoReparti(i18n?.language);
    const chi = daSpostare.user_id || daSpostare.userId;
    setBusyMemberId(chi);
    try {
      await moveEmployeeToDepartment(selectedRoomId, verso, chi, storico, authToken);
      setDaSpostare(null);
      showToast?.(x.spostato);
      await loadRoomDetail(selectedRoomId);
    } catch (e) {
      showToast?.(x.errore, 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleAddMember = async () => {
    if (!toAdd || !selectedRoomId) return;
    setBusyAdd(true);
    try {
      await addEmployeeToDepartment(selectedRoomId, toAdd, authToken);
      showToast?.(`${testoConNomi(toAdd)} ${t('admin.room_detail.member_added_suffix')}`);
      setToAdd('');
      await loadRoomDetail(selectedRoomId);
    } catch (e) {
      showToast?.(e.message || t('admin.room_detail.error_adding_member'), 'error');
    } finally {
      setBusyAdd(false);
    }
  };

  const selectedRoomName = useMemo(
    () => rooms.find((r) => String(r?.id) === String(selectedRoomId))?.name,
    [rooms, selectedRoomId]
  );

  return (
    <div>
      {!selectedRoomId && (  /* [palacan-azienda58] o l'elenco o il reparto */
        loadingRooms ? (
          <div className="flex items-center gap-2 px-1 py-3">
            <Loader2 size={18} className={`${T.textFaint} animate-spin`} />
            <span className={`text-sm ${T.textFaint}`}>{t('admin.room_detail.loading')}</span>
          </div>
        ) : rooms.length === 0 ? (
          <div className="az-vuoto">{t('admin.room_detail.no_workspace_rooms')}</div>
        ) : (
          <ul className="az-gruppo">
            {rooms.map((room) => (
              <li key={room.id}>
                <button type="button" className="az-riga" onClick={() => handleSelectRoom(room.id)}>
                  <Volto username={room.name || String(room.id)} reparto />
                  <span className="az-riga-testo">
                    <b>{room.name || t('admin.room_detail.default_room_name')}</b>
                    <ChiCe reparto={room} persone={employees} x={testoReparti(i18n?.language)} />  {/* [palacan-persone1] */}
                  </span>
                  {room.status && room.status !== 'active' && <span className="az-segno" data-tipo="no">{t(`admin.room_detail.status_${room.status}`)}</span>}
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      <div>
        {!selectedRoomId ? null
          : loadingDetail ? (
          <div className="flex items-center gap-2 py-6">
            <Loader2 size={16} className={`${T.textFaint} animate-spin`} />
            <span className={`text-sm ${T.textFaint}`}>{t('admin.room_detail.loading_detail')}</span>
          </div>
        ) : !detail ? (
          <><Indietro a={t('admin.room_detail.rooms_title')} onClick={() => handleSelectRoom(null)} />
          <p className={`text-sm ${T.textFaint}`}>{t('admin.room_detail.detail_unavailable')}</p></>
        ) : (
          <>
            <Indietro a={t('admin.room_detail.rooms_title')} onClick={() => handleSelectRoom(null)} />
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className={`truncate text-sm font-medium ${T.text}`}>{selectedRoomName || (eNomeCifrato(detail.name) ? '' : detail.name)}</h4>
                <p className={`text-xs ${T.textFaint}`}>
                  {t('admin.room_detail.created_by_prefix')} {detail.creator_username ? <Nome di={detail.creator_username} /> : '—'}{detail.created_at ? ` · ${formatDateTime(detail.created_at)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadRoomDetail(selectedRoomId)}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs ${T.textMuted} transition-colors duration-150 hover:bg-white/5`}
              >
                <RefreshCw size={13} />
                {t('admin.room_detail.refresh_button')}
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className={`rounded-xl border ${T.borderSoft} ${T.elevated} px-3 py-2`}>
                <p className={`text-[11px] ${T.textFaint}`}>{t('admin.room_detail.stat_members')}</p>
                <p className={`text-sm font-medium ${T.text}`}>{detail.member_count ?? 0}</p>
              </div>
              <div className={`rounded-xl border ${T.borderSoft} ${T.elevated} px-3 py-2`}>
                <p className={`text-[11px] ${T.textFaint}`}>{t('admin.room_detail.stat_messages')}</p>
                <p className={`text-sm font-medium ${T.text}`}>{detail.message_count ?? 0}</p>
              </div>
              <div className={`rounded-xl border ${T.borderSoft} ${T.elevated} px-3 py-2`}>
                <p className={`text-[11px] ${T.textFaint}`}>{t('admin.room_detail.stat_admin_mod_local')}</p>
                <p className={`text-sm font-medium ${T.text}`}>{detail.admin_count ?? 0} / {detail.mod_count ?? 0}</p>
              </div>
              <div className={`rounded-xl border ${T.borderSoft} ${T.elevated} px-3 py-2`}>
                <p className={`text-[11px] ${T.textFaint}`}>{t('admin.room_detail.stat_last_activity')}</p>
                <p className={`text-sm font-medium ${T.text}`}>{formatDateTime(detail.last_message_at)}</p>
              </div>
            </div>

            <div className="mb-5">
              <p className={`mb-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>{t('admin.room_detail.room_status_label')}</p>
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => {
                  const active = detail.status === opt.value;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busyStatus || active}
                      onClick={() => handleChangeStatus(opt.value)}
                      className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:cursor-default ${
                        active
                          ? `${STATUS_BADGE[opt.value]} border`
                          : `${T.borderSoft} ${T.elevated} ${T.textMuted} hover:bg-white/5`
                      }`}
                    >
                      <Icon size={12} />
                      {t(`admin.room_detail.status_${opt.value}`)}
                      {active && <span className="ml-0.5">· {t('admin.room_detail.current_suffix')}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className={`mb-2 text-[11px] font-medium uppercase tracking-wider ${T.textFaint}`}>
                {t('admin.room_detail.members_count_prefix')} ({members.length})
              </p>
              <div className="mb-3 flex flex-wrap items-center gap-2">  {/* [palacan-pannello1] aggiungi un dipendente al reparto */}
                <select
                  value={toAdd}
                  disabled={busyAdd || candidates.length === 0}
                  onChange={(e) => setToAdd(e.target.value)}
                  aria-label={t('admin.room_detail.add_member_placeholder')}
                  className={`min-w-[180px] flex-1 rounded-lg border ${T.border} ${T.elevated} px-2 py-1.5 text-xs ${T.text} outline-none disabled:opacity-50`}
                >
                  <option value="">{candidates.length === 0 ? t('admin.room_detail.no_candidates') : t('admin.room_detail.add_member_placeholder')}</option>
                  {candidates.map((e) => (
                    <option key={e.id} value={e.username}>{testoConNomi(e.username)}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!toAdd || busyAdd}
                  onClick={handleAddMember}
                  className={`flex items-center gap-1.5 rounded-lg border ${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText} px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 hover:opacity-90 disabled:opacity-50`}
                >
                  {busyAdd ? <Loader2 size={12} className="animate-spin" /> : <UserPlus size={13} />}
                  {t('admin.room_detail.add_member_button')}
                </button>
              </div>
              {members.length === 0 ? (
                <p className={`text-sm ${T.textFaint}`}>{t('admin.room_detail.no_members_found')}</p>
              ) : (
                <div className="space-y-2">
                  {members.map((m) => {
                    const userId = m.user_id || m.userId;
                    const busy = busyMemberId === userId;
                    const assigning = busyAssignUserId === userId;
                    const currentLocalRoleId = m.local_role?.id ? String(m.local_role.id) : '';
                    const pendingValue = pendingRoleByUser[userId] ?? currentLocalRoleId;
                    return (
                      <div
                        key={userId}
                        className={`flex flex-col gap-3 rounded-xl border ${T.borderSoft} ${T.elevated} p-3`}  /* [palacan-sposta1] i pulsanti sotto al nome anche su PC: di fianco lo coprivano */
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="az-presenza" data-online={m.is_online ? 'si' : undefined}><Volto username={m.username} size={42} /></span>
                          <div className="min-w-0">
                            <p className={`truncate text-sm ${T.text}`}>
                              <Nome di={m.username} />
                              {m.is_active === false && (  /* [palacan-fuori1] */
                                <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${T.dangerSoftBg} ${T.danger}`}>
                                  {t('admin.users_table.status_blocked_badge')}
                                </span>
                              )}
                              {m.muted && (
                                <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] ${T.dangerSoftBg} ${T.danger}`}>
                                  {t('admin.room_detail.muted_badge')}
                                </span>
                              )}
                            </p>
                            <p className={`text-[11px] ${T.textFaint}`}>
                              {etichettaRuolo(t, m)}
                              {m.local_role?.name ? ` · ${m.local_role.name}` : ''}
                              {m.joined_at ? <>{' · '}{t('admin.room_detail.since_prefix')} {formatDateTime(m.joined_at)}</> : null}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {/* Fase G-bis: selettore ruolo locale (scope='room') */}
                          <div className="flex items-center gap-1.5">
                            <UserCog size={13} className={T.textFaint} />
                            <select
                              value={pendingValue}
                              disabled={assigning}
                              onChange={(e) =>
                                setPendingRoleByUser((prev) => ({ ...prev, [userId]: e.target.value }))
                              }
                              className={`rounded-lg border ${T.border} ${T.elevated} px-2 py-1.5 text-xs ${T.text} outline-none disabled:opacity-50`}
                            >
                              <option value="">{t('admin.room_detail.none_option')}</option>
                              {roomScopedRoles.map((role) => (
                                <option key={role.id} value={role.id}>
                                  {role.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={assigning || pendingValue === currentLocalRoleId}
                              onClick={() => handleAssignLocalRole(m)}
                              className={`rounded-lg border ${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText} px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 hover:opacity-90 disabled:opacity-50`}
                            >
                              {assigning ? <Loader2 size={12} className="animate-spin" /> : t('admin.room_detail.assign_button')}
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleMute(m)}
                            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
                              m.muted
                                ? `${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText} hover:opacity-90`
                                : `${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger} hover:opacity-90`
                            }`}
                          >
                            {m.muted ? <Volume2 size={13} /> : <VolumeX size={13} />}
                            {m.muted ? t('admin.room_detail.unmute_button') : t('admin.room_detail.mute_button')}
                          </button>
                          {destinazioni.length > 0 && (  /* [palacan-sposta1] */
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDaSpostare(m)}
                              data-testid={`sposta-${testoConNomi(m.username)}`}
                              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${T.border} ${T.elevated} ${T.textMuted} hover:opacity-90`}
                            >
                              <ArrowRightLeft size={13} aria-hidden="true" />
                              {testoReparti(i18n?.language).sposta}
                            </button>
                          )}
                          <button  /* [palacan-reparti1] */
                            type="button"
                            disabled={busy}
                            onClick={() => setDaTogliere(m)}
                            data-testid={`togli-${testoConNomi(m.username)}`}
                            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger} hover:opacity-90`}
                          >
                            <UserMinus size={13} aria-hidden="true" />
                            {testoReparti(i18n?.language).togli}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {daSpostare && (  /* [palacan-sposta1] */
        <FinestraTogli
          nome={testoConNomi(daSpostare.username)} reparto={testoConNomi(selectedRoomName || '')} destinazioni={destinazioni} inCorso={Boolean(busyMemberId)}
          onAnnulla={() => setDaSpostare(null)} onTogli={spostaDiReparto}
        />
      )}
      {daTogliere && (  /* [palacan-reparti1] */
        <FinestraTogli
          nome={testoConNomi(daTogliere.username)} reparto={testoConNomi(selectedRoomName || '')} inCorso={Boolean(busyMemberId)}
          onAnnulla={() => setDaTogliere(null)} onTogli={togliDalReparto}
        />
      )}
    </div>
  );
}