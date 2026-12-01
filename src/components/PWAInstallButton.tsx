import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { canNativeInstall, isInstalled, isIOS, isAndroid, promptInstall } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="mu" style={{ color: 'var(--fe)', fontWeight: 600 }}>
        ✓ محبة ist bereits als App installiert und offline nutzbar.
      </div>
    );
  }

  const handleClick = async () => {
    if (canNativeInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        className={compact ? 'hifz-btn sm' : 'hifz-btn pri'}
        onClick={handleClick}
        title="محبة als App auf Android, iPhone, iPad oder PC installieren"
      >
        {compact ? 'App installieren' : 'Als App installieren (Android / iOS / PC)'}
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="App installieren"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.52)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setShowGuide(false)}
        >
          <div
            className="box"
            style={{
              maxWidth: 440,
              width: '100%',
              margin: 0,
              boxShadow: '0 12px 36px rgba(0,0,0,0.28)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="box-hd">
              <span>محبة als App installieren</span>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => setShowGuide(false)}
              >
                ×
              </button>
            </div>

            {isIOS ? (
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  So installierst du <b>محبة</b> kostenlos auf deinem <b>iPhone oder iPad</b>:
                </p>
                <ol style={{ margin: '0 0 10px', paddingLeft: 20 }}>
                  <li>Öffne diese Seite in <b>Safari</b>.</li>
                  <li>Tippe unten (oder oben) auf das <b>Teilen-Symbol</b> (Quadrat mit Pfeil nach oben).</li>
                  <li>Scrolle nach unten und tippe auf <b>„Zum Home-Bildschirm“</b>.</li>
                  <li>Tippe oben rechts auf <b>„Hinzufügen“</b>.</li>
                </ol>
              </div>
            ) : isAndroid ? (
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  So installierst du <b>محبة</b> kostenlos auf deinem <b>Android-Smartphone oder Tablet</b>:
                </p>
                <ol style={{ margin: '0 0 10px', paddingLeft: 20 }}>
                  <li>Öffne diese App in <b>Google Chrome</b> (oder Samsung Internet / Edge).</li>
                  <li>Tippe oben rechts auf das <b>Menü (⋮)</b>.</li>
                  <li>Wähle <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.</li>
                  <li>Bestätige mit <b>„Installieren“</b> – danach startet محبة wie eine echte Android-App im Vollbild.</li>
                </ol>
              </div>
            ) : (
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  <b>محبة</b> lässt sich kostenlos als eigenständige App auf allen Geräten installieren:
                </p>
                <ul style={{ margin: '0 0 10px', paddingLeft: 18 }}>
                  <li>
                    <b>Android (Chrome):</b> Menü (⋮) → <b>„App installieren“</b>
                  </li>
                  <li>
                    <b>iPhone / iPad (Safari):</b> Teilen-Symbol → <b>„Zum Home-Bildschirm“</b>
                  </li>
                  <li>
                    <b>PC / Mac (Chrome / Edge):</b> Rechts in der Adressleiste auf das <b>Installieren-Symbol</b> klicken
                  </li>
                </ul>
              </div>
            )}

            <div className="mu" style={{ marginBottom: 10 }}>
              Der gesamte 604-Seiten-Mushaf, deine PDFs und dein Lernstand werden lokal
              gespeichert und funktionieren auch ohne Internetverbindung.
            </div>

            <button
              type="button"
              className="hifz-btn pri sm"
              style={{ width: '100%' }}
              onClick={() => setShowGuide(false)}
            >
              Verstanden
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        bottom: 66,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 45,
        background: 'var(--card)',
        color: 'var(--fg)',
        border: '1px solid var(--wa)',
        borderRadius: 10,
        padding: '6px 12px',
        fontSize: 12.5,
        boxShadow: '0 4px 14px rgba(0,0,0,0.18)',
        maxWidth: '92vw',
        textAlign: 'center',
      }}
    >
      Offline-Modus aktiv – Mushaf, lokale PDFs & Lernstand sind verfügbar.
    </div>
  );
};
