import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  deletePdfDocument,
  deletePdfLesson,
  deletePdfVocabCard,
  getUserHifzState,
  getUserPdfLearningBundle,
  getUserRecitationSessions,
  saveRecitationSession,
  syncPdfLearningItems,
  upsertUserHifzState,
} from './src/db/repository.ts';
import {
  analyzePdfPagesWithGemini,
  chatWithPdfsWithGemini,
  extractKnowledgeFromPdfWithGemini,
  extractSiraStudioWithGemini,
  GeminiConfigError,
  generateExercisesWithGemini,
  transcribeQuranAudioWithGemini,
  type KnowledgeDomainServer,
  type PdfChatHistoryItem,
  type PdfChatSourcePage,
  type PdfPageInput,
} from './src/server/gemini.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '40mb' }));
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err && typeof err === 'object' && 'status' in err) {
      const status = Number((err as { status?: number }).status) || 400;
      res.status(status).json({
        error:
          status === 413
            ? 'Die gesendeten Daten sind zu groß. Bitte weniger Seiten pro Durchgang wählen.'
            : 'Ungültige Anfrage an den Server.',
      });
      return;
    }
    next(err);
  }
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/.well-known/web-app-origin-association', (req, res) => {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = host ? `${proto}://${host}` : 'https://ais-pre-xagi5ch72wx67g4ya4arhm-886157984096.europe-west2.run.app';
  res.type('application/json').json({
    web_apps: [
      {
        web_app_identity: `${origin}/`,
        scope: '/',
      },
    ],
  });
});

/* Cached Vienna Prayer Times & Hijri Calendar Proxy (AlAdhan API) */
const viennaPrayerCache = new Map<string, { data: unknown; ts: number }>();
const PRAYER_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function sanitizeTimeStr(raw: unknown): string {
  const s = String(raw || '').trim();
  const match = s.match(/(\d{1,2}:\d{2})/);
  return match ? match[1] : s;
}

app.get('/api/prayer-times/vienna', async (req, res) => {
  try {
    const rawMethod = Number(req.query.method);
    const method = [1, 2, 3, 4, 5, 13].includes(rawMethod) ? rawMethod : 13;
    const school = Number(req.query.school) === 1 ? 1 : 0;
    const rawDate = String(req.query.date || '').trim();
    const dateParam = /^\d{2}-\d{2}-\d{4}$/.test(rawDate) ? rawDate : '';

    const cacheKey = `day:${dateParam || 'today'}:${method}:${school}`;
    const cached = viennaPrayerCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < PRAYER_CACHE_TTL_MS) {
      res.json(cached.data);
      return;
    }

    const baseUrl = dateParam
      ? `https://api.aladhan.com/v1/timingsByCity/${dateParam}`
      : 'https://api.aladhan.com/v1/timingsByCity';
    const url = `${baseUrl}?city=Vienna&country=Austria&method=${method}&school=${school}&timezonestring=Europe/Vienna`;
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Gebetszeiten für Wien konnten gerade nicht geladen werden.' });
      return;
    }
    const json = (await upstream.json()) as {
      data?: {
        timings?: Record<string, string>;
        date?: {
          gregorian?: { date?: string; day?: string; month?: { number?: number }; year?: string };
          hijri?: {
            date?: string;
            day?: string;
            month?: { number?: number; en?: string; ar?: string; days?: number };
            year?: string;
            holidays?: string[];
          };
        };
      };
    };

    const t = json?.data?.timings || {};
    const h = json?.data?.date?.hijri;
    const g = json?.data?.date?.gregorian;
    const payload = {
      city: 'Wien',
      country: 'Österreich',
      timezone: 'Europe/Vienna',
      method,
      school,
      timings: {
        Fajr: sanitizeTimeStr(t.Fajr),
        Sunrise: sanitizeTimeStr(t.Sunrise),
        Dhuhr: sanitizeTimeStr(t.Dhuhr),
        Asr: sanitizeTimeStr(t.Asr),
        Maghrib: sanitizeTimeStr(t.Maghrib),
        Isha: sanitizeTimeStr(t.Isha),
        Imsak: sanitizeTimeStr(t.Imsak),
        Midnight: sanitizeTimeStr(t.Midnight),
        Lastthird: sanitizeTimeStr(t.Lastthird),
      },
      gregorianDate: g?.date || dateParam,
      hijri: h
        ? {
            day: Number(h.day) || 1,
            month: Number(h.month?.number) || 1,
            monthEn: h.month?.en || '',
            monthAr: h.month?.ar || '',
            year: Number(h.year) || 1448,
            monthDays: Number(h.month?.days) || 30,
            holidays: Array.isArray(h.holidays) ? h.holidays : [],
          }
        : null,
    };

    viennaPrayerCache.set(cacheKey, { data: payload, ts: Date.now() });
    res.json(payload);
  } catch (error) {
    console.error('GET /api/prayer-times/vienna error:', error);
    res.status(502).json({ error: 'Gebetszeiten für Wien sind vorübergehend nicht erreichbar.' });
  }
});

app.get('/api/prayer-times/vienna/calendar', async (req, res) => {
  try {
    const now = new Date();
    const rawYear = Number(req.query.year);
    const rawMonth = Number(req.query.month);
    const year = rawYear >= 2020 && rawYear <= 2035 ? rawYear : now.getFullYear();
    const month = rawMonth >= 1 && rawMonth <= 12 ? rawMonth : now.getMonth() + 1;
    const rawMethod = Number(req.query.method);
    const method = [1, 2, 3, 4, 5, 13].includes(rawMethod) ? rawMethod : 13;
    const school = Number(req.query.school) === 1 ? 1 : 0;

    const cacheKey = `cal:${year}-${month}:${method}:${school}`;
    const cached = viennaPrayerCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < PRAYER_CACHE_TTL_MS) {
      res.json(cached.data);
      return;
    }

    const url = `https://api.aladhan.com/v1/calendarByCity/${year}/${month}?city=Vienna&country=Austria&method=${method}&school=${school}&timezonestring=Europe/Vienna`;
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Monatskalender für Wien konnte nicht geladen werden.' });
      return;
    }
    const json = (await upstream.json()) as {
      data?: Array<{
        timings?: Record<string, string>;
        date?: {
          gregorian?: { date?: string; day?: string; month?: { number?: number }; year?: string };
          hijri?: {
            day?: string;
            month?: { number?: number; en?: string; ar?: string; days?: number };
            year?: string;
            holidays?: string[];
          };
        };
      }>;
    };

    const days = (Array.isArray(json?.data) ? json.data : []).map((entry) => {
      const t = entry.timings || {};
      const g = entry.date?.gregorian;
      const h = entry.date?.hijri;
      return {
        gregorianDay: Number(g?.day) || 1,
        gregorianMonth: Number(g?.month?.number) || month,
        gregorianYear: Number(g?.year) || year,
        hijriDay: Number(h?.day) || 1,
        hijriMonth: Number(h?.month?.number) || 1,
        hijriMonthAr: h?.month?.ar || '',
        hijriYear: Number(h?.year) || 1448,
        holidays: Array.isArray(h?.holidays) ? h.holidays : [],
        timings: {
          Fajr: sanitizeTimeStr(t.Fajr),
          Sunrise: sanitizeTimeStr(t.Sunrise),
          Dhuhr: sanitizeTimeStr(t.Dhuhr),
          Asr: sanitizeTimeStr(t.Asr),
          Maghrib: sanitizeTimeStr(t.Maghrib),
          Isha: sanitizeTimeStr(t.Isha),
          Imsak: sanitizeTimeStr(t.Imsak),
          Midnight: sanitizeTimeStr(t.Midnight),
          Lastthird: sanitizeTimeStr(t.Lastthird),
        },
      };
    });

    const payload = { year, month, method, school, days };
    viennaPrayerCache.set(cacheKey, { data: payload, ts: Date.now() });
    res.json(payload);
  } catch (error) {
    console.error('GET /api/prayer-times/vienna/calendar error:', error);
    res.status(502).json({ error: 'Monatskalender ist vorübergehend nicht erreichbar.' });
  }
});

/* Server-side cache for Quran.com v4 German translation & word-by-word data */
const verseInfoCache = new Map<string, unknown>();

app.get('/api/quran/verse/:key', async (req, res) => {
  const key = String(req.params.key || '').trim();
  if (!/^\d{1,3}:\d{1,3}$/.test(key)) {
    res.status(400).json({ error: 'Ungültiger Āya-Schlüssel.' });
    return;
  }

  if (verseInfoCache.has(key)) {
    res.json(verseInfoCache.get(key));
    return;
  }

  try {
    const url = `https://api.quran.com/api/v4/verses/by_key/${encodeURIComponent(
      key
    )}?language=de&words=true&word_fields=text_uthmani,transliteration,translation&translations=27`;
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: `Übersetzungsdienst antwortete mit Status ${upstream.status}.`,
      });
      return;
    }
    const data = (await upstream.json()) as { verse?: unknown };
    const verse = data.verse || data;
    verseInfoCache.set(key, verse);
    res.json(verse);
  } catch (error) {
    console.error('Quran verse fetch failed:', error);
    res.status(502).json({
      error: 'Übersetzung konnte aktuell nicht abgerufen werden (Offline oder Netzwerkfehler).',
    });
  }
});

/* Authenticated PostgreSQL Sync Routes */
app.get('/api/sync/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const user = await getOrCreateUser(uid, email);
    const [state, pdfBundle] = await Promise.all([
      getUserHifzState(user.id),
      getUserPdfLearningBundle(user.id),
    ]);
    res.json({
      user: { uid: user.uid, email: user.email },
      state: state
        ? {
            cfg: state.cfg,
            plan: state.plan,
            st: state.st,
            nt: state.nt,
            er: state.er,
            lg: state.lg,
            modules: state.modules,
            updatedAt: state.updatedAt,
          }
        : null,
      pdfBundle,
    });
  } catch (error) {
    console.error('GET /api/sync/state error:', error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'Lernstand konnte nicht geladen werden.',
    });
  }
});

app.put('/api/sync/state', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const user = await getOrCreateUser(uid, email);
    const { cfg, plan, st, nt, er, lg, modules } = req.body ?? {};
    const saved = await upsertUserHifzState(user.id, {
      cfg: cfg ?? {},
      plan: plan ?? {},
      st: st ?? {},
      nt: nt ?? {},
      er: er ?? {},
      lg: Array.isArray(lg) ? lg : [],
      modules: modules ?? {},
    });
    res.json({ ok: true, updatedAt: saved.updatedAt });
  } catch (error) {
    console.error('PUT /api/sync/state error:', error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'Lernstand konnte nicht gespeichert werden.',
    });
  }
});

app.put('/api/pdf/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const user = await getOrCreateUser(uid, email);
    const result = await syncPdfLearningItems(user.id, req.body ?? {});
    res.json(result);
  } catch (error) {
    console.error('PUT /api/pdf/sync error:', error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'PDF-Lerndaten konnten nicht gespeichert werden.',
    });
  }
});

app.delete('/api/pdf/documents/:docId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '');
    await deletePdfDocument(user.id, String(req.params.docId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/pdf/documents error:', error);
    res.status(500).json({ error: 'Dokument konnte nicht gelöscht werden.' });
  }
});

app.delete('/api/pdf/lessons/:lessonId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '');
    await deletePdfLesson(user.id, String(req.params.lessonId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/pdf/lessons error:', error);
    res.status(500).json({ error: 'Lektion konnte nicht gelöscht werden.' });
  }
});

app.delete('/api/pdf/vocab/:cardId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '');
    await deletePdfVocabCard(user.id, String(req.params.cardId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/pdf/vocab error:', error);
    res.status(500).json({ error: 'Vokabel konnte nicht gelöscht werden.' });
  }
});

/* Gemini AI PDF Analysis & Exercise Generation Routes */
app.post('/api/pdf/analyze', async (req, res) => {
  try {
    const { bookTitle, pages } = req.body as {
      bookTitle?: string;
      pages?: PdfPageInput[];
    };

    if (!Array.isArray(pages) || pages.length === 0) {
      res.status(400).json({ error: 'Bitte mindestens eine PDF-Seite zur Analyse übergeben.' });
      return;
    }

    if (pages.length > 15) {
      res.status(400).json({
        error: 'Bitte maximal 15 Seiten pro Analyse-Paket senden.',
      });
      return;
    }

    const result = await analyzePdfPagesWithGemini(
      (bookTitle || 'Arabisches Lehrbuch').trim(),
      pages
    );
    res.json(result);
  } catch (error) {
    console.error('POST /api/pdf/analyze error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'KI-Analyse des PDFs ist fehlgeschlagen.',
    });
  }
});

app.post('/api/pdf/chat', async (req, res) => {
  try {
    const { question, docTitles, pages, extractedNotes, history } = req.body as {
      question?: string;
      docTitles?: string[];
      pages?: PdfChatSourcePage[];
      extractedNotes?: string;
      history?: PdfChatHistoryItem[];
    };

    const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
    if (!trimmedQuestion) {
      res.status(400).json({ error: 'Bitte gib eine Frage ein.' });
      return;
    }

    const validPages = Array.isArray(pages)
      ? pages
          .filter((p) => p && typeof p.docTitle === 'string' && Number(p.pageNumber) > 0)
          .slice(0, 24)
      : [];

    const validNotes = typeof extractedNotes === 'string' ? extractedNotes.trim() : '';

    if (validPages.length === 0 && !validNotes) {
      res.status(400).json({
        error: 'Bitte wähle mindestens ein PDF mit lesbarem Inhalt oder Seiten aus.',
      });
      return;
    }

    const validHistory: PdfChatHistoryItem[] = Array.isArray(history)
      ? history
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim().length > 0
          )
          .slice(-8)
      : [];

    const result = await chatWithPdfsWithGemini({
      question: trimmedQuestion,
      docTitles: Array.isArray(docTitles) ? docTitles.map(String) : [],
      pages: validPages,
      extractedNotes: validNotes,
      history: validHistory,
    });

    res.json(result);
  } catch (error) {
    console.error('POST /api/pdf/chat error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'PDF-Chat konnte gerade nicht antworten.',
    });
  }
});

app.post('/api/pdf/exercises', async (req, res) => {
  try {
    const { lessonTitle, vocabList } = req.body as {
      lessonTitle?: string;
      vocabList?: Array<{
        arabicVoweled: string;
        arabicPlain: string;
        transliteration: string;
        translation: string;
        exampleAr: string;
        exampleDe: string;
      }>;
    };

    if (!Array.isArray(vocabList) || vocabList.length < 2) {
      res.status(400).json({
        error: 'Für automatische Übungen werden mindestens 2 Vokabeln benötigt.',
      });
      return;
    }

    const exercises = await generateExercisesWithGemini(
      (lessonTitle || 'Arabisch-Lektion').trim(),
      vocabList
    );
    res.json({ exercises });
  } catch (error) {
    console.error('POST /api/pdf/exercises error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'Übungen konnten nicht erstellt werden.',
    });
  }
});

/* Step 3: Universal Knowledge PDF Recognition (Tafsir, Hadith, Prophets, Sira, Sahaba) */
const VALID_DOMAINS = new Set<KnowledgeDomainServer>([
  'tafsir',
  'hadith',
  'prophets',
  'sira',
  'sahaba',
]);

app.post('/api/pdf/knowledge', async (req, res) => {
  try {
    const { domain, bookTitle, bookAuthor, pages, focusHint } = req.body as {
      domain?: KnowledgeDomainServer;
      bookTitle?: string;
      bookAuthor?: string;
      pages?: PdfPageInput[];
      focusHint?: string;
    };

    if (!domain || !VALID_DOMAINS.has(domain)) {
      res.status(400).json({ error: 'Ungültiger Wissensbereich.' });
      return;
    }

    if (!Array.isArray(pages) || pages.length === 0) {
      res.status(400).json({ error: 'Bitte mindestens eine PDF-Seite zur Erkennung wählen.' });
      return;
    }

    if (pages.length > 12) {
      res.status(400).json({
        error: 'Bitte maximal 12 Seiten pro Durchgang auswerten.',
      });
      return;
    }

    const result = await extractKnowledgeFromPdfWithGemini(
      domain,
      (bookTitle || 'PDF-Quelle').trim(),
      (bookAuthor || 'Nicht angegeben').trim(),
      pages,
      focusHint ? String(focusHint).slice(0, 180) : undefined
    );
    res.json(result);
  } catch (error) {
    console.error('POST /api/pdf/knowledge error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'PDF-Wissenserkennung ist fehlgeschlagen.',
    });
  }
});

app.post('/api/pdf/sira-studio', async (req, res) => {
  try {
    const { bookTitle, bookAuthor, pages } = req.body as {
      bookTitle?: string;
      bookAuthor?: string;
      pages?: PdfPageInput[];
    };

    if (!Array.isArray(pages) || pages.length === 0) {
      res.status(400).json({ error: 'Bitte mindestens eine Sīra-PDF-Seite übergeben.' });
      return;
    }

    if (pages.length > 8) {
      res.status(400).json({
        error: 'Bitte maximal 8 Seiten pro Sīra-Studio-Paket senden.',
      });
      return;
    }

    const result = await extractSiraStudioWithGemini(
      (bookTitle || 'Sīra-Buch').trim(),
      (bookAuthor || 'Nicht angegeben').trim(),
      pages
    );
    res.json(result);
  } catch (error) {
    console.error('POST /api/pdf/sira-studio error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'Sīra-Studio-Analyse ist fehlgeschlagen.',
    });
  }
});

/* Step 2: AI Quran Recitation Transcription & Session Persistence */
app.post('/api/quran/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      res.status(400).json({ error: 'Keine gültige Audioaufnahme empfangen.' });
      return;
    }

    const transcript = await transcribeQuranAudioWithGemini(
      audioBase64,
      mimeType || 'audio/webm'
    );
    res.json({ transcript });
  } catch (error) {
    console.error('POST /api/quran/transcribe error:', error);
    const status = error instanceof GeminiConfigError ? error.statusCode : 500;
    res.status(status).json({
      error:
        error instanceof Error
          ? error.message
          : 'Audio-Transkription ist fehlgeschlagen.',
    });
  }
});

app.get('/api/recitation/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '');
    const sessions = await getUserRecitationSessions(user.id, 25);
    res.json({ sessions });
  } catch (error) {
    console.error('GET /api/recitation/sessions error:', error);
    res.status(500).json({ error: 'Rezitationsverlauf konnte nicht geladen werden.' });
  }
});

app.post('/api/recitation/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email || '');
    const {
      surahNumber,
      startAyah,
      endAyah,
      accuracy,
      missingWords,
      wrongWords,
      repeatedWords,
      transcript,
    } = req.body ?? {};

    if (!surahNumber || !startAyah) {
      res.status(400).json({ error: 'Sūra und Start-Āya sind erforderlich.' });
      return;
    }

    const saved = await saveRecitationSession(user.id, {
      surahNumber: Number(surahNumber),
      startAyah: Number(startAyah),
      endAyah: Number(endAyah || startAyah),
      accuracy: Number(accuracy || 0),
      missingWords: Array.isArray(missingWords) ? missingWords : [],
      wrongWords: Array.isArray(wrongWords) ? wrongWords : [],
      repeatedWords: Array.isArray(repeatedWords) ? repeatedWords : [],
      transcript: String(transcript || ''),
    });
    res.json({ session: saved });
  } catch (error) {
    console.error('POST /api/recitation/sessions error:', error);
    res.status(500).json({ error: 'Rezitationssitzung konnte nicht gespeichert werden.' });
  }
});

const DEV_SW_CLEANUP_SCRIPT = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((c) => {
        if ('navigate' in c) c.navigate(c.url);
      });
    } catch {}
  })());
});
`;

const DEV_VITE_CLIENT_SHIM = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`;

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProd) {
    /* Self-unregister any stale SWs from earlier dev/prod previews */
    app.get(['/sw.js', '/dev-sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(DEV_SW_CLEANUP_SCRIPT);
    });

    /* HMR is disabled in preview iframes; prevent Vite client from opening doomed WebSockets */
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(DEV_VITE_CLIENT_SHIM);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        path.extname(req.path) !== ''
      ) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Mahabba server (${isProd ? 'production' : 'development'}) listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mahabba server:', err);
  process.exit(1);
});
