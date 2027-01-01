// src/admin/RepartiPersona.jsx  [palacan-persone1]
//
// Nella scheda di una persona: i reparti di cui fa parte, con Sposta e Togli accanto a ognuno, e Aggiungi. Le finestre e le
// richieste sono le stesse del dettaglio di un reparto (FinestraTogli.jsx).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Loader2, UserMinus, UserPlus } from 'lucide-react';
import Volto from '../components/Volto';
import { testoReparti } from '../components/testiReparti';
import { testoConNomi } from '../utils/nomiPersone';
import FinestraTogli from './FinestraTogli';
import { addEmployeeToDepartment, moveEmployeeToDepartment, removeEmployeeFromDepartment } from './adminApiService';
import { attivo, repartiDi } from './reparti';
import { T } from './theme';

const TASTO = `flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${T.border} ${T.elevated} ${T.textMuted} hover:opacity-90`;

export default function RepartiPersona({ authToken, persona, reparti, ricarica, notify }) {
  const { t, i18n } = useTranslation();
  const x = testoReparti(i18n?.language);
  const [finestra, setFinestra] = useState(null); // { reparto, sposta }
  const [nuovo, setNuovo] = useState('');
  const [inCorso, setInCorso] = useState(false);
  const suoi = repartiDi(reparti, persona.id);
  const altri = reparti.filter((r) => attivo(r) && !suoi.includes(r));
  const nome = (r) => r.name || t('admin.room_detail.default_room_name');

  const fai = async (richiesta, riuscita) => {
    setInCorso(true);
    try {
      await richiesta();
      setFinestra(null);
      setNuovo('');
      notify(riuscita, 'success');
      await ricarica();
    } catch (_) {
      notify(x.errore, 'error');
    } finally {
      setInCorso(false);
    }
  };

  return (
    <section className="mb-6" aria-labelledby="pa-suoi-reparti">
      <h3 id="pa-suoi-reparti" className={`mb-2 text-base font-semibold ${T.text}`}>{x.reparti}</h3>
      {suoi.length === 0 ? <p className={`mb-3 text-sm ${T.textMuted}`}>{x.nessunReparto}</p> : (
        <ul className="az-gruppo mb-3">
          {suoi.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" data-testid={`reparto-${r.id}`}>
              <Volto username={r.name || r.id} size={38} reparto />
              <b className={`min-w-[40%] flex-1 text-[16px] font-semibold ${T.text}`} style={{ overflowWrap: 'anywhere' }}>{nome(r)}</b>
              <span className="flex flex-wrap gap-2">
                {altri.length > 0 && (
                  <button type="button" disabled={inCorso} onClick={() => setFinestra({ reparto: r, sposta: true })} aria-label={`${x.sposta}: ${nome(r)}`} className={TASTO}>
                    <ArrowRightLeft size={13} aria-hidden="true" />{x.sposta}
                  </button>
                )}
                <button
                  type="button" disabled={inCorso} onClick={() => setFinestra({ reparto: r, sposta: false })} aria-label={`${x.togli}: ${nome(r)}`}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${T.dangerSoftBorder} ${T.dangerSoftBg} ${T.danger} hover:opacity-90`}
                >
                  <UserMinus size={13} aria-hidden="true" />{x.togliBreve}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {altri.length > 0 && (
        <div className="flex items-center gap-2">
          <select
            value={nuovo} disabled={inCorso} onChange={(e) => setNuovo(e.target.value)} aria-label={x.aggiungiA}
            className={`min-w-0 flex-1 rounded-lg border ${T.border} ${T.elevated} px-2 py-1.5 text-xs ${T.text} outline-none disabled:opacity-50`}
          >
            <option value="">{x.aggiungiA}</option>
            {altri.map((r) => <option key={r.id} value={r.id}>{nome(r)}</option>)}
          </select>
          <button
            type="button" disabled={!nuovo || inCorso} onClick={() => fai(() => addEmployeeToDepartment(nuovo, persona.username, authToken), x.aggiunto)}
            className={`flex items-center gap-1.5 rounded-lg border ${T.accentSoftBorder} ${T.accentSoftBg} ${T.accentText} px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 hover:opacity-90 disabled:opacity-50`}
          >
            {inCorso ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <UserPlus size={13} aria-hidden="true" />}{t('admin.room_detail.add_member_button')}
          </button>
        </div>
      )}
      {finestra && (
        <FinestraTogli
          nome={testoConNomi(persona.username)} reparto={nome(finestra.reparto)} inCorso={inCorso} onAnnulla={() => setFinestra(null)}
          destinazioni={finestra.sposta ? altri.map((r) => ({ id: r.id, name: nome(r) })) : null}
          onTogli={(storico, verso) => (finestra.sposta
            ? fai(() => moveEmployeeToDepartment(finestra.reparto.id, verso, persona.id, storico, authToken), x.spostato)
            : fai(() => removeEmployeeFromDepartment(finestra.reparto.id, persona.id, storico, authToken), storico ? x.fattoStorico : x.fatto))}
        />
      )}
    </section>
  );
}
