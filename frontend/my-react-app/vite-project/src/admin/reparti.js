// src/admin/reparti.js  [palacan-persone1]
//
// Tutti i reparti dell'azienda con le persone che ne fanno parte (GET /auth/azienda/reparti), con i nomi leggibili e in ordine
// alfabetico. Lo usano l'elenco dei reparti, la scheda di una persona e il modulo "Nuova persona".
import { fetchWithAuth } from '../apiService';
import { stanzeDaMostrare } from '../utils/nomiAziendaliApp';
import { testoConNomi } from '../utils/nomiPersone';

export async function leggiReparti(token) {
  const r = await fetchWithAuth('/auth/azienda/reparti', token, { method: 'GET' });
  const elenco = (Array.isArray(r?.reparti) ? r.reparti : []).map((d) => ({ ...d, id: String(d.id), persone: (d.persone || []).map(String), workspace_id: r.azienda, is_corporate: true, room_kind: 'department' }));
  const leggibili = await stanzeDaMostrare(elenco);
  return [...leggibili].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
}

export const repartiDi = (reparti, persona) => (reparti || []).filter((r) => r.persone.includes(String(persona)));
export const attivo = (reparto) => !reparto.status || reparto.status === 'active';

/** Le persone di un reparto, in ordine alfabetico, dall'elenco delle persone dell'azienda. */
export function personeDi(reparto, persone) {
  const dentro = new Set(reparto.persone);
  return (persone || []).filter((p) => dentro.has(String(p.id))).sort((a, b) => String(testoConNomi(a.username)).localeCompare(String(testoConNomi(b.username))));
}
