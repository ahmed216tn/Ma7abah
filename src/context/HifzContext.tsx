import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  COLOR_VAR_MAP,
  DEFAULT_RECITER_SOURCES,
  STATUS_LABELS,
  THEME_PRESETS,
  UI_FONTS,
} from '../data/staticContent';
import {
  addDays,
  buildQuranIndex,
  daysBetween,
  kk,
  pad3,
  SRS_INTERVALS,
  sura,
  today,
  weekStart,
} from '../lib/quran';
import {
  evictPdfCache,
  extractPdfPagesLocal,
  idb,
} from '../lib/pdfClient';
import type {
  AudioState,
  HifzConfig,
  HifzPlan,
  HifzStatus,
  KnowledgePdfEntry,
  LibDoc,
  LogEntry,
  ModulesState,
  MushafDataset,
  PdfExercise,
  PdfLesson,
  PdfVocabCard,
  QuranIndex,
  VerseApiResponse,
  VerseStatusEntry,
  ViewId,
} from '../types/hifz';
import { useAuth } from './AuthContext';

const DEFAULT_CFG: HifzConfig = {
  preset: 'auto',
  font: 'Amiri Quran',
  uiFont: 'System',
  size: 100,
  showTrans: true,
  showTafsir: false,
  accountEmail: '',
  defaultReciter: 'Mahdi Ash-Shishani',
  suraReciters: {},
  reciterSources: { ...DEFAULT_RECITER_SOURCES },
  c: {},
};

const createDefaultPlan = (): HifzPlan => ({
  tracks: [
    { id: 't1', name: 'Hauptstrecke', startPage: 1, pagesPerWeek: 3, active: true },
  ],
  weekStart: weekStart(today()),
  weeklyQueue: [],
  completedNewPages: {},
  targetDate: '',
  dailyMinutes: 30,
  rev: {},
  doneToday: { date: today(), newPages: [], revPages: [] },
});

const createDefaultModules = (): ModulesState => ({
  tafsirMarks: {},
  tajwidState: { ppw: 3, st: {}, nt: {}, qIdx: 0 },
  hadithState: { ppw: 2, st: {}, nt: {}, qIdx: 0, sectionDone: {} },
  arabicState: {
    level: 'Grundstufe',
    placementScore: null,
    words: {},
    lessonIdx: 0,
    notes: '',
    course: { docId: '', page: 1, mode: 'img', lessons: [], vocab: [] },
  },
  prophetNotes: {},
  siraNotes: {},
  sahabaNotes: {},
  knowledgeEntries: [],
  adhkarState: { date: today(), counts: {}, favVerses: [] },
});

export interface MurajaaItem {
  page: number;
  status: HifzStatus;
  errCnt: number;
  last: string;
  interval: number;
  nextDue: string;
  daysOver: number;
  count: number;
  round: number;
}

export interface MurajaaSchedule {
  due: MurajaaItem[];
  overdue: MurajaaItem[];
  weak: MurajaaItem[];
  rounds: { 1: MurajaaItem[]; 2: MurajaaItem[]; 3: MurajaaItem[] };
}

export interface TargetStats {
  learnedPages: number;
  remaining: number;
  weeklyPace: number;
  hasTarget: boolean;
  expired?: boolean;
  daysLeft?: number;
  reqPerDay?: number;
  reqPerWeek?: number;
  diffWeek?: number;
}

interface HifzContextValue {
  quran: QuranIndex | null;
  loadingQuran: boolean;
  view: ViewId;
  setView: (v: ViewId) => void;
  curPage: number;
  goToPage: (p: number) => void;
  selectedAya: number;
  setSelectedAya: (k: number) => void;
  openInMushaf: (p: number, ayaKey?: number) => void;
  openInAbfrage: (p: number) => void;
  abfragePage: number;
  setAbfragePage: (p: number) => void;
  openInTafsir: (ayaKey: number) => void;
  tafsirVerse: number;
  setTafsirVerse: (k: number) => void;
  banner: string;
  setBanner: (msg: string) => void;
  previewMode: boolean;
  togglePreviewMode: () => void;

  cfg: HifzConfig;
  updateCfg: (updater: (prev: HifzConfig) => HifzConfig) => void;
  plan: HifzPlan;
  effPlan: HifzPlan;
  updatePlan: (updater: (prev: HifzPlan) => HifzPlan, rebuildWeek?: boolean) => void;
  st: Record<string, VerseStatusEntry>;
  effSt: Record<string, VerseStatusEntry>;
  nt: Record<string, string>;
  effNt: Record<string, string>;
  er: Record<string, string[]>;
  effEr: Record<string, string[]>;
  lg: LogEntry[];
  effLg: LogEntry[];
  modules: ModulesState;
  updateModules: (updater: (prev: ModulesState) => ModulesState) => void;

  libDocs: LibDoc[];
  pdfLessons: PdfLesson[];
  pdfVocabCards: PdfVocabCard[];
  pdfExercises: PdfExercise[];

  sv: (k: number) => HifzStatus;
  pst: (page: number) => HifzStatus;
  pageErrors: (page: number) => number;
  setVerseStatus: (k: number, c: HifzStatus, rep?: number, silent?: boolean) => void;
  setPageStatus: (page: number, c: HifzStatus) => void;
  toggleWordError: (k: number, p: number) => void;
  markErrorsForVerse: (k: number, wrongPositions: number[]) => void;
  setNote: (key: string, text: string) => void;
  addLog: (type: string, detail: string) => void;
  completeNewHifzPage: (page: number) => void;
  completeMurajaaPage: (page: number, quality: HifzStatus) => void;
  getMurajaaSchedule: () => MurajaaSchedule;
  calcTargetStats: () => TargetStats;
  calcStreak: () => number;
  applyPageRange: (from: number, to: number, status: HifzStatus) => void;
  undoRange: () => void;
  canUndoRange: boolean;

  addPdfToLibrary: (
    file: File,
    title: string,
    author: string,
    category: string,
    logType: string
  ) => Promise<LibDoc | null>;
  deletePdfDoc: (docId: string) => void;
  toggleDocBookmark: (docId: string, page: number) => void;
  mapVerseToPdfPage: (docId: string, verseKey: string, page: number) => void;
  unmapVerseFromPdfPage: (docId: string, verseKey: string, page: number) => void;

  saveAiPdfAnalysis: (
    docId: string,
    bookSummary: string,
    lessons: PdfLesson[],
    vocabCards: PdfVocabCard[]
  ) => void;
  addManualLesson: (docId: string, title: string, fromPage: number, toPage: number) => void;
  updateLessonStatus: (lessonId: string, status: HifzStatus) => void;
  deleteLesson: (lessonId: string) => void;
  addManualVocabCard: (card: Omit<PdfVocabCard, 'id' | 'box' | 'intervalDays' | 'nextDue' | 'reps' | 'lapses'>) => void;
  reviewVocabCard: (cardId: string, known: boolean) => void;
  deleteVocabCard: (cardId: string) => void;
  saveGeneratedExercises: (exercises: PdfExercise[]) => void;
  recordExerciseResult: (exerciseId: string, isCorrect: boolean) => void;
  addKnowledgeEntries: (entries: KnowledgePdfEntry[]) => void;
  deleteKnowledgeEntry: (entryId: string) => void;

  audio: AudioState;
  getReciterForSura: (s: number) => string;
  playQueue: (keys: number[], customReciter?: string) => void;
  stopAudio: () => void;
  toggleAudioPlay: () => void;
  audioPrev: () => void;
  audioNext: () => void;
  setAudioReciter: (rec: string) => void;
  setAudioRepeat: (rep: number) => void;
  setAudioPause: (sec: number) => void;
  setAudioRate: (rate: number) => void;

  fetchVerseInfo: (k: number) => Promise<VerseApiResponse>;
  exportBackupJson: () => void;
  importBackupJson: (file: File) => Promise<void>;
}

const HifzContext = createContext<HifzContextValue | null>(null);

const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

export const HifzProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, getIdToken } = useAuth();

  const [quran, setQuran] = useState<QuranIndex | null>(null);
  const [loadingQuran, setLoadingQuran] = useState(true);
  const [view, setViewState] = useState<ViewId>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('view');
      const allowed: ViewId[] = [
        'h', 'm', 'w', 'q', 'p', 'pt', 't', 'j', 'd', 'a', 'chat', 'pr', 'si', 'sa', 'ad', 'li', 's',
      ];
      if (param && allowed.includes(param as ViewId)) {
        return param as ViewId;
      }
    }
    return 'h';
  });
  const [curPage, setCurPage] = useState(1);
  const [abfragePage, setAbfragePage] = useState(1);
  const [selectedAya, setSelectedAya] = useState(0);
  const [tafsirVerse, setTafsirVerse] = useState(1001);
  const [banner, setBanner] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [cfg, setCfg] = useState<HifzConfig>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('hifz_cfg') || '{}');
      return {
        ...DEFAULT_CFG,
        ...saved,
        reciterSources: {
          ...DEFAULT_RECITER_SOURCES,
          ...(saved.reciterSources || {}),
        },
        suraReciters: saved.suraReciters || {},
        c: saved.c || {},
      };
    } catch {
      return DEFAULT_CFG;
    }
  });

  const [st, setSt] = useState<Record<string, VerseStatusEntry>>(() => {
    try {
      return JSON.parse(localStorage.getItem('hifz_all') || '{}').st || {};
    } catch {
      return {};
    }
  });

  const [nt, setNt] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('hifz_all') || '{}').nt || {};
    } catch {
      return {};
    }
  });

  const [er, setEr] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem('hifz_all') || '{}').er || {};
    } catch {
      return {};
    }
  });

  const [lg, setLg] = useState<LogEntry[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('hifz_all') || '{}').lg;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [plan, setPlan] = useState<HifzPlan>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('hifz_all') || '{}').plan;
      const base = createDefaultPlan();
      return saved ? { ...base, ...saved } : base;
    } catch {
      return createDefaultPlan();
    }
  });

  const [modules, setModules] = useState<ModulesState>(() => {
    try {
      const m = JSON.parse(localStorage.getItem('hifz_modules') || '{}');
      const base = createDefaultModules();
      return {
        tafsirMarks: m.tafsirMarks || base.tafsirMarks,
        tajwidState: { ...base.tajwidState, ...(m.tajwidState || {}) },
        hadithState: { ...base.hadithState, ...(m.hadithState || {}) },
        arabicState: {
          ...base.arabicState,
          ...(m.arabicState || {}),
          course: {
            ...base.arabicState.course!,
            ...((m.arabicState && m.arabicState.course) || {}),
          },
        },
        prophetNotes: m.prophetNotes || base.prophetNotes,
        siraNotes: m.siraNotes || base.siraNotes,
        sahabaNotes: m.sahabaNotes || base.sahabaNotes,
        knowledgeEntries: Array.isArray(m.knowledgeEntries) ? m.knowledgeEntries : [],
        adhkarState: { ...base.adhkarState, ...(m.adhkarState || {}) },
      };
    } catch {
      return createDefaultModules();
    }
  });

  const [libDocs, setLibDocs] = useState<LibDoc[]>([]);
  const [pdfLessons, setPdfLessons] = useState<PdfLesson[]>(() => {
    try {
      const d = JSON.parse(localStorage.getItem('hifz_pdf_learning') || '{}');
      return Array.isArray(d.lessons) ? d.lessons : [];
    } catch {
      return [];
    }
  });
  const [pdfVocabCards, setPdfVocabCards] = useState<PdfVocabCard[]>(() => {
    try {
      const d = JSON.parse(localStorage.getItem('hifz_pdf_learning') || '{}');
      return Array.isArray(d.vocabCards) ? d.vocabCards : [];
    } catch {
      return [];
    }
  });
  const [pdfExercises, setPdfExercises] = useState<PdfExercise[]>(() => {
    try {
      const d = JSON.parse(localStorage.getItem('hifz_pdf_learning') || '{}');
      return Array.isArray(d.exercises) ? d.exercises : [];
    } catch {
      return [];
    }
  });

  const [undoSnapshot, setUndoSnapshot] = useState<{
    st: Record<string, VerseStatusEntry>;
    cnp: Record<number, string>;
    rev: Record<number, HifzPlan['rev'][number]>;
  } | null>(null);

  const verseApiCacheRef = useRef<Record<string, VerseApiResponse>>({});
  const syncTimerRef = useRef<number | null>(null);
  const pdfSyncTimerRef = useRef<number | null>(null);
  const hydratedCloudRef = useRef(false);

  /* Load 604-page Mushaf dataset once */
  useEffect(() => {
    let active = true;
    fetch('/quran-mushaf.json')
      .then((res) => res.json())
      .then((data: MushafDataset) => {
        if (!active) return;
        setQuran(buildQuranIndex(data));
        setLoadingQuran(false);
      })
      .catch((err) => {
        console.error('Failed to load quran-mushaf.json:', err);
        if (active) {
          setBanner('Mushaf-Daten konnten nicht geladen werden.');
          setLoadingQuran(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  /* Load PDF library from IndexedDB on startup */
  useEffect(() => {
    idb
      .get<LibDoc[]>('libDocs')
      .then((docs) => {
        if (Array.isArray(docs) && docs.length) {
          setLibDocs(docs);
        } else {
          try {
            const legacy = JSON.parse(
              localStorage.getItem('hifz_modules') || '{}'
            ).libDocs;
            if (Array.isArray(legacy) && legacy.length) {
              setLibDocs(legacy);
              idb.set('libDocs', legacy).catch(() => {});
            }
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {});
  }, []);

  /* Apply Theme, Font, UI Font, Size to documentElement */
  useEffect(() => {
    const root = document.documentElement;
    const base = THEME_PRESETS[cfg.preset];
    const mergedColors: Record<string, string> = { ...(base || {}), ...(cfg.c || {}) };
    const hasCustom = Boolean(base || Object.keys(cfg.c || {}).length);

    for (const k of Object.keys(COLOR_VAR_MAP)) {
      if (hasCustom && mergedColors[k]) {
        root.style.setProperty(COLOR_VAR_MAP[k], mergedColors[k]);
      } else {
        root.style.removeProperty(COLOR_VAR_MAP[k]);
      }
    }

    (
      [
        ['--mu', 62],
        ['--bd', 14],
        ['--of', 18],
      ] as const
    ).forEach(([v, p]) => {
      if (hasCustom) {
        root.style.setProperty(v, `color-mix(in srgb,var(--fg) ${p}%,var(--bg))`);
      } else {
        root.style.removeProperty(v);
      }
    });

    if (cfg.preset === 'auto') {
      delete root.dataset.theme;
    } else {
      root.dataset.theme =
        cfg.preset === 'dunkel' ||
        cfg.preset === 'schwarz' ||
        cfg.preset === 'nachtblau'
          ? 'dark'
          : 'light';
    }

    root.style.setProperty('--af', `"${cfg.font}"`);
    root.style.setProperty('--ui-font', UI_FONTS[cfg.uiFont] || UI_FONTS.System);
    root.style.setProperty('--fs', String((cfg.size || 100) / 100));
  }, [cfg]);

  /* Persist local caches whenever state changes (skipped in preview mode) */
  useEffect(() => {
    if (previewMode) return;
    try {
      localStorage.setItem('hifz_cfg', JSON.stringify(cfg));
    } catch {
      /* ignore */
    }
  }, [cfg, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    try {
      localStorage.setItem('hifz_all', JSON.stringify({ st, nt, er, lg, plan }));
    } catch {
      setBanner('Gerätespeicher fast voll: Bitte große PDFs ggf. entfernen.');
    }
  }, [st, nt, er, lg, plan, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    try {
      localStorage.setItem('hifz_modules', JSON.stringify(modules));
    } catch {
      /* ignore */
    }
  }, [modules, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    try {
      localStorage.setItem(
        'hifz_pdf_learning',
        JSON.stringify({
          lessons: pdfLessons,
          vocabCards: pdfVocabCards,
          exercises: pdfExercises,
        })
      );
    } catch {
      /* ignore */
    }
  }, [pdfLessons, pdfVocabCards, pdfExercises, previewMode]);

  const persistLibDocs = useCallback((nextDocs: LibDoc[]) => {
    idb.set('libDocs', nextDocs).catch(() => {});
  }, []);

  /* Hydrate from Cloud SQL when user signs in */
  useEffect(() => {
    if (!user) {
      hydratedCloudRef.current = false;
      return;
    }

    let cancelled = false;
    (async () => {
      const token = await getIdToken();
      if (!token || cancelled) return;
      try {
        const res = await fetch('/api/sync/state', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;

        if (data.state) {
          if (data.state.cfg && Object.keys(data.state.cfg).length) {
            setCfg((prev) => ({
              ...prev,
              ...data.state.cfg,
              reciterSources: {
                ...DEFAULT_RECITER_SOURCES,
                ...(data.state.cfg.reciterSources || {}),
              },
            }));
          }
          if (data.state.st && Object.keys(data.state.st).length) {
            setSt((prev) => ({ ...prev, ...data.state.st }));
          }
          if (data.state.nt && Object.keys(data.state.nt).length) {
            setNt((prev) => ({ ...prev, ...data.state.nt }));
          }
          if (data.state.er && Object.keys(data.state.er).length) {
            setEr((prev) => ({ ...prev, ...data.state.er }));
          }
          if (Array.isArray(data.state.lg) && data.state.lg.length) {
            setLg(data.state.lg);
          }
          if (data.state.plan && Object.keys(data.state.plan).length) {
            setPlan((prev) => ({ ...prev, ...data.state.plan }));
          }
          if (data.state.modules && Object.keys(data.state.modules).length) {
            setModules((prev) => ({
              ...prev,
              ...data.state.modules,
              sahabaNotes: data.state.modules.sahabaNotes || prev.sahabaNotes || {},
              knowledgeEntries: Array.isArray(data.state.modules.knowledgeEntries)
                ? data.state.modules.knowledgeEntries
                : prev.knowledgeEntries || [],
            }));
          }
        }

        if (data.pdfBundle) {
          const { documents, lessons, vocabCards, exercises } = data.pdfBundle;
          if (Array.isArray(documents) && documents.length) {
            setLibDocs((prev) => {
              const map = new Map(prev.map((d) => [d.id, d]));
              for (const row of documents) {
                const existing = map.get(row.id);
                map.set(row.id, {
                  id: row.id,
                  title: row.title,
                  author: row.author || 'Nicht angegeben',
                  category: row.category || 'Arabische Sprache',
                  lang: row.lang || 'AR/DE',
                  fileName: row.fileName || `${row.title}.pdf`,
                  pages: existing?.pages || [],
                  pageCount: row.pageCount || existing?.pages?.length || 0,
                  bookmarks: Array.isArray(row.bookmarks) ? row.bookmarks : [],
                  map: row.verseMap || {},
                  aiSummary: row.aiSummary || '',
                });
              }
              const merged = Array.from(map.values());
              persistLibDocs(merged);
              return merged;
            });
          }
          if (Array.isArray(lessons) && lessons.length) {
            setPdfLessons((prev) => {
              const map = new Map(prev.map((l) => [l.id, l]));
              for (const l of lessons) {
                map.set(l.id, {
                  id: l.id,
                  docId: l.docId,
                  title: l.title,
                  lessonOrder: l.lessonOrder,
                  fromPage: l.fromPage,
                  toPage: l.toPage,
                  status: (l.status as HifzStatus) || 'o',
                  summary: l.summary || '',
                  grammarNotes: l.grammarNotes || '',
                });
              }
              return Array.from(map.values());
            });
          }
          if (Array.isArray(vocabCards) && vocabCards.length) {
            setPdfVocabCards((prev) => {
              const map = new Map(prev.map((v) => [v.id, v]));
              for (const v of vocabCards) {
                map.set(v.id, {
                  id: v.id,
                  docId: v.docId,
                  lessonId: v.lessonId || '',
                  arabicVoweled: v.arabicVoweled,
                  arabicPlain: v.arabicPlain,
                  transliteration: v.transliteration || '',
                  translation: v.translation,
                  partOfSpeech: v.partOfSpeech || '',
                  exampleAr: v.exampleAr || '',
                  exampleDe: v.exampleDe || '',
                  pageNumber: v.pageNumber || 1,
                  box: v.box || 1,
                  intervalDays: v.intervalDays || 1,
                  nextDue: v.nextDue || today(),
                  reps: v.reps || 0,
                  lapses: v.lapses || 0,
                  sourceType: (v.sourceType as PdfVocabCard['sourceType']) || 'ai',
                });
              }
              return Array.from(map.values());
            });
          }
          if (Array.isArray(exercises) && exercises.length) {
            setPdfExercises((prev) => {
              const map = new Map(prev.map((e) => [e.id, e]));
              for (const ex of exercises) {
                map.set(ex.id, {
                  id: ex.id,
                  docId: ex.docId,
                  lessonId: ex.lessonId || '',
                  exerciseType: ex.exerciseType,
                  prompt: ex.prompt,
                  promptAr: ex.promptAr || '',
                  options: Array.isArray(ex.options) ? ex.options : [],
                  correctAnswer: ex.correctAnswer,
                  explanation: ex.explanation || '',
                  attempts: ex.attempts || 0,
                  correctCount: ex.correctCount || 0,
                  lastScore: ex.lastScore ?? null,
                });
              }
              return Array.from(map.values());
            });
          }
        }
        hydratedCloudRef.current = true;
      } catch (err) {
        console.error('Cloud sync hydrate failed:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, getIdToken, persistLibDocs]);

  /* Debounced background push to Cloud SQL when signed in */
  useEffect(() => {
    if (!user || previewMode || !hydratedCloudRef.current) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      const token = await getIdToken();
      if (!token) return;
      try {
        await fetch('/api/sync/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ cfg, plan, st, nt, er, lg, modules }),
        });
      } catch {
        /* offline fallback stays intact in localStorage */
      }
    }, 1200);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [user, previewMode, cfg, plan, st, nt, er, lg, modules, getIdToken]);

  useEffect(() => {
    if (!user || previewMode || !hydratedCloudRef.current) return;
    if (pdfSyncTimerRef.current) window.clearTimeout(pdfSyncTimerRef.current);
    pdfSyncTimerRef.current = window.setTimeout(async () => {
      const token = await getIdToken();
      if (!token) return;
      try {
        await fetch('/api/pdf/sync', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            documents: libDocs.map((d) => ({
              id: d.id,
              title: d.title,
              author: d.author || 'Nicht angegeben',
              category: d.category || 'Arabische Sprache',
              lang: d.lang || 'AR/DE',
              fileName: d.fileName || `${d.title}.pdf`,
              pageCount: d.pages?.length || d.pageCount || 0,
              bookmarks: d.bookmarks || [],
              verseMap: d.map || {},
              aiSummary: d.aiSummary || '',
            })),
            lessons: pdfLessons,
            vocabCards: pdfVocabCards,
            exercises: pdfExercises,
          }),
        });
      } catch {
        /* offline fallback stays intact */
      }
    }, 1500);
    return () => {
      if (pdfSyncTimerRef.current) window.clearTimeout(pdfSyncTimerRef.current);
    };
  }, [user, previewMode, libDocs, pdfLessons, pdfVocabCards, pdfExercises, getIdToken]);

  /* Effective read views respecting Preview Mode */
  const effSt = useMemo(() => (previewMode ? {} : st), [previewMode, st]);
  const effEr = useMemo(() => (previewMode ? {} : er), [previewMode, er]);
  const effNt = useMemo(() => (previewMode ? {} : nt), [previewMode, nt]);
  const effLg = useMemo(() => (previewMode ? [] : lg), [previewMode, lg]);
  const effPlan = useMemo<HifzPlan>(
    () =>
      previewMode
        ? {
            tracks: [
              {
                id: 't1',
                name: 'Beispielstrecke',
                startPage: 1,
                pagesPerWeek: 3,
                active: true,
              },
            ],
            weekStart: weekStart(today()),
            weeklyQueue: [
              {
                page: 1,
                trackId: 't1',
                trackName: 'Beispielstrecke',
                carried: false,
              },
            ],
            completedNewPages: {},
            targetDate: '',
            dailyMinutes: 30,
            rev: {},
            doneToday: { date: today(), newPages: [], revPages: [] },
          }
        : plan,
    [previewMode, plan]
  );

  const guardEditable = useCallback(() => {
    if (previewMode) {
      setBanner(
        'Vorschau-Modus aktiv: Änderungen werden nicht in deinen echten Daten gespeichert.'
      );
      return false;
    }
    return true;
  }, [previewMode]);

  const sv = useCallback(
    (k: number): HifzStatus => effSt[kk(k)]?.s || 'o',
    [effSt]
  );

  const pst = useCallback(
    (n: number): HifzStatus => {
      if (previewMode || !quran) return 'o';
      const ks = quran.PA[n];
      if (!ks || !ks.length) return 'o';
      let f = 0;
      let w = 0;
      ks.forEach((k) => {
        const c = sv(k);
        if (c === 'f') f++;
        else if (c === 'w') w++;
      });
      return f === ks.length ? 'f' : f + w ? 'w' : 'o';
    },
    [previewMode, quran, sv]
  );

  const pageErrors = useCallback(
    (n: number): number => {
      if (previewMode || !quran) return 0;
      let cnt = 0;
      (quran.PA[n] || []).forEach((k) => {
        const pre = `${kk(k)}:`;
        for (const y in er) {
          if (y.startsWith(pre)) cnt += (er[y] || []).length;
        }
      });
      return cnt;
    },
    [previewMode, quran, er]
  );

  const pageLastDate = useCallback(
    (n: number): string => {
      if (previewMode || !quran) return '';
      let last = '';
      (quran.PA[n] || []).forEach((k) => {
        const d = st[kk(k)]?.d || '';
        if (d && d > last) last = d;
      });
      if (plan.rev[n]?.last && plan.rev[n].last > last) {
        last = plan.rev[n].last;
      }
      return last;
    },
    [previewMode, quran, st, plan.rev]
  );

  const addLog = useCallback(
    (type: string, detail: string) => {
      if (previewMode) return;
      setLg((prev) => [{ d: today(), ts: Date.now(), type, detail }, ...prev].slice(0, 400));
    },
    [previewMode]
  );

  const rebuildPlanWeek = useCallback(
    (curPlan: HifzPlan, forceRebuild = false): HifzPlan => {
      if (!quran) return curPlan;
      const curW = weekStart(today());
      const t = today();
      const doneToday =
        curPlan.doneToday && curPlan.doneToday.date === t
          ? curPlan.doneToday
          : { date: t, newPages: [], revPages: [] };
      const tracks =
        Array.isArray(curPlan.tracks) && curPlan.tracks.length
          ? curPlan.tracks
          : [{ id: 't1', name: 'Hauptstrecke', startPage: 1, pagesPerWeek: 3, active: true }];

      const filteredQueue = (curPlan.weeklyQueue || []).filter(
        (item) => !curPlan.completedNewPages[item.page] && pst(item.page) !== 'f'
      );

      if (curPlan.weekStart !== curW || forceRebuild) {
        const carry = forceRebuild
          ? []
          : filteredQueue.map((x) => ({ ...x, carried: true }));
        const used = new Set(carry.map((x) => x.page));
        const nextQ = [...carry];

        tracks
          .filter((tr) => tr.active && tr.pagesPerWeek > 0)
          .forEach((tr) => {
            const res: number[] = [];
            for (
              let p = Math.max(1, tr.startPage | 0);
              p <= 604 && res.length < tr.pagesPerWeek;
              p++
            ) {
              if (used.has(p) || curPlan.completedNewPages[p]) continue;
              if (pst(p) === 'o') res.push(p);
            }
            res.forEach((p) => {
              used.add(p);
              nextQ.push({
                page: p,
                trackId: tr.id,
                trackName: tr.name,
                carried: false,
              });
            });
          });

        return {
          ...curPlan,
          tracks,
          weekStart: curW,
          weeklyQueue: nextQ,
          doneToday,
        };
      }

      return { ...curPlan, tracks, weeklyQueue: filteredQueue, doneToday };
    },
    [quran, pst]
  );

  /* Ensure weekly queue is populated once Mushaf loads */
  useEffect(() => {
    if (!quran || previewMode) return;
    setPlan((prev) => {
      if (!prev.weeklyQueue.length || prev.weekStart !== weekStart(today())) {
        return rebuildPlanWeek(prev, !prev.weeklyQueue.length);
      }
      return prev;
    });
  }, [quran, previewMode, rebuildPlanWeek]);

  const updateCfg = useCallback(
    (updater: (prev: HifzConfig) => HifzConfig) => {
      setCfg((prev) => updater(prev));
    },
    []
  );

  const updatePlan = useCallback(
    (updater: (prev: HifzPlan) => HifzPlan, forceRebuild = false) => {
      if (!guardEditable()) return;
      setPlan((prev) => {
        const next = updater(prev);
        return forceRebuild ? rebuildPlanWeek(next, true) : next;
      });
    },
    [guardEditable, rebuildPlanWeek]
  );

  const updateModules = useCallback(
    (updater: (prev: ModulesState) => ModulesState) => {
      if (!guardEditable()) return;
      setModules((prev) => updater(prev));
    },
    [guardEditable]
  );

  const setVerseStatus = useCallback(
    (k: number, c: HifzStatus, rep = 0, silent = false) => {
      if (!guardEditable()) return;
      const y = kk(k);
      setSt((prev) => {
        const existing = prev[y] || { s: 'o' as HifzStatus };
        const nextEntry: VerseStatusEntry = { ...existing, s: c };
        if (rep) {
          nextEntry.r = (nextEntry.r || 0) + 1;
          nextEntry.d = today();
        }
        const next = { ...prev };
        if (c === 'o' && !nextEntry.r) {
          delete next[y];
        } else {
          next[y] = nextEntry;
        }
        if (!silent && quran && (existing.s !== c || rep)) {
          const sName = quran.S[sura(k) - 1]?.[1] || `Sūra ${sura(k)}`;
          addLog(
            rep ? 'Wiederholung' : 'Status',
            `${sName} ${k % 1000} -> ${STATUS_LABELS[c]}${
              rep ? ` (${nextEntry.r}x)` : ''
            }`
          );
        }
        return next;
      });
    },
    [guardEditable, quran, addLog]
  );

  const setPageStatus = useCallback(
    (n: number, c: HifzStatus) => {
      if (!guardEditable() || !quran) return;
      setSt((prev) => {
        const next = { ...prev };
        (quran.PA[n] || []).forEach((k) => {
          if (quran.A[k]?.pg === n) {
            const y = kk(k);
            const cur = next[y] || { s: 'o' as HifzStatus };
            if (c === 'o' && !cur.r) delete next[y];
            else next[y] = { ...cur, s: c };
          }
        });
        return next;
      });
      addLog('Seite', `Seite ${n} auf ${STATUS_LABELS[c]} gesetzt`);
    },
    [guardEditable, quran, addLog]
  );

  const toggleWordError = useCallback(
    (k: number, p: number) => {
      if (!guardEditable() || !quran) return;
      const y = `${kk(k)}:${p}`;
      const t = today();
      setEr((prev) => {
        const list = [...(prev[y] || [])];
        const idx = list.lastIndexOf(t);
        const next = { ...prev };
        if (idx >= 0) {
          list.splice(idx, 1);
        } else {
          list.push(t);
          const sName = quran.S[sura(k) - 1]?.[1] || `Sūra ${sura(k)}`;
          addLog('Fehler', `${sName} ${k % 1000}, Wort ${p}`);
        }
        if (list.length) next[y] = list;
        else delete next[y];
        return next;
      });
    },
    [guardEditable, quran, addLog]
  );

  const markErrorsForVerse = useCallback(
    (k: number, wrongPositions: number[]) => {
      if (!guardEditable() || !quran || !wrongPositions.length) return;
      const t = today();
      setEr((prev) => {
        const next = { ...prev };
        wrongPositions.forEach((pos) => {
          const y = `${kk(k)}:${pos}`;
          const arr = [...(next[y] || [])];
          if (arr[arr.length - 1] !== t) {
            arr.push(t);
            next[y] = arr;
          }
        });
        return next;
      });
      const sName = quran.S[sura(k) - 1]?.[1] || `Sūra ${sura(k)}`;
      addLog('Abfrage', `Abweichungen für ${sName} ${k % 1000} als Fehler markiert`);
    },
    [guardEditable, quran, addLog]
  );

  const setNote = useCallback(
    (key: string, text: string) => {
      if (!guardEditable()) return;
      setNt((prev) => {
        const next = { ...prev };
        if (text.trim()) next[key] = text;
        else delete next[key];
        return next;
      });
    },
    [guardEditable]
  );

  const completeNewHifzPage = useCallback(
    (pg: number) => {
      if (!guardEditable() || !quran) return;
      const t = today();
      setSt((prev) => {
        const next = { ...prev };
        (quran.PA[pg] || []).forEach((k) => {
          if (quran.A[k]?.pg === pg) {
            const y = kk(k);
            const cur = next[y] || { s: 'o' as HifzStatus };
            next[y] = {
              ...cur,
              s: cur.s === 'o' ? 'w' : cur.s,
              r: (cur.r || 0) + 1,
              d: t,
            };
          }
        });
        return next;
      });
      setPlan((prev) => {
        const doneToday =
          prev.doneToday?.date === t
            ? { ...prev.doneToday }
            : { date: t, newPages: [], revPages: [] };
        if (!doneToday.newPages.includes(pg)) {
          doneToday.newPages = [...doneToday.newPages, pg];
        }
        return {
          ...prev,
          doneToday,
          completedNewPages: { ...prev.completedNewPages, [pg]: t },
          rev: {
            ...prev.rev,
            [pg]: { count: 1, last: t, interval: 1, nextDue: addDays(t, 1), round: 1 },
          },
          weeklyQueue: prev.weeklyQueue.filter((x) => x.page !== pg),
        };
      });
      addLog('Neuer Hifz', `Seite ${pg} abgeschlossen und in Murājaʿa aufgenommen`);
    },
    [guardEditable, quran, addLog]
  );

  const completeMurajaaPage = useCallback(
    (pg: number, quality: HifzStatus) => {
      if (!guardEditable() || !quran) return;
      const t = today();
      const errCnt = pageErrors(pg);
      setPlan((prev) => {
        const prevRev = prev.rev[pg] || {
          count: 0,
          last: pageLastDate(pg) || t,
          interval: 1,
          nextDue: t,
          round: 1,
        };
        let nextInt = prevRev.interval || 1;
        if (quality === 'f') {
          nextInt =
            errCnt > 0
              ? Math.max(2, Math.round(nextInt * 1.4))
              : Math.min(45, Math.max(2, Math.round(nextInt * 2)));
        } else {
          nextInt = 1;
        }
        const nextCount = (prevRev.count || 0) + 1;
        const nextRound = Math.floor(nextCount / 3) + 1;
        const doneToday =
          prev.doneToday?.date === t
            ? { ...prev.doneToday }
            : { date: t, newPages: [], revPages: [] };
        if (!doneToday.revPages.includes(pg)) {
          doneToday.revPages = [...doneToday.revPages, pg];
        }
        addLog(
          'Murājaʿa',
          `Seite ${pg} wiederholt (${STATUS_LABELS[quality]}, nächster Abstand: ${nextInt} Tage)`
        );
        return {
          ...prev,
          doneToday,
          rev: {
            ...prev.rev,
            [pg]: {
              count: nextCount,
              last: t,
              interval: nextInt,
              nextDue: addDays(t, nextInt),
              round: nextRound,
            },
          },
        };
      });
      setSt((prev) => {
        const next = { ...prev };
        (quran.PA[pg] || []).forEach((k) => {
          if (quran.A[k]?.pg === pg) {
            const y = kk(k);
            const cur = next[y] || { s: 'o' as HifzStatus };
            const nextS: HifzStatus =
              quality === 'f' ? 'f' : quality === 'w' ? 'w' : cur.s;
            next[y] = { ...cur, s: nextS, r: (cur.r || 0) + 1, d: t };
          }
        });
        return next;
      });
    },
    [guardEditable, quran, pageErrors, pageLastDate, addLog]
  );

  const getMurajaaSchedule = useCallback((): MurajaaSchedule => {
    if (previewMode || !quran) {
      return { due: [], overdue: [], weak: [], rounds: { 1: [], 2: [], 3: [] } };
    }
    const t = today();
    const due: MurajaaItem[] = [];
    const overdue: MurajaaItem[] = [];
    const weak: MurajaaItem[] = [];
    const rounds: { 1: MurajaaItem[]; 2: MurajaaItem[]; 3: MurajaaItem[] } = {
      1: [],
      2: [],
      3: [],
    };

    for (let pg = 1; pg <= 604; pg++) {
      const s = pst(pg);
      if (s === 'o' && !plan.rev[pg]) continue;
      const r = plan.rev[pg] || {
        count: 0,
        last: pageLastDate(pg) || '',
        interval: s === 'f' ? 7 : 2,
        nextDue: t,
        round: 1,
      };
      const errCnt = pageErrors(pg);
      const daysOver = r.nextDue ? daysBetween(r.nextDue, t) : 0;
      const isWeak = s === 'w' || errCnt > 0;
      const item: MurajaaItem = {
        page: pg,
        status: s,
        errCnt,
        last: r.last,
        interval: r.interval,
        nextDue: r.nextDue,
        daysOver,
        count: r.count || 0,
        round: r.round || 1,
      };
      if (isWeak) weak.push(item);
      if (daysOver > 0) overdue.push(item);
      else if (daysOver === 0 || isWeak) due.push(item);

      if ((r.interval || 1) <= 3 || (r.count || 0) <= 3) rounds[1].push(item);
      else if ((r.interval || 1) <= 14 || (r.count || 0) <= 8) rounds[2].push(item);
      else rounds[3].push(item);
    }

    const prio = (a: MurajaaItem, b: MurajaaItem) =>
      b.daysOver - a.daysOver ||
      b.errCnt - a.errCnt ||
      (a.status === 'w' ? 1 : 0) - (b.status === 'w' ? 1 : 0);

    overdue.sort(prio);
    due.sort(prio);
    weak.sort((a, b) => b.errCnt - a.errCnt || b.daysOver - a.daysOver);
    return { due, overdue, weak, rounds };
  }, [previewMode, quran, pst, plan.rev, pageLastDate, pageErrors]);

  const calcTargetStats = useCallback((): TargetStats => {
    let learnedPages = 0;
    for (let p = 1; p <= 604; p++) {
      if (pst(p) !== 'o') learnedPages++;
    }
    const remaining = Math.max(0, 604 - learnedPages);
    const weeklyPace = effPlan.tracks
      .filter((t) => t.active)
      .reduce((a, b) => a + (+b.pagesPerWeek || 0), 0);

    if (!effPlan.targetDate) {
      return { learnedPages, remaining, weeklyPace, hasTarget: false };
    }
    const daysLeft = daysBetween(today(), effPlan.targetDate);
    if (daysLeft <= 0) {
      return {
        learnedPages,
        remaining,
        weeklyPace,
        hasTarget: true,
        expired: true,
        daysLeft,
      };
    }
    const weeksLeft = Math.max(1 / 7, daysLeft / 7);
    return {
      learnedPages,
      remaining,
      weeklyPace,
      hasTarget: true,
      expired: false,
      daysLeft,
      reqPerDay: remaining / daysLeft,
      reqPerWeek: remaining / weeksLeft,
      diffWeek: weeklyPace - remaining / weeksLeft,
    };
  }, [pst, effPlan]);

  const calcStreak = useCallback(() => {
    if (previewMode) return 0;
    const days = new Set(lg.map((x) => x.d));
    let streak = 0;
    let d = today();
    if (!days.has(d)) d = addDays(d, -1);
    while (days.has(d)) {
      streak++;
      d = addDays(d, -1);
    }
    return streak;
  }, [previewMode, lg]);

  const applyPageRange = useCallback(
    (a: number, b: number, c: HifzStatus) => {
      if (!guardEditable() || !quran) return;
      if (!(a >= 1 && b <= 604 && a <= b)) {
        setBanner('Bitte einen gültigen Seitenbereich (1–604) eingeben.');
        return;
      }
      setBanner('');
      setUndoSnapshot({
        st: clone(st),
        cnp: clone(plan.completedNewPages),
        rev: clone(plan.rev),
      });
      const t = today();
      setSt((prev) => {
        const next = { ...prev };
        for (let n = a; n <= b; n++) {
          (quran.PA[n] || []).forEach((k) => {
            if (quran.A[k]?.pg === n) {
              const y = kk(k);
              const cur = next[y] || { s: 'o' as HifzStatus };
              if (c === 'o' && !cur.r) delete next[y];
              else next[y] = { ...cur, s: c };
            }
          });
        }
        return next;
      });
      setPlan((prev) => {
        const cnp = { ...prev.completedNewPages };
        const rev = { ...prev.rev };
        for (let n = a; n <= b; n++) {
          if (c === 'f') {
            cnp[n] = t;
            if (!rev[n]) {
              rev[n] = { count: 1, last: t, interval: 7, nextDue: addDays(t, 7), round: 2 };
            }
          } else if (c === 'o') {
            delete cnp[n];
            delete rev[n];
          }
        }
        return rebuildPlanWeek({ ...prev, completedNewPages: cnp, rev }, false);
      });
      addLog('Bereich', `Seiten ${a} bis ${b} auf ${STATUS_LABELS[c]} gesetzt`);
    },
    [guardEditable, quran, st, plan.completedNewPages, plan.rev, rebuildPlanWeek, addLog]
  );

  const undoRange = useCallback(() => {
    if (!undoSnapshot || !guardEditable()) return;
    setSt(undoSnapshot.st);
    setPlan((prev) =>
      rebuildPlanWeek(
        { ...prev, completedNewPages: undoSnapshot.cnp, rev: undoSnapshot.rev },
        true
      )
    );
    setUndoSnapshot(null);
    addLog('Rückgängig', 'Bereichsänderung zurückgesetzt');
  }, [undoSnapshot, guardEditable, rebuildPlanWeek, addLog]);

  /* PDF Library & AI PDF Learning Actions */
  const addPdfToLibrary = useCallback(
    async (
      file: File,
      title: string,
      author: string,
      category: string,
      logType: string
    ): Promise<LibDoc | null> => {
      if (!guardEditable()) return null;
      if (file.size > 150 * 1024 * 1024) {
        setBanner('Die Datei ist größer als 150 MB.');
        return null;
      }
      try {
        setBanner('PDF wird lokal gelesen …');
        const { pages, buffer } = await extractPdfPagesLocal(file, (i, n) =>
          setBanner(`PDF wird gelesen … Seite ${i} von ${n}`)
        );
        const withText = pages.filter(
          (x) => (x.text || '').replace(/\s/g, '').length > 15
        ).length;
        const nid = `doc_${Date.now()}`;
        const newDoc: LibDoc = {
          id: nid,
          title,
          author,
          category,
          lang: 'AR/DE',
          fileName: file.name,
          pages,
          pageCount: pages.length,
          highlights: [],
          notes: [],
          bookmarks: [],
          map: {},
        };
        await idb.set(`pdf:${nid}`, buffer);
        setLibDocs((prev) => {
          const next = [newDoc, ...prev];
          persistLibDocs(next);
          return next;
        });
        addLog(logType, `${title} (${pages.length} Seiten)`);
        setBanner(
          withText === 0
            ? `PDF gespeichert (${pages.length} Seiten, Scan-PDF erkannt). Nutze die KI-Analyse, um Vokabeln & Lektionen automatisch auszulesen.`
            : `PDF gespeichert: ${pages.length} Seiten (${withText} mit Textebene).`
        );
        return newDoc;
      } catch (e) {
        setBanner(
          `PDF konnte nicht gelesen werden: ${
            e instanceof Error ? e.message : String(e)
          }`
        );
        return null;
      }
    },
    [guardEditable, persistLibDocs, addLog]
  );

  const deletePdfDoc = useCallback(
    (docId: string) => {
      if (!guardEditable()) return;
      evictPdfCache(docId);
      idb.del(`pdf:${docId}`).catch(() => {});
      setLibDocs((prev) => {
        const next = prev.filter((d) => d.id !== docId);
        persistLibDocs(next);
        return next;
      });
      setPdfLessons((prev) => prev.filter((l) => l.docId !== docId));
      setPdfVocabCards((prev) => prev.filter((v) => v.docId !== docId));
      setPdfExercises((prev) => prev.filter((e) => e.docId !== docId));
      if (user) {
        getIdToken().then((token) => {
          if (!token) return;
          fetch(`/api/pdf/documents/${encodeURIComponent(docId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        });
      }
    },
    [guardEditable, persistLibDocs, user, getIdToken]
  );

  const toggleDocBookmark = useCallback(
    (docId: string, page: number) => {
      if (!guardEditable()) return;
      setLibDocs((prev) => {
        const next = prev.map((d) => {
          if (d.id !== docId) return d;
          const bms = d.bookmarks || [];
          const exists = bms.includes(page);
          return {
            ...d,
            bookmarks: exists ? bms.filter((p) => p !== page) : [...bms, page].sort((a, b) => a - b),
          };
        });
        persistLibDocs(next);
        return next;
      });
    },
    [guardEditable, persistLibDocs]
  );

  const mapVerseToPdfPage = useCallback(
    (docId: string, verseKey: string, page: number) => {
      if (!guardEditable()) return;
      setLibDocs((prev) => {
        const next = prev.map((d) => {
          if (d.id !== docId) return d;
          const map = { ...(d.map || {}) };
          const arr = [...(map[verseKey] || [])];
          if (!arr.includes(page)) arr.push(page);
          map[verseKey] = arr;
          return { ...d, map };
        });
        persistLibDocs(next);
        return next;
      });
      setBanner(`Zuordnung gespeichert: ${verseKey} → Seite ${page}`);
    },
    [guardEditable, persistLibDocs]
  );

  const unmapVerseFromPdfPage = useCallback(
    (docId: string, verseKey: string, page: number) => {
      if (!guardEditable()) return;
      setLibDocs((prev) => {
        const next = prev.map((d) => {
          if (d.id !== docId) return d;
          const map = { ...(d.map || {}) };
          const arr = (map[verseKey] || []).filter((p) => p !== page);
          if (arr.length) map[verseKey] = arr;
          else delete map[verseKey];
          return { ...d, map };
        });
        persistLibDocs(next);
        return next;
      });
    },
    [guardEditable, persistLibDocs]
  );

  const saveAiPdfAnalysis = useCallback(
    (
      docId: string,
      bookSummary: string,
      newLessons: PdfLesson[],
      newVocab: PdfVocabCard[]
    ) => {
      if (!guardEditable()) return;
      setLibDocs((prev) => {
        const next = prev.map((d) =>
          d.id === docId ? { ...d, aiSummary: bookSummary || d.aiSummary } : d
        );
        persistLibDocs(next);
        return next;
      });
      setPdfLessons((prev) => {
        const map = new Map(prev.map((l) => [l.id, l]));
        newLessons.forEach((l) => map.set(l.id, l));
        return Array.from(map.values()).sort((a, b) => a.lessonOrder - b.lessonOrder);
      });
      setPdfVocabCards((prev) => {
        const normKey = (doc: string, plain: string, voweled: string) =>
          `${doc}:${(plain || voweled)
            .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
            .replace(/\s+/g, ' ')
            .trim()}`;
        const existingKeys = new Set(
          prev.map((v) => normKey(v.docId, v.arabicPlain, v.arabicVoweled))
        );
        const filteredNew: PdfVocabCard[] = [];
        for (const v of newVocab) {
          const key = normKey(v.docId, v.arabicPlain, v.arabicVoweled);
          if (!key.endsWith(':') && !existingKeys.has(key)) {
            existingKeys.add(key);
            filteredNew.push(v);
          }
        }
        return [...filteredNew, ...prev];
      });
      addLog(
        'PDF-KI-Lernen',
        `${newLessons.length} Lektionen und ${newVocab.length} Vokabeln automatisch extrahiert`
      );
    },
    [guardEditable, persistLibDocs, addLog]
  );

  const addManualLesson = useCallback(
    (docId: string, title: string, fromPage: number, toPage: number) => {
      if (!guardEditable()) return;
      const [from, to] = fromPage <= toPage ? [fromPage, toPage] : [toPage, fromPage];
      const lesson: PdfLesson = {
        id: `les_${Date.now()}`,
        docId,
        title,
        lessonOrder: pdfLessons.filter((l) => l.docId === docId).length + 1,
        fromPage: from,
        toPage: to,
        status: 'o',
        summary: '',
        grammarNotes: '',
      };
      setPdfLessons((prev) => [...prev, lesson]);
      addLog('Arabisch-Kurs', `Lektion angelegt: ${title}`);
    },
    [guardEditable, pdfLessons, addLog]
  );

  const updateLessonStatus = useCallback(
    (lessonId: string, status: HifzStatus) => {
      if (!guardEditable()) return;
      setPdfLessons((prev) =>
        prev.map((l) => (l.id === lessonId ? { ...l, status } : l))
      );
      const found = pdfLessons.find((l) => l.id === lessonId);
      if (found) addLog('Arabisch-Kurs', `${found.title} -> ${STATUS_LABELS[status]}`);
    },
    [guardEditable, pdfLessons, addLog]
  );

  const deleteLesson = useCallback(
    (lessonId: string) => {
      if (!guardEditable()) return;
      setPdfLessons((prev) => prev.filter((l) => l.id !== lessonId));
      if (user) {
        getIdToken().then((token) => {
          if (!token) return;
          fetch(`/api/pdf/lessons/${encodeURIComponent(lessonId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        });
      }
    },
    [guardEditable, user, getIdToken]
  );

  const addManualVocabCard = useCallback(
    (
      card: Omit<
        PdfVocabCard,
        'id' | 'box' | 'intervalDays' | 'nextDue' | 'reps' | 'lapses'
      >
    ) => {
      if (!guardEditable()) return;
      const t = today();
      setPdfVocabCards((prev) => {
        const existingIdx = prev.findIndex(
          (v) => v.docId === card.docId && v.arabicPlain === card.arabicPlain
        );
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = { ...copy[existingIdx], ...card };
          return copy;
        }
        return [
          {
            ...card,
            id: `voc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            box: 1,
            intervalDays: 1,
            nextDue: t,
            reps: 0,
            lapses: 0,
          },
          ...prev,
        ];
      });
    },
    [guardEditable]
  );

  const reviewVocabCard = useCallback(
    (cardId: string, known: boolean) => {
      if (!guardEditable()) return;
      const t = today();
      setPdfVocabCards((prev) =>
        prev.map((v) => {
          if (v.id !== cardId) return v;
          const nextBox = known ? Math.min(6, (v.box || 1) + 1) : 1;
          const intervalDays = known ? SRS_INTERVALS[nextBox - 1] : 1;
          const nextDue = known ? addDays(t, intervalDays) : t;
          addLog(
            'Arabisch-Vokabel',
            `${v.arabicVoweled} -> ${known ? `gewusst (Box ${nextBox})` : 'wiederholen'}`
          );
          return {
            ...v,
            box: nextBox,
            intervalDays,
            nextDue,
            reps: (v.reps || 0) + 1,
            lapses: known ? v.lapses || 0 : (v.lapses || 0) + 1,
          };
        })
      );
    },
    [guardEditable, addLog]
  );

  const deleteVocabCard = useCallback(
    (cardId: string) => {
      if (!guardEditable()) return;
      setPdfVocabCards((prev) => prev.filter((v) => v.id !== cardId));
      if (user) {
        getIdToken().then((token) => {
          if (!token) return;
          fetch(`/api/pdf/vocab/${encodeURIComponent(cardId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => {});
        });
      }
    },
    [guardEditable, user, getIdToken]
  );

  const saveGeneratedExercises = useCallback(
    (newExercises: PdfExercise[]) => {
      if (!guardEditable()) return;
      setPdfExercises((prev) => [...newExercises, ...prev]);
      addLog('PDF-Übungen', `${newExercises.length} neue Übungen erstellt`);
    },
    [guardEditable, addLog]
  );

  const recordExerciseResult = useCallback(
    (exerciseId: string, isCorrect: boolean) => {
      if (!guardEditable()) return;
      setPdfExercises((prev) =>
        prev.map((ex) =>
          ex.id === exerciseId
            ? {
                ...ex,
                attempts: (ex.attempts || 0) + 1,
                correctCount: (ex.correctCount || 0) + (isCorrect ? 1 : 0),
                lastScore: isCorrect ? 100 : 0,
              }
            : ex
        )
      );
    },
    [guardEditable]
  );

  const addKnowledgeEntries = useCallback(
    (entries: KnowledgePdfEntry[]) => {
      if (!guardEditable() || !entries.length) return;
      setModules((prev) => {
        const existing = Array.isArray(prev.knowledgeEntries) ? prev.knowledgeEntries : [];
        const dedupKey = (e: KnowledgePdfEntry) =>
          `${e.domain}|${e.docId}|${e.targetKey.toLowerCase()}|${e.pageFrom}|${e.title.toLowerCase()}`;
        const seen = new Set(existing.map(dedupKey));
        const toAdd = entries.filter((e) => !seen.has(dedupKey(e)));
        return {
          ...prev,
          knowledgeEntries: [...toAdd, ...existing],
        };
      });
      addLog(
        'PDF-Wissen',
        `${entries.length} Quellen-Einträge aus „${entries[0]?.docTitle || 'PDF'}“ übernommen`
      );
    },
    [guardEditable, addLog]
  );

  const deleteKnowledgeEntry = useCallback(
    (entryId: string) => {
      if (!guardEditable()) return;
      setModules((prev) => ({
        ...prev,
        knowledgeEntries: (prev.knowledgeEntries || []).filter((e) => e.id !== entryId),
      }));
    },
    [guardEditable]
  );

  /* Audio Player State & Logic */
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioTimerRef = useRef<number | null>(null);
  const [audio, setAudio] = useState<AudioState>({
    active: false,
    playing: false,
    queue: [],
    idx: 0,
    repTarget: 1,
    repDone: 0,
    pauseSec: 0,
    rate: 1,
    reciter: '',
    errMsg: '',
    notice: '',
  });
  const audioRef = useRef(audio);
  audioRef.current = audio;

  useEffect(() => {
    const el = new Audio();
    el.preload = 'none';
    audioElRef.current = el;
    return () => {
      el.pause();
      if (audioTimerRef.current) window.clearTimeout(audioTimerRef.current);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('ap', audio.active);
    return () => {
      document.body.classList.remove('ap');
    };
  }, [audio.active]);

  useEffect(() => {
    document.body.classList.toggle('so', selectedAya > 0);
    return () => {
      document.body.classList.remove('so');
    };
  }, [selectedAya]);

  const getReciterForSura = useCallback(
    (s: number) => cfg.suraReciters?.[s] || cfg.defaultReciter || 'Mahdi Ash-Shishani',
    [cfg.suraReciters, cfg.defaultReciter]
  );

  const getAyaAudioUrl = useCallback(
    (k: number, recName: string) => {
      const rec = cfg.reciterSources?.[recName];
      if (!rec || !rec.baseUrl) return null;
      return `${rec.baseUrl.replace(/\/$/, '')}/${pad3(sura(k))}${pad3(k % 1000)}.mp3`;
    },
    [cfg.reciterSources]
  );

  const startCurrentAya = useCallback(
    (stateOverride?: Partial<AudioState>) => {
      const el = audioElRef.current;
      const curState = { ...audioRef.current, ...(stateOverride || {}) };
      if (!el || !curState.active || !curState.queue.length) return;

      const k = curState.queue[curState.idx];
      let reciter = curState.reciter || getReciterForSura(sura(k));
      let url = getAyaAudioUrl(k, reciter);
      let notice = '';

      if (!url) {
        const fb = Object.keys(cfg.reciterSources || {}).find(
          (r) => cfg.reciterSources[r]?.baseUrl
        );
        if (fb) {
          notice = `Für „${reciter}“ ist keine Audio-URL hinterlegt – es wird „${fb}“ abgespielt.`;
          reciter = fb;
          url = getAyaAudioUrl(k, fb);
        }
      }

      if (!url) {
        setAudio({
          ...curState,
          reciter,
          notice,
          playing: false,
          errMsg: `Für „${reciter}“ ist noch keine Audio-URL hinterlegt. Bitte in den Einstellungen eintragen.`,
        });
        return;
      }

      el.src = url;
      el.playbackRate = curState.rate || 1;
      setAudio({ ...curState, reciter, notice, errMsg: '' });

      el.play()
        .then(() => {
          setAudio((prev) => ({ ...prev, playing: true, errMsg: '' }));
        })
        .catch(() => {
          setAudio((prev) => ({
            ...prev,
            playing: false,
            errMsg: 'Audio konnte nicht abgespielt werden (Aufnahme nicht verfügbar oder blockiert).',
          }));
        });
    },
    [cfg.reciterSources, getAyaAudioUrl, getReciterForSura]
  );

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.onended = () => {
      const cur = audioRef.current;
      const nextRepDone = cur.repDone + 1;
      if (cur.repTarget === 0 || nextRepDone < cur.repTarget) {
        setAudio((prev) => ({ ...prev, repDone: nextRepDone }));
        audioTimerRef.current = window.setTimeout(
          () => startCurrentAya({ repDone: nextRepDone }),
          (cur.pauseSec || 0) * 1000
        );
        return;
      }
      if (cur.idx + 1 < cur.queue.length) {
        const nextIdx = cur.idx + 1;
        setAudio((prev) => ({ ...prev, idx: nextIdx, repDone: 0 }));
        audioTimerRef.current = window.setTimeout(
          () => startCurrentAya({ idx: nextIdx, repDone: 0 }),
          (cur.pauseSec || 0) * 1000
        );
      } else {
        setAudio((prev) => ({ ...prev, playing: false, repDone: 0 }));
      }
    };
  }, [startCurrentAya]);

  const stopAudio = useCallback(() => {
    if (audioTimerRef.current) window.clearTimeout(audioTimerRef.current);
    audioElRef.current?.pause();
    setAudio((prev) => ({
      ...prev,
      active: false,
      playing: false,
      queue: [],
      idx: 0,
      repDone: 0,
      errMsg: '',
      notice: '',
    }));
  }, []);

  const playQueue = useCallback(
    (keys: number[], customReciter?: string) => {
      if (!keys.length) return;
      if (audioTimerRef.current) window.clearTimeout(audioTimerRef.current);
      const reciter = customReciter || getReciterForSura(sura(keys[0]));
      const next: AudioState = {
        ...audioRef.current,
        active: true,
        queue: keys,
        idx: 0,
        repDone: 0,
        reciter,
        errMsg: '',
        notice: '',
      };
      audioRef.current = next;
      setAudio(next);
      startCurrentAya(next);
    },
    [getReciterForSura, startCurrentAya]
  );

  const toggleAudioPlay = useCallback(() => {
    const cur = audioRef.current;
    if (cur.playing) {
      if (audioTimerRef.current) window.clearTimeout(audioTimerRef.current);
      audioElRef.current?.pause();
      setAudio((prev) => ({ ...prev, playing: false }));
    } else {
      startCurrentAya();
    }
  }, [startCurrentAya]);

  const audioPrev = useCallback(() => {
    const cur = audioRef.current;
    if (cur.idx > 0) startCurrentAya({ idx: cur.idx - 1, repDone: 0 });
  }, [startCurrentAya]);

  const audioNext = useCallback(() => {
    const cur = audioRef.current;
    if (cur.idx + 1 < cur.queue.length) {
      startCurrentAya({ idx: cur.idx + 1, repDone: 0 });
    }
  }, [startCurrentAya]);

  const setAudioReciter = useCallback(
    (reciter: string) => startCurrentAya({ reciter, repDone: 0 }),
    [startCurrentAya]
  );

  const setAudioRepeat = useCallback(
    (repTarget: number) => setAudio((prev) => ({ ...prev, repTarget, repDone: 0 })),
    []
  );

  const setAudioPause = useCallback(
    (pauseSec: number) => setAudio((prev) => ({ ...prev, pauseSec })),
    []
  );

  const setAudioRate = useCallback((rate: number) => {
    if (audioElRef.current) audioElRef.current.playbackRate = rate;
    setAudio((prev) => ({ ...prev, rate }));
  }, []);

  /* Server-proxied German translation & word-by-word lookup */
  const fetchVerseInfo = useCallback(async (k: number): Promise<VerseApiResponse> => {
    const key = kk(k);
    if (verseApiCacheRef.current[key]) {
      return verseApiCacheRef.current[key];
    }
    try {
      const res = await fetch(`/api/quran/verse/${encodeURIComponent(key)}`);
      const data = (await res.json()) as VerseApiResponse;
      if (res.ok && !data.error) {
        verseApiCacheRef.current[key] = data;
      }
      return data;
    } catch {
      return {
        error: 'Übersetzung aktuell offline nicht erreichbar.',
      };
    }
  }, []);

  /* Navigation Helpers */
  const setView = useCallback((v: ViewId) => {
    setViewState(v);
    if (v !== 'm') setSelectedAya(0);
    window.scrollTo(0, 0);
  }, []);

  const goToPage = useCallback((p: number) => {
    const clamped = Math.max(1, Math.min(604, Math.floor(p) || 1));
    setCurPage(clamped);
    setSelectedAya(0);
    window.scrollTo(0, 0);
  }, []);

  const openInMushaf = useCallback((p: number, ayaKey?: number) => {
    setViewState('m');
    setCurPage(Math.max(1, Math.min(604, Math.floor(p) || 1)));
    setSelectedAya(ayaKey || 0);
    window.scrollTo(0, 0);
  }, []);

  const openInAbfrage = useCallback((p: number) => {
    setAbfragePage(Math.max(1, Math.min(604, Math.floor(p) || 1)));
    setViewState('q');
    setSelectedAya(0);
    window.scrollTo(0, 0);
  }, []);

  const openInTafsir = useCallback((ayaKey: number) => {
    setTafsirVerse(ayaKey);
    setSelectedAya(0);
    setViewState('t');
    window.scrollTo(0, 0);
  }, []);

  const togglePreviewMode = useCallback(() => {
    setPreviewMode((prev) => {
      const next = !prev;
      setBanner(
        next
          ? 'Vorschau-Modus aktiv: Fortschritt erscheint vorübergehend als 0 / offen. Deine echten Daten werden nicht verändert.'
          : ''
      );
      return next;
    });
  }, []);

  /* JSON Backup Export & Import (100% compatible with original HTML app backups!) */
  const exportBackupJson = useCallback(() => {
    const payload = {
      cfg,
      plan,
      st,
      nt,
      er,
      lg,
      libDocs,
      tafsirMarks: modules.tafsirMarks,
      tajwidState: modules.tajwidState,
      hadithState: modules.hadithState,
      arabicState: modules.arabicState,
      prophetNotes: modules.prophetNotes,
      siraNotes: modules.siraNotes,
      sahabaNotes: modules.sahabaNotes,
      knowledgeEntries: modules.knowledgeEntries,
      adhkarState: modules.adhkarState,
      pdfLearning: {
        lessons: pdfLessons,
        vocabCards: pdfVocabCards,
        exercises: pdfExercises,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hifz-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [cfg, plan, st, nt, er, lg, libDocs, modules, pdfLessons, pdfVocabCards, pdfExercises]);

  const importBackupJson = useCallback(
    async (file: File) => {
      if (!guardEditable()) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.cfg) {
          setCfg((prev) => ({
            ...prev,
            ...data.cfg,
            reciterSources: {
              ...DEFAULT_RECITER_SOURCES,
              ...(data.cfg.reciterSources || {}),
            },
          }));
        }
        if (data.plan) setPlan((prev) => ({ ...prev, ...data.plan }));
        if (data.st) setSt(data.st);
        if (data.nt) setNt(data.nt);
        if (data.er) setEr(data.er);
        if (Array.isArray(data.lg)) setLg(data.lg);
        setModules((prev) => ({
          tafsirMarks: data.tafsirMarks || prev.tafsirMarks,
          tajwidState: data.tajwidState
            ? { ...prev.tajwidState, ...data.tajwidState }
            : prev.tajwidState,
          hadithState: data.hadithState
            ? { ...prev.hadithState, ...data.hadithState }
            : prev.hadithState,
          arabicState: data.arabicState
            ? { ...prev.arabicState, ...data.arabicState }
            : prev.arabicState,
          prophetNotes: data.prophetNotes || prev.prophetNotes,
          siraNotes: data.siraNotes || prev.siraNotes,
          sahabaNotes: data.sahabaNotes || prev.sahabaNotes || {},
          knowledgeEntries: Array.isArray(data.knowledgeEntries)
            ? data.knowledgeEntries
            : prev.knowledgeEntries || [],
          adhkarState: data.adhkarState
            ? { ...prev.adhkarState, ...data.adhkarState }
            : prev.adhkarState,
        }));
        if (Array.isArray(data.libDocs)) {
          setLibDocs(data.libDocs);
          persistLibDocs(data.libDocs);
        }
        if (data.pdfLearning) {
          if (Array.isArray(data.pdfLearning.lessons)) setPdfLessons(data.pdfLearning.lessons);
          if (Array.isArray(data.pdfLearning.vocabCards))
            setPdfVocabCards(data.pdfLearning.vocabCards);
          if (Array.isArray(data.pdfLearning.exercises))
            setPdfExercises(data.pdfLearning.exercises);
        }
        setBanner('Backup erfolgreich importiert – alle Daten wurden übernommen.');
      } catch (err) {
        setBanner(
          `Backup konnte nicht importiert werden: ${
            err instanceof Error ? err.message : 'Ungültige JSON-Datei'
          }`
        );
      }
    },
    [guardEditable, persistLibDocs]
  );

  const value: HifzContextValue = {
    quran,
    loadingQuran,
    view,
    setView,
    curPage,
    goToPage,
    selectedAya,
    setSelectedAya,
    openInMushaf,
    openInAbfrage,
    abfragePage,
    setAbfragePage,
    openInTafsir,
    tafsirVerse,
    setTafsirVerse,
    banner,
    setBanner,
    previewMode,
    togglePreviewMode,
    cfg,
    updateCfg,
    plan,
    effPlan,
    updatePlan,
    st,
    effSt,
    nt,
    effNt,
    er,
    effEr,
    lg,
    effLg,
    modules,
    updateModules,
    libDocs,
    pdfLessons,
    pdfVocabCards,
    pdfExercises,
    sv,
    pst,
    pageErrors,
    setVerseStatus,
    setPageStatus,
    toggleWordError,
    markErrorsForVerse,
    setNote,
    addLog,
    completeNewHifzPage,
    completeMurajaaPage,
    getMurajaaSchedule,
    calcTargetStats,
    calcStreak,
    applyPageRange,
    undoRange,
    canUndoRange: Boolean(undoSnapshot && !previewMode),
    addPdfToLibrary,
    deletePdfDoc,
    toggleDocBookmark,
    mapVerseToPdfPage,
    unmapVerseFromPdfPage,
    saveAiPdfAnalysis,
    addManualLesson,
    updateLessonStatus,
    deleteLesson,
    addManualVocabCard,
    reviewVocabCard,
    deleteVocabCard,
    saveGeneratedExercises,
    recordExerciseResult,
    addKnowledgeEntries,
    deleteKnowledgeEntry,
    audio,
    getReciterForSura,
    playQueue,
    stopAudio,
    toggleAudioPlay,
    audioPrev,
    audioNext,
    setAudioReciter,
    setAudioRepeat,
    setAudioPause,
    setAudioRate,
    fetchVerseInfo,
    exportBackupJson,
    importBackupJson,
  };

  return <HifzContext.Provider value={value}>{children}</HifzContext.Provider>;
};

export function useHifz(): HifzContextValue {
  const ctx = useContext(HifzContext);
  if (!ctx) throw new Error('useHifz must be used inside HifzProvider');
  return ctx;
}
