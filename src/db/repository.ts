import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  hifzStates,
  pdfDocuments,
  pdfExercises,
  pdfLessons,
  pdfVocabCards,
  recitationSessions,
} from './schema.ts';

export interface SyncStatePayload {
  cfg: Record<string, unknown>;
  plan: Record<string, unknown>;
  st: Record<string, unknown>;
  nt: Record<string, unknown>;
  er: Record<string, unknown>;
  lg: unknown[];
  modules: Record<string, unknown>;
}

export async function getUserHifzState(userId: number) {
  try {
    const rows = await db
      .select()
      .from(hifzStates)
      .where(eq(hifzStates.userId, userId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to read hifz_states:', error);
    throw new Error('Lernstand konnte nicht geladen werden.', { cause: error });
  }
}

export async function upsertUserHifzState(
  userId: number,
  payload: SyncStatePayload
) {
  try {
    const rows = await db
      .insert(hifzStates)
      .values({
        userId,
        cfg: payload.cfg ?? {},
        plan: payload.plan ?? {},
        st: payload.st ?? {},
        nt: payload.nt ?? {},
        er: payload.er ?? {},
        lg: payload.lg ?? [],
        modules: payload.modules ?? {},
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: hifzStates.userId,
        set: {
          cfg: payload.cfg ?? {},
          plan: payload.plan ?? {},
          st: payload.st ?? {},
          nt: payload.nt ?? {},
          er: payload.er ?? {},
          lg: payload.lg ?? [],
          modules: payload.modules ?? {},
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to upsert hifz_states:', error);
    throw new Error('Lernstand konnte nicht gespeichert werden.', { cause: error });
  }
}

export async function getUserPdfLearningBundle(userId: number) {
  try {
    const [documents, lessons, vocabCards, exercises] = await Promise.all([
      db
        .select()
        .from(pdfDocuments)
        .where(eq(pdfDocuments.userId, userId))
        .orderBy(desc(pdfDocuments.createdAt)),
      db
        .select()
        .from(pdfLessons)
        .where(eq(pdfLessons.userId, userId))
        .orderBy(pdfLessons.lessonOrder),
      db
        .select()
        .from(pdfVocabCards)
        .where(eq(pdfVocabCards.userId, userId))
        .orderBy(desc(pdfVocabCards.createdAt)),
      db
        .select()
        .from(pdfExercises)
        .where(eq(pdfExercises.userId, userId))
        .orderBy(desc(pdfExercises.createdAt)),
    ]);

    return { documents, lessons, vocabCards, exercises };
  } catch (error) {
    console.error('Failed to load PDF learning bundle:', error);
    throw new Error('PDF-Lerndaten konnten nicht geladen werden.', { cause: error });
  }
}

export async function upsertPdfDocument(
  userId: number,
  doc: {
    id: string;
    title: string;
    author: string;
    category: string;
    lang: string;
    fileName: string;
    pageCount: number;
    bookmarks: number[];
    verseMap: Record<string, number[]>;
    aiSummary?: string;
  }
) {
  try {
    const rows = await db
      .insert(pdfDocuments)
      .values({
        id: doc.id,
        userId,
        title: doc.title,
        author: doc.author || 'Nicht angegeben',
        category: doc.category || 'Arabische Sprache',
        lang: doc.lang || 'AR/DE',
        fileName: doc.fileName || `${doc.title}.pdf`,
        pageCount: doc.pageCount || 0,
        bookmarks: doc.bookmarks ?? [],
        verseMap: doc.verseMap ?? {},
        aiSummary: doc.aiSummary ?? '',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pdfDocuments.id,
        set: {
          title: doc.title,
          author: doc.author || 'Nicht angegeben',
          category: doc.category || 'Arabische Sprache',
          pageCount: doc.pageCount || 0,
          bookmarks: doc.bookmarks ?? [],
          verseMap: doc.verseMap ?? {},
          aiSummary: doc.aiSummary ?? '',
          updatedAt: new Date(),
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to upsert pdf_documents:', error);
    throw new Error('PDF-Dokument konnte nicht gespeichert werden.', { cause: error });
  }
}

export async function deletePdfDocument(userId: number, docId: string) {
  try {
    await db
      .delete(pdfDocuments)
      .where(and(eq(pdfDocuments.id, docId), eq(pdfDocuments.userId, userId)));
  } catch (error) {
    console.error('Failed to delete pdf_documents:', error);
    throw new Error('PDF-Dokument konnte nicht gelöscht werden.', { cause: error });
  }
}

export async function syncPdfLearningItems(
  userId: number,
  payload: {
    documents?: Array<{
      id: string;
      title: string;
      author: string;
      category: string;
      lang: string;
      fileName: string;
      pageCount: number;
      bookmarks: number[];
      verseMap: Record<string, number[]>;
      aiSummary: string;
    }>;
    lessons?: Array<{
      id: string;
      docId: string;
      title: string;
      lessonOrder: number;
      fromPage: number;
      toPage: number;
      status: string;
      summary: string;
      grammarNotes: string;
    }>;
    vocabCards?: Array<{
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
      sourceType: string;
    }>;
    exercises?: Array<{
      id: string;
      docId: string;
      lessonId: string;
      exerciseType: string;
      prompt: string;
      promptAr: string;
      options: string[];
      correctAnswer: string;
      explanation: string;
      attempts: number;
      correctCount: number;
      lastScore: number | null;
    }>;
  }
) {
  try {
    if (Array.isArray(payload.documents)) {
      for (const doc of payload.documents) {
        await upsertPdfDocument(userId, doc);
      }
    }

    if (Array.isArray(payload.lessons)) {
      for (const l of payload.lessons) {
        await db
          .insert(pdfLessons)
          .values({
            id: l.id,
            userId,
            docId: l.docId,
            title: l.title,
            lessonOrder: l.lessonOrder ?? 1,
            fromPage: l.fromPage ?? 1,
            toPage: l.toPage ?? 1,
            status: l.status ?? 'o',
            summary: l.summary ?? '',
            grammarNotes: l.grammarNotes ?? '',
          })
          .onConflictDoUpdate({
            target: pdfLessons.id,
            set: {
              title: l.title,
              lessonOrder: l.lessonOrder ?? 1,
              fromPage: l.fromPage ?? 1,
              toPage: l.toPage ?? 1,
              status: l.status ?? 'o',
              summary: l.summary ?? '',
              grammarNotes: l.grammarNotes ?? '',
            },
          });
      }
    }

    if (Array.isArray(payload.vocabCards)) {
      for (const v of payload.vocabCards) {
        await db
          .insert(pdfVocabCards)
          .values({
            id: v.id,
            userId,
            docId: v.docId,
            lessonId: v.lessonId ?? '',
            arabicVoweled: v.arabicVoweled,
            arabicPlain: v.arabicPlain,
            transliteration: v.transliteration ?? '',
            translation: v.translation,
            partOfSpeech: v.partOfSpeech ?? '',
            exampleAr: v.exampleAr ?? '',
            exampleDe: v.exampleDe ?? '',
            pageNumber: v.pageNumber ?? 1,
            box: v.box ?? 1,
            intervalDays: v.intervalDays ?? 1,
            nextDue: v.nextDue,
            reps: v.reps ?? 0,
            lapses: v.lapses ?? 0,
            sourceType: v.sourceType ?? 'ai',
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: pdfVocabCards.id,
            set: {
              lessonId: v.lessonId ?? '',
              arabicVoweled: v.arabicVoweled,
              arabicPlain: v.arabicPlain,
              transliteration: v.transliteration ?? '',
              translation: v.translation,
              partOfSpeech: v.partOfSpeech ?? '',
              exampleAr: v.exampleAr ?? '',
              exampleDe: v.exampleDe ?? '',
              pageNumber: v.pageNumber ?? 1,
              box: v.box ?? 1,
              intervalDays: v.intervalDays ?? 1,
              nextDue: v.nextDue,
              reps: v.reps ?? 0,
              lapses: v.lapses ?? 0,
              sourceType: v.sourceType ?? 'ai',
              updatedAt: new Date(),
            },
          });
      }
    }

    if (Array.isArray(payload.exercises)) {
      for (const ex of payload.exercises) {
        await db
          .insert(pdfExercises)
          .values({
            id: ex.id,
            userId,
            docId: ex.docId,
            lessonId: ex.lessonId ?? '',
            exerciseType: ex.exerciseType,
            prompt: ex.prompt,
            promptAr: ex.promptAr ?? '',
            options: ex.options ?? [],
            correctAnswer: ex.correctAnswer,
            explanation: ex.explanation ?? '',
            attempts: ex.attempts ?? 0,
            correctCount: ex.correctCount ?? 0,
            lastScore: ex.lastScore ?? null,
          })
          .onConflictDoUpdate({
            target: pdfExercises.id,
            set: {
              attempts: ex.attempts ?? 0,
              correctCount: ex.correctCount ?? 0,
              lastScore: ex.lastScore ?? null,
            },
          });
      }
    }

    return { ok: true };
  } catch (error) {
    console.error('Failed to sync PDF learning items:', error);
    throw new Error('PDF-Lerninhalte konnten nicht synchronisiert werden.', {
      cause: error,
    });
  }
}

export async function deletePdfLesson(userId: number, lessonId: string) {
  try {
    await db
      .delete(pdfLessons)
      .where(and(eq(pdfLessons.id, lessonId), eq(pdfLessons.userId, userId)));
  } catch (error) {
    console.error('Failed to delete pdf lesson:', error);
    throw new Error('Lektion konnte nicht gelöscht werden.', { cause: error });
  }
}

export async function deletePdfVocabCard(userId: number, cardId: string) {
  try {
    await db
      .delete(pdfVocabCards)
      .where(and(eq(pdfVocabCards.id, cardId), eq(pdfVocabCards.userId, userId)));
  } catch (error) {
    console.error('Failed to delete vocab card:', error);
    throw new Error('Vokabelkarte konnte nicht gelöscht werden.', { cause: error });
  }
}

export async function saveRecitationSession(
  userId: number,
  session: {
    surahNumber: number;
    startAyah: number;
    endAyah: number;
    accuracy: number;
    missingWords: unknown[];
    wrongWords: unknown[];
    repeatedWords: unknown[];
    transcript: string;
  }
) {
  try {
    const rows = await db
      .insert(recitationSessions)
      .values({
        userId,
        surahNumber: session.surahNumber,
        startAyah: session.startAyah,
        endAyah: session.endAyah,
        accuracy: Math.max(0, Math.min(100, Math.round(session.accuracy || 0))),
        missingWords: Array.isArray(session.missingWords) ? session.missingWords : [],
        wrongWords: Array.isArray(session.wrongWords) ? session.wrongWords : [],
        repeatedWords: Array.isArray(session.repeatedWords) ? session.repeatedWords : [],
        transcript: session.transcript || '',
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Failed to save recitation session:', error);
    throw new Error('Rezitationssitzung konnte nicht gespeichert werden.', {
      cause: error,
    });
  }
}

export async function getUserRecitationSessions(userId: number, limit = 25) {
  try {
    return await db
      .select()
      .from(recitationSessions)
      .where(eq(recitationSessions.userId, userId))
      .orderBy(desc(recitationSessions.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Failed to load recitation sessions:', error);
    throw new Error('Rezitationsverlauf konnte nicht geladen werden.', {
      cause: error,
    });
  }
}
