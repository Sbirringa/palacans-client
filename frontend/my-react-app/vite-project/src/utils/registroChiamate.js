// src/utils/registroChiamate.js  [palacan-rifiniture1]
//
// Le voci del registro chiamate viaggiano come messaggi cifrati con un testo fisso in italiano
// ("📞 Chiamata vocale · 3:24", "📹 Videochiamata persa", "📞 Chiamata vocale rifiutata"): e' il formato che
// leggono anche le versioni gia' installate dell'app, quindi NON si cambia. Qui lo si riconosce e lo si mostra
// nella lingua di chi legge.
//
//   leggiVoceChiamata(testo) -> { video, esito: 'risposta' | 'persa' | 'rifiutata', durata: secondi } | null
//   testoVoceChiamata(testo, t) -> testo tradotto, oppure null se non e' una voce del registro

const FORMATO = /^(📞|📹) (Chiamata vocale|Videochiamata)(?: · (\d+):(\d{2})| (persa|rifiutata))$/u;

export function leggiVoceChiamata(testo) {
  if (typeof testo !== 'string') return null;
  const m = FORMATO.exec(testo.trim());
  if (!m) return null;
  const video = m[1] === '📹';
  if (video !== (m[2] === 'Videochiamata')) return null;
  if (m[5]) return { video, esito: m[5], durata: 0 };
  return { video, esito: 'risposta', durata: Number(m[3]) * 60 + Number(m[4]) };
}

export function durataVoce(secondi) {
  const s = Math.max(0, Math.floor(secondi || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function testoVoceChiamata(testo, t) {
  const v = leggiVoceChiamata(testo);
  if (!v || typeof t !== 'function') return null;
  const icona = v.video ? '📹' : '📞';
  const tipo = v.video ? 'video' : 'voice';
  if (v.esito === 'risposta') return `${icona} ${t(`dashboard.call_log.${tipo}_answered`, { durata: durataVoce(v.durata) })}`;
  return `${icona} ${t(`dashboard.call_log.${tipo}_${v.esito === 'persa' ? 'missed' : 'rejected'}`)}`;
}
