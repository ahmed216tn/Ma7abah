import type { LibDoc, MushafDataset, QuranIndex } from '../types/hifz';

export const ar = (n: number | string) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const kk = (k: number) => `${Math.floor(k / 1000)}:${k % 1000}`;

export const sura = (k: number) => Math.floor(k / 1000);

export const pad3 = (n: number) => String(n).padStart(3, '0');

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export const parseDay = (s?: string) => {
  const [y, m, d] = (s || '').split('-').map(Number);
  return y ? new Date(y, m - 1, d) : new Date();
};

export const daysBetween = (a: string, b: string) =>
  Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);

export const addDays = (s: string, n: number) => {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export const weekStart = (s: string) => {
  const d = parseDay(s);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export const stripHar = (s: string) =>
  String(s || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');

export const nrm = (t: string) =>
  String(t || '')
    .replace(/\u0670/g, 'ا')
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A ]/g, ' ')
    .trim();

export const lev = (a: string, b: string) => {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = !i
        ? j
        : Math.min(
            d[i - 1][j] + 1,
            d[i][j - 1] + 1,
            d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
          );
    }
  }
  return d[a.length][b.length];
};

export const sim = (a: string, b: string) =>
  lev(a, b) <= Math.floor(Math.max(a.length, b.length) / 4);

export function cmpWords(ex: string[], hy: string[]): number[] {
  const n = ex.length;
  const m = hy.length;
  const D2: number[][] = [];
  for (let i = 0; i <= n; i++) {
    D2[i] = [];
    for (let j = 0; j <= m; j++) {
      D2[i][j] = !i
        ? j
        : !j
          ? i
          : Math.min(
              D2[i - 1][j] + 1,
              D2[i][j - 1] + 1,
              D2[i - 1][j - 1] + (sim(ex[i - 1], hy[j - 1]) ? 0 : 1)
            );
    }
  }
  const r = Array<number>(n).fill(0);
  let i = n;
  let j = m;
  while (i > 0) {
    const s2 = j > 0 && sim(ex[i - 1], hy[j - 1]);
    if (j > 0 && D2[i][j] === D2[i - 1][j - 1] + (s2 ? 0 : 1)) {
      r[i - 1] = s2 ? 1 : 0;
      i--;
      j--;
    } else if (D2[i][j] === D2[i - 1][j] + 1) {
      r[i - 1] = 0;
      i--;
    } else {
      j--;
    }
  }
  return r;
}

export function jz(p: number, Z: number[]): number {
  let j = 0;
  while (j < 29 && Z[j + 1] <= p) j++;
  return j;
}

export function buildQuranIndex(dataset: MushafDataset): QuranIndex {
  const A: QuranIndex['A'] = {};
  const PA: number[][] = [];
  const SA: number[][] = [];
  for (let s = 1; s <= 114; s++) SA[s] = [];

  dataset.p.forEach((pg, i) => {
    const seen: number[] = [];
    pg.forEach((l) => {
      if (l[0] === 0) {
        l[1].forEach((w) => {
          const k = w[1];
          if (!A[k]) {
            A[k] = { w: [], pg: i + 1 };
            SA[sura(k)].push(k);
          }
          if (w[0] !== 0) {
            A[k].w.push([w[0], w[2]]);
          }
          if (!seen.includes(k)) seen.push(k);
        });
      }
    });
    PA[i + 1] = seen;
  });

  return {
    A,
    PA,
    SA,
    P: dataset.p,
    S: dataset.s,
    Z: dataset.z,
    b: dataset.b,
  };
}

const normPageCache = new Map<string, string>();

function nrmPage(doc: LibDoc, pg: { p: number; text: string }): string {
  const key = `${doc.id}:${pg.p}`;
  let v = normPageCache.get(key);
  if (v === undefined) {
    v = nrm(pg.text || '').replace(/\s+/g, ' ').trim();
    normPageCache.set(key, v);
  }
  return v;
}

function refRe(s: number, a: number): RegExp[] {
  return [
    new RegExp(`(?:^|[^\\d:])${s}\\s*[:：]\\s*${a}(?!\\d)`),
    new RegExp(`(?:^|[^\\u0660-\\u0669:])${ar(s)}\\s*[:：]\\s*${ar(a)}(?![\\u0660-\\u0669])`),
  ];
}

export function docHitsForVerse(
  quran: QuranIndex,
  doc: LibDoc | undefined | null,
  k: number,
  loose = false
): Array<{ page: number; txt: string }> {
  const s = sura(k);
  const a = k % 1000;
  const res: Array<{ page: number; txt: string }> = [];
  const seen = new Set<number>();
  if (!doc || !Array.isArray(doc.pages)) return res;

  const rr = refRe(s, a);
  const ws = (quran.A[k]?.w || []).map((w) => nrm(w[0])).filter(Boolean);
  const nd = ws.length >= 3 ? ws.slice(0, Math.min(5, ws.length)).join(' ') : '';

  ((doc.map && doc.map[kk(k)]) || []).forEach((pn) => {
    const pg = doc.pages.find((x) => x.p === pn);
    if (pg && !seen.has(pg.p)) {
      res.push({ page: pg.p, txt: pg.text || '' });
      seen.add(pg.p);
    }
  });

  doc.pages.forEach((pg) => {
    const x = pg.text || '';
    if (!seen.has(pg.p) && rr.some((r) => r.test(x))) {
      res.push({ page: pg.p, txt: x });
      seen.add(pg.p);
    }
  });

  if (nd) {
    doc.pages.forEach((pg) => {
      if (!seen.has(pg.p) && nrmPage(doc, pg).includes(nd)) {
        res.push({ page: pg.p, txt: pg.text || '' });
        seen.add(pg.p);
      }
    });
  }

  if (loose && quran.S[s - 1]) {
    const nm = `سورة ${quran.S[s - 1][2]}`;
    doc.pages.forEach((pg) => {
      if (!seen.has(pg.p) && (pg.text || '').includes(nm)) {
        res.push({ page: pg.p, txt: pg.text || '' });
        seen.add(pg.p);
      }
    });
  }

  return res;
}

export function snippetForVerse(txt: string, k: number): string {
  let i = -1;
  for (const r of refRe(sura(k), k % 1000)) {
    const m = r.exec(txt);
    if (m) {
      i = m.index;
      break;
    }
  }
  const st = Math.max(0, i < 0 ? 0 : i - 60);
  return (st ? '… ' : '') + txt.slice(st, st + 300).replace(/\s+/g, ' ');
}

export function findPdfMatchesForVerse(
  quran: QuranIndex,
  libDocs: LibDoc[],
  k: number
): Array<{ doc: LibDoc; page: number; snippet: string }> {
  const hits: Array<{ doc: LibDoc; page: number; snippet: string }> = [];
  libDocs.forEach((doc) => {
    docHitsForVerse(quran, doc, k, true).forEach((h) => {
      hits.push({ doc, page: h.page, snippet: snippetForVerse(h.txt, k) });
    });
  });
  return hits;
}

export function getVerseOfDayKey(quran: QuranIndex): number {
  const allKeys = Object.keys(quran.A).map(Number);
  if (!allKeys.length) return 1001;
  const dayNum = Math.abs(daysBetween('2026-01-01', today()));
  return allKeys[dayNum % allKeys.length] || 1001;
}

export const SRS_INTERVALS = [1, 2, 4, 8, 16, 32];
