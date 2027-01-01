// src/components/WorkspaceActivationWizard.jsx  [palacan-grafica1]
//
// Accesso e attivazione dell'azienda, a schermo intero: il nome dell'azienda si scrive grande nel riquadro colorato, il resto
// sotto. Solo aspetto: dati, invio ed errori arrivano dal genitore (App.jsx). Stile in accessoAzienda.css.
import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { SCHEMA_NOME_UTENTE_HTML } from '../utils/nomeUtente';  // [palacan-dic7]
import CampoSegreto from './CampoSegreto';  // [palacan-o1segreti] password, passphrase e codici: mai scritti nella pagina
import PasswordRequirementsChecklist, { isPasswordValid } from './PasswordRequirementsChecklist';  // [palacan-password2]
import { X, Loader2, ArrowRight } from 'lucide-react';
import ConsensoRegistrazione from './ConsensoRegistrazione';  // [palacan-consenso2]
import { CONSENSO_VUOTO, consensoCompleto } from './testiConsenso';
import { testoAccesso, misureNome } from './testiAccessoAzienda';
import { stileColore, useColoreAzienda, COLORE_INIZIALE } from '../utils/coloreAzienda';
import './accessoAzienda.css';

export default function WorkspaceActivationWizard({
  isActivationMode,
  onSwitchToActivation,
  onPasswordDimenticata,  // [palacan-nomiaz2]
  companyName,
  setCompanyName,
  enterpriseUsername,
  setEnterpriseUsername,
  enterprisePassword,
  setEnterprisePassword,
  licenseToken,
  setLicenseToken,
  onSubmit,
  onClose,
  enterpriseError,
  loading,
  isOlmReady,
}) {
  const { t, i18n } = useTranslation();
  const ultimoColore = useColoreAzienda();  // [palacan-colore1] accesso: quello dell'azienda gia' vista su questo dispositivo
  const x = testoAccesso(i18n?.language);
  // [palacan-password2] attivazione: la password dell'amministratore va confermata e rispetta le regole (prima un solo
  // campo, nessuna regola mostrata). Il pulsante e Invio seguono le stesse regole.
  const [confermaPassword, setConfermaPassword] = React.useState('');
  const passwordPronta = !isActivationMode || (isPasswordValid(enterprisePassword) && enterprisePassword === confermaPassword);
  const [consenso, setConsenso] = React.useState(CONSENSO_VUOTO);
  const [consensoManca, setConsensoManca] = React.useState(false);
  React.useEffect(() => { setConsenso(CONSENSO_VUOTO); setConsensoManca(false); }, [isActivationMode]);
  const invia = (e) => {
    if (!passwordPronta) {
      if (e?.preventDefault) e.preventDefault();
      return;
    }
    // [palacan-consenso2] chi attiva accetta i Termini a nome dell'azienda; il pulsante resta attivo e dice cosa manca
    if (isActivationMode && !consensoCompleto(consenso, true)) {
      if (e?.preventDefault) e.preventDefault();
      setConsensoManca(true);
      return;
    }
    onSubmit(e);
  };
  const submitLabel = loading
    ? isActivationMode ? t('workspace.submit_activating') : t('workspace.submit_logging_in')
    : isActivationMode ? t('workspace.title_activate') : t('workspace.title_login');
  const riuscito = String(enterpriseError || '').trim().startsWith('\u2705');

  // Esc chiude, come la X (mai durante l'invio)
  React.useEffect(() => {
    const tasto = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', tasto);
    return () => window.removeEventListener('keydown', tasto);
  }, [loading, onClose]);

  // la pagina sotto non scorre finche' questa schermata e' aperta
  React.useEffect(() => {
    const radice = document.documentElement;
    const prima = [radice.style.overflow, radice.style.scrollbarGutter];
    radice.style.overflow = 'hidden';
    radice.style.scrollbarGutter = 'auto';  // niente striscia della barra di scorrimento a destra
    return () => { [radice.style.overflow, radice.style.scrollbarGutter] = prima; };
  }, []);

  const segreto = { className: 'az-campo', disabled: loading, coloreOcchio: 'var(--az-tenue)', coloreAvviso: 'var(--az-tenue)', dimensioneOcchio: 44 };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="az-accesso"
      style={stileColore(isActivationMode ? COLORE_INIZIALE : ultimoColore)}
      role="dialog"
      aria-modal="true"
      aria-label={isActivationMode ? t('workspace.title_activate') : t('workspace.title_login')}
    >
      <form onSubmit={invia /* [palacan-password2] */} className="az-pagina">
        <section className="az-insegna">
          <div className="az-testata">
            <span className="az-marchio">Palacans</span>
            <button type="button" className="az-chiudi" onClick={onClose} disabled={loading} aria-label={t('workspace.close')}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div>
            <label htmlFor="workspace-company" className="az-sopra">{t('workspace.company_label')}</label>
            <input
              id="workspace-company"
              type="text"
              className="az-campo-nome"
              style={misureNome(companyName || t('workspace.company_placeholder'))}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={t('workspace.company_placeholder')}
              autoComplete="organization"
              autoFocus
              disabled={loading}
            />
          </div>
        </section>

        <section className="az-modulo">
          <p className="az-spiega">{isActivationMode ? x.server : x.accesso}</p>
          <div className="az-campi">
            {isActivationMode && (
              <div>
                <label htmlFor="workspace-license" className="az-etichetta">{t('workspace.license_label')}</label>
                <input
                  id="workspace-license" type="text" className="az-campo"
                  value={licenseToken} onChange={(e) => setLicenseToken(e.target.value)}
                  autoComplete="off" spellCheck={false} disabled={loading}
                />
              </div>
            )}
            <div>
              <label htmlFor="workspace-username" className="az-etichetta">{t('workspace.username_label')}</label>
              <input
                id="workspace-username"
                type="text"
                className="az-campo"
                value={enterpriseUsername}
                onChange={(e) => setEnterpriseUsername(isActivationMode ? e.target.value.toLowerCase() : e.target.value)}
                pattern={isActivationMode ? SCHEMA_NOME_UTENTE_HTML : undefined /* [palacan-dic7] attivazione = nome NUOVO dell'amministratore */}
                title={isActivationMode ? t('account.username_rules') : undefined}
                autoComplete="username" autoCapitalize="none" spellCheck={false}
                disabled={loading}
              />
            </div>
            <div>
              <label htmlFor="workspace-password" className="az-etichetta">{t('workspace.password_label')}</label>
              <CampoSegreto
                {...segreto}
                id="workspace-password"
                valore={enterprisePassword}
                onCambia={setEnterprisePassword /* [palacan-o1segreti] */}
                autoComplete={isActivationMode ? 'new-password' : 'current-password'}
              />
            </div>
            {/* [palacan-password2] conferma e requisiti, solo quando si attiva l'azienda */}
            {isActivationMode && (
              <div>
                <label htmlFor="workspace-password-confirm" className="az-etichetta">{t('account.confirm_password_label')}</label>
                <CampoSegreto
                  {...segreto}
                  id="workspace-password-confirm"
                  valore={confermaPassword}
                  onCambia={setConfermaPassword}
                  autoComplete="new-password"
                />
              </div>
            )}
          </div>
          {isActivationMode && (
            <div className="az-regole">
              <PasswordRequirementsChecklist password={enterprisePassword} confirmPassword={confermaPassword} />
            </div>
          )}

          {isActivationMode && <ConsensoRegistrazione azienda valore={consenso} onCambia={setConsenso} manca={consensoManca} disabled={loading} />}

          {enterpriseError && <p role={riuscito ? 'status' : 'alert'} className={`az-errore${riuscito ? ' az-riuscito' : ''}`}>{enterpriseError}</p>}

          <div className="az-azioni">
            <button type="submit" className="az-entra" disabled={loading || !isOlmReady || !passwordPronta /* [palacan-password2] */}>
              <span>{submitLabel}</span>
              {loading ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
            </button>
            {!isActivationMode && onPasswordDimenticata && (  /* [palacan-nomiaz2] prima si trovava solo nell'accesso personale */
              <button type="button" className="az-link" onClick={onPasswordDimenticata} disabled={loading}>{t('account.forgot_password')}</button>
            )}
            {!isActivationMode && onSwitchToActivation && (
              <button type="button" className="az-link" onClick={onSwitchToActivation} disabled={loading}>{t('workspace.title_activate')}</button>
            )}
            <button type="button" className="az-link" onClick={onClose} disabled={loading}>{t('workspace.cancel')}</button>
            {!isOlmReady && (
              <span className="az-prepara" role="status"><Loader2 size={14} className="animate-spin" aria-hidden="true" />{t('workspace.preparing')}…</span>
            )}
          </div>
        </section>
      </form>
    </motion.div>
  );
}
