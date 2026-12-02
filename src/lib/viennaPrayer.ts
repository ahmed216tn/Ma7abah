export interface ViennaPrayerTimings {
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
  Imsak?: string;
  Midnight?: string;
  Lastthird?: string;
}

export interface HijriDateInfo {
  day: number;
  month: number;
  year: number;
  monthNameDe: string;
  monthNameAr: string;
  monthDays: number;
  isSacred: boolean;
}

export interface ViennaDayResponse {
  city: string;
  country: string;
  timezone: string;
  method: number;
  school: number;
  timings: ViennaPrayerTimings;
  gregorianDate: string;
  hijri: {
    day: number;
    month: number;
    monthEn: string;
    monthAr: string;
    year: number;
    monthDays: number;
    holidays: string[];
  } | null;
}

export interface ViennaCalendarDay {
  gregorianDay: number;
  gregorianMonth: number;
  gregorianYear: number;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthAr: string;
  hijriYear: number;
  holidays: string[];
  timings: ViennaPrayerTimings;
}

export interface ViennaCalendarResponse {
  year: number;
  month: number;
  method: number;
  school: number;
  days: ViennaCalendarDay[];
}

export interface HijriMonthMeta {
  number: number;
  de: string;
  shortDe: string;
  ar: string;
  sacred: boolean;
  note: string;
}

export const HIJRI_MONTHS: HijriMonthMeta[] = [
  { number: 1, de: 'Muḥarram', shortDe: 'Muḥ.', ar: 'مُحَرَّم', sacred: true, note: 'Heiliger Monat · ʿĀshūrāʾ (10.)' },
  { number: 2, de: 'Ṣafar', shortDe: 'Ṣaf.', ar: 'صَفَر', sacred: false, note: '2. Monat des islamischen Jahres' },
  { number: 3, de: 'Rabīʿ al-Awwal', shortDe: 'Rab. I', ar: 'رَبِيع الأَوَّل', sacred: false, note: 'Geburtsmonat des Propheten ﷺ' },
  { number: 4, de: 'Rabīʿ ath-Thānī', shortDe: 'Rab. II', ar: 'رَبِيع الثَّانِي', sacred: false, note: '4. Monat des islamischen Jahres' },
  { number: 5, de: 'Jumādā l-Ūlā', shortDe: 'Jum. I', ar: 'جُمَادَى الأُولَى', sacred: false, note: '5. Monat des islamischen Jahres' },
  { number: 6, de: 'Jumādā th-Thāniya', shortDe: 'Jum. II', ar: 'جُمَادَى الآخِرَة', sacred: false, note: '6. Monat des islamischen Jahres' },
  { number: 7, de: 'Rajab', shortDe: 'Raj.', ar: 'رَجَب', sacred: true, note: 'Heiliger Monat · Isrāʾ & Miʿrāj (27.)' },
  { number: 8, de: 'Shaʿbān', shortDe: 'Shaʿb.', ar: 'شَعْبَان', sacred: false, note: 'Vorbereitungsmonat auf Ramaḍān' },
  { number: 9, de: 'Ramaḍān', shortDe: 'Ram.', ar: 'رَمَضَان', sacred: false, note: 'Fastenmonat & Offenbarung des Qurʾān' },
  { number: 10, de: 'Shawwāl', shortDe: 'Shaw.', ar: 'شَوَّال', sacred: false, note: 'ʿĪd al-Fiṭr (1.) · 6 Fastentage' },
  { number: 11, de: 'Dhū l-Qaʿda', shortDe: 'Qaʿda', ar: 'ذُو الْقَعْدَة', sacred: true, note: 'Heiliger Monat' },
  { number: 12, de: 'Dhū l-Ḥijja', shortDe: 'Ḥijja', ar: 'ذُو الْحِجَّة', sacred: true, note: 'Heiliger Monat · Ḥajj, ʿArafa (9.), ʿĪd al-Aḍḥā (10.)' },
];

export const PRAYER_METHODS = [
  { id: 13, label: 'Wien / Diyanet (Österreich Standard)' },
  { id: 3, label: 'Muslim World League (MWL)' },
  { id: 5, label: 'Ägyptische Behörde (IGGÖ-nah)' },
  { id: 4, label: 'Umm al-Qura (Mekka)' },
  { id: 2, label: 'ISNA' },
] as const;

export const PRAYER_ROWS: Array<{
  key: keyof ViennaPrayerTimings;
  label: string;
  ar: string;
  isPrayer: boolean;
}> = [
  { key: 'Fajr', label: 'Fajr', ar: 'الفجر', isPrayer: true },
  { key: 'Sunrise', label: 'Shurūq (Sonnenaufgang)', ar: 'الشروق', isPrayer: false },
  { key: 'Dhuhr', label: 'Ẓuhr', ar: 'الظهر', isPrayer: true },
  { key: 'Asr', label: 'ʿAṣr', ar: 'العصر', isPrayer: true },
  { key: 'Maghrib', label: 'Maghrib', ar: 'المغرب', isPrayer: true },
  { key: 'Isha', label: 'ʿIshāʾ', ar: 'العشاء', isPrayer: true },
];

export const PRAYER_PREFS_KEY = 'mahabba_vienna_prayer_prefs_v1';
const DAY_CACHE_KEY = 'mahabba_vienna_prayer_day_cache_v1';

export interface PrayerPrefs {
  method: number;
  school: 0 | 1;
  hijriOffset: number;
}

export function loadPrayerPrefs(): PrayerPrefs {
  try {
    const raw = localStorage.getItem(PRAYER_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        method: [2, 3, 4, 5, 13].includes(Number(p.method)) ? Number(p.method) : 13,
        school: Number(p.school) === 1 ? 1 : 0,
        hijriOffset: Math.max(-2, Math.min(2, Number(p.hijriOffset) || 0)),
      };
    }
  } catch {
    /* ignore */
  }
  return { method: 13, school: 0, hijriOffset: 0 };
}

export function savePrayerPrefs(prefs: PrayerPrefs) {
  try {
    localStorage.setItem(PRAYER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function loadCachedViennaDay(cacheKey: string): ViennaDayResponse | null {
  try {
    const raw = localStorage.getItem(DAY_CACHE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw) as Record<string, ViennaDayResponse>;
    return obj[cacheKey] || null;
  } catch {
    return null;
  }
}

export function saveCachedViennaDay(cacheKey: string, data: ViennaDayResponse) {
  try {
    const raw = localStorage.getItem(DAY_CACHE_KEY);
    const obj = raw ? (JSON.parse(raw) as Record<string, ViennaDayResponse>) : {};
    const keys = Object.keys(obj);
    if (keys.length > 12) {
      delete obj[keys[0]];
    }
    obj[cacheKey] = data;
    localStorage.setItem(DAY_CACHE_KEY, JSON.stringify(obj));
  } catch {
    /* ignore */
  }
}

export interface ViennaNowParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
  secondsOfDay: number;
  timeStr: string;
  shortTimeStr: string;
  dateLongDe: string;
  weekdayShortDe: string;
  isoDate: string;
  aladhanDate: string;
  tzLabel: string;
}

const viennaPartsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const viennaDateLongFmt = new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const viennaWeekdayShortFmt = new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna',
  weekday: 'short',
});

const viennaTzFmt = new Intl.DateTimeFormat('de-AT', {
  timeZone: 'Europe/Vienna',
  timeZoneName: 'short',
});

export function getViennaNowParts(now: Date = new Date()): ViennaNowParts {
  const parts = viennaPartsFmt.formatToParts(now);
  const getNum = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const year = getNum('year');
  const month = getNum('month');
  const day = getNum('day');
  const hours = getNum('hour');
  const minutes = getNum('minute');
  const seconds = getNum('second');

  const pad = (n: number) => String(n).padStart(2, '0');
  const tzPart = viennaTzFmt.formatToParts(now).find((p) => p.type === 'timeZoneName')?.value || 'MEZ';

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    secondsOfDay: hours * 3600 + minutes * 60 + seconds,
    timeStr: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    shortTimeStr: `${pad(hours)}:${pad(minutes)}`,
    dateLongDe: viennaDateLongFmt.format(now),
    weekdayShortDe: viennaWeekdayShortFmt.format(now),
    isoDate: `${year}-${pad(month)}-${pad(day)}`,
    aladhanDate: `${pad(day)}-${pad(month)}-${year}`,
    tzLabel: tzPart,
  };
}

/**
 * Offline-safe Hijri date computation for any Date in Europe/Vienna timezone,
 * with optional +/- day moon-sighting offset.
 */
export function getHijriDateForGregorian(date: Date, dayOffset = 0): HijriDateInfo {
  const shifted = new Date(date.getTime() + dayOffset * 86400000);
  const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    timeZone: 'Europe/Vienna',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
  const parts = fmt.formatToParts(shifted);
  const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
  const month = Math.max(1, Math.min(12, Number(parts.find((p) => p.type === 'month')?.value || 1)));
  const year = Number(parts.find((p) => p.type === 'year')?.value || 1448);
  const meta = HIJRI_MONTHS[month - 1] || HIJRI_MONTHS[0];
  return {
    day,
    month,
    year,
    monthNameDe: meta.de,
    monthNameAr: meta.ar,
    monthDays: 30,
    isSacred: meta.sacred,
  };
}

export function getHijriMonthMeta(monthNum: number): HijriMonthMeta {
  return HIJRI_MONTHS[Math.max(0, Math.min(11, monthNum - 1))] || HIJRI_MONTHS[0];
}

export function toArabicDigits(input: string | number): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(input).replace(/\d/g, (d) => map[Number(d)] || d);
}

export function parseTimeToSeconds(hhmm: string): number {
  const m = (hhmm || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return -1;
  return Number(m[1]) * 3600 + Number(m[2]) * 60;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export interface NextPrayerStatus {
  currentKey: keyof ViennaPrayerTimings | null;
  currentLabel: string;
  nextKey: keyof ViennaPrayerTimings;
  nextLabel: string;
  nextAr: string;
  nextTime: string;
  secondsUntil: number;
  progressPct: number;
}

export function computeNextPrayer(
  timings: ViennaPrayerTimings | null,
  viennaSecondsOfDay: number
): NextPrayerStatus | null {
  if (!timings || !timings.Fajr) return null;

  const schedule = PRAYER_ROWS.map((row) => ({
    ...row,
    time: timings[row.key] || '',
    sec: parseTimeToSeconds(timings[row.key] || ''),
  })).filter((r) => r.sec >= 0);

  if (!schedule.length) return null;

  /* Find the next upcoming entry */
  let nextIdx = schedule.findIndex((r) => r.sec > viennaSecondsOfDay);
  let nextEntry = schedule[0];
  let prevEntry = schedule[schedule.length - 1];
  let secondsUntil = 0;
  let spanSeconds = 1;

  if (nextIdx === -1) {
    /* After Isha -> next is tomorrow's Fajr */
    nextEntry = schedule[0];
    prevEntry = schedule[schedule.length - 1];
    secondsUntil = 86400 - viennaSecondsOfDay + nextEntry.sec;
    spanSeconds = 86400 - prevEntry.sec + nextEntry.sec;
  } else {
    nextEntry = schedule[nextIdx];
    prevEntry = nextIdx === 0 ? schedule[schedule.length - 1] : schedule[nextIdx - 1];
    secondsUntil = nextEntry.sec - viennaSecondsOfDay;
    spanSeconds =
      nextIdx === 0
        ? 86400 - prevEntry.sec + nextEntry.sec
        : nextEntry.sec - prevEntry.sec;
  }

  const elapsed = Math.max(0, spanSeconds - secondsUntil);
  const progressPct = Math.max(0, Math.min(100, Math.round((elapsed / Math.max(1, spanSeconds)) * 100)));

  return {
    currentKey: prevEntry.key,
    currentLabel: prevEntry.label,
    nextKey: nextEntry.key,
    nextLabel: nextEntry.label,
    nextAr: nextEntry.ar,
    nextTime: nextEntry.time,
    secondsUntil,
    progressPct,
  };
}

export interface UpcomingIslamicEvent {
  title: string;
  hijriLabel: string;
  daysUntil: number;
  gregorianApprox: string;
  highlight?: boolean;
}

const FIXED_ISLAMIC_MILESTONES: Array<{
  month: number;
  day: number;
  title: string;
  highlight?: boolean;
}> = [
  { month: 1, day: 1, title: 'Islamisches Neujahr (1. Muḥarram)' },
  { month: 1, day: 10, title: 'Tag von ʿĀshūrāʾ (Fastentag)', highlight: true },
  { month: 7, day: 27, title: 'Nacht von Isrāʾ & Miʿrāj' },
  { month: 8, day: 15, title: 'Mitte Shaʿbān (15. Shaʿbān)' },
  { month: 9, day: 1, title: 'Beginn des Monats Ramaḍān', highlight: true },
  { month: 9, day: 27, title: '27. Ramaḍān (letzte 10 Nächte / Qadr)', highlight: true },
  { month: 10, day: 1, title: 'ʿĪd al-Fiṭr (Zuckerfest)', highlight: true },
  { month: 12, day: 9, title: 'Tag von ʿArafa (Fastentag)', highlight: true },
  { month: 12, day: 10, title: 'ʿĪd al-Aḍḥā (Opferfest)', highlight: true },
];

/**
 * Scans forward day-by-day up to 360 days using the Islamic Umm al-Qura calendar
 * so every upcoming Islamic milestone has an exact day count and Gregorian date.
 */
export function getUpcomingIslamicEvents(
  now: Date = new Date(),
  hijriOffset = 0
): UpcomingIslamicEvent[] {
  const results: UpcomingIslamicEvent[] = [];
  const foundKeys = new Set<string>();
  const approxFmt = new Intl.DateTimeFormat('de-AT', {
    timeZone: 'Europe/Vienna',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  let addedWhiteDays = false;

  for (let offset = 0; offset <= 360; offset++) {
    const d = new Date(now.getTime() + offset * 86400000);
    const h = getHijriDateForGregorian(d, hijriOffset);

    if (!addedWhiteDays && h.day === 13) {
      addedWhiteDays = true;
      results.push({
        title: 'Weiße Tage (Ayyām al-Bīḍ · 13.–15.)',
        hijriLabel: `13.–15. ${h.monthNameDe} ${h.year}`,
        daysUntil: offset,
        gregorianApprox: approxFmt.format(d),
      });
    }

    for (const ms of FIXED_ISLAMIC_MILESTONES) {
      const k = `${ms.month}-${ms.day}`;
      if (!foundKeys.has(k) && h.month === ms.month && h.day === ms.day) {
        foundKeys.add(k);
        results.push({
          title: ms.title,
          hijriLabel: `${ms.day}. ${h.monthNameDe} ${h.year}`,
          daysUntil: offset,
          gregorianApprox: approxFmt.format(d),
          highlight: ms.highlight,
        });
      }
    }

    if (addedWhiteDays && foundKeys.size === FIXED_ISLAMIC_MILESTONES.length) {
      break;
    }
  }

  return results.sort((a, b) => a.daysUntil - b.daysUntil);
}
