// src/components/LicenzaScadutaScreen.jsx  [palacan-scadenza1]
//
// Schermata ferma quando la licenza dell'azienda e' scaduta o revocata (vedi utils/statoLicenza.js). Come il cambio
// password obbligatorio: niente Dashboard, solo il messaggio e "Esci". Non cancella niente dal dispositivo: rinnovata la
// licenza, si rientra e tutto e' com'era.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';

export default function LicenzaScadutaScreen({ blocco, onLogout }) {
  const { t, i18n } = useTranslation();
  const revocata = blocco?.code === 'licenza_revocata';
  const data = blocco?.scadenza ? new Date(`${blocco.scadenza}T12:00:00`).toLocaleDateString(i18n?.language || undefined) : '';
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="licenza-ferma-titolo"
      style={{
        position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24, background: '#0B0C11', color: '#E8E9F0',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ width: '100%', maxWidth: 440, padding: 28, borderRadius: 24, background: '#12131A', border: '1px solid rgba(20,184,166,0.25)' }}>
        <h1 id="licenza-ferma-titolo" style={{ margin: '0 0 12px', fontSize: 20, fontWeight: 600 }}>
          {revocata ? t('dashboard.admin_panel.license_revoked_title') : t('dashboard.admin_panel.license_expired_title')}
        </h1>
        <p style={{ margin: '0 0 24px', fontSize: 14, lineHeight: 1.6, color: '#B4B6C4' }}>
          {revocata
            ? t('dashboard.admin_panel.license_revoked_body')
            : t('dashboard.admin_panel.license_expired_body', { data, fuso: blocco?.fuso || '' })}
        </p>
        <button
          type="button"
          onClick={onLogout}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderRadius: 14, border: 'none',
            background: 'linear-gradient(135deg,#14B8A6 0%,#7F77DD 100%)', color: '#0B0C11', fontWeight: 600, cursor: 'pointer',
          }}
        >
          <LogOut size={16} />
          {t('dashboard.admin_panel.license_sign_out')}
        </button>
      </div>
    </div>
  );
}
