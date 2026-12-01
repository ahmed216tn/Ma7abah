import React, { useEffect, useState } from 'react';
import { MushafPage } from '../components/MushafPage';
import { QuranRecitationPanel } from '../components/QuranRecitationPanel';
import { useHifz } from '../context/HifzContext';
import { STATUS_LABELS } from '../data/staticContent';
import type { RecitationAlignmentResult } from '../lib/recitationAlign';

export const AbfrageView: React.FC = () => {
  const {
    quran,
    abfragePage,
    setAbfragePage,
    effSt,
    effEr,
    cfg,
    completeMurajaaPage,
    setPageStatus,
  } = useHifz();

  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [recAlignment, setRecAlignment] = useState<RecitationAlignmentResult | null>(null);

  useEffect(() => {
    setRevealed({});
  }, [abfragePage]);

  if (!quran) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const pageAyat = quran.PA[abfragePage] || [];
  const nextHidden = pageAyat.find((k) => !revealed[k]) || 0;

  const revealNext = () => {
    if (!nextHidden) return;
    setRevealed((prev) => ({ ...prev, [nextHidden]: true }));
  };

  const revealAll = () => {
    const all: Record<number, boolean> = {};
    pageAyat.forEach((k) => {
      all[k] = true;
    });
    setRevealed(all);
  };

  const handleAlignmentChange = (alignment: RecitationAlignmentResult | null) => {
    setRecAlignment(alignment);
    if (alignment && alignment.coveredAyahKeys.length) {
      setRevealed((prev) => {
        const next = { ...prev };
        alignment.coveredAyahKeys.forEach((k) => {
          next[k] = true;
        });
        return next;
      });
    }
  };

  return (
    <div>
      <div className="hifz-bar">
        <button
          className="hifz-btn"
          disabled={abfragePage <= 1}
          onClick={() => setAbfragePage(Math.max(1, abfragePage - 1))}
        >
          Zurück
        </button>
        <input
          className="hifz-input hifz-num"
          type="number"
          min={1}
          max={604}
          value={abfragePage}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n >= 1 && n <= 604) setAbfragePage(n);
          }}
        />
        <button
          className="hifz-btn"
          disabled={abfragePage >= 604}
          onClick={() => setAbfragePage(Math.min(604, abfragePage + 1))}
        >
          Weiter
        </button>
        <button
          className="hifz-btn sm"
          onClick={() => {
            setRevealed({});
            setRecAlignment(null);
          }}
        >
          Neu verdecken
        </button>
      </div>

      {/* Upgraded AI Quran Recitation Panel with automatic unblur & history */}
      <QuranRecitationPanel
        currentPage={abfragePage}
        defaultLockMode="page"
        showHistory
        onPageDetected={(pg) => setAbfragePage(pg)}
        onAlignmentChange={handleAlignmentChange}
      />

      <MushafPage
        quran={quran}
        pageNumber={abfragePage}
        stMap={effSt}
        erMap={effEr}
        isAbfrage
        revealedMap={revealed}
        recitationWordStates={recAlignment?.wordStates}
        recitationCursor={recAlignment?.cursor || null}
        fontTrigger={`${cfg.font}:${cfg.size}`}
        onAyaClick={(k) =>
          setRevealed((prev) => ({ ...prev, [k]: !prev[k] }))
        }
      />

      <div className="hifz-row" style={{ justifyContent: 'center' }}>
        <button
          className="hifz-btn pri"
          disabled={!nextHidden}
          onClick={revealNext}
        >
          Nächsten Vers aufdecken
        </button>
        <button className="hifz-btn" onClick={revealAll}>
          Seite aufdecken
        </button>
      </div>

      <div className="box">
        <div className="box-hd">
          <span>Seite {abfragePage} nach der Abfrage bewerten</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className="hifz-btn sf-solid"
            onClick={() => completeMurajaaPage(abfragePage, 'f')}
          >
            {STATUS_LABELS.f} (Murājaʿa verlängern)
          </button>
          <button
            className="hifz-btn sw-solid"
            onClick={() => completeMurajaaPage(abfragePage, 'w')}
          >
            {STATUS_LABELS.w} (morgen wiederholen)
          </button>
          <button
            className="hifz-btn"
            onClick={() => setPageStatus(abfragePage, 'o')}
          >
            {STATUS_LABELS.o}
          </button>
        </div>
      </div>
    </div>
  );
};
