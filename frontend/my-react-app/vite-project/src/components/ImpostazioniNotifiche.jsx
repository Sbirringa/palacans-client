// src/components/ImpostazioniNotifiche.jsx  [palacan-push1]
// Interruttore "Notifiche" nel menu dell'account: una sveglia senza contenuto quando Palacans e' chiusa.
// Su iPhone/iPad fuori dalla schermata Home spiega come aggiungerla (e' l'unico modo in cui iOS le permette).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Share } from 'lucide-react';
import { statoNotifiche, attivaNotifiche, disattivaNotifiche, provaNotifica } from '../pushService';  // [palacan-notifiche3] prova
import { diagnostica } from '../utils/diagnostica';  // [palacan-ios1] perche' non si attivano: nel pannello ?debug=1
// [palacan-disp2] i 5 tocchi per il pannello di diagnostica sono passati al titolo "I miei dispositivi" (qui ogni tocco
// apriva o chiudeva il pannello delle notifiche): vedi DeviceManagementPanel.jsx.

export default function ImpostazioniNotifiche({ authToken }) {
  const { t } = useTranslation();
  const [stato, impostaStato] = useState(() => statoNotifiche());
  const [occupato, impostaOccupato] = useState(false);
  const [errore, impostaErrore] = useState('');
  const [esitoProva, impostaEsitoProva] = useState('');  // [palacan-notifiche3]
  const [provaInCorso, impostaProvaInCorso] = useState(false);

  // [palacan-notifiche3] notifica di prova: il server la manda dopo qualche secondo, il tempo di bloccare lo schermo
  const prova = async () => {
    if (provaInCorso) return;
    impostaProvaInCorso(true);
    impostaEsitoProva('');
    try {
      const r = await provaNotifica(authToken);
      impostaEsitoProva(r && r.esito === 'programmata'
        ? t('dashboard.account_menu.notifications_test_sent', { secondi: r.tra_secondi || 8 })
        : t('dashboard.account_menu.notifications_test_missing'));
      diagnostica(`[DIAG] notifiche: prova ${r && r.esito ? r.esito : 'senza risposta'}`);
    } catch (e) {
      impostaEsitoProva(`${t('dashboard.account_menu.notifications_error')} (${String((e && e.message) || 'errore').slice(0, 40)})`);
    } finally {
      impostaProvaInCorso(false);
    }
  };

  const acceso = stato === 'attive';
  const bloccato = stato === 'serve-home' || stato === 'non-supportate' || stato === 'negate';
  const nota = {
    'serve-home': null,
    'non-supportate': t('dashboard.account_menu.notifications_unsupported'),
    negate: t('dashboard.account_menu.notifications_denied'),
    attive: t('dashboard.account_menu.notifications_hint'),
    spente: t('dashboard.account_menu.notifications_hint'),
  }[stato];

  const cambia = async () => {
    if (occupato || bloccato) return;
    impostaOccupato(true);
    impostaErrore('');
    try {
      impostaStato(acceso ? await disattivaNotifiche(authToken) : await attivaNotifiche(authToken));
    } catch (e) {
      diagnostica(`[DIAG] notifiche: attivazione non riuscita (${String((e && (e.name || '')) + ' ' + ((e && e.message) || e)).slice(0, 160)})`);  // [palacan-ios1]
      impostaErrore(String(e && e.message) === 'push-non-configurate'
        ? t('dashboard.account_menu.notifications_unavailable')
        : `${t('dashboard.account_menu.notifications_error')} (${String((e && (e.name || e.message)) || 'errore').slice(0, 40)})`);  // [palacan-errori1] il motivo tecnico
      impostaStato(statoNotifiche());
    } finally {
      impostaOccupato(false);
    }
  };

  return (
    <div className="pa-suoni" data-notifiche={stato}>
      <p className="pa-suoni-titolo">{t('dashboard.account_menu.notifications_title')}</p>
      <button
        type="button"
        role="switch"
        aria-checked={acceso}
        aria-disabled={bloccato || occupato || undefined}
        disabled={bloccato || occupato}
        onClick={cambia}
        className="pa-suoni-riga"
      >
        <span className="pa-suoni-icona" aria-hidden="true"><Bell size={17} /></span>
        <span className="pa-suoni-testo">
          <span className="pa-suoni-etichetta">{t('dashboard.account_menu.notifications')}</span>
          {nota ? <span className="pa-suoni-nota">{nota}</span> : null}
          {errore ? <span className="pa-suoni-nota" role="alert">{errore}</span> : null}
        </span>
        <span className="pa-suoni-levetta" data-acceso={acceso ? 'si' : 'no'} aria-hidden="true"><span /></span>
      </button>
      {acceso ? (  /* [palacan-notifiche3] */
        <div className="pa-suoni-nota pa-notifiche-prova">
          <button type="button" onClick={prova} disabled={provaInCorso} className="underline underline-offset-2">
            {t('dashboard.account_menu.notifications_test')}
          </button>
          {esitoProva ? <span role="status"> {esitoProva}</span> : null}
        </div>
      ) : null}
      {stato === 'serve-home' ? (
        <div className="pa-suoni-nota pa-notifiche-guida" data-guida-home="si">
          <p>{t('dashboard.account_menu.notifications_ios_intro')}</p>
          <ol>
            <li>
              {t('dashboard.account_menu.notifications_ios_step1')}{' '}
              <Share size={13} aria-hidden="true" />
            </li>
            <li>{t('dashboard.account_menu.notifications_ios_step2')}</li>
            <li>{t('dashboard.account_menu.notifications_ios_step3')}</li>
          </ol>
        </div>
      ) : null}
    </div>
  );
}
