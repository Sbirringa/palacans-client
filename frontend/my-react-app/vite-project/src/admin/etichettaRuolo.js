// src/admin/etichettaRuolo.js  [palacan-fuori1]
//
// Il ruolo di una persona scritto allo stesso modo in Persone e in Reparti: quello di base (amministratore, dipendente)
// e, se c'e', quello creato dall'azienda. Prima Reparti mostrava solo il secondo ("Ruolo globale n/d" per
// l'amministratore) e Persone solo il primo.
const DI_BASE = { admin: 'role_admin', owner: 'role_admin', employee: 'role_employee', consumer: 'role_consumer' };

export function etichettaRuolo(t, persona) {
  const base = DI_BASE[persona?.role] ? t(`admin.users_table.${DI_BASE[persona.role]}`) : '';
  const azienda = (persona?.global_role ?? persona?.globalRole)?.name || '';
  const pezzi = [base, azienda].filter(Boolean);
  if (pezzi.length === 2 && pezzi[0].toLowerCase() === pezzi[1].toLowerCase()) pezzi.pop();
  return pezzi.join(' · ') || t('admin.room_detail.no_global_role');
}
