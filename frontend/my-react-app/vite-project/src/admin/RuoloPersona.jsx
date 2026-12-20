// src/admin/RuoloPersona.jsx  [palacan-guida1]
//
// Nella scheda Persone: il ruolo globale della persona selezionata (quelli creati nella scheda Ruoli con ambito
// "Globale", piu' quelli di sistema). Prima i ruoli si creavano ma non si potevano assegnare a nessuno.
// I nomi dei ruoli possono essere cifrati con la chiave dell'azienda: si mostrano in chiaro con ruoliDaMostrare.

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { T } from './theme';
import { getRoles, getRuoliPersone, impostaRuoloPersona } from './adminApiService';
import { ruoliDaMostrare } from '../utils/nomiAziendaliApp';
import { linguaAttiva } from '../components/testiHome';

const TESTI = {
  en: { titolo: 'Role', nessuno: 'No role', aiuto: 'The role decides what this person can do, for example invite guests.', salvato: 'Role updated', errore: 'Could not change the role' },
  it: { titolo: 'Ruolo', nessuno: 'Nessun ruolo', aiuto: 'Il ruolo decide cosa può fare questa persona, per esempio invitare ospiti.', salvato: 'Ruolo aggiornato', errore: 'Impossibile cambiare il ruolo' },
  fr: { titolo: 'Rôle', nessuno: 'Aucun rôle', aiuto: 'Le rôle décide de ce que cette personne peut faire, par exemple inviter des invités.', salvato: 'Rôle mis à jour', errore: 'Impossible de changer le rôle' },
  es: { titolo: 'Rol', nessuno: 'Sin rol', aiuto: 'El rol decide lo que puede hacer esta persona, por ejemplo invitar a invitados.', salvato: 'Rol actualizado', errore: 'No se pudo cambiar el rol' },
  de: { titolo: 'Rolle', nessuno: 'Keine Rolle', aiuto: 'Die Rolle bestimmt, was diese Person tun darf, zum Beispiel Gäste einladen.', salvato: 'Rolle aktualisiert', errore: 'Die Rolle konnte nicht geändert werden' },
};

export function testiRuoloPersona(lingua) {
  return TESTI[lingua] || TESTI.en;
}

export default function RuoloPersona({ authToken, utente, notify }) {
  const { i18n } = useTranslation();
  const t = testiRuoloPersona(linguaAttiva(i18n));
  const [ruoli, setRuoli] = useState([]);
  const [attuale, setAttuale] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authToken || !utente?.id) return undefined;
    let fermo = false;
    (async () => {
      try {
        const [tutti, assegnati] = await Promise.all([getRoles(authToken), getRuoliPersone(authToken)]);
        const globali = (Array.isArray(tutti) ? tutti : []).filter((r) => r && r.scope === 'global');
        const leggibili = await ruoliDaMostrare(globali).catch(() => globali);
        const mio = (Array.isArray(assegnati) ? assegnati : []).find((v) => String(v.user_id) === String(utente.id));
        if (!fermo) {
          setRuoli(Array.isArray(leggibili) ? leggibili : globali);
          setAttuale(mio?.role_id ? String(mio.role_id) : '');
        }
      } catch (_) {
        if (!fermo) setRuoli([]);
      }
    })();
    return () => { fermo = true; };
  }, [authToken, utente?.id]);

  const cambia = async (valore) => {
    const prima = attuale;
    setAttuale(valore);
    setBusy(true);
    try {
      await impostaRuoloPersona(utente.id, valore || null, authToken);
      notify?.(t.salvato, 'success');
    } catch (e) {
      setAttuale(prima);
      notify?.(e?.message || t.errore, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-5">
      <label className={`mb-1 block text-xs ${T.textFaint}`} htmlFor="ruolo-persona">{t.titolo}</label>
      <select
        id="ruolo-persona"
        value={attuale}
        disabled={busy || utente?.is_active === false}
        onChange={(e) => cambia(e.target.value)}
        className={`w-full max-w-xs rounded-lg border ${T.border} px-3 py-2 text-sm ${T.text} bg-transparent outline-none disabled:opacity-50`}
      >
        <option value="">{t.nessuno}</option>
        {ruoli.map((r) => (
          <option key={r.id} value={String(r.id)}>{r.name || '—'}</option>
        ))}
      </select>
      <p className={`mt-1 text-[11px] ${T.textFaint}`}>{t.aiuto}</p>
    </div>
  );
}
