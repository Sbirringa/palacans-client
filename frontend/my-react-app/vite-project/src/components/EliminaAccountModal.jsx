// src/components/EliminaAccountModal.jsx  [palacan-dic21]
//
// "Elimina account" (solo account personali), in due passi per non farlo per sbaglio:
//   1. cosa viene cancellato e cosa resta;
//   2. nome utente + password; il pulsante rosso si attiva solo quando il nome scritto e' il proprio.
// Il server ricontrolla tutto (POST /auth/elimina-account). Se va bene, onEliminato() pulisce il dispositivo e torna
// alla home (App.jsx, performLogout con accountEliminato). Password sbagliata = 403, mai 401: non fa uscire.
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2, Trash2, X } from 'lucide-react';
import * as apiService from '../apiService';
import { useTestiEliminaAccount, nomeConfermato, messaggioErrore } from './testiEliminaAccount';
import CampoSegreto from './CampoSegreto';  // [palacan-o1segreti] password, passphrase e codici: mai scritti nella pagina

const EASE = [0.4, 0, 0.2, 1];
const CAMPO = 'w-full rounded-xl border border-[#DCE6E6] bg-[#FFFFFF] px-4 py-3 text-sm text-[#122023] outline-none transition-colors duration-150 focus:border-[#C2410C]/50 disabled:cursor-not-allowed disabled:opacity-60';

export default function EliminaAccountModal({ authToken, username, onClose, onEliminato }) {
  const t = useTestiEliminaAccount();
  const [passo, setPasso] = useState(1);
  const [nome, setNome] = useState('');
  const [password, setPassword] = useState('');
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    const tasto = (e) => { if (e.key === 'Escape' && !inCorso) onClose(); };
    document.addEventListener('keydown', tasto);
    return () => document.removeEventListener('keydown', tasto);
  }, [onClose, inCorso]);

  const pronto = nomeConfermato(nome, username) && password.length > 0 && !inCorso;

  const elimina = async (e) => {
    e.preventDefault();
    if (!pronto) return;
    setInCorso(true);
    setErrore('');
    try {
      await apiService.eliminaAccount(password, nome.trim(), authToken);
      setPassword('');
      await onEliminato();  // pulisce il dispositivo e ricarica la pagina
    } catch (err) {
      setErrore(messaggioErrore(err, t));
      setInCorso(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: EASE }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 px-4 backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !inCorso) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="elimina-account-titolo"
    >
      <motion.div
        initial={{ y: 12, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 12, opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.18, ease: EASE }}
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#DCE6E6] bg-[#F7FBFB] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E3ECEC] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCE9E0] text-[#C2410C]">
              <Trash2 size={18} />
            </span>
            <h3 id="elimina-account-titolo" className="text-base font-semibold text-[#122023]">{t.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={inCorso}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8CA0A2] transition-colors duration-150 hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t.cancel}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {passo === 1 ? (
          <div className="space-y-4 px-5 py-5 text-sm text-[#122023]">
            <p className="font-medium text-[#C2410C]">{t.intro}</p>
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5C6D6F]">{t.deletedTitle}</p>
              <ul className="list-disc space-y-1 pl-5 text-[#122023]">
                {t.deleted.map((voce) => <li key={voce}>{voce}</li>)}
              </ul>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5C6D6F]">{t.staysTitle}</p>
              <ul className="list-disc space-y-1 pl-5 text-[#5C6D6F]">
                {t.stays.map((voce) => <li key={voce}>{voce}</li>)}
              </ul>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-[#DCE6E6] px-4 py-3 text-sm font-medium text-[#122023] transition-colors duration-150 hover:bg-black/5">
                {t.cancel}
              </button>
              <button type="button" onClick={() => setPasso(2)} className="flex-1 rounded-xl bg-[#C2410C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#9A3412]">
                {t.next}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={elimina} className="space-y-4 px-5 py-5">
            {/* [palacan-o1segreti] nome utente nascosto accanto alla password: il gestore di password sa di quale account si tratta */}
            <input type="text" name="username" autoComplete="username" value={username || ''} readOnly hidden aria-hidden="true" tabIndex={-1} />
            <div>
              <label htmlFor="elimina-account-nome" className="mb-2 block text-sm font-medium text-[#122023]">
                {t.nameLabel}: <span className="font-mono">{username}</span>
              </label>
              <input
                id="elimina-account-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={inCorso}
                className={CAMPO}
              />
            </div>
            <div>
              <label htmlFor="elimina-account-password" className="mb-2 block text-sm font-medium text-[#122023]">{t.passwordLabel}</label>
              <CampoSegreto
                id="elimina-account-password"
                valore={password}
                onCambia={setPassword /* [palacan-o1segreti] */}
                autoComplete="current-password"
                disabled={inCorso}
                className={CAMPO}
                coloreOcchio="#5C6D6F"
                coloreAvviso="#B45309"
              />
            </div>

            {errore && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#C2410C]/25 bg-[#FCE9E0] px-4 py-3 text-sm text-[#C2410C]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errore}</span>
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={inCorso} className="flex-1 rounded-xl border border-[#DCE6E6] px-4 py-3 text-sm font-medium text-[#122023] transition-colors duration-150 hover:bg-black/5 disabled:opacity-50">
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={!pronto}
                className="inline-flex flex-[1.6] items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#9A3412] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {inCorso ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                <span>{inCorso ? t.deleting : t.confirm}</span>
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
