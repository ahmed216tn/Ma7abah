import React, { useEffect, useRef, useState } from 'react';
import { MushafPage } from '../components/MushafPage';
import { QuranRecitationPanel } from '../components/QuranRecitationPanel';
import { useHifz } from '../context/HifzContext';
import { STATUS_LABELS } from '../data/staticContent';
import { findPdfMatchesForVerse, jz, kk, sura } from '../lib/quran';
import type { RecitationAlignmentResult } from '../lib/recitationAlign';
import type { HifzStatus, VerseApiResponse } from '../types/hifz';

interface WordBubbleState {
  k: number;
  p: number;
  left: number;
  top: number;
}

export const MushafView: React.FC = () => {
  const {
    quran,
    curPage,
    goToPage,
    selectedAya,
    setSelectedAya,
    cfg,
    updateCfg,
    effSt,
    effEr,
    effNt,
    modules,
    updateModules,
    libDocs,
    audio,
    sv,
    pst,
    setVerseStatus,
    setPageStatus,
    toggleWordError,
    setNote,
    getReciterForSura,
    playQueue,
    openInTafsir,
    fetchVerseInfo,
  } = useHifz();

  const [wordBubble, setWordBubble] = useState<WordBubbleState | null>(null);
  const [bubbleInfo, setBubbleInfo] = useState<VerseApiResponse | null>(null);
  const [bubbleLoading, setBubbleLoading] = useState(false);

  const [sheetInfo, setSheetInfo] = useState<VerseApiResponse | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);

  const [showRecitation, setShowRecitation] = useState(false);
  const [recAlignment, setRecAlignment] = useState<RecitationAlignmentResult | null>(null);

  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWordBubble(null);
  }, [curPage]);

  useEffect(() => {
    if (!wordBubble) return;
    let active = true;
    setBubbleLoading(true);
    setBubbleInfo(null);
    fetchVerseInfo(wordBubble.k).then((data) => {
      if (!active) return;
      setBubbleInfo(data);
      setBubbleLoading(false);
    });
    return () => {
      active = false;
    };
  }, [wordBubble, fetchVerseInfo]);

  useEffect(() => {
    if (!selectedAya || !cfg.showTrans) {
      setSheetInfo(null);
      setSheetLoading(false);
      return;
    }
    let active = true;
    setSheetLoading(true);
    fetchVerseInfo(selectedAya).then((data) => {
      if (!active) return;
      setSheetInfo(data);
      setSheetLoading(false);
    });
    return () => {
      active = false;
    };
  }, [selectedAya, cfg.showTrans, fetchVerseInfo]);

  useEffect(() => {
    if (!wordBubble) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        bubbleRef.current &&
        !bubbleRef.current.contains(target) &&
        !target?.closest('.w')
      ) {
        setWordBubble(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [wordBubble]);

  if (!quran) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const pageAyat = quran.PA[curPage] || [];
  const firstSura = pageAyat.length ? sura(pageAyat[0]) : 1;
  const curJuz = jz(curPage, quran.Z);
  const pageStatus = pst(curPage);
  const playingAya =
    audio.active && audio.queue.length ? audio.queue[audio.idx] : 0;

  const handleWordClick = (el: HTMLElement, k: number, p: number) => {
    const rect = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - 318, rect.left - 40));
    const top =
      rect.bottom + 8 + 190 > window.innerHeight
        ? Math.max(56, rect.top - 175)
        : rect.bottom + 8;
    setWordBubble({ k, p, left, top });
  };

  const handleAyaClick = (k: number) => {
    setWordBubble(null);
    setSelectedAya(k);
  };

  /* Word Bubble details */
  const renderWordBubble = () => {
    if (!wordBubble) return null;
    const { k, p, left, top } = wordBubble;
    const wordEntry = quran.A[k]?.w.find((w) => w[1] === p);
    const wordText = wordEntry ? wordEntry[0] : '';
    const errDates = effEr[`${kk(k)}:${p}`] || [];
    const apiWord = bubbleInfo?.words?.[p - 1];

    return (
      <div
        ref={bubbleRef}
        className="wbub"
        style={{ left: `${left}px`, top: `${top}px` }}
      >
        <div className="box-hd" style={{ marginBottom: 4 }}>
          <span>
            {quran.S[sura(k) - 1]?.[1]} · {kk(k)} · Wort {p}
          </span>
          <button
            className="hifz-btn sm"
            onClick={() => setWordBubble(null)}
          >
            ×
          </button>
        </div>

        <div
          className="ar-box"
          style={{ fontSize: 28, textAlign: 'center', margin: '2px 0 6px' }}
        >
          {wordText}
        </div>

        <div className="mu" style={{ marginBottom: 8 }}>
          {bubbleLoading ? (
            'Wortbedeutung wird geladen…'
          ) : bubbleInfo?.error ? (
            bubbleInfo.error
          ) : apiWord ? (
            <>
              <div>
                <b>Umschrift:</b> {apiWord.transliteration?.text || '–'}
              </div>
              <div>
                <b>Bedeutung:</b> {apiWord.translation?.text || '–'}
              </div>
            </>
          ) : (
            'Keine Wortübersetzung verfügbar.'
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`hifz-btn sm ${errDates.length ? 'er-btn' : ''}`}
            onClick={() => toggleWordError(k, p)}
          >
            {errDates.length
              ? `Fehler entfernen (${errDates.length}x)`
              : 'Als Fehler markieren'}
          </button>
          <button
            className="hifz-btn sm pri"
            onClick={() => {
              setWordBubble(null);
              setSelectedAya(k);
            }}
          >
            Āya öffnen
          </button>
        </div>
      </div>
    );
  };

  /* Bottom Sheet for Selected Ayah */
  const renderAyaSheet = () => {
    if (!selectedAya || !quran.A[selectedAya]) return null;
    const k = selectedAya;
    const s = sura(k);
    const y = kk(k);
    const v = effSt[y] || { s: 'o' as HifzStatus };
    const isFav = (modules.adhkarState.favVerses || []).includes(k);
    const recNames = Object.keys(cfg.reciterSources || {});
    const suraReciter = getReciterForSura(s);
    const pdfHits = cfg.showTafsir
      ? findPdfMatchesForVerse(quran, libDocs, k)
      : [];

    const errHistory: Array<{ word: string; dates: string[] }> = [];
    quran.A[k].w.forEach(([wTxt, pos]) => {
      const ds = effEr[`${y}:${pos}`];
      if (ds && ds.length) errHistory.push({ word: wTxt, dates: ds });
    });

    const translationHtml = sheetInfo?.translations?.[0]?.text || '';
    const cleanTranslation = translationHtml.replace(/<[^>]+>/g, '');

    return (
      <div className="hifz-sheet">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <b>
            {quran.S[s - 1]?.[1]} · {quran.S[s - 1]?.[2]} · Āya {k % 1000} (Seite{' '}
            {quran.A[k].pg})
          </b>
          <button
            className="hifz-btn sm"
            onClick={() => setSelectedAya(0)}
          >
            Schließen
          </button>
        </div>

        <div className="hifz-row" style={{ margin: '8px 0' }}>
          {(['f', 'w', 'o'] as const).map((c) => (
            <button
              key={c}
              className={`hifz-btn sm s${c} ${v.s === c ? 'on' : ''}`}
              onClick={() => setVerseStatus(k, c)}
            >
              {STATUS_LABELS[c]}
            </button>
          ))}
          <button
            className="hifz-btn sm"
            onClick={() =>
              updateModules((prev) => {
                const favs = prev.adhkarState.favVerses || [];
                const nextFavs = favs.includes(k)
                  ? favs.filter((x) => x !== k)
                  : [...favs, k];
                return {
                  ...prev,
                  adhkarState: { ...prev.adhkarState, favVerses: nextFavs },
                };
              })
            }
          >
            {isFav ? '★ Favorit' : '☆ Favorit'}
          </button>
          <button
            className="hifz-btn sm"
            onClick={() => setVerseStatus(k, v.s || 'w', 1)}
          >
            +1 wiederholt
          </button>
          <span className="mu">
            {v.r ? `${v.r}x · zuletzt ${v.d || ''}` : 'Noch nicht wiederholt'}
          </span>
        </div>

        <div className="box sub">
          <div className="box-hd">
            <span>Audio-Rezitation</span>
            <span>Rezitator für Sūra</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className="hifz-btn sm pri"
              onClick={() => playQueue([k])}
            >
              Āya abspielen
            </button>
            <button
              className="hifz-btn sm"
              onClick={() => {
                const list = quran.SA[s] || [];
                const idx = list.indexOf(k);
                playQueue(idx >= 0 ? list.slice(idx) : [k]);
              }}
            >
              Ab hier
            </button>
            <button
              className="hifz-btn sm"
              onClick={() => playQueue(quran.SA[s] || [k])}
            >
              Ganze Sūra
            </button>
            <select
              className="hifz-select"
              style={{ flex: 1, minWidth: 160 }}
              value={suraReciter}
              onChange={(e) => {
                const val = e.target.value;
                updateCfg((prev) => ({
                  ...prev,
                  suraReciters: { ...prev.suraReciters, [s]: val },
                }));
              }}
            >
              {recNames.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="hifz-row" style={{ margin: '8px 0' }}>
          <button
            className={`hifz-btn sm ${cfg.showTrans ? 'pri' : ''}`}
            onClick={() =>
              updateCfg((prev) => ({ ...prev, showTrans: !prev.showTrans }))
            }
          >
            Übersetzung {cfg.showTrans ? 'an' : 'aus'}
          </button>
          <button
            className={`hifz-btn sm ${cfg.showTafsir ? 'pri' : ''}`}
            onClick={() =>
              updateCfg((prev) => ({ ...prev, showTafsir: !prev.showTafsir }))
            }
          >
            Tafsīr-Treffer {cfg.showTafsir ? 'an' : 'aus'}
          </button>
          <button
            className="hifz-btn sm"
            onClick={() => openInTafsir(k)}
          >
            In Tafsīr öffnen
          </button>
        </div>

        {cfg.showTrans && (
          <div className="box sub">
            <div className="box-hd">
              <span>Übersetzung (Deutsch)</span>
              <span>{sheetInfo?.translations?.[0]?.resource_name || 'Quran.com'}</span>
            </div>
            {sheetLoading ? (
              <div className="mu">Übersetzung wird geladen…</div>
            ) : sheetInfo?.error ? (
              <div className="mu">{sheetInfo.error}</div>
            ) : cleanTranslation ? (
              <div>{cleanTranslation}</div>
            ) : (
              <div className="mu">Keine Übersetzung für diesen Vers gefunden.</div>
            )}
          </div>
        )}

        {cfg.showTafsir && (
          <div className="box sub">
            <div className="box-hd">
              <span>Tafsīr / Bibliothek-Treffer ({pdfHits.length})</span>
            </div>
            {!pdfHits.length ? (
              <div className="mu">
                Keine passenden Stellen in deinen hochgeladenen Tafsīr-PDFs gefunden.
              </div>
            ) : (
              pdfHits.slice(0, 4).map((h, i) => (
                <div key={i} style={{ marginTop: 6 }}>
                  <b>
                    {h.doc.title} (S. {h.page})
                  </b>
                  <div className="mu">{h.snippet}</div>
                </div>
              ))
            )}
          </div>
        )}

        <div className="mu" style={{ marginTop: 8 }}>
          Fehlerstellen markieren (Wort antippen):
        </div>
        <div className="chips" dir="rtl">
          {quran.A[k].w.map(([wTxt, pos]) => {
            const cnt = (effEr[`${y}:${pos}`] || []).length;
            return (
              <button
                key={pos}
                className={`hifz-btn ${cnt ? 'e' : ''}`}
                onClick={() => toggleWordError(k, pos)}
              >
                {wTxt}
                {cnt ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>

        {errHistory.length > 0 && (
          <div className="mu" style={{ marginBottom: 6 }}>
            Fehlerhistorie:{' '}
            {errHistory
              .map((h) => `${h.word} (${h.dates.join(', ')})`)
              .join(' · ')}
          </div>
        )}

        <textarea
          className="hifz-textarea"
          style={{ width: '100%', minHeight: 56, marginTop: 6 }}
          placeholder="Persönliche Notiz zu dieser Āya …"
          value={effNt[y] || ''}
          onChange={(e) => setNote(y, e.target.value)}
        />
      </div>
    );
  };

  return (
    <div>
      <div
        className="hifz-bar"
        style={{
          justifyContent: 'space-between',
          marginBottom: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="hifz-btn sm"
            onClick={() => goToPage(curPage - 1)}
            disabled={curPage <= 1}
          >
            Zurück
          </button>
          <input
            className="hifz-input hifz-num"
            style={{ padding: '6px', minHeight: 34 }}
            type="number"
            min={1}
            max={604}
            value={curPage}
            aria-label="Mushaf-Seite"
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 1 && n <= 604) goToPage(n);
            }}
          />
          <button
            type="button"
            className="hifz-btn sm"
            onClick={() => goToPage(curPage + 1)}
            disabled={curPage >= 604}
          >
            Weiter
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
          <select
            className="hifz-select"
            style={{ padding: '6px 10px', minHeight: 34, maxWidth: 240 }}
            aria-label="Sūra wählen"
            value={firstSura}
            onChange={(e) => {
              const sIdx = Number(e.target.value);
              const meta = quran.S[sIdx - 1];
              if (meta) goToPage(meta[4]);
            }}
          >
            {quran.S.map((s) => (
              <option key={s[0]} value={s[0]}>
                {s[0]}. {s[1]} · {s[2]} (S. {s[4]})
              </option>
            ))}
          </select>

          <select
            className="hifz-select"
            style={{ padding: '6px 10px', minHeight: 34, maxWidth: 140 }}
            aria-label="Juzʾ wählen"
            value={curJuz}
            onChange={(e) => goToPage(quran.Z[Number(e.target.value)] || 1)}
          >
            {quran.Z.map((startP, idx) => (
              <option key={idx} value={idx}>
                Juzʾ {idx + 1} (S. {startP})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="hifz-btn sm"
            onClick={() => {
              const ks = quran.PA[curPage] || [];
              if (ks.length) playQueue(ks);
            }}
          >
            Audio
          </button>

          <button
            type="button"
            className={`hifz-btn sm ${showRecitation ? 'pri' : ''}`}
            onClick={() => {
              setShowRecitation((v) => {
                if (v) setRecAlignment(null);
                return !v;
              });
            }}
          >
            {showRecitation ? 'KI-Rezitation aus' : 'KI-Rezitation'}
          </button>
        </div>
      </div>

      {showRecitation && (
        <QuranRecitationPanel
          currentPage={curPage}
          defaultLockMode="auto"
          onPageDetected={(pg) => goToPage(pg)}
          onAlignmentChange={setRecAlignment}
        />
      )}

      <div
        className="mu"
        style={{
          textAlign: 'center',
          margin: '2px 8px 6px',
          fontSize: 12.5,
        }}
      >
        Seite {curPage} · Juzʾ {curJuz + 1} · {quran.S[firstSura - 1]?.[1]} (
        {quran.S[firstSura - 1]?.[2]})
      </div>

      <MushafPage
        quran={quran}
        pageNumber={curPage}
        stMap={effSt}
        erMap={effEr}
        selectedAya={selectedAya}
        selectedWord={wordBubble ? { k: wordBubble.k, p: wordBubble.p } : null}
        playingAya={playingAya}
        recitationWordStates={recAlignment?.wordStates}
        recitationCursor={recAlignment?.cursor || null}
        fontTrigger={`${cfg.font}:${cfg.size}`}
        onWordClick={handleWordClick}
        onAyaClick={handleAyaClick}
      />

      <div className="hifz-row" style={{ justifyContent: 'center' }}>
        <span className="mu">Ganze Seite:</span>
        {(['f', 'w', 'o'] as const).map((c) => (
          <button
            key={c}
            className={`hifz-btn sm s${c} ${pageStatus === c ? 'on' : ''}`}
            onClick={() => setPageStatus(curPage, c)}
          >
            {STATUS_LABELS[c]}
          </button>
        ))}
        <span className="mu">
          ({pageAyat.filter((k) => sv(k) === 'f').length}/{pageAyat.length} Āyāt fest)
        </span>
      </div>

      {renderWordBubble()}
      {renderAyaSheet()}
    </div>
  );
};
