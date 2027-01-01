// src/components/ForcedPasswordChangeScreen.jsx  [palacan-grafica1]
//
// Schermata BLOCCANTE dopo un accesso con la password provvisoria (force_password_change): finche' non si sceglie una password
// propria non si entra (App.jsx la mostra al posto di tutto il resto, e il server rifiuta quasi ogni altra richiesta).
// E' anche il benvenuto: saluta la persona e mostra grande il nome dell'azienda.
// passwordAttuale: quella provvisoria appena scritta all'accesso, tenuta solo in memoria da App.jsx, per non richiederla. Dopo
// un ricaricamento della pagina, o se il server la rifiuta, il campo compare.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useNomi } from './Nome';  // [palacan-nomiaz3]
import CampoSegreto from './CampoSegreto';  // [palacan-o1segreti] password, passphrase e codici: mai scritti nella pagina
import PasswordRequirementsChecklist, { isPasswordValid } from './PasswordRequirementsChecklist.jsx';
import { testoAccesso, misureNome } from './testiAccessoAzienda';
import { stileColore, useColoreAzienda } from '../utils/coloreAzienda';  // [palacan-colore1]
import ConsensoRegistrazione from './ConsensoRegistrazione';  // [palacan-consenso3]
import { CONSENSO_VUOTO, consensoCompleto } from './testiConsenso';
import './accessoAzienda.css';

export default function ForcedPasswordChangeScreen({ apiService, token, username, nome, nomeAzienda, passwordAttuale = '', onSuccess, onLogout }) {
  const { i18n } = useTranslation();
  const x = testoAccesso(i18n?.language);
  const colore = useColoreAzienda();
  const nomi = useNomi();  // [palacan-nomiaz3]
  const [nota] = useState(passwordAttuale);
  const [chiedi, setChiedi] = useState(!passwordAttuale);
  const [scritta, setScritta] = useState('');
  const [nuova, setNuova] = useState('');
  const [conferma, setConferma] = useState('');
  const [errore, setErrore] = useState('');
  const [invio, setInvio] = useState(false);
  const [consenso, setConsenso] = useState(CONSENSO_VUOTO);  // [palacan-consenso3] i Termini per le aziende li accetta ogni persona
  const [consensoManca, setConsensoManca] = useState(false);

  const attuale = chiedi ? scritta : nota;
  const uguale = attuale.length > 0 && attuale === nuova;
  const pronta = attuale.trim().length > 0 && isPasswordValid(nuova) && nuova === conferma && !uguale && !invio;
  const azienda = nomeAzienda || 'Palacans';
  const chi = nome || (username ? nomi(username) : '');

  const invia = async (e) => {
    e.preventDefault();
    if (!pronta) return;
    if (!consensoCompleto(consenso, true)) { setConsensoManca(true); return; }
    setInvio(true);
    setErrore('');
    try {
      await apiService.changePassword(attuale, nuova, token);
      onSuccess?.();
    } catch (err) {
      setChiedi(true);
      setErrore(err?.message || x.errore);
    } finally {
      setInvio(false);
    }
  };

  const segreto = { className: 'az-campo', disabled: invio, coloreOcchio: 'var(--az-tenue)', coloreAvviso: 'var(--az-tenue)', dimensioneOcchio: 44 };
  return (
    <main className="az-accesso" style={stileColore(colore)}>
      <form onSubmit={invia} className="az-pagina">
        <section className="az-insegna">
          <div className="az-testata"><span className="az-marchio">Palacans</span></div>
          <div>
            <p className="az-sopra">{x.benvenuto(chi)}</p>
            <h1 className="az-nome" style={misureNome(azienda)}>{azienda}</h1>
          </div>
        </section>
        <section className="az-modulo">
          <p className="az-spiega">{x.scegli}</p>
          <div className="az-campi">
            {chiedi && (
              <div>
                <label htmlFor="fpc-current" className="az-etichetta">{x.provvisoria}</label>
                <CampoSegreto {...segreto} id="fpc-current" valore={scritta} onCambia={setScritta} autoComplete="current-password" autoFocus={!nuova} />
              </div>
            )}
            <div>
              <label htmlFor="fpc-new" className="az-etichetta">{x.nuova}</label>
              <CampoSegreto {...segreto} id="fpc-new" valore={nuova} onCambia={setNuova} autoComplete="new-password" autoFocus={!chiedi} aria-invalid={uguale || undefined} />
            </div>
            <div>
              <label htmlFor="fpc-confirm" className="az-etichetta">{x.ripeti}</label>
              <CampoSegreto {...segreto} id="fpc-confirm" valore={conferma} onCambia={setConferma} autoComplete="new-password" aria-invalid={(conferma.length > 0 && conferma !== nuova) || undefined} />
            </div>
          </div>
          <div className="az-regole">
            <PasswordRequirementsChecklist password={nuova} confirmPassword={conferma.length > 0 ? conferma : null} />
          </div>
          <ConsensoRegistrazione azienda dipendente valore={consenso} onCambia={setConsenso} manca={consensoManca} disabled={invio} />
          {uguale && <p role="alert" className="az-errore">{x.uguale}</p>}
          {errore && <p role="alert" className="az-errore">{errore}</p>}
          <div className="az-azioni">
            <button type="submit" className="az-entra" disabled={!pronta}>
              <span>{invio ? x.attendi : x.entra}</span>
              {invio ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
            </button>
            {onLogout && <button type="button" className="az-link" onClick={onLogout} disabled={invio}>{x.esci}</button>}
          </div>
        </section>
      </form>
    </main>
  );
}
