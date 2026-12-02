import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  MapPin,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  computeNextPrayer,
  formatCountdown,
  getHijriDateForGregorian,
  getHijriMonthMeta,
  getUpcomingIslamicEvents,
  getViennaNowParts,
  HIJRI_MONTHS,
  loadCachedViennaDay,
  loadPrayerPrefs,
  PRAYER_METHODS,
  PRAYER_ROWS,
  saveCachedViennaDay,
  savePrayerPrefs,
  toArabicDigits,
  type PrayerPrefs,
  type ViennaCalendarDay,
  type ViennaCalendarResponse,
  type ViennaDayResponse,
} from '../lib/viennaPrayer';

const WEEKDAYS_AT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = [
  'Jänner',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

export const PrayerCalendarView: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const [prefs, setPrefs] = useState<PrayerPrefs>(() => loadPrayerPrefs());
  const [showSettings, setShowSettings] = useState(false);

  const vienna = useMemo(() => getViennaNowParts(now), [now]);

  const [calYear, setCalYear] = useState(() => getViennaNowParts(new Date()).year);
  const [calMonth, setCalMonth] = useState(() => getViennaNowParts(new Date()).month);
  const [selectedDayNum, setSelectedDayNum] = useState<number>(
    () => getViennaNowParts(new Date()).day
  );

  const dayCacheKey = `${vienna.aladhanDate}:${prefs.method}:${prefs.school}`;
  const [todayData, setTodayData] = useState<ViennaDayResponse | null>(() =>
    loadCachedViennaDay(dayCacheKey)
  );
  const [loadingToday, setLoadingToday] = useState(false);

  const [calData, setCalData] = useState<ViennaCalendarResponse | null>(null);
  const [loadingCal, setLoadingCal] = useState(false);

  /* Live 1-second Austria clock */
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const updatePrefs = (patch: Partial<PrayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrayerPrefs(next);
      return next;
    });
  };

  /* Fetch today's Vienna prayer times */
  useEffect(() => {
    let cancelled = false;
    const cached = loadCachedViennaDay(dayCacheKey);
    if (cached) setTodayData(cached);
    setLoadingToday(!cached);

    fetch(
      `/api/prayer-times/vienna?date=${encodeURIComponent(vienna.aladhanDate)}&method=${prefs.method}&school=${prefs.school}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ViennaDayResponse | null) => {
        if (!cancelled && data && data.timings?.Fajr) {
          setTodayData(data);
          saveCachedViennaDay(dayCacheKey, data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingToday(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dayCacheKey, vienna.aladhanDate, prefs.method, prefs.school]);

  /* Fetch full Gregorian/Hijri monthly calendar for Vienna */
  useEffect(() => {
    let cancelled = false;
    setLoadingCal(true);
    fetch(
      `/api/prayer-times/vienna/calendar?year=${calYear}&month=${calMonth}&method=${prefs.method}&school=${prefs.school}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ViennaCalendarResponse | null) => {
        if (!cancelled && data && Array.isArray(data.days)) {
          setCalData(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCal(false);
      });

    return () => {
      cancelled = true;
    };
  }, [calYear, calMonth, prefs.method, prefs.school]);

  const hijriToday = useMemo(
    () => getHijriDateForGregorian(now, prefs.hijriOffset),
    [vienna.isoDate, prefs.hijriOffset]
  );

  const nextPrayer = useMemo(
    () => computeNextPrayer(todayData?.timings || null, vienna.secondsOfDay),
    [todayData, vienna.secondsOfDay]
  );

  const upcomingEvents = useMemo(
    () => getUpcomingIslamicEvents(now, prefs.hijriOffset),
    [vienna.isoDate, prefs.hijriOffset]
  );

  /* Build Austrian Monday-first monthly calendar grid (works online AND offline!) */
  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    /* Weekday of 1st of month: JS getUTCDay() 0=Sun..6=Sat -> Monday-first 0=Mon..6=Sun */
    const firstWeekdayJs = new Date(Date.UTC(calYear, calMonth - 1, 1, 12)).getUTCDay();
    const leadingBlanks = (firstWeekdayJs + 6) % 7;

    const apiByDay = new Map<number, ViennaCalendarDay>();
    if (calData && calData.year === calYear && calData.month === calMonth) {
      for (const d of calData.days) {
        apiByDay.set(d.gregorianDay, d);
      }
    }

    const cells: Array<
      | { blank: true; key: string }
      | {
          blank: false;
          key: string;
          gDay: number;
          isToday: boolean;
          isFriday: boolean;
          hijriDay: number;
          hijriMonth: number;
          hijriYear: number;
          hijriMonthShort: string;
          isWhiteDay: boolean;
          apiDay: ViennaCalendarDay | null;
        }
    > = [];

    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ blank: true, key: `b-${i}` });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const utcNoon = new Date(Date.UTC(calYear, calMonth - 1, d, 12, 0, 0));
      const wd = utcNoon.getUTCDay();
      const apiDay = apiByDay.get(d) || null;
      const localHijri = getHijriDateForGregorian(utcNoon, prefs.hijriOffset);

      /* Use local Umm al-Qura with user's hijriOffset if offset != 0 or API missing, else AlAdhan Hijri */
      const hDay = prefs.hijriOffset === 0 && apiDay ? apiDay.hijriDay : localHijri.day;
      const hMonth = prefs.hijriOffset === 0 && apiDay ? apiDay.hijriMonth : localHijri.month;
      const hYear = prefs.hijriOffset === 0 && apiDay ? apiDay.hijriYear : localHijri.year;

      cells.push({
        blank: false,
        key: `${calYear}-${calMonth}-${d}`,
        gDay: d,
        isToday: calYear === vienna.year && calMonth === vienna.month && d === vienna.day,
        isFriday: wd === 5,
        hijriDay: hDay,
        hijriMonth: hMonth,
        hijriYear: hYear,
        hijriMonthShort: getHijriMonthMeta(hMonth).shortDe,
        isWhiteDay: hDay === 13 || hDay === 14 || hDay === 15,
        apiDay,
      });
    }

    return cells;
  }, [calYear, calMonth, calData, prefs.hijriOffset, vienna.year, vienna.month, vienna.day]);

  const monthHijriSpan = useMemo(() => {
    const valid = calendarCells.filter((c): c is Extract<typeof c, { blank: false }> => !c.blank);
    if (!valid.length) return '';
    const first = valid[0];
    const last = valid[valid.length - 1];
    const m1 = getHijriMonthMeta(first.hijriMonth).de;
    const m2 = getHijriMonthMeta(last.hijriMonth).de;
    if (first.hijriMonth === last.hijriMonth) {
      return `${m1} ${first.hijriYear} n. H.`;
    }
    return first.hijriYear === last.hijriYear
      ? `${m1} – ${m2} ${first.hijriYear} n. H.`
      : `${m1} ${first.hijriYear} – ${m2} ${last.hijriYear} n. H.`;
  }, [calendarCells]);

  const selectedCell = useMemo(() => {
    return (
      calendarCells.find((c) => !c.blank && c.gDay === selectedDayNum) ||
      calendarCells.find((c) => !c.blank && c.isToday) ||
      calendarCells.find((c) => !c.blank) ||
      null
    );
  }, [calendarCells, selectedDayNum]);

  const shiftMonth = (delta: number) => {
    let m = calMonth + delta;
    let y = calYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setCalYear(y);
    setCalMonth(m);
    setSelectedDayNum(1);
  };

  const jumpToToday = () => {
    setCalYear(vienna.year);
    setCalMonth(vienna.month);
    setSelectedDayNum(vienna.day);
  };

  const currentMonthMeta = getHijriMonthMeta(hijriToday.month);
  const yearProgressPct = Math.round(((hijriToday.month - 1 + hijriToday.day / 30) / 12) * 100);

  return (
    <div className="flex flex-col gap-3">
      {/* 1. Hero: Live Austria Clock + Hijri Date + Next Vienna Prayer */}
      <section
        className="box"
        style={{
          marginBottom: 0,
          background: 'color-mix(in srgb, var(--ac) 6%, var(--card))',
          borderColor: 'color-mix(in srgb, var(--ac) 24%, var(--bd))',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ac)]">
              <MapPin size={14} />
              <span>Wien, Österreich · Zeitzone Europe/Vienna ({vienna.tzLabel})</span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <div className="text-4xl font-bold tracking-tight tabular-nums text-[var(--fg)]">
                {vienna.timeStr}
              </div>
              <div className="text-sm text-[var(--mu)]">{vienna.dateLongDe}</div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
              <span className="text-base font-bold text-[var(--ac)]">
                {hijriToday.day}. {hijriToday.monthNameDe} {hijriToday.year} n. H.
              </span>
              <span
                dir="rtl"
                className="text-xl text-[var(--fg)]"
                style={{ fontFamily: 'var(--af), serif' }}
              >
                {toArabicDigits(hijriToday.day)} {hijriToday.monthNameAr}{' '}
                {toArabicDigits(hijriToday.year)} هـ
              </span>
              {hijriToday.isSacred && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[color-mix(in_srgb,var(--wa)_18%,var(--card))] text-[var(--fg)]">
                  Heiliger Monat
                </span>
              )}
            </div>
          </div>

          {/* Right side: Next Prayer Countdown Card */}
          <div className="flex flex-col gap-2 min-w-[220px] flex-1 sm:flex-initial">
            {nextPrayer ? (
              <div className="rounded-xl p-3 bg-[var(--card)] border border-[var(--bd)]">
                <div className="flex items-center justify-between gap-3 text-xs text-[var(--mu)] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Clock size={13} className="text-[var(--ac)]" />
                    <span>Nächstes Gebet in Wien</span>
                  </span>
                  <span
                    dir="rtl"
                    className="text-sm text-[var(--ac)]"
                    style={{ fontFamily: 'var(--af), serif' }}
                  >
                    {nextPrayer.nextAr}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-lg font-bold text-[var(--fg)]">
                    {nextPrayer.nextLabel} · {nextPrayer.nextTime}
                  </span>
                  <span className="text-base font-semibold tabular-nums text-[var(--ac)]">
                    in {formatCountdown(nextPrayer.secondsUntil)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full overflow-hidden bg-[var(--of)]">
                  <div
                    className="h-full rounded-full bg-[var(--ac)] transition-all"
                    style={{ width: `${nextPrayer.progressPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-[var(--mu)] mt-1">
                  Aktuelle Zeitspanne: nach {nextPrayer.currentLabel}
                </div>
              </div>
            ) : (
              <div className="rounded-xl p-3 bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--mu)]">
                {loadingToday ? 'Gebetszeiten für Wien werden geladen…' : 'Offline – keine gecachten Zeiten für heute.'}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Vienna Prayer Times Today */}
      <section className="box" style={{ marginBottom: 0 }}>
        <div className="box-hd">
          <span className="inline-flex items-center gap-2">
            <Sun size={16} className="text-[var(--ac)]" />
            <span>Gebetszeiten Wien – Heute ({vienna.aladhanDate.replace(/-/g, '.')})</span>
          </span>
          <button
            type="button"
            className="hifz-btn sm ghost"
            onClick={() => setShowSettings((v) => !v)}
          >
            <SlidersHorizontal size={13} />
            <span>Berechnung</span>
          </button>
        </div>

        {showSettings && (
          <div className="mb-3 p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] flex flex-wrap gap-3 items-end">
            <label className="flex flex-col gap-1 text-xs text-[var(--mu)] flex-1 min-w-[190px]">
              <span>Berechnungsmethode (Wien)</span>
              <select
                className="hifz-select"
                value={prefs.method}
                onChange={(e) => updatePrefs({ method: Number(e.target.value) })}
              >
                {PRAYER_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-[var(--mu)] min-w-[160px]">
              <span>ʿAṣr-Berechnung</span>
              <select
                className="hifz-select"
                value={prefs.school}
                onChange={(e) => updatePrefs({ school: Number(e.target.value) === 1 ? 1 : 0 })}
              >
                <option value={0}>Standard (Shāfiʿī / Mālikī / Ḥanbalī)</option>
                <option value={1}>Ḥanafī</option>
              </select>
            </label>

            <div className="flex flex-col gap-1 text-xs text-[var(--mu)]">
              <span>Hijri-Anpassung (Mondsichtung)</span>
              <div className="flex items-center gap-1">
                {[-1, 0, 1].map((off) => (
                  <button
                    key={off}
                    type="button"
                    className={`hifz-btn sm ${prefs.hijriOffset === off ? 'pri' : ''}`}
                    onClick={() => updatePrefs({ hijriOffset: off })}
                  >
                    {off > 0 ? `+${off} Tag` : off < 0 ? `${off} Tag` : 'Standard'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {PRAYER_ROWS.map((row) => {
            const timeVal = todayData?.timings?.[row.key] || '–:–';
            const isNext = nextPrayer?.nextKey === row.key;
            const isCurrent = nextPrayer?.currentKey === row.key && row.isPrayer;
            return (
              <div
                key={row.key}
                className={`rounded-xl p-3 border transition flex flex-col justify-between ${
                  isNext
                    ? 'bg-[color-mix(in_srgb,var(--ac)_13%,var(--card))] border-[var(--ac)]'
                    : isCurrent
                      ? 'bg-[color-mix(in_srgb,var(--fe)_8%,var(--card))] border-[color-mix(in_srgb,var(--fe)_35%,var(--bd))]'
                      : 'bg-[var(--bg)] border-[var(--bd)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[var(--fg)]">{row.label}</span>
                  <span
                    dir="rtl"
                    className="text-sm text-[var(--mu)]"
                    style={{ fontFamily: 'var(--af), serif' }}
                  >
                    {row.ar}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-1">
                  <span className="text-xl font-bold tabular-nums text-[var(--fg)]">{timeVal}</span>
                  {isNext && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ac)]">
                      Als Nächstes
                    </span>
                  )}
                  {!isNext && isCurrent && (
                    <span className="text-[10px] font-semibold text-[var(--fe)]">Aktiv</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Quiet Night / Fasting Times Strip */}
        {todayData?.timings && (
          <div className="mt-2.5 pt-2.5 border-t border-[var(--bd)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mu)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {todayData.timings.Imsak && (
                <span>
                  Imsāk: <b className="text-[var(--fg)] tabular-nums">{todayData.timings.Imsak}</b>
                </span>
              )}
              {todayData.timings.Midnight && (
                <span>
                  Islam. Mitternacht:{' '}
                  <b className="text-[var(--fg)] tabular-nums">{todayData.timings.Midnight}</b>
                </span>
              )}
              {todayData.timings.Lastthird && (
                <span>
                  Letztes Nachtdrittel (Tahajjud):{' '}
                  <b className="text-[var(--fg)] tabular-nums">{todayData.timings.Lastthird}</b>
                </span>
              )}
            </div>
            <span>Qibla ab Wien: ~136,7° (Südost)</span>
          </div>
        )}
      </section>

      {/* 3. Where We Are in the Hijri Year ("Wo wir sind") + Upcoming Events */}
      <section className="box" style={{ marginBottom: 0 }}>
        <div className="box-hd">
          <span className="inline-flex items-center gap-2">
            <Compass size={16} className="text-[var(--ac)]" />
            <span>
              Wo wir im Hijri-Jahr {hijriToday.year} stehen · Monat {hijriToday.month} von 12
            </span>
          </span>
          <span className="text-xs font-semibold text-[var(--ac)]">{yearProgressPct}% des Jahres</span>
        </div>

        {/* Progress summary for current Hijri month */}
        <div className="mb-3 p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">
              Aktuell: {hijriToday.day}. {currentMonthMeta.de} ({currentMonthMeta.ar}) ·{' '}
              {hijriToday.year} n. H.
            </div>
            <div className="text-xs text-[var(--mu)] mt-0.5">{currentMonthMeta.note}</div>
          </div>
          <div className="text-xs text-[var(--mu)]">
            Tag {hijriToday.day} von ~{todayData?.hijri?.monthDays || 30}
          </div>
        </div>

        {/* 12 Hijri Months Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 mb-4">
          {HIJRI_MONTHS.map((m) => {
            const isCurrent = m.number === hijriToday.month;
            const isPast = m.number < hijriToday.month;
            const isRamadan = m.number === 9;
            return (
              <div
                key={m.number}
                className={`rounded-xl px-2.5 py-2 border text-xs transition ${
                  isCurrent
                    ? 'bg-[color-mix(in_srgb,var(--ac)_14%,var(--card))] border-[var(--ac)]'
                    : isPast
                      ? 'bg-[var(--bg)] border-[var(--bd)] opacity-60'
                      : 'bg-[var(--card)] border-[var(--bd)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-[var(--fg)]">
                    {m.number}. {m.de}
                  </span>
                  <span
                    dir="rtl"
                    className="text-sm text-[var(--mu)]"
                    style={{ fontFamily: 'var(--af), serif' }}
                  >
                    {m.ar}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-1 text-[11px]">
                  {isCurrent ? (
                    <span className="font-bold text-[var(--ac)]">● Hier sind wir (Tag {hijriToday.day})</span>
                  ) : isRamadan ? (
                    <span className="text-[var(--ac)] font-medium">Fastenmonat</span>
                  ) : m.sacred ? (
                    <span className="text-[var(--mu)]">Heiliger Monat</span>
                  ) : isPast ? (
                    <span className="text-[var(--mu)]">Vergangen</span>
                  ) : (
                    <span className="text-[var(--mu)]">Kommend</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Upcoming Islamic Milestones */}
        <div className="pt-3 border-t border-[var(--bd)]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)] mb-2">
            <Sparkles size={14} className="text-[var(--ac)]" />
            <span>Nächste islamische Tage &amp; Anlässe</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {upcomingEvents.slice(0, 6).map((ev) => (
              <div
                key={`${ev.title}-${ev.hijriLabel}`}
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                  ev.highlight
                    ? 'bg-[color-mix(in_srgb,var(--ac)_6%,var(--card))] border-[color-mix(in_srgb,var(--ac)_25%,var(--bd))]'
                    : 'bg-[var(--bg)] border-[var(--bd)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--fg)] truncate">{ev.title}</div>
                  <div className="text-[11px] text-[var(--mu)]">
                    {ev.hijriLabel} · ca. {ev.gregorianApprox}
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold tabular-nums text-[var(--ac)]">
                  {ev.daysUntil === 0
                    ? 'Heute'
                    : ev.daysUntil === 1
                      ? 'Morgen'
                      : `in ${ev.daysUntil} T.`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Interactive Hijri & Austria Monthly Calendar */}
      <section className="box" style={{ marginBottom: 0 }}>
        <div className="box-hd">
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} className="text-[var(--ac)]" />
              <span>
                {MONTHS_DE[calMonth - 1]} {calYear} · {monthHijriSpan}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="hifz-btn sm"
              onClick={() => shiftMonth(-1)}
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft size={14} />
            </button>
            <button type="button" className="hifz-btn sm" onClick={jumpToToday}>
              Heute
            </button>
            <button
              type="button"
              className="hifz-btn sm"
              onClick={() => shiftMonth(1)}
              aria-label="Nächster Monat"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Weekday Headers (Monday–Sunday Austrian standard) */}
        <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[11px] font-semibold text-[var(--mu)]">
          {WEEKDAYS_AT.map((wd) => (
            <div key={wd} className={wd === 'Fr' ? 'text-[var(--ac)]' : ''}>
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            if (cell.blank) {
              return <div key={cell.key} className="h-14 rounded-lg" />;
            }
            const isSelected = selectedCell && !selectedCell.blank && selectedCell.gDay === cell.gDay;
            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedDayNum(cell.gDay)}
                className={`h-14 rounded-lg p-1.5 border text-left flex flex-col justify-between transition cursor-pointer ${
                  cell.isToday
                    ? 'bg-[var(--ac)] text-white border-[var(--ac)]'
                    : isSelected
                      ? 'bg-[color-mix(in_srgb,var(--ac)_14%,var(--card))] border-[var(--ac)] text-[var(--fg)]'
                      : cell.isFriday
                        ? 'bg-[color-mix(in_srgb,var(--ac)_5%,var(--card))] border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)]'
                        : 'bg-[var(--bg)] border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-bold tabular-nums">{cell.gDay}</span>
                  {cell.isWhiteDay && (
                    <Moon
                      size={10}
                      className={cell.isToday ? 'text-white/90' : 'text-[var(--ac)]'}
                      aria-label="Weißer Tag (Ayyām al-Bīḍ)"
                    />
                  )}
                </div>
                <div
                  className={`text-[10px] leading-tight truncate tabular-nums ${
                    cell.isToday ? 'text-white/90 font-medium' : 'text-[var(--mu)]'
                  }`}
                >
                  {cell.hijriDay === 1 ? `${cell.hijriDay}. ${cell.hijriMonthShort}` : `${cell.hijriDay}.`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--mu)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[var(--ac)]" />
            Heute (Wo wir sind)
          </span>
          <span className="inline-flex items-center gap-1">
            <Moon size={11} className="text-[var(--ac)]" />
            Weiße Tage (13.–15. Hijri · Fastentage)
          </span>
          <span>Oben: Österreich-Datum · Unten: Hijri-Tag</span>
          {loadingCal && <span>· Lade Zeiten…</span>}
        </div>

        {/* Selected Day Details (Vienna Prayer Times for clicked day) */}
        {selectedCell && !selectedCell.blank && (
          <div className="mt-3 pt-3 border-t border-[var(--bd)]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <div className="text-sm font-semibold text-[var(--fg)]">
                {selectedCell.gDay}. {MONTHS_DE[calMonth - 1]} {calYear} ·{' '}
                <span className="text-[var(--ac)]">
                  {selectedCell.hijriDay}. {getHijriMonthMeta(selectedCell.hijriMonth).de}{' '}
                  {selectedCell.hijriYear} n. H.
                </span>
              </div>
              {selectedCell.isWhiteDay && (
                <span className="text-[11px] font-medium text-[var(--ac)]">
                  Weißer Tag (Ayyām al-Bīḍ)
                </span>
              )}
            </div>

            {selectedCell.apiDay ? (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                {PRAYER_ROWS.map((row) => (
                  <div
                    key={row.key}
                    className="rounded-lg py-1.5 px-2 bg-[var(--bg)] border border-[var(--bd)]"
                  >
                    <div className="text-[10px] text-[var(--mu)] truncate">{row.label.split(' ')[0]}</div>
                    <div className="text-xs font-bold tabular-nums text-[var(--fg)]">
                      {selectedCell.apiDay!.timings[row.key] || '–'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-[var(--mu)]">
                {loadingCal
                  ? 'Gebetszeiten für diesen Tag werden geladen…'
                  : 'Gebetszeiten für diesen Monat im Offline-Modus nicht zwischengespeichert.'}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
