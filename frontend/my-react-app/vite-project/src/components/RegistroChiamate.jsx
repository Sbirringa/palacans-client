// src/components/RegistroChiamate.jsx  [palacan-rifiniture1]
//
// Schermata "Chiamate" (cronologia) nei colori Palacans e nelle 5 lingue, al posto della vecchia schermata chiara
// con i testi italiani fissi ("Chiamate", "Utente", date sempre all'italiana):
//   - filtro Tutte / Perse;
//   - ogni voce: contatto, esito tradotto (con la durata se ha risposto), data nel formato della lingua scelta;
//   - le voci doppie delle versioni precedenti (stessa chiamata registrata da tutti e due) si mostrano una volta sola.
// Le voci si decifrano al volo all'apertura (loadCallHistory in App.jsx): niente viene salvato in chiaro.
import Nome from './Nome';  // [palacan-nomiaz3]
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Loader2, Phone, PhoneMissed, PhoneOff, Video, History } from 'lucide-react';
import { leggiVoceChiamata, testoVoceChiamata } from '../utils/registroChiamate';

const DOPPIONE_MS = 2 * 60 * 1000;

// stessa chat, stesso testo, a meno di 2 minuti: e' la stessa chiamata registrata da entrambi (versioni vecchie)
export function senzaDoppioni(voci) {
  const tenute = [];
  for (const v of Array.isArray(voci) ? voci : []) {
    const quando = new Date(v.createdAt || 0).getTime();
    const doppia = tenute.some((k) =>
      k.roomId === v.roomId && k.text === v.text && Math.abs(new Date(k.createdAt || 0).getTime() - quando) < DOPPIONE_MS
    );
    if (!doppia) tenute.push(v);
  }
  return tenute;
}

export default function RegistroChiamate({ open, onClose, loadCallHistory }) {
  const { t, i18n } = useTranslation();
  const [voci, setVoci] = useState([]);
  const [caricamento, setCaricamento] = useState(false);
  const [filtro, setFiltro] = useState('tutte');

  useEffect(() => {
    if (!open || !loadCallHistory) return undefined;
    let annullato = false;
    setCaricamento(true);
    loadCallHistory()
      .then((r) => { if (!annullato) setVoci(senzaDoppioni(r)); })
      .catch((e) => {
        console.error('Errore caricamento cronologia chiamate:', e);
        if (!annullato) setVoci([]);
      })
      .finally(() => { if (!annullato) setCaricamento(false); });
    return () => { annullato = true; };
  }, [open, loadCallHistory]);

  const mostrate = useMemo(
    () => (filtro === 'perse' ? voci.filter((v) => leggiVoceChiamata(v.text)?.esito === 'persa') : voci),
    [voci, filtro]
  );

  if (!open) return null;

  const data = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString(i18n.language || undefined, {
        day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit',
      });
    } catch (_) {
      return '';
    }
  };

  return (
    <div className="pa-registro" role="dialog" aria-modal="true" aria-label={t('dashboard.call_log.title')}>
      <div className="pa-registro-testa">
        <button type="button" onClick={onClose} className="pa-registro-indietro" aria-label={t('dashboard.call_screen.close')}>
          <ChevronLeft size={22} />
        </button>
        <h2 className="pa-registro-titolo">{t('dashboard.call_log.title')}</h2>
      </div>

      <div className="pa-registro-filtri" role="tablist">
        {['tutte', 'perse'].map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filtro === f}
            data-attivo={filtro === f ? 'si' : undefined}
            className="pa-registro-filtro"
            onClick={() => setFiltro(f)}
          >
            {f === 'tutte' ? t('dashboard.call_log.filter_all') : t('dashboard.call_log.filter_missed')}
          </button>
        ))}
      </div>

      <div className="pa-registro-elenco">
        {caricamento ? (
          <div className="pa-registro-vuoto"><Loader2 className="animate-spin" size={24} /></div>
        ) : mostrate.length === 0 ? (
          <div className="pa-registro-vuoto">
            <History size={32} />
            <p>{t('dashboard.call_screen.no_calls')}</p>
          </div>
        ) : (
          <ul className="pa-registro-voci">
            {mostrate.map((v) => {
              const voce = leggiVoceChiamata(v.text);
              const esito = voce?.esito || 'risposta';
              const testo = (testoVoceChiamata(v.text, t) || v.text || '').replace(/^\S+\s/u, '');
              const Icona = esito === 'persa' ? PhoneMissed : esito === 'rifiutata' ? PhoneOff : (v.isVideo ? Video : Phone);
              return (
                <li key={v.id} className="pa-registro-voce" data-esito={esito}>
                  <span className="pa-registro-icona" aria-hidden="true"><Icona size={18} /></span>
                  <span className="pa-registro-corpo">
                    <span className="pa-registro-nome">{v.otherUsername ? <Nome di={v.otherUsername} /> : t('dashboard.call_screen.contact')}</span>
                    <span className="pa-registro-esito">{testo}</span>
                  </span>
                  <span className="pa-registro-data">{data(v.createdAt)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
