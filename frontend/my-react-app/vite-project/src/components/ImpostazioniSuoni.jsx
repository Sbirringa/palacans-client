// src/components/ImpostazioniSuoni.jsx  [palacan-suoni1]
// Interruttori "Suoni dei messaggi" e "Vibrazione" nel menu dell'account (salvati sul dispositivo).
import { useTranslation } from 'react-i18next';
import { Volume2, Vibrate } from 'lucide-react';
import { usaPreferenzeSuoni, vibrazioneDisponibile, suonaMessaggio } from '../utils/suoniMessaggi';

function Interruttore({ icona: Icona, etichetta, nota, acceso, disabilitato, onCambia }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={acceso}
      aria-disabled={disabilitato || undefined}
      disabled={disabilitato}
      onClick={() => onCambia(!acceso)}
      className="pa-suoni-riga"
    >
      <span className="pa-suoni-icona" aria-hidden="true"><Icona size={17} /></span>
      <span className="pa-suoni-testo">
        <span className="pa-suoni-etichetta">{etichetta}</span>
        {nota ? <span className="pa-suoni-nota">{nota}</span> : null}
      </span>
      <span className="pa-suoni-levetta" data-acceso={acceso ? 'si' : 'no'} aria-hidden="true"><span /></span>
    </button>
  );
}

export default function ImpostazioniSuoni() {
  const { t } = useTranslation();
  const [p, imposta] = usaPreferenzeSuoni();
  const vibra = vibrazioneDisponibile();
  return (
    <div className="pa-suoni">
      <p className="pa-suoni-titolo">{t('dashboard.account_menu.sounds_title')}</p>
      <Interruttore
        icona={Volume2}
        etichetta={t('dashboard.account_menu.sounds_messages')}
        nota={t('dashboard.account_menu.sounds_hint')}
        acceso={p.suoni}
        onCambia={(v) => {
          imposta({ suoni: v });
          if (v) suonaMessaggio('arrivo', { preferenze: { suoni: true, vibrazione: false } });  // prova del suono
        }}
      />
      <Interruttore
        icona={Vibrate}
        etichetta={t('dashboard.account_menu.vibration')}
        nota={vibra ? null : t('dashboard.account_menu.vibration_unsupported')}
        acceso={Boolean(p.vibrazione && vibra)}
        disabilitato={!vibra}
        onCambia={(v) => imposta({ vibrazione: v })}
      />
    </div>
  );
}
