export type HifzStatus = 'f' | 'w' | 'o';

export type ViewId =
  | 'h'
  | 'm'
  | 'w'
  | 'q'
  | 'p'
  | 'pt'
  | 't'
  | 'j'
  | 'd'
  | 'a'
  | 'chat'
  | 'pr'
  | 'si'
  | 'sa'
  | 'ad'
  | 'li'
  | 's';

export type MushafWordToken = [string, number, number] | [0, number];
export type MushafLine =
  | [1, number]
  | [2]
  | [0, MushafWordToken[]];

export type SurahMeta = [number, string, string, number, number];

export interface MushafDataset {
  p: MushafLine[][];
  s: SurahMeta[];
  b: string;
  z: number[];
}

export interface AyahEntry {
  w: Array<[string, number]>;
  pg: number;
}

export interface QuranIndex {
  A: Record<number, AyahEntry>;
  PA: number[][];
  SA: number[][];
  P: MushafLine[][];
  S: SurahMeta[];
  Z: number[];
  b: string;
}

export interface VerseStatusEntry {
  s: HifzStatus;
  r?: number;
  d?: string;
}

export interface ReciterSource {
  label: string;
  baseUrl: string;
  recitationId?: string;
  source: string;
}

export interface HifzConfig {
  preset: string;
  font: string;
  uiFont: string;
  size: number;
  showTrans: boolean;
  showTafsir: boolean;
  accountEmail: string;
  defaultReciter: string;
  suraReciters: Record<number, string>;
  reciterSources: Record<string, ReciterSource>;
  c: Record<string, string>;
}

export interface HifzTrack {
  id: string;
  name: string;
  startPage: number;
  pagesPerWeek: number;
  active: boolean;
}

export interface WeeklyQueueItem {
  page: number;
  trackId: string;
  trackName: string;
  carried: boolean;
}

export interface MurajaaRevEntry {
  count: number;
  last: string;
  interval: number;
  nextDue: string;
  round: number;
}

export interface HifzPlan {
  tracks: HifzTrack[];
  weekStart: string;
  weeklyQueue: WeeklyQueueItem[];
  completedNewPages: Record<number, string>;
  targetDate: string;
  dailyMinutes: number;
  rev: Record<number, MurajaaRevEntry>;
  doneToday: {
    date: string;
    newPages: number[];
    revPages: number[];
  };
}

export interface LogEntry {
  d: string;
  ts: number;
  type: string;
  detail: string;
}

export interface PdfPageText {
  p: number;
  text: string;
}

export interface LibDoc {
  id: string;
  title: string;
  author: string;
  category: string;
  lang: string;
  fileName: string;
  pages: PdfPageText[];
  pageCount?: number;
  highlights?: unknown[];
  notes?: unknown[];
  bookmarks: number[];
  map?: Record<string, number[]>;
  aiSummary?: string;
}

export interface PdfLesson {
  id: string;
  docId: string;
  title: string;
  lessonOrder: number;
  fromPage: number;
  toPage: number;
  status: HifzStatus;
  summary: string;
  grammarNotes: string;
}

export interface PdfVocabCard {
  id: string;
  docId: string;
  lessonId: string;
  arabicVoweled: string;
  arabicPlain: string;
  transliteration: string;
  translation: string;
  partOfSpeech: string;
  exampleAr: string;
  exampleDe: string;
  pageNumber: number;
  box: number;
  intervalDays: number;
  nextDue: string;
  reps: number;
  lapses: number;
  sourceType: 'ai' | 'manual' | 'book' | 'generated';
}

export interface PdfExercise {
  id: string;
  docId: string;
  lessonId: string;
  exerciseType: 'multiple_choice' | 'cloze' | 'no_harakat' | 'match_sentence';
  prompt: string;
  promptAr: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  attempts: number;
  correctCount: number;
  lastScore: number | null;
}

export interface TajwidState {
  ppw: number;
  st: Record<string, HifzStatus>;
  nt: Record<string, string>;
  qIdx: number;
}

export interface HadithState {
  ppw: number;
  st: Record<number, HifzStatus>;
  nt: Record<number, string>;
  qIdx: number;
  sectionDone: Record<string, boolean>;
}

export interface ArabicCourseState {
  docId: string;
  page: number;
  mode: 'img' | 'text';
  lessons: Array<{ id: string; title: string; from: number; to: number; s: HifzStatus }>;
  vocab: Array<{
    id: string;
    ar: string;
    de: string;
    box: number;
    due: string;
    reps: number;
    pg?: number;
    doc?: string;
  }>;
}

export interface ArabicState {
  level: string;
  placementScore: number | null;
  words: Record<string, number>;
  lessonIdx: number;
  notes: string;
  course?: ArabicCourseState;
}

export interface AdhkarState {
  date: string;
  counts: Record<string, number>;
  favVerses: number[];
}

export type KnowledgeDomain = 'tafsir' | 'hadith' | 'prophets' | 'sira' | 'sahaba';

export interface KnowledgePdfEntry {
  id: string;
  domain: KnowledgeDomain;
  targetKey: string;
  title: string;
  contentDe: string;
  arabicQuote: string;
  docId: string;
  docTitle: string;
  docAuthor: string;
  pageFrom: number;
  pageTo: number;
  exactCitation: string;
  createdAt: string;
}

export interface SiraStudioEvent {
  id: string;
  docId: string;
  docTitle: string;
  docAuthor: string;
  title: string;
  stage: string;
  yearLabel: string;
  place: string;
  summary: string;
  lifeLesson: string;
  people: string[];
  quranRef: string;
  arabicQuote: string;
  pageFrom: number;
  pageTo: number;
  reflected?: boolean;
  createdAt: string;
}

export interface SiraStudioQuizItem {
  id: string;
  docId: string;
  docTitle: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  pageNumber: number;
  mastered?: boolean;
  lastWrong?: boolean;
}

export interface SiraStudioState {
  events: SiraStudioEvent[];
  quiz: SiraStudioQuizItem[];
}

export interface ModulesState {
  tafsirMarks: Record<string, boolean>;
  tajwidState: TajwidState;
  hadithState: HadithState;
  arabicState: ArabicState;
  prophetNotes: Record<string, string>;
  siraNotes: Record<string, string>;
  sahabaNotes: Record<string, string>;
  knowledgeEntries: KnowledgePdfEntry[];
  siraStudio?: SiraStudioState;
  adhkarState: AdhkarState;
}

export interface AudioState {
  active: boolean;
  playing: boolean;
  queue: number[];
  idx: number;
  repTarget: number;
  repDone: number;
  pauseSec: number;
  rate: number;
  reciter: string;
  errMsg: string;
  notice: string;
}

export interface VerseApiResponse {
  words?: Array<{
    text_uthmani?: string;
    transliteration?: { text?: string };
    translation?: { text?: string };
  }>;
  translations?: Array<{
    text?: string;
    resource_name?: string;
  }>;
  error?: string;
}
