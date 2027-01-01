// frontend/src/admin/adminApiService.js
//
// Fase G RBAC (piano v2): client API per gli endpoint amministrativi
// scritti nelle Fasi B-F e Fase G-bis (routes/admin.py). Riusa
// fetchWithAuth da apiService.js — stessa gestione 401 centralizzata
// via onAuthExpired, stessi header — invece di duplicare la logica
// fetch qui: se la sessione scade mentre l'admin sta usando questo
// pannello, il logout automatico registrato in App.jsx scatta comunque.
import { fetchWithAuth } from '../apiService';
import { passwordProvvisoria, personaLocale } from '../utils/accessoAzienda';  // [palacan-nomiaz2]

const encode = (v) => encodeURIComponent(String(v));

/* ── Fase B: dettaglio stanza ────────────────────────────────────────── */
export const getRoomAdminDetail = async (roomId, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/detail`, token, { method: 'GET' });

export const updateRoomAdminDetail = async (roomId, payload, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/detail`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload || {}),
  });

export const getRoomAdminMembersDetail = async (roomId, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members-detail`, token, { method: 'GET' });

/* ── Fase C: ruolo locale + mute/unmute ──────────────────────────────── */
export const assignLocalRole = async (roomId, userId, roleId, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members/${encode(userId)}/local-role`, token, {
    method: 'POST',
    body: JSON.stringify({ role_id: roleId ?? null }),
  });

// [palacan-pannello1] reparto: aggiungere un dipendente gia' esistente (POST /rooms/{id}/admin/members) e l'elenco dei
// dipendenti dell'azienda (GET /auth/admin/employees) per sceglierlo
export const addEmployeeToDepartment = async (roomId, username, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members`, token, {
    method: 'POST',
    body: JSON.stringify({ username }),
  });

export const removeEmployeeFromDepartment = async (roomId, userId, storico, token) =>  // [palacan-reparti1]
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members/${encode(userId)}?storico=${storico ? 'true' : 'false'}`, token, { method: 'DELETE' });

export const moveEmployeeToDepartment = async (fromRoomId, toRoomId, userId, storico, token) =>  // [palacan-sposta1]
  fetchWithAuth(`/rooms/admin/employees/${encode(userId)}/move`, token, {
    method: 'POST',
    body: JSON.stringify({ from_room_id: fromRoomId, to_room_id: toRoomId, storico: Boolean(storico) }),
  });

export const getWorkspaceEmployees = async (token) =>
  fetchWithAuth('/auth/admin/employees', token, { method: 'GET' });

// [palacan-posti1] posti della licenza: { usati, massimo }
export const getPostiLicenza = async (token) =>
  fetchWithAuth('/auth/admin/posti', token, { method: 'GET' });

export const muteMember = async (roomId, userId, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members/${encode(userId)}/mute`, token, {
    method: 'POST',
  });

export const unmuteMember = async (roomId, userId, token) =>
  fetchWithAuth(`/rooms/${encode(roomId)}/admin/members/${encode(userId)}/unmute`, token, {
    method: 'POST',
  });

/* ── Fase D: audit log ───────────────────────────────────────────────── */
export const getAuditLog = async (token, filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
  });
  const qs = params.toString();
  return fetchWithAuth(`/rooms/admin/audit-log${qs ? `?${qs}` : ''}`, token, { method: 'GET' });
};

/* ── Fase E: dashboard statistiche ───────────────────────────────────── */
export const getDashboardStats = async (token) =>
  fetchWithAuth('/rooms/admin/dashboard/stats', token, { method: 'GET' });

/* ── Fase F: sessioni/dispositivi ────────────────────────────────────── */
export const getUserSessions = async (userId, token) =>
  fetchWithAuth(`/rooms/admin/users/${encode(userId)}/sessions`, token, { method: 'GET' });

export const terminateSession = async (sessionId, token) =>
  fetchWithAuth(`/rooms/admin/sessions/${encode(sessionId)}/terminate`, token, { method: 'POST' });

export const terminateAllSessions = async (userId, token) =>
  fetchWithAuth(`/rooms/admin/users/${encode(userId)}/sessions/terminate-all`, token, {
    method: 'POST',
  });

export const forceReauth = async (userId, token) =>
  fetchWithAuth(`/rooms/admin/users/${encode(userId)}/force-reauth`, token, { method: 'POST' });

/* ── Fase G-bis: block / unblock / reset password utente ────────────── */
export const blockUser = async (userId, token) =>
  fetchWithAuth(`/rooms/admin/users/${encode(userId)}/block`, token, { method: 'PATCH' });

// [palacan-sblocco1] riparteDaAdesso: true = non vedra' i messaggi scritti mentre era bloccato
export const unblockUser = async (userId, token, riparteDaAdesso = false) =>
  fetchWithAuth(`/rooms/admin/users/${encode(userId)}/unblock`, token, {
    method: 'PATCH',
    body: JSON.stringify({ riparte_da_adesso: riparteDaAdesso === true }),
  });

export const resetUserPassword = async (userId, token) => {
  const io = await personaLocale();
  if (io) {  // [palacan-nomiaz2] la password provvisoria nasce qui: il server non la vede
    const { personaDaId } = await import('../utils/nomiPersone');
    const { valoriProvvisori } = await import('../apiService');  // [palacan-provv1] con la chiave dell'azienda chiusa per lei
    const { codice, nome } = await personaDaId(userId, token);
    const provvisoria = passwordProvvisoria();
    const valori = await valoriProvvisori(io, codice, nome, provvisoria);
    await fetchWithAuth(`/auth/azienda/persone/${encode(userId)}/accesso`, token, { method: 'PUT', body: JSON.stringify(valori) });
    return { temporary_password: provvisoria, force_password_change: true };
  }
  return fetchWithAuth(`/rooms/admin/users/${encode(userId)}/reset-password`, token, { method: 'POST' });
};

/* ── Fase G-bis: ruoli custom + catalogo permessi ────────────────────── */
export const getRoles = async (token) =>
  fetchWithAuth('/rooms/admin/roles', token, { method: 'GET' });

export const createRole = async (payload, token) =>
  fetchWithAuth('/rooms/admin/roles', token, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });

export const updateRole = async (roleId, payload, token) =>
  fetchWithAuth(`/rooms/admin/roles/${encode(roleId)}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload || {}),
  });

export const deleteRole = async (roleId, token) =>
  fetchWithAuth(`/rooms/admin/roles/${encode(roleId)}`, token, { method: 'DELETE' });

export const getPermissions = async (token) =>
  fetchWithAuth('/rooms/admin/permissions', token, { method: 'GET' });

/* ── [palacan-guida1] ruolo globale delle persone (backend: routes/ruoli_persone.py) ── */
export const getRuoliPersone = async (token) =>
  fetchWithAuth('/ruoli-persone/', token, { method: 'GET' });

export const impostaRuoloPersona = async (userId, roleId, token) =>
  fetchWithAuth(`/ruoli-persone/${encode(userId)}`, token, {
    method: 'PUT',
    body: JSON.stringify({ role_id: roleId || null }),
  });
