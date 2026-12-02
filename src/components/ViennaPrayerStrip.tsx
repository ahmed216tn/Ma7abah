import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock, MapPin } from 'lucide-react';
import {
  computeNextPrayer,
  formatCountdown,
  getHijriDateForGregorian,
  getViennaNowParts,
  loadCachedViennaDay,
  loadPrayerPrefs,
  saveCachedViennaDay,
  toArabicDigits,
  type ViennaDayResponse,
} from '../lib/viennaPrayer';

interface ViennaPrayerStripProps {
  onOpenFull: () => void;
}

export const ViennaPrayerStrip: React.FC<ViennaPrayerStripProps> = ({ onOpenFull }) => {
  const [now, setNow] = useState(() => new Date());
  const [prefs] = useState(() => loadPrayerPrefs());
  const [dayData, setDayData] = useState<ViennaDayResponse | null>(() => {
    const parts = getViennaNowParts(new Date());
    const p = loadPrayerPrefs();
    return loadCachedViennaDay(`${parts.aladhanDate}:${p.method}:${p.school}`);
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const vienna = getViennaNowParts(now);
  const cacheKey = `${vienna.aladhanDate}:${prefs.method}:${prefs.school}`;

  useEffect(() => {
    let cancelled = false;
    const cached = loadCachedViennaDay(cacheKey);
    if (cached) setDayData(cached);

    fetch(
      `/api/prayer-times/vienna?date=${encodeURIComponent(vienna.aladhanDate)}&method=${prefs.method}&school=${prefs.school}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ViennaDayResponse | null) => {
        if (!cancelled && data && data.timings?.Fajr) {
          setDayData(data);
          saveCachedViennaDay(cacheKey, data);
        }
      })
      .catch(() => {
        /* keep cached or offline fallback */
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, vienna.aladhanDate, prefs.method, prefs.school]);

  const hijri = getHijriDateForGregorian(now, prefs.hijriOffset);
  const nextPrayer = computeNextPrayer(dayData?.timings || null, vienna.secondsOfDay);

  return (
    <section
      className="box"
      style={{
        background: 'color-mix(in srgb, var(--ac) 6%, var(--card))',
        borderColor: 'color-mix(in srgb, var(--ac) 24%, var(--bd))',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Live Austria Time & Hijri Date */}
        <div className="flex flex-col gap-0.5 min-w-[200px]">
          <div className="flex items-center gap-2 text-xs text-[var(--mu)]">
            <MapPin size={13} className="text-[var(--ac)] shrink-0" />
            <span>Wien, Österreich ({vienna.tzLabel})</span>
            <span>·</span>
            <span>{vienna.dateLongDe}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-0.5">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-[var(--fg)]">
              {vienna.timeStr}
            </span>
            <span className="text-sm font-semibold text-[var(--ac)]">
              {hijri.day}. {hijri.monthNameDe} {hijri.year} n. H.
            </span>
            <span
              dir="rtl"
              className="text-base text-[var(--mu)]"
              style={{ fontFamily: 'var(--af), serif' }}
            >
              {toArabicDigits(hijri.day)} {hijri.monthNameAr} {toArabicDigits(hijri.year)} هـ
            </span>
          </div>
        </div>

        {/* Next Vienna Prayer + Open Full Button */}
        <div className="flex flex-wrap items-center gap-2.5">
          {nextPrayer ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--bd)]">
              <Clock size={14} className="text-[var(--ac)] shrink-0" />
              <div className="text-xs leading-tight">
                <div className="font-semibold text-[var(--fg)]">
                  Nächstes Gebet: {nextPrayer.nextLabel} ({nextPrayer.nextTime})
                </div>
                <div className="text-[var(--mu)] tabular-nums">
                  in {formatCountdown(nextPrayer.secondsUntil)}
                </div>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            className="hifz-btn sm pri"
            onClick={onOpenFull}
          >
            <CalendarDays size={14} />
            <span>Gebetszeiten &amp; Hijri</span>
          </button>
        </div>
      </div>
    </section>
  );
};
