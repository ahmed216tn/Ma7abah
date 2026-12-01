import React, { useState } from 'react';
import { useHifz } from '../context/HifzContext';
import { STATUS_LABELS } from '../data/staticContent';
import { sura } from '../lib/quran';

export const PlanView: React.FC = () => {
  const {
    quran,
    effPlan,
    updatePlan,
    calcTargetStats,
    getMurajaaSchedule,
    openInAbfrage,
    completeMurajaaPage,
    addLog,
    setBanner,
  } = useHifz();

  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState('582');
  const [newPpw, setNewPpw] = useState('2');

  if (!quran) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const ts = calcTargetStats();
  const sched = getMurajaaSchedule();

  const addTrack = () => {
    const nm = newName.trim() || `Strecke ${effPlan.tracks.length + 1}`;
    const sp = Math.max(1, Math.min(604, Number(newStart) || 1));
    const pw = Math.max(1, Math.min(30, Number(newPpw) || 1));
    updatePlan(
      (prev) => ({
        ...prev,
        tracks: [
          ...prev.tracks,
          { id: `t${Date.now()}`, name: nm, startPage: sp, pagesPerWeek: pw, active: true },
        ],
      }),
      true
    );
    addLog('Plan', `Strecke hinzugefügt: ${nm} (ab S. ${sp}, ${pw} S./Woche)`);
    setNewName('');
  };

  return (
    <div>
      <h3 className="hifz-h3">Parallele Hifz-Strecken & Wochenziel</h3>
      <div className="box">
        <div className="mu" style={{ marginBottom: 8 }}>
          Du kannst gleichzeitig mehrere Abschnitte lernen (z. B. Hauptstrecke ab Seite 1 und
          Juzʾ ʿAmma ab Seite 582). Nicht geschaffte Seiten einer Woche werden automatisch
          in die nächste Woche übernommen.
        </div>

        {effPlan.tracks.map((tr) => (
          <div key={tr.id} className="box sub">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="hifz-input"
                style={{ flex: 1, minWidth: 130 }}
                value={tr.name}
                onChange={(e) => {
                  const val = e.target.value;
                  updatePlan((prev) => ({
                    ...prev,
                    tracks: prev.tracks.map((t) =>
                      t.id === tr.id ? { ...t, name: val } : t
                    ),
                  }));
                }}
              />
              <span className="mu">Startseite:</span>
              <input
                className="hifz-input hifz-num"
                type="number"
                min={1}
                max={604}
                value={tr.startPage}
                onChange={(e) => {
                  const sp = Math.max(1, Math.min(604, Number(e.target.value) || 1));
                  updatePlan(
                    (prev) => ({
                      ...prev,
                      tracks: prev.tracks.map((t) =>
                        t.id === tr.id ? { ...t, startPage: sp } : t
                      ),
                    }),
                    true
                  );
                }}
              />
              <span className="mu">Seiten/Woche:</span>
              <input
                className="hifz-input hifz-num"
                type="number"
                min={0}
                max={30}
                value={tr.pagesPerWeek}
                onChange={(e) => {
                  const pw = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                  updatePlan(
                    (prev) => ({
                      ...prev,
                      tracks: prev.tracks.map((t) =>
                        t.id === tr.id ? { ...t, pagesPerWeek: pw } : t
                      ),
                    }),
                    true
                  );
                }}
              />
              {effPlan.tracks.length > 1 && (
                <button
                  className="hifz-btn sm"
                  onClick={() =>
                    updatePlan(
                      (prev) => ({
                        ...prev,
                        tracks: prev.tracks.filter((t) => t.id !== tr.id),
                      }),
                      true
                    )
                  }
                >
                  Entfernen
                </button>
              )}
            </div>
          </div>
        ))}

        <div className="box sub">
          <div className="box-hd">
            <span>Neue parallele Strecke hinzufügen</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="hifz-input"
              style={{ flex: 1, minWidth: 140 }}
              placeholder="z. B. Juzʾ ʿAmma"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <span className="mu">Ab Seite:</span>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={604}
              value={newStart}
              onChange={(e) => setNewStart(e.target.value)}
            />
            <span className="mu">Seiten/Woche:</span>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={30}
              value={newPpw}
              onChange={(e) => setNewPpw(e.target.value)}
            />
            <button className="hifz-btn pri sm" onClick={addTrack}>
              Hinzufügen
            </button>
          </div>
        </div>

        <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className="hifz-btn sm"
            onClick={() => {
              updatePlan((prev) => prev, true);
              setBanner('Wochenplan wurde neu berechnet.');
            }}
          >
            Wochenplan neu berechnen
          </button>
          <span className="mu">
            Woche ab {effPlan.weekStart} · Offen: {effPlan.weeklyQueue.length} Seiten
          </span>
        </div>
      </div>

      <h3 className="hifz-h3">Zieldatum & Tageszeit</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Zieldatum:</span>
          <input
            className="hifz-input"
            type="date"
            value={effPlan.targetDate || ''}
            onChange={(e) =>
              updatePlan((prev) => ({ ...prev, targetDate: e.target.value }))
            }
          />
          <span>Tägliche Lernzeit (Min):</span>
          <input
            className="hifz-input hifz-num"
            type="number"
            min={5}
            max={240}
            value={effPlan.dailyMinutes || 30}
            onChange={(e) =>
              updatePlan((prev) => ({
                ...prev,
                dailyMinutes: Math.max(5, Number(e.target.value) || 30),
              }))
            }
          />
          {effPlan.targetDate && (
            <button
              className="hifz-btn sm"
              onClick={() => updatePlan((prev) => ({ ...prev, targetDate: '' }))}
            >
              Zieldatum löschen
            </button>
          )}
        </div>
        {ts.hasTarget && !ts.expired && (
          <div className="mu" style={{ marginTop: 8 }}>
            Noch {ts.remaining} Seiten in {ts.daysLeft} Tagen → benötigt{' '}
            <b>{ts.reqPerWeek!.toFixed(1)} Seiten/Woche</b> ({ts.reqPerDay!.toFixed(2)}{' '}
            Seiten/Tag).
          </div>
        )}
      </div>

      <h3 className="hifz-h3">Murājaʿa-Runden (Spaced Repetition)</h3>
      {(
        [
          [1, 'Runde 1 – Frisch gelernt (Abstand 1–3 Tage)'],
          [2, 'Runde 2 – Festigung (Abstand 4–14 Tage)'],
          [3, 'Runde 3 – Langzeitpflege (Abstand > 14 Tage)'],
        ] as const
      ).map(([roundNum, label]) => {
        const items = sched.rounds[roundNum];
        return (
          <details key={roundNum} className="hifz-details" open={roundNum === 1}>
            <summary>
              {label} ({items.length} Seiten)
            </summary>
            {!items.length ? (
              <div className="mu" style={{ marginTop: 6 }}>
                Noch keine Seiten in dieser Runde.
              </div>
            ) : (
              items.slice(0, 25).map((r) => {
                const ks = quran.PA[r.page] || [];
                const sName = ks.length ? quran.S[sura(ks[0]) - 1]?.[1] : '';
                return (
                  <div key={r.page} className="rw" style={{ margin: '6px 0' }}>
                    <div style={{ flex: 1 }}>
                      <b>
                        Seite {r.page} ({sName})
                      </b>{' '}
                      <span className="mu">
                        · {STATUS_LABELS[r.status]} · Intervall {r.interval}T · fällig{' '}
                        {r.nextDue}
                      </span>
                    </div>
                    <button
                      className="hifz-btn sm"
                      onClick={() => openInAbfrage(r.page)}
                    >
                      Abfragen
                    </button>
                    <button
                      className="hifz-btn sm sf-solid"
                      onClick={() => completeMurajaaPage(r.page, 'f')}
                    >
                      Fest
                    </button>
                  </div>
                );
              })
            )}
          </details>
        );
      })}
    </div>
  );
};
