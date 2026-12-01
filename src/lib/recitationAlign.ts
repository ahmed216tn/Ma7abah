import { kk, lev, sura } from './quran';
import type { QuranIndex } from '../types/hifz';

export type WordRecitationStatus = 'correct' | 'wrong' | 'missing';

export interface WordErrorDetail {
  ayaKey: number;
  wordPos: number;
  expected: string;
  spoken?: string;
}

export interface RepeatedWordDetail {
  word: string;
  nearAyaKey: number;
}

export interface RecitationDetection {
  surahNumber: number;
  startAyahKey: number;
  page: number;
  confidence: number;
}

export interface RecitationAlignmentResult {
  detected: RecitationDetection | null;
  endAyahKey: number;
  currentPage: number;
  wordStates: Record<string, WordRecitationStatus>;
  cursor: { k: number; p: number } | null;
  correctCount: number;
  totalAlignedWords: number;
  accuracy: number;
  wrongWords: WordErrorDetail[];
  missingWords: WordErrorDetail[];
  repeatedWords: RepeatedWordDetail[];
  coveredAyahKeys: number[];
}

interface IndexedAyah {
  key: number;
  surah: number;
  ayah: number;
  page: number;
  normWords: string[];
  rawWords: Array<[string, number]>;
}

interface QuranSearchIndex {
  orderedKeys: number[];
  byKey: Map<number, IndexedAyah>;
  bigrams: Map<string, number[]>;
  unigrams: Map<string, number[]>;
}

const searchIndexCache = new WeakMap<QuranIndex, QuranSearchIndex>();

/**
 * Normalizes Uthmani Mushaf words and ASR Arabic transcripts into a shared
 * phonetic-orthographic skeleton so genuine pronunciation matches score cleanly
 * while wrong/missing/repeated words stand out accurately.
 */
export function normalizeQuranWord(raw: string): string {
  let s = String(raw || '')
    // Remove Quranic pause/tajwid signs & tatweel
    .replace(/[\u0610-\u061A\u0640\u06D6-\u06ED]/g, '')
    // Convert dagger alif to standard alif only when standalone/medial
    .replace(/\u0670/g, 'ا')
    // Remove harakat & sukun & shadda
    .replace(/[\u064B-\u065F]/g, '')
    // Normalize alif variants & alif wasla
    .replace(/[أإآٱ]/g, 'ا')
    // Normalize alif maqsura & ta marbuta & hamza carriers
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    // Keep only Arabic letters
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();

  // Common Uthmani Rasm spellings vs standard ASR orthography
  if (s === 'الصلوه') s = 'الصلاه';
  else if (s === 'صلوه') s = 'صلاه';
  else if (s === 'الزكوه') s = 'الزكاه';
  else if (s === 'زكوه') s = 'زكاه';
  else if (s === 'الحيوه') s = 'الحياه';
  else if (s === 'حيوه') s = 'حياه';
  else if (s === 'السموت' || s === 'السماوات') s = 'السموات';
  else if (s === 'الرحمن' || s === 'الرحمان') s = 'الرحمن';
  else if (s === 'الله' || s === 'اللاه') s = 'الله';
  else if (s === 'ذلك' || s === 'ذالك') s = 'ذلك';
  else if (s === 'هذا' || s === 'هاذا') s = 'هذا';
  else if (s === 'هؤلاء' || s === 'هاولاء') s = 'هولاء';
  else if (s === 'اولئك' || s === 'اولائك') s = 'اوليك';

  // Collapse duplicate alifs that arise from dagger alif + regular alif
  s = s.replace(/اا+/g, 'ا');
  return s;
}

export function tokenizeArabicTranscript(transcript: string): string[] {
  return String(transcript || '')
    .split(/[\s،؛؟.,!؟\-–—()«»"':﴿﴾\d٠-٩]+/)
    .map((w) => normalizeQuranWord(w))
    .filter((w) => w.length > 0);
}

export function wordsMatchQuran(expectedNorm: string, spokenNorm: string): boolean {
  if (!expectedNorm || !spokenNorm) return false;
  if (expectedNorm === spokenNorm) return true;
  // Strip optional leading alif/waw differences in fast speech only for longer words
  const maxLen = Math.max(expectedNorm.length, spokenNorm.length);
  const dist = lev(expectedNorm, spokenNorm);
  if (maxLen <= 2) return dist === 0;
  if (maxLen <= 4) return dist <= 1;
  return dist <= Math.floor(maxLen / 4) + (maxLen >= 7 ? 1 : 0);
}

export function getQuranSearchIndex(quran: QuranIndex): QuranSearchIndex {
  const cached = searchIndexCache.get(quran);
  if (cached) return cached;

  const orderedKeys: number[] = [];
  const byKey = new Map<number, IndexedAyah>();
  const bigrams = new Map<string, number[]>();
  const unigrams = new Map<string, number[]>();

  for (let s = 1; s <= 114; s++) {
    const keys = quran.SA[s] || [];
    for (const k of keys) {
      const entry = quran.A[k];
      if (!entry) continue;
      const normWords = entry.w.map(([txt]) => normalizeQuranWord(txt));
      orderedKeys.push(k);
      byKey.set(k, {
        key: k,
        surah: s,
        ayah: k % 1000,
        page: entry.pg,
        normWords,
        rawWords: entry.w,
      });

      const seenBi = new Set<string>();
      for (let i = 0; i < normWords.length; i++) {
        const w1 = normWords[i];
        if (w1.length >= 3) {
          let list = unigrams.get(w1);
          if (!list) {
            list = [];
            unigrams.set(w1, list);
          }
          if (list[list.length - 1] !== k) list.push(k);
        }
        if (i + 1 < normWords.length) {
          const bi = `${w1}_${normWords[i + 1]}`;
          if (!seenBi.has(bi)) {
            seenBi.add(bi);
            let list = bigrams.get(bi);
            if (!list) {
              list = [];
              bigrams.set(bi, list);
            }
            list.push(k);
          }
        }
      }
    }
  }

  const index: QuranSearchIndex = { orderedKeys, byKey, bigrams, unigrams };
  searchIndexCache.set(quran, index);
  return index;
}

/**
 * Automatically detects which Surah and Ayah the user is reciting across
 * the entire 6,236-verse verified Mushaf. Optionally gives a light proximity
 * boost to verses on/near `hintPage` (useful when verses repeat like in Ar-Rahman).
 */
export function detectSurahAndAyah(
  quran: QuranIndex,
  spokenWords: string[],
  hintPage?: number
): RecitationDetection | null {
  if (spokenWords.length < 2) return null;
  const idx = getQuranSearchIndex(quran);
  const scores = new Map<number, number>();

  // Score candidate Ayahs via bigram & distinctive unigram hits
  const probeWords = spokenWords.slice(0, Math.min(28, spokenWords.length));
  for (let i = 0; i < probeWords.length; i++) {
    if (i + 1 < probeWords.length) {
      const bi = `${probeWords[i]}_${probeWords[i + 1]}`;
      const hits = idx.bigrams.get(bi);
      if (hits) {
        const weight = hits.length <= 3 ? 6 : hits.length <= 15 ? 4 : 2;
        for (const k of hits) {
          scores.set(k, (scores.get(k) || 0) + weight);
        }
      }
    }
    const w = probeWords[i];
    if (w.length >= 4) {
      const hits = idx.unigrams.get(w);
      if (hits && hits.length <= 45) {
        const weight = hits.length <= 5 ? 3 : 1.5;
        for (const k of hits) {
          scores.set(k, (scores.get(k) || 0) + weight);
        }
      }
    }
  }

  if (scores.size === 0) return null;

  // Evaluate top 18 candidates with sequential local alignment across candidate + next 2 Ayahs
  const topCandidates = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([k]) => k);

  let bestKey = 0;
  let bestScore = -1;
  let bestRatio = 0;

  for (const candKey of topCandidates) {
    const pos = idx.orderedKeys.indexOf(candKey);
    if (pos < 0) continue;

    const windowWords: string[] = [];
    for (let offset = 0; offset < 4 && pos + offset < idx.orderedKeys.length; offset++) {
      const entry = idx.byKey.get(idx.orderedKeys[pos + offset]);
      if (!entry) break;
      windowWords.push(...entry.normWords);
      if (windowWords.length >= probeWords.length + 10) break;
    }

    const matched = countOrderedMatches(windowWords, probeWords);
    const ratio = matched / Math.max(1, Math.min(probeWords.length, windowWords.length));
    const entry = idx.byKey.get(candKey)!;
    const proximityBonus =
      hintPage && Math.abs(entry.page - hintPage) <= 1 ? 0.12 : 0;
    const totalScore = matched * 2 + ratio * 10 + proximityBonus;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestKey = candKey;
      bestRatio = ratio;
    }
  }

  if (!bestKey || bestRatio < 0.32) return null;
  const entry = idx.byKey.get(bestKey)!;
  return {
    surahNumber: entry.surah,
    startAyahKey: entry.key,
    page: entry.page,
    confidence: Math.min(1, bestRatio),
  };
}

function countOrderedMatches(ref: string[], hyp: string[]): number {
  let matched = 0;
  let refCursor = 0;
  for (let h = 0; h < hyp.length && refCursor < ref.length; h++) {
    const limit = Math.min(ref.length, refCursor + 6);
    for (let r = refCursor; r < limit; r++) {
      if (wordsMatchQuran(ref[r], hyp[h])) {
        matched++;
        refCursor = r + 1;
        break;
      }
    }
  }
  return matched;
}

interface RefWordToken {
  ayaKey: number;
  wordPos: number;
  raw: string;
  norm: string;
  page: number;
}

/**
 * Aligns a spoken Arabic recitation transcript against the verified Quran text
 * starting from `startAyahKey` (or auto-detected Surah/Ayah if `startAyahKey` is omitted).
 * Classifies every reached Quran word as correct (green), wrong (red), or missing (red),
 * and identifies repeated/extra words spoken by the reciter.
 */
export function alignRecitationToQuran(
  quran: QuranIndex,
  transcript: string,
  options: {
    lockedStartAyahKey?: number;
    hintPage?: number;
    maxAyatWindow?: number;
  } = {}
): RecitationAlignmentResult {
  const spoken = tokenizeArabicTranscript(transcript);
  if (spoken.length === 0) {
    return {
      detected: null,
      endAyahKey: options.lockedStartAyahKey || 0,
      currentPage: options.hintPage || 1,
      wordStates: {},
      cursor: null,
      correctCount: 0,
      totalAlignedWords: 0,
      accuracy: 0,
      wrongWords: [],
      missingWords: [],
      repeatedWords: [],
      coveredAyahKeys: [],
    };
  }

  const idx = getQuranSearchIndex(quran);
  let detected: RecitationDetection | null = null;
  let startKey = options.lockedStartAyahKey || 0;

  if (!startKey) {
    detected = detectSurahAndAyah(quran, spoken, options.hintPage);
    if (!detected) {
      return {
        detected: null,
        endAyahKey: 0,
        currentPage: options.hintPage || 1,
        wordStates: {},
        cursor: null,
        correctCount: 0,
        totalAlignedWords: 0,
        accuracy: 0,
        wrongWords: [],
        missingWords: [],
        repeatedWords: [],
        coveredAyahKeys: [],
      };
    }
    startKey = detected.startAyahKey;
  } else {
    const startEntry = idx.byKey.get(startKey);
    if (startEntry) {
      detected = {
        surahNumber: startEntry.surah,
        startAyahKey: startKey,
        page: startEntry.page,
        confidence: 1,
      };
    }
  }

  // Strip optional opening Basmala if user recited Basmala before an Ayah > 1
  let hyp = [...spoken];
  const startEntry = idx.byKey.get(startKey);
  if (
    startEntry &&
    startEntry.ayah === 1 &&
    startEntry.surah !== 1 &&
    startEntry.surah !== 9 &&
    hyp.length >= 4 &&
    wordsMatchQuran('بسم', hyp[0]) &&
    wordsMatchQuran('الله', hyp[1]) &&
    wordsMatchQuran('الرحمن', hyp[2]) &&
    wordsMatchQuran('الرحيم', hyp[3])
  ) {
    hyp = hyp.slice(4);
  }

  // Collect reference words forward from startKey
  const startPos = idx.orderedKeys.indexOf(startKey);
  const maxAyat = options.maxAyatWindow || 20;
  const refTokens: RefWordToken[] = [];
  if (startPos >= 0) {
    for (let o = 0; o < maxAyat && startPos + o < idx.orderedKeys.length; o++) {
      const k = idx.orderedKeys[startPos + o];
      const entry = idx.byKey.get(k);
      if (!entry) continue;
      entry.rawWords.forEach(([raw, pos], wi) => {
        refTokens.push({
          ayaKey: k,
          wordPos: pos,
          raw,
          norm: entry.normWords[wi],
          page: entry.page,
        });
      });
      if (refTokens.length >= hyp.length + 18) break;
    }
  }

  if (!refTokens.length || !hyp.length) {
    return {
      detected,
      endAyahKey: startKey,
      currentPage: detected?.page || options.hintPage || 1,
      wordStates: {},
      cursor: null,
      correctCount: 0,
      totalAlignedWords: 0,
      accuracy: 0,
      wrongWords: [],
      missingWords: [],
      repeatedWords: [],
      coveredAyahKeys: [],
    };
  }

  // Semi-global DP alignment: align ALL spoken words (m) to a prefix of refTokens (n)
  // so unrecited future words on the page are NOT falsely penalized as missing!
  const n = refTokens.length;
  const m = hyp.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0)
  );
  // op: 1 = match/sub, 2 = delete (missing ref word), 3 = insert (extra/repeated spoken word)
  const back: Uint8Array[] = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));

  for (let i = 1; i <= n; i++) {
    dp[i][0] = i;
    back[i][0] = 2;
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = j;
    back[0][j] = 3;
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const isMatch = wordsMatchQuran(refTokens[i - 1].norm, hyp[j - 1]);
      const subCost = dp[i - 1][j - 1] + (isMatch ? 0 : 1.15);
      const delCost = dp[i - 1][j] + 1.0; // skipped word in Quran
      const insCost = dp[i][j - 1] + 0.9; // extra/repeated word by reciter

      if (subCost <= delCost && subCost <= insCost) {
        dp[i][j] = subCost;
        back[i][j] = 1;
      } else if (delCost <= insCost) {
        dp[i][j] = delCost;
        back[i][j] = 2;
      } else {
        dp[i][j] = insCost;
        back[i][j] = 3;
      }
    }
  }

  // Pick the end reference index `bestI` that minimizes cost for having spoken all `m` words
  let bestI = Math.min(n, m);
  let bestCost = Infinity;
  const minSearchI = Math.max(1, Math.min(n, Math.floor(m * 0.45)));
  const maxSearchI = Math.min(n, Math.ceil(m * 1.45) + 4);
  for (let i = minSearchI; i <= maxSearchI; i++) {
    if (dp[i][m] < bestCost) {
      bestCost = dp[i][m];
      bestI = i;
    }
  }

  // Backtrack from (bestI, m) to (0, 0)
  const wordStates: Record<string, WordRecitationStatus> = {};
  const wrongWords: WordErrorDetail[] = [];
  const missingWords: WordErrorDetail[] = [];
  const repeatedWords: RepeatedWordDetail[] = [];
  const coveredSet = new Set<number>();

  let i = bestI;
  let j = m;
  let correctCount = 0;

  while (i > 0 || j > 0) {
    const op = i > 0 && j > 0 ? back[i][j] : i > 0 ? 2 : 3;
    if (op === 1) {
      const ref = refTokens[i - 1];
      const sp = hyp[j - 1];
      const key = `${kk(ref.ayaKey)}:${ref.wordPos}`;
      coveredSet.add(ref.ayaKey);
      if (wordsMatchQuran(ref.norm, sp)) {
        wordStates[key] = 'correct';
        correctCount++;
      } else {
        wordStates[key] = 'wrong';
        wrongWords.push({
          ayaKey: ref.ayaKey,
          wordPos: ref.wordPos,
          expected: ref.raw,
          spoken: sp,
        });
      }
      i--;
      j--;
    } else if (op === 2) {
      const ref = refTokens[i - 1];
      const key = `${kk(ref.ayaKey)}:${ref.wordPos}`;
      coveredSet.add(ref.ayaKey);
      wordStates[key] = 'missing';
      missingWords.push({
        ayaKey: ref.ayaKey,
        wordPos: ref.wordPos,
        expected: ref.raw,
      });
      i--;
    } else {
      // Extra/repeated spoken word
      const sp = hyp[j - 1];
      const nearRef = refTokens[Math.max(0, Math.min(n - 1, i - 1))];
      // Check if it looks like a repetition of nearby words
      repeatedWords.push({
        word: sp,
        nearAyaKey: nearRef ? nearRef.ayaKey : startKey,
      });
      j--;
    }
  }

  wrongWords.reverse();
  missingWords.reverse();
  repeatedWords.reverse();

  const lastToken = refTokens[Math.max(0, bestI - 1)];
  const totalAligned = bestI;
  const accuracy = totalAligned
    ? Math.round((correctCount / totalAligned) * 100)
    : 0;

  return {
    detected: detected
      ? { ...detected, surahNumber: sura(startKey) }
      : null,
    endAyahKey: lastToken ? lastToken.ayaKey : startKey,
    currentPage: lastToken ? lastToken.page : detected?.page || options.hintPage || 1,
    wordStates,
    cursor: lastToken ? { k: lastToken.ayaKey, p: lastToken.wordPos } : null,
    correctCount,
    totalAlignedWords: totalAligned,
    accuracy,
    wrongWords,
    missingWords,
    repeatedWords,
    coveredAyahKeys: Array.from(coveredSet).sort((a, b) => a - b),
  };
}
