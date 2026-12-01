import React, { useMemo, useState } from 'react';
import { useHifz } from '../context/HifzContext';
import { STATUS_LABELS } from '../data/staticContent';
import { today } from '../lib/quran';
import type { HifzStatus } from '../types/hifz';

export const FortschrittView: React.FC = () => {
  const {
    quran,
    effLg,
    sv,
    pst,
    applyPageRange,
    undoRange,
    canUndoRange,
    openInMushaf,
  } = useHifz();

  const [rangeFrom, setRangeFrom] = useState('1');
  const [rangeTo, setRangeTo] = useState('20');
  const [rangeStatus, setRangeStatus] = useState<HifzStatus>('f');

  const stats = useMemo(() => {
    if (!quran) return null;
    const allKeys = Object.keys(quran.A).map(Number);
    let fA = 0;
    let wA = 0;
    allKeys.forEach((k) => {
      const c = sv(k);
      if (c === 'f') fA++;
      else if (c === 'w') wA++;
    });

    const pageStatuses: HifzStatus[] = [];
    let fP = 0;
    let wP = 0;
    for (let p = 1; p <= 604; p++) {
      const ps = pst(p);
      pageStatuses.push(ps);
      if (ps === 'f') fP++;
      else if (ps === 'w') wP++;
    }

    return {
      totalAyat: allKeys.length,
      fA,
      wA,
      oA: allKeys.length - fA - wA,
      fP,
      wP,
      oP: 604 - fP - wP,
      pageStatuses,
    };
  }, [quran, sv, pst]);

  if (!quran || !stats) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const todayLogs = effLg.filter((x) => x.d === today());

  return (
    <div>
      <div className="cards">
        <div>
          <b>{stats.fP}</b>
          <span>Seiten fest</span>
        </div>
        <div>
          <b>{stats.wP}</b>
          <span>Seiten wackelig</span>
        </div>
        <div>
          <b>{stats.oP}</b>
          <span>Seiten offen</span>
        </div>
        <div>
          <b>
            {stats.fA}/{stats.totalAyat}
          </b>
          <span>Āyāt fest</span>
        </div>
      </div>

      <h3 className="hifz-h3">Seitenbereich auf einmal setzen</h3>
      <div className="box">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Seite</span>
          <input
            className="hifz-input hifz-num"
            type="number"
            min={1}
            max={604}
            value={rangeFrom}
            onChange={(e) => setRangeFrom(e.target.value)}
          />
          <span>bis</span>
          <input
            className="hifz-input hifz-num"
            type="number"
            min={1}
            max={604}
            value={rangeTo}
            onChange={(e) => setRangeTo(e.target.value)}
          />
          <select
            className="hifz-select"
            value={rangeStatus}
            onChange={(e) => setRangeStatus(e.target.value as HifzStatus)}
          >
            <option value="f">{STATUS_LABELS.f}</option>
            <option value="w">{STATUS_LABELS.w}</option>
            <option value="o">{STATUS_LABELS.o}</option>
          </select>
          <button
            className="hifz-btn pri sm"
            onClick={() =>
              applyPageRange(Number(rangeFrom), Number(rangeTo), rangeStatus)
            }
          >
            Anwenden
          </button>
          {canUndoRange && (
            <button className="hifz-btn sm" onClick={undoRange}>
              Rückgängig
            </button>
          )}
        </div>
      </div>

      <h3 className="hifz-h3">604-Seiten-Übersicht (antippen öffnet Seite im Mushaf)</h3>
      <div className="hifz-grid">
        {stats.pageStatuses.map((ps, idx) => (
          <button
            key={idx + 1}
            type="button"
            className={`hifz-cell s${ps}`}
            onClick={() => openInMushaf(idx + 1)}
            title={`Seite ${idx + 1}: ${STATUS_LABELS[ps]}`}
          >
            {idx + 1}
          </button>
        ))}
      </div>

      <h3 className="hifz-h3">Heutige Aktivitäten ({todayLogs.length})</h3>
      <div className="box">
        {!todayLogs.length ? (
          <div className="mu">Heute wurden noch keine Aktivitäten protokolliert.</div>
        ) : (
          todayLogs.slice(0, 20).map((entry, idx) => (
            <div key={`${entry.ts}-${idx}`} className="log-item">
              <b>{entry.type}</b>: {entry.detail}
            </div>
          ))
        )}
      </div>

      <h3 className="hifz-h3">Fortschritt nach Juzʾ (30)</h3>
      <div>
        {quran.Z.map((startP, idx) => {
          const endP = idx < 29 ? quran.Z[idx + 1] - 1 : 604;
          const total = Math.max(1, endP - startP + 1);
          let f = 0;
          let w = 0;
          for (let p = startP; p <= endP; p++) {
            const ps = stats.pageStatuses[p - 1];
            if (ps === 'f') f++;
            else if (ps === 'w') w++;
          }
          return (
            <div key={idx} className="rw">
              <span
                className="rw-label"
                style={{ cursor: 'pointer' }}
                onClick={() => openInMushaf(startP)}
              >
                Juzʾ {idx + 1} (S. {startP}–{endP})
              </span>
              <div className="pb">
                <div className="sf" style={{ width: `${(f / total) * 100}%` }} />
                <div className="sw" style={{ width: `${(w / total) * 100}%` }} />
              </div>
              <span className="rw-count">
                {f}/{total}
              </span>
            </div>
          );
        })}
      </div>

      <details className="hifz-details">
        <summary>Fortschritt nach Sūra (114)</summary>
        <div style={{ marginTop: 8 }}>
          {quran.S.map((s) => {
            const ks = quran.SA[s[0]] || [];
            const total = Math.max(1, ks.length);
            let f = 0;
            let w = 0;
            ks.forEach((k) => {
              const c = sv(k);
              if (c === 'f') f++;
              else if (c === 'w') w++;
            });
            return (
              <div key={s[0]} className="rw" style={{ margin: '5px 0' }}>
                <span
                  className="rw-label"
                  style={{ cursor: 'pointer' }}
                  onClick={() => openInMushaf(s[4])}
                >
                  {s[0]}. {s[1]}
                </span>
                <div className="pb">
                  <div className="sf" style={{ width: `${(f / total) * 100}%` }} />
                  <div className="sw" style={{ width: `${(w / total) * 100}%` }} />
                </div>
                <span className="rw-count">
                  {f}/{total}
                </span>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
};
