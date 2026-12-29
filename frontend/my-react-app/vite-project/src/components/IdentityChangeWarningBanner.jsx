import { useState, useEffect, useCallback } from 'react';
import { useNomi } from './Nome';  // [palacan-nomiaz3]
import { useTranslation } from 'react-i18next';
import { Info, ShieldAlert, ShieldCheck } from 'lucide-react';  // [palacan-vel2] avviso discreto, non piu' il triangolo arancione
import { getPeerIdentityChangeWarning, acknowledgePeerIdentityChange } from '../olmService';
import { contaNonFirmati, EVENTO_NON_FIRMATI } from '../utils/dispositiviNonFirmati';  // [palacan-l4c3]
import { serveControllo, controllaDispositivoNuovo, ATTESE_CONTROLLO_MS } from '../utils/avvisoIdentita';  // [palacan-vel2]

/**
 * Banner "l'identita' di questo contatto e' cambiata" (TOFU/Safety
 * Number, stile Signal). Componente AUTONOMO - riceve solo username
 * (utente locale) e peerUsername (con chi sta chattando), legge da
 * solo lo stato del cambiamento gia' rilevato da savePeerIdentityKey.
 * Non renderizza nulla se non c'e' nessun avviso attivo (return null).
 *
 * [palacan-l4a] Se il contatto era VERIFICATO (numero di sicurezza confermato) l'avviso e' rosso e l'invio nella
 * chat 1:1 resta bloccato finche' non si conferma (come Signal): una chiave mai vista di un contatto verificato e'
 * esattamente cio' che un attacco produrrebbe. Il banner compare subito, anche a chat aperta
 * (evento "palacan:identita-cambiata").
 *
 * [palacan-l4c3] Sotto, se il contatto ha dispositivi NON firmati dalla sua chiave principale: quanti sono e che non
 * ricevono i messaggi finche' lui non li approva (firma incrociata).
 *
 * [palacan-vel2] Come Signal e Matrix, niente piu' banner arancione che spaventa:
 *   - dispositivo nuovo FIRMATO dalla chiave principale gia' nota del contatto (telefono nuovo, ripristino dal
 *     backup): non e' un cambio d'identita', l'avviso si chiude da solo e non si vede nulla (utils/avvisoIdentita.js);
 *   - negli altri casi una riga di sistema discreta, al centro: "Il numero di sicurezza con X e' cambiato" con
 *     "Verifica" (apre il numero di sicurezza) e "OK";
 *   - rosso e invio bloccato SOLO per i contatti verificati, come prima.
 * authToken serve al controllo della firma; onVerifica (facoltativo) apre il pannello del numero di sicurezza.
 */
export default function IdentityChangeWarningBanner({ username, peerUsername, authToken, onVerifica }) {
  const nomi = useNomi();  // [palacan-nomiaz3]
  const { t } = useTranslation();
  const [warning, setWarning] = useState(null);
  const [inVerifica, setInVerifica] = useState(false);  // [palacan-vel2] primo controllo della firma in corso: non si mostra nulla
  const [nonFirmati, setNonFirmati] = useState(0);  // [palacan-l4c3]

  const checkWarning = useCallback(() => {
    if (!username || !peerUsername) {
      setWarning(null);
      setInVerifica(false);
      return;
    }
    const avviso = getPeerIdentityChangeWarning(username, peerUsername);
    setWarning(avviso);
    setInVerifica(Boolean(avviso && authToken && serveControllo(avviso)));  // [palacan-vel2]
  }, [username, peerUsername, authToken]);

  useEffect(() => {
    checkWarning();
  }, [checkWarning]);

  // [palacan-l4a] chiave cambiata mentre la chat e' aperta: il banner compare subito
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const aggiorna = () => checkWarning();
    window.addEventListener('palacan:identita-cambiata', aggiorna);
    return () => window.removeEventListener('palacan:identita-cambiata', aggiorna);
  }, [checkWarning]);

  // [palacan-vel2] dispositivo nuovo di un contatto con chiave principale nota: si controlla la firma (subito, poi dopo
  // 4, 15 e 45 secondi: il dispositivo nuovo si firma da solo poco dopo l'accesso). Firmato: l'avviso sparisce.
  const chiaveControllo = warning && authToken && serveControllo(warning)
    ? `${warning.newKey}|${warning.changedAt || ''}`
    : '';
  useEffect(() => {
    if (!chiaveControllo) return undefined;
    let fermo = false;
    let timer = null;
    let tentativo = 0;
    // mai nascosto a lungo: se il server non risponde, dopo 6 secondi l'avviso si mostra comunque
    const limite = setTimeout(() => { if (!fermo) setInVerifica(false); }, 6000);
    const prova = async () => {
      timer = null;
      let esito = 'riprova';
      try {
        esito = await controllaDispositivoNuovo({ io: username, peer: peerUsername, token: authToken });
      } catch (_) {
        esito = 'riprova';
      }
      if (fermo) return;
      if (esito === 'chiuso' || esito === 'nessuno') {
        setWarning(null);
        setInVerifica(false);
        return;
      }
      setInVerifica(false);
      if (esito !== 'riprova') return;
      tentativo += 1;
      if (tentativo < ATTESE_CONTROLLO_MS.length) timer = setTimeout(prova, ATTESE_CONTROLLO_MS[tentativo]);
    };
    timer = setTimeout(prova, ATTESE_CONTROLLO_MS[0]);
    return () => {
      fermo = true;
      clearTimeout(limite);
      if (timer) clearTimeout(timer);
    };
  }, [chiaveControllo, username, peerUsername, authToken]);

  // [palacan-l4c3] dispositivi del contatto esclusi perche' non firmati dalla sua chiave principale
  useEffect(() => {
    const conta = () => setNonFirmati(username && peerUsername ? contaNonFirmati(username, peerUsername) : 0);
    conta();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener(EVENTO_NON_FIRMATI, conta);
    return () => window.removeEventListener(EVENTO_NON_FIRMATI, conta);
  }, [username, peerUsername]);

  // [palacan-vel2] informazione, non allarme: stessa riga discreta
  const avvisoNonFirmati = nonFirmati > 0 ? (
    <div className="identity-unsigned-devices flex justify-center px-3 py-1.5">
      <div className="inline-flex max-w-full items-start gap-2 rounded-2xl border border-black/5 bg-black/[0.04] px-3 py-1 text-xs text-neutral-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300">
        <Info size={13} className="mt-0.5 shrink-0 opacity-70" aria-hidden="true" />
        <span className="min-w-0">
          {t('dashboard.chat_layout.unsigned_devices', {
            peer: nomi(peerUsername),
            count: nonFirmati,
            defaultValue: `${nonFirmati} dispositivi di ${nomi(peerUsername)} non sono firmati dalla sua chiave principale: non ricevono i tuoi messaggi finché non li approva.`,
          })}
        </span>
      </div>
    </div>
  ) : null;

  const handleAcknowledge = () => {
    acknowledgePeerIdentityChange(username, peerUsername);
    setWarning(null);
  };

  if (!warning || inVerifica) return avvisoNonFirmati;  // [palacan-vel2] durante il primo controllo della firma: niente

  if (warning.verificato) {
    return (
      <>
      <div className="identity-change-warning-banner identity-change-warning-banner--verificato flex items-start gap-2 border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200">
        <ShieldAlert size={18} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="font-medium">
            {t('dashboard.chat_layout.identity_changed_verified_title', { peer: nomi(peerUsername), defaultValue: `Hai verificato ${nomi(peerUsername)}, ma ora usa una chiave mai vista` })}
          </p>
          <p className="text-xs opacity-80">
            {t('dashboard.chat_layout.identity_changed_verified_body', 'Invio bloccato. Può essere un dispositivo nuovo o una reinstallazione, oppure qualcuno che si mette in mezzo. Confronta di nuovo il numero di sicurezza, di persona o per telefono, prima di sbloccare.')}
          </p>
        </div>
        {onVerifica ? (
          <button
            type="button"
            onClick={onVerifica}
            className="shrink-0 rounded-lg border border-red-600/40 px-2 py-1 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            {t('dashboard.chat_layout.identity_changed_verify', 'Verifica')}
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleAcknowledge}
          className="shrink-0 rounded-lg border border-red-600/40 px-2 py-1 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
        >
          {t('dashboard.chat_layout.identity_changed_unlock', 'Ho capito, sblocca')}
        </button>
      </div>
      {avvisoNonFirmati}
      </>
    );
  }

  // [palacan-vel2] riga di sistema discreta al centro della chat (come Signal: "Il numero di sicurezza e' cambiato")
  return (
    <>
    <div className="identity-change-warning-banner identity-change-notice flex justify-center px-3 py-2" role="status">
      <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-black/5 bg-black/[0.04] px-3 py-1 text-xs text-neutral-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300">
        <ShieldCheck size={13} className="shrink-0 opacity-70" aria-hidden="true" />
        <span className="min-w-0">
          {t('dashboard.chat_layout.identity_changed_soft', { peer: nomi(peerUsername), defaultValue: `Il numero di sicurezza con ${nomi(peerUsername)} è cambiato, forse per un nuovo dispositivo.` })}
        </span>
        {onVerifica ? (
          <button
            type="button"
            onClick={onVerifica}
            className="shrink-0 font-semibold underline-offset-2 hover:underline"
          >
            {t('dashboard.chat_layout.identity_changed_verify', 'Verifica')}
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleAcknowledge}
          className="shrink-0 rounded-full px-1.5 font-medium opacity-70 hover:opacity-100"
        >
          {t('dashboard.chat_layout.identity_changed_ok', 'OK')}
        </button>
      </div>
    </div>
    {avvisoNonFirmati}
    </>
  );
}
