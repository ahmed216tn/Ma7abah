import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { ar, kk } from '../lib/quran';
import type { WordRecitationStatus } from '../lib/recitationAlign';
import type { QuranIndex, VerseStatusEntry } from '../types/hifz';

interface MushafPageProps {
  quran: QuranIndex;
  pageNumber: number;
  stMap: Record<string, VerseStatusEntry>;
  erMap: Record<string, string[]>;
  selectedAya?: number;
  selectedWord?: { k: number; p: number } | null;
  playingAya?: number;
  isAbfrage?: boolean;
  revealedMap?: Record<number, boolean>;
  recitationWordStates?: Record<string, WordRecitationStatus>;
  recitationCursor?: { k: number; p: number } | null;
  fontTrigger?: string;
  onWordClick?: (el: HTMLElement, k: number, p: number) => void;
  onAyaClick?: (k: number) => void;
}

export const MushafPage: React.FC<MushafPageProps> = ({
  quran,
  pageNumber,
  stMap,
  erMap,
  selectedAya = 0,
  selectedWord = null,
  playingAya = 0,
  isAbfrage = false,
  revealedMap,
  recitationWordStates,
  recitationCursor = null,
  fontTrigger,
  onWordClick,
  onAyaClick,
}) => {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const lines = quran.P[pageNumber - 1] || [];

  const fitLines = () => {
    const el = pageRef.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>('.ln:not(.hd):not(.bs)').forEach((l) => {
      l.style.fontSize = '';
      l.style.justifyContent = 'center';
      const cw = l.clientWidth;
      if (!cw) return;
      const gap = parseFloat(getComputedStyle(l).columnGap) || 0;
      const children = Array.from(l.children) as HTMLElement[];
      const nat =
        children.reduce((acc, c) => acc + c.offsetWidth, 0) +
        gap * Math.max(0, children.length - 1);
      if (nat > cw) {
        const curSize = parseFloat(getComputedStyle(l).fontSize);
        l.style.fontSize = `${((curSize * cw) / nat) * 0.98}px`;
        l.style.justifyContent = 'space-between';
      } else if (nat > 0.86 * cw) {
        l.style.justifyContent = 'space-between';
      }
    });
  };

  useLayoutEffect(() => {
    fitLines();
  }, [pageNumber, fontTrigger, isAbfrage]);

  useEffect(() => {
    const onResize = () => fitLines();
    window.addEventListener('resize', onResize);
    if (document.fonts) {
      document.fonts.ready.then(fitLines).catch(() => {});
    }
    return () => window.removeEventListener('resize', onResize);
  }, [pageNumber, fontTrigger]);

  return (
    <div ref={pageRef} className="page">
      {lines.map((line, lineIdx) => {
        if (line[0] === 1) {
          const surah = quran.S[line[1] - 1];
          return (
            <div key={lineIdx} className="ln hd">
              سُورَةُ {surah ? surah[2] : ''}
            </div>
          );
        }
        if (line[0] === 2) {
          return (
            <div key={lineIdx} className="ln bs">
              {quran.b}
            </div>
          );
        }
        return (
          <div key={lineIdx} className="ln">
            {line[1].map((token, tokIdx) => {
              const k = token[1];
              const isAyaNum = token[0] === 0;
              const p = isAyaNum ? 0 : token[2];
              const status = stMap[kk(k)]?.s || 'o';
              const wordKey = p ? `${kk(k)}:${p}` : '';
              const recStatus =
                wordKey && recitationWordStates ? recitationWordStates[wordKey] : undefined;
              const hid = Boolean(
                isAbfrage && (!revealedMap || !revealedMap[k]) && !recStatus
              );
              const hasEr = Boolean(p && (erMap[wordKey] || []).length && !hid);
              const isSel = selectedAya === k;
              const isWSel = Boolean(
                !isAbfrage && selectedWord && selectedWord.k === k && selectedWord.p === p
              );
              const isPlay = !isAbfrage && playingAya === k;
              const isCur = Boolean(
                p && recitationCursor && recitationCursor.k === k && recitationCursor.p === p
              );

              const recCls =
                recStatus === 'correct'
                  ? 'rec-ok'
                  : recStatus === 'wrong'
                    ? 'rec-wrong'
                    : recStatus === 'missing'
                      ? 'rec-miss'
                      : '';

              const cls = [
                isAyaNum ? 'an' : 'w',
                hid ? 'hid' : !recCls && status === 'f' ? 's1' : !recCls && status === 'w' ? 's2' : '',
                recCls,
                isCur ? 'rec-cur' : '',
                hasEr ? 'er' : '',
                isSel ? 'sel' : '',
                isWSel ? 'wsel' : '',
                isPlay ? 'playing' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <span
                  key={`${k}-${tokIdx}`}
                  className={cls}
                  onClick={(e) => {
                    if (isAyaNum) {
                      onAyaClick?.(k);
                    } else if (onWordClick) {
                      onWordClick(e.currentTarget, k, p);
                    } else {
                      onAyaClick?.(k);
                    }
                  }}
                >
                  {isAyaNum ? `﴿${ar(k % 1000)}﴾` : token[0]}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
