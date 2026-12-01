import React from 'react';
import { useHifz } from '../context/HifzContext';
import { sura } from '../lib/quran';

export const AudioPlayerBar: React.FC = () => {
  const {
    quran,
    cfg,
    audio,
    stopAudio,
    toggleAudioPlay,
    audioPrev,
    audioNext,
    setAudioReciter,
    setAudioRepeat,
    setAudioPause,
    setAudioRate,
  } = useHifz();

  if (!audio.active || !audio.queue.length || !quran) return null;

  const k = audio.queue[audio.idx];
  const s = sura(k);
  const recNames = Object.keys(cfg.reciterSources || {});
  const recObj = cfg.reciterSources?.[audio.reciter];

  return (
    <div className="hifz-apbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <div
          style={{
            flex: 1,
            minWidth: 140,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {quran.S[s - 1]?.[1]} · Āya {k % 1000} ({audio.idx + 1}/{audio.queue.length})
        </div>
        <button
          className="hifz-btn sm"
          disabled={audio.idx <= 0}
          onClick={audioPrev}
        >
          Vorherige
        </button>
        <button className="hifz-btn sm pri" onClick={toggleAudioPlay}>
          {audio.playing ? 'Pause' : 'Abspielen'}
        </button>
        <button
          className="hifz-btn sm"
          disabled={audio.idx + 1 >= audio.queue.length}
          onClick={audioNext}
        >
          Nächste
        </button>
        <button className="hifz-btn sm" onClick={stopAudio}>
          Schließen
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          flexWrap: 'wrap',
          marginTop: 6,
        }}
      >
        <select
          className="hifz-select"
          style={{ padding: '4px 8px', fontSize: 13 }}
          value={audio.reciter}
          onChange={(e) => setAudioReciter(e.target.value)}
        >
          {recNames.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          className="hifz-select"
          style={{ padding: '4px 8px', fontSize: 13 }}
          value={audio.repTarget}
          onChange={(e) => setAudioRepeat(Number(e.target.value))}
        >
          {[
            [1, '1x'],
            [3, '3x'],
            [5, '5x'],
            [10, '10x'],
            [0, 'Unbegrenzt'],
          ].map(([v, label]) => (
            <option key={String(v)} value={Number(v)}>
              Wdh: {label}
            </option>
          ))}
        </select>

        <select
          className="hifz-select"
          style={{ padding: '4px 8px', fontSize: 13 }}
          value={audio.pauseSec}
          onChange={(e) => setAudioPause(Number(e.target.value))}
        >
          {[0, 1, 2, 3, 5, 8].map((v) => (
            <option key={v} value={v}>
              Pause: {v}s
            </option>
          ))}
        </select>

        <select
          className="hifz-select"
          style={{ padding: '4px 8px', fontSize: 13 }}
          value={audio.rate}
          onChange={(e) => setAudioRate(Number(e.target.value))}
        >
          {[0.75, 0.9, 1, 1.15, 1.25, 1.5].map((v) => (
            <option key={v} value={v}>
              {v}x
            </option>
          ))}
        </select>
      </div>

      <div className="mu" style={{ marginTop: 4 }}>
        Quelle: {recObj?.source || 'Nicht konfiguriert'} · Rezitator: {audio.reciter} · Wdh.{' '}
        {audio.repDone + 1}
        {audio.repTarget ? `/${audio.repTarget}` : ''}
      </div>
      {audio.notice && (
        <div className="mu" style={{ marginTop: 4 }}>
          {audio.notice}
        </div>
      )}
      {audio.errMsg && (
        <div style={{ color: 'var(--er)', fontSize: 12, marginTop: 4 }}>
          {audio.errMsg}
        </div>
      )}
    </div>
  );
};
