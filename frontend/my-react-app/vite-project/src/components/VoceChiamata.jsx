// src/components/VoceChiamata.jsx  [palacan-chiamate5]
// Una chiamata dentro la chat: cos'e' successo VISTO DA CHI LEGGE, e il tasto per richiamare. Il messaggio cifrato resta
// quello di sempre (utils/registroChiamate.js): "persa" la scrive chi ha chiamato, "rifiutata" chi ha rifiutato.
import { useTranslation } from 'react-i18next';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Video } from 'lucide-react';
import { durataVoce } from '../utils/registroChiamate';
import './voceChiamata.css';

export default function VoceChiamata({ voce, mia, onRichiama }) {
  const { t } = useTranslation();
  const k = (n) => t(`dashboard.call_log.${n}`);
  const [testo, Icona, allarme] = {
    risposta: [durataVoce(voce.durata), voce.video ? Video : Phone, false],
    persa: mia ? [k('card_no_answer'), PhoneOutgoing, false] : [k('card_missed'), PhoneMissed, true],
    rifiutata: mia ? [k('card_you_declined'), PhoneIncoming, false] : [k('card_declined'), PhoneOff, false],
  }[voce.esito];
  return (
    <div className="vc" data-allarme={allarme ? 'si' : undefined}>
      <span className="vc-icona" aria-hidden="true"><Icona size={19} /></span>
      <span className="vc-testo"><strong>{k(voce.video ? 'card_video' : 'card_voice')}</strong><small>{testo}</small></span>
      {onRichiama && <button type="button" onClick={(e) => { e.stopPropagation(); onRichiama(voce.video); }}>{k('call_back')}</button>}
    </div>
  );
}
