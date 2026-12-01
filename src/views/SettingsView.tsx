import React, { useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAuth } from '../context/AuthContext';
import { useHifz } from '../context/HifzContext';
import {
  ARABIC_FONTS,
  COLOR_LABELS,
  THEME_PRESETS,
  UI_FONTS,
} from '../data/staticContent';

export const SettingsView: React.FC = () => {
  const { user, authLoading, authError, signInWithGoogle, logout } = useAuth();
  const {
    cfg,
    updateCfg,
    previewMode,
    togglePreviewMode,
    exportBackupJson,
    importBackupJson,
    setBanner,
  } = useHifz();

  const [mahdiUrl, setMahdiUrl] = useState(
    cfg.reciterSources?.['Mahdi Ash-Shishani']?.baseUrl || ''
  );

  const recNames = Object.keys(cfg.reciterSources || {});
  const presetKeys = ['auto', ...Object.keys(THEME_PRESETS)];

  return (
    <div>
      {/* Account Sync */}
      <h3 className="hifz-h3">Konto & geräteübergreifende Synchronisierung</h3>
      <div className="box">
        {authLoading ? (
          <div className="mu">Kontostatus wird geprüft…</div>
        ) : user ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <b>Angemeldet als {user.email || user.displayName}</b>
              <div className="mu">
                Dein Hifz-Fortschritt, Lernplan, PDF-Lektionen, Vokabeln und Übungen werden
                automatisch geräteübergreifend synchronisiert und zusätzlich offline auf diesem
                Gerät zwischengespeichert.
              </div>
            </div>
            <button className="hifz-btn sm" onClick={logout}>
              Abmelden
            </button>
          </div>
        ) : (
          <div>
            <div className="mu" style={{ marginBottom: 8 }}>
              Melde dich mit deinem Google-Konto an, um deinen Lernstand automatisch zwischen
              iPhone, iPad und PC zu synchronisieren. Ohne Anmeldung bleibt alles lokal auf
              diesem Gerät gespeichert.
            </div>
            <button className="hifz-btn pri" onClick={signInWithGoogle}>
              Mit Google anmelden
            </button>
            {authError && (
              <div style={{ color: 'var(--er)', fontSize: 13, marginTop: 6 }}>
                {authError}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cross-Platform App Installation */}
      <h3 className="hifz-h3">App auf Android, iPhone, iPad & PC installieren</h3>
      <div className="box">
        <div className="mu" style={{ marginBottom: 8 }}>
          Installiere محبة kostenlos auf deinem Startbildschirm (Android, iOS, iPadOS oder
          Desktop). Der 604-Seiten-Mushaf, deine hochgeladenen PDFs und dein Lernstand
          funktionieren danach auch vollständig offline.
        </div>
        <PWAInstallButton />
      </div>

      {/* Preview Mode & JSON Backup */}
      <h3 className="hifz-h3">Sicherung & Vorschau-Modus</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className={`hifz-btn sm ${previewMode ? 'pri' : ''}`}
            onClick={togglePreviewMode}
          >
            {previewMode ? 'Vorschau-Modus beenden' : 'Vorschau-Modus (0% Fortschritt)'}
          </button>
          <button className="hifz-btn sm" onClick={exportBackupJson}>
            JSON-Backup exportieren
          </button>
          <label className="hifz-btn sm" style={{ cursor: 'pointer' }}>
            JSON-Backup importieren
            <input
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) importBackupJson(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="mu" style={{ marginTop: 6 }}>
          Kompatibel mit deinen bisherigen Backups aus der früheren Hifz-HTML-Version.
        </div>
      </div>

      {/* Audio & Reciter */}
      <h3 className="hifz-h3">Audio & Standard-Rezitator</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Standard-Rezitator:</span>
          <select
            className="hifz-select"
            style={{ flex: 1, minWidth: 180 }}
            value={cfg.defaultReciter}
            onChange={(e) =>
              updateCfg((prev) => ({ ...prev, defaultReciter: e.target.value }))
            }
          >
            {recNames.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div style={{ marginTop: 10 }}>
          <div className="mu" style={{ marginBottom: 4 }}>
            Eigene Basis-URL für „Mahdi Ash-Shishani“ (Format: .../SSSAAA.mp3):
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <input
              className="hifz-input"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="https://beispiel.de/mahdi-shishani/"
              value={mahdiUrl}
              onChange={(e) => setMahdiUrl(e.target.value)}
            />
            <button
              className="hifz-btn sm pri"
              onClick={() => {
                updateCfg((prev) => ({
                  ...prev,
                  reciterSources: {
                    ...prev.reciterSources,
                    'Mahdi Ash-Shishani': {
                      ...prev.reciterSources['Mahdi Ash-Shishani'],
                      baseUrl: mahdiUrl.trim(),
                    },
                  },
                }));
                setBanner('Audio-Quelle für Mahdi Ash-Shishani gespeichert.');
              }}
            >
              Speichern
            </button>
          </div>
        </div>
      </div>

      {/* Typography */}
      <h3 className="hifz-h3">Arabische Schriftart & Schriftgröße</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Quran-Schrift:</span>
          <select
            className="hifz-select"
            value={cfg.font}
            onChange={(e) => updateCfg((prev) => ({ ...prev, font: e.target.value }))}
          >
            {ARABIC_FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <span>App-Schrift:</span>
          <select
            className="hifz-select"
            value={cfg.uiFont}
            onChange={(e) => updateCfg((prev) => ({ ...prev, uiFont: e.target.value }))}
          >
            {Object.keys(UI_FONTS).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
          <span>Mushaf-Größe: {cfg.size}%</span>
          <input
            type="range"
            min={75}
            max={135}
            value={cfg.size}
            onChange={(e) =>
              updateCfg((prev) => ({ ...prev, size: Number(e.target.value) }))
            }
          />
        </div>

        <div
          className="ar-box"
          style={{
            textAlign: 'center',
            marginTop: 10,
            padding: '10px 6px',
            borderRadius: 8,
            border: '1px solid var(--bd)',
            fontSize: `${Math.round(26 * (cfg.size / 100))}px`,
          }}
        >
          بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
        </div>
      </div>

      {/* Themes & Custom Colors */}
      <h3 className="hifz-h3">Farbschema & eigene Farben</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {presetKeys.map((p) => (
            <button
              key={p}
              className={`hifz-btn sm ${cfg.preset === p ? 'pri' : ''}`}
              onClick={() => updateCfg((prev) => ({ ...prev, preset: p, c: {} }))}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: 8,
          }}
        >
          {Object.entries(COLOR_LABELS).map(([k, label]) => {
            const val =
              cfg.c?.[k] ||
              THEME_PRESETS[cfg.preset]?.[k as keyof (typeof THEME_PRESETS)['hell']] ||
              THEME_PRESETS.hell[k as keyof (typeof THEME_PRESETS)['hell']];
            return (
              <label
                key={k}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: 13,
                  padding: '6px 8px',
                  border: '1px solid var(--bd)',
                  borderRadius: 8,
                }}
              >
                <span>{label}</span>
                <input
                  type="color"
                  value={val}
                  onChange={(e) =>
                    updateCfg((prev) => ({
                      ...prev,
                      c: { ...(prev.c || {}), [k]: e.target.value },
                    }))
                  }
                />
              </label>
            );
          })}
        </div>

        <div style={{ marginTop: 10 }}>
          <button
            className="hifz-btn sm"
            onClick={() => updateCfg((prev) => ({ ...prev, preset: 'auto', c: {} }))}
          >
            Farben zurücksetzen
          </button>
        </div>
      </div>
    </div>
  );
};
