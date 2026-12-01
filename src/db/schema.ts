import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const hifzStates = pgTable('hifz_states', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  cfg: jsonb('cfg').notNull().default({}),
  plan: jsonb('plan').notNull().default({}),
  st: jsonb('st').notNull().default({}),
  nt: jsonb('nt').notNull().default({}),
  er: jsonb('er').notNull().default({}),
  lg: jsonb('lg').notNull().default([]),
  modules: jsonb('modules').notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const pdfDocuments = pgTable('pdf_documents', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  author: text('author').notNull().default('Nicht angegeben'),
  category: text('category').notNull().default('Arabische Sprache'),
  lang: text('lang').notNull().default('AR/DE'),
  fileName: text('file_name').notNull(),
  pageCount: integer('page_count').notNull().default(0),
  bookmarks: jsonb('bookmarks').notNull().default([]),
  verseMap: jsonb('verse_map').notNull().default({}),
  aiSummary: text('ai_summary').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const pdfLessons = pgTable('pdf_lessons', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  docId: text('doc_id')
    .references(() => pdfDocuments.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  lessonOrder: integer('lesson_order').notNull().default(1),
  fromPage: integer('from_page').notNull().default(1),
  toPage: integer('to_page').notNull().default(1),
  status: text('status').notNull().default('o'),
  summary: text('summary').notNull().default(''),
  grammarNotes: text('grammar_notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const pdfVocabCards = pgTable('pdf_vocab_cards', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  docId: text('doc_id')
    .references(() => pdfDocuments.id, { onDelete: 'cascade' })
    .notNull(),
  lessonId: text('lesson_id').notNull().default(''),
  arabicVoweled: text('arabic_voweled').notNull(),
  arabicPlain: text('arabic_plain').notNull(),
  transliteration: text('transliteration').notNull().default(''),
  translation: text('translation').notNull(),
  partOfSpeech: text('part_of_speech').notNull().default(''),
  exampleAr: text('example_ar').notNull().default(''),
  exampleDe: text('example_de').notNull().default(''),
  pageNumber: integer('page_number').notNull().default(1),
  box: integer('box').notNull().default(1),
  intervalDays: integer('interval_days').notNull().default(1),
  nextDue: text('next_due').notNull(),
  reps: integer('reps').notNull().default(0),
  lapses: integer('lapses').notNull().default(0),
  sourceType: text('source_type').notNull().default('ai'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const pdfExercises = pgTable('pdf_exercises', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  docId: text('doc_id')
    .references(() => pdfDocuments.id, { onDelete: 'cascade' })
    .notNull(),
  lessonId: text('lesson_id').notNull().default(''),
  exerciseType: text('exercise_type').notNull(),
  prompt: text('prompt').notNull(),
  promptAr: text('prompt_ar').notNull().default(''),
  options: jsonb('options').notNull().default([]),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation').notNull().default(''),
  attempts: integer('attempts').notNull().default(0),
  correctCount: integer('correct_count').notNull().default(0),
  lastScore: integer('last_score'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const recitationSessions = pgTable('recitation_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  surahNumber: integer('surah_number').notNull(),
  startAyah: integer('start_ayah').notNull(),
  endAyah: integer('end_ayah').notNull(),
  accuracy: integer('accuracy').notNull().default(0),
  missingWords: jsonb('missing_words').notNull().default([]),
  wrongWords: jsonb('wrong_words').notNull().default([]),
  repeatedWords: jsonb('repeated_words').notNull().default([]),
  transcript: text('transcript').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  hifzState: one(hifzStates),
  pdfDocuments: many(pdfDocuments),
  pdfLessons: many(pdfLessons),
  pdfVocabCards: many(pdfVocabCards),
  pdfExercises: many(pdfExercises),
  recitationSessions: many(recitationSessions),
}));

export const hifzStatesRelations = relations(hifzStates, ({ one }) => ({
  user: one(users, {
    fields: [hifzStates.userId],
    references: [users.id],
  }),
}));

export const pdfDocumentsRelations = relations(pdfDocuments, ({ one, many }) => ({
  user: one(users, {
    fields: [pdfDocuments.userId],
    references: [users.id],
  }),
  lessons: many(pdfLessons),
  vocabCards: many(pdfVocabCards),
  exercises: many(pdfExercises),
}));

export const pdfLessonsRelations = relations(pdfLessons, ({ one }) => ({
  user: one(users, {
    fields: [pdfLessons.userId],
    references: [users.id],
  }),
  document: one(pdfDocuments, {
    fields: [pdfLessons.docId],
    references: [pdfDocuments.id],
  }),
}));

export const pdfVocabCardsRelations = relations(pdfVocabCards, ({ one }) => ({
  user: one(users, {
    fields: [pdfVocabCards.userId],
    references: [users.id],
  }),
  document: one(pdfDocuments, {
    fields: [pdfVocabCards.docId],
    references: [pdfDocuments.id],
  }),
}));

export const pdfExercisesRelations = relations(pdfExercises, ({ one }) => ({
  user: one(users, {
    fields: [pdfExercises.userId],
    references: [users.id],
  }),
  document: one(pdfDocuments, {
    fields: [pdfExercises.docId],
    references: [pdfDocuments.id],
  }),
}));

export const recitationSessionsRelations = relations(recitationSessions, ({ one }) => ({
  user: one(users, {
    fields: [recitationSessions.userId],
    references: [users.id],
  }),
}));
