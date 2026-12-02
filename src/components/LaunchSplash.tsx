import React, { useEffect, useState } from 'react';

interface LaunchSplashProps {
  loading?: boolean;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ loading = false }) => {
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  /* Minimum graceful display time (1.1s) + hard upper cap (1.7s) so launch always feels crisp */
  useEffect(() => {
    const tMin = window.setTimeout(() => setMinElapsed(true), 1100);
    const tMax = window.setTimeout(() => setMaxElapsed(true), 1700);
    return () => {
      window.clearTimeout(tMin);
      window.clearTimeout(tMax);
    };
  }, []);

  useEffect(() => {
    if (leaving || gone) return;
    if ((minElapsed && !loading) || maxElapsed) {
      setLeaving(true);
    }
  }, [minElapsed, maxElapsed, loading, leaving, gone]);

  useEffect(() => {
    if (!leaving) return;
    const tOut = window.setTimeout(() => setGone(true), 420);
    return () => window.clearTimeout(tOut);
  }, [leaving]);

  if (gone) return null;

  return (
    <div
      className={`mahabba-splash ${leaving ? 'leaving' : ''}`}
      role="status"
      aria-label="محبة wird geladen"
      onClick={() => setLeaving(true)}
    >
      <div className="mahabba-splash-halo" aria-hidden="true" />

      <div className="mahabba-splash-inner">
        <div className="mahabba-splash-bismillah" lang="ar" dir="rtl">
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </div>

        <svg
          width="74"
          height="74"
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="mahabba-splash-emblem"
          aria-hidden="true"
        >
          <rect
            x="8.5"
            y="8.5"
            width="23"
            height="23"
            rx="3"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <rect
            x="8.5"
            y="8.5"
            width="23"
            height="23"
            rx="3"
            transform="rotate(45 20 20)"
            fill="currentColor"
            fillOpacity="0.09"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M20 12.2L24.8 20L20 27.8L15.2 20L20 12.2Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="20" cy="20" r="2.2" fill="currentColor" />
        </svg>

        <div className="mahabba-splash-wordmark" lang="ar" dir="rtl">
          محبة
        </div>

        <svg
          width="88"
          height="8"
          viewBox="0 0 88 8"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="mahabba-splash-flourish"
          aria-hidden="true"
        >
          <path
            d="M3 6C24 1.5 64 1.5 85 6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeOpacity="0.6"
          />
          <circle cx="44" cy="2.8" r="1.8" fill="currentColor" fillOpacity="0.88" />
        </svg>

        <div className="mahabba-splash-bar" aria-hidden="true">
          <div className="mahabba-splash-bar-fill" />
        </div>
      </div>
    </div>
  );
};
