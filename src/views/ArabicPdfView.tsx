import React, { useMemo, useRef, useState } from 'react';
import { PdfPageCanvas } from '../components/PdfPageCanvas';
import { useHifz } from '../context/HifzContext';
import { ARABIC_LESSONS, ARABIC_VOCAB, STATUS_LABELS } from '../data/staticContent';
import { renderPdfPageToJpegBase64 } from '../lib/pdfClient';
import { stripHar, today } from '../lib/quran';
import type { PdfExercise, PdfLesson, PdfVocabCard } from '../types/hifz';

type ArabicSubTab = 'pdf' | 'flashcards' | 'exercises' | 'vocab' | 'basics';

interface AnalyzeApiResponse {
  bookSummary?: string;
  lessons?: Array<{
    title: string;
    fromPage: number;
    toPage: number;
    summary: string;
    grammarNotes: string;
    vocab: Array<{
      arabicVoweled: string;
      arabicPlain: string;
      transliteration: string;
      translation: string;
      partOfSpeech: string;
      exampleAr: string;
      exampleDe: string;
      pageNumber: number;
      translationOrigin: 'book' | 'generated';
    }>;
  }>;
  error?: string;
}

interface ExercisesApiResponse {
  exercises?: Array<{
    exerciseType: PdfExercise['exerciseType'];
    prompt: string;
    promptAr: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
  }>;
  error?: string;
}

function buildOfflineExercises(
  docId: string,
  lessonId: string,
  cards: PdfVocabCard[]
): PdfExercise[] {
  const pool = cards.slice(0, 12);
  if (pool.length < 2) return [];
  const exercises: PdfExercise[] = [];

  pool.slice(0, 8).forEach((card, idx) => {
    const distractors = pool
      .filter((c) => c.id !== card.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    if (idx % 3 === 0) {
      const options = [card.translation, ...distractors.map((d) => d.translation)].sort(
        () => Math.random() - 0.5
      );
      exercises.push({
        id: `ex_off_${Date.now()}_${idx}`,
        docId,
        lessonId,
        exerciseType: 'multiple_choice',
        prompt: 'Welche deutsche Bedeutung passt zu diesem arabischen Wort?',
        promptAr: card.arabicVoweled,
        options,
        correctAnswer: card.translation,
        explanation: `${card.arabicVoweled} (${card.transliteration || stripHar(card.arabicVoweled)}) bedeutet „${card.translation}“.`,
        attempts: 0,
        correctCount: 0,
        lastScore: null,
      });
    } else if (idx % 3 === 1) {
      const options = [card.arabicVoweled, ...distractors.map((d) => d.arabicVoweled)].sort(
        () => Math.random() - 0.5
      );
      exercises.push({
        id: `ex_off_${Date.now()}_${idx}`,
        docId,
        lessonId,
        exerciseType: 'no_harakat',
        prompt: `Erkenne das unvokalisierte Wort („${card.translation}“) mit Ḥarakāt:`,
        promptAr: card.arabicPlain || stripHar(card.arabicVoweled),
        options,
        correctAnswer: card.arabicVoweled,
        explanation: `Mit Vokalzeichen lautet das Wort ${card.arabicVoweled}.`,
        attempts: 0,
        correctCount: 0,
        lastScore: null,
      });
    } else {
      const hasExample = Boolean(card.exampleAr && card.exampleDe);
      const options = [
        hasExample ? card.exampleDe : card.translation,
        ...distractors.map((d) => (hasExample && d.exampleDe ? d.exampleDe : d.translation)),
      ].sort(() => Math.random() - 0.5);
      exercises.push({
        id: `ex_off_${Date.now()}_${idx}`,
        docId,
        lessonId,
        exerciseType: 'match_sentence',
        prompt: hasExample
          ? 'Welche Übersetzung passt zu diesem Beispielsatz?'
          : 'Wähle die passende Bedeutung:',
        promptAr: hasExample ? card.exampleAr : card.arabicVoweled,
        options,
        correctAnswer: hasExample ? card.exampleDe : card.translation,
        explanation: hasExample
          ? `${card.exampleAr} → ${card.exampleDe}`
          : `${card.arabicVoweled} → ${card.translation}`,
        attempts: 0,
        correctCount: 0,
        lastScore: null,
      });
    }
  });

  return exercises;
}

export const ArabicPdfView: React.FC = () => {
  const {
    modules,
    updateModules,
    libDocs,
    pdfLessons,
    pdfVocabCards,
    pdfExercises,
    addPdfToLibrary,
    saveAiPdfAnalysis,
    addManualLesson,
    updateLessonStatus,
    deleteLesson,
    addManualVocabCard,
    reviewVocabCard,
    deleteVocabCard,
    saveGeneratedExercises,
    recordExerciseResult,
    setBanner,
  } = useHifz();

  const [subTab, setSubTab] = useState<ArabicSubTab>('pdf');
  const [noHarakat, setNoHarakat] = useState(false);

  /* Book / PDF state */
  const course = modules.arabicState.course || {
    docId: '',
    page: 1,
    mode: 'img' as const,
    lessons: [],
    vocab: [],
  };

  const selectedDoc =
    libDocs.find((d) => d.id === course.docId) ||
    libDocs.find((d) => d.category === 'Arabische Sprache') ||
    libDocs[0] ||
    null;

  const totalPages = selectedDoc
    ? Math.max(1, selectedDoc.pages?.length || selectedDoc.pageCount || 1)
    : 1;
  const curPage = Math.max(1, Math.min(totalPages, course.page || 1));

  /* Upload form */
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploading, setUploading] = useState(false);

  /* AI PDF Analysis form */
  const [analyzeFrom, setAnalyzeFrom] = useState('1');
  const [analyzeTo, setAnalyzeTo] = useState('5');
  const [sendPageImages, setSendPageImages] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const analyzeStopRef = useRef(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  /* Manual Lesson form */
  const [manLesTitle, setManLesTitle] = useState('');
  const [manLesFrom, setManLesFrom] = useState('1');
  const [manLesTo, setManLesTo] = useState('5');

  /* Manual Vocab quick-add */
  const [vocAr, setVocAr] = useState('');
  const [vocDe, setVocDe] = useState('');
  const [vocTr, setVocTr] = useState('');
  const [vocExAr, setVocExAr] = useState('');
  const [vocExDe, setVocExDe] = useState('');
  const [vocLessonId, setVocLessonId] = useState('');

  /* Filters */
  const [activeLessonFilter, setActiveLessonFilter] = useState<string>('all');
  const [vocabSearch, setVocabSearch] = useState('');

  /* Flashcard runner */
  const [cardFlipped, setCardFlipped] = useState(false);
  const [requeueOrder, setRequeueOrder] = useState<Record<string, number>>({});
  const requeueSeqRef = useRef(0);
  const [flashcardNotice, setFlashcardNotice] = useState('');

  /* Exercises / Quiz runner */
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [sessionScore, setSessionScore] = useState({ answered: 0, correct: 0 });

  /* Placement test state (preserved from original) */
  const [showPlacement, setShowPlacement] = useState(false);
  const [placementAns, setPlacementAns] = useState<Record<number, number>>({});

  const setCourseField = (patch: Partial<NonNullable<typeof modules.arabicState.course>>) => {
    updateModules((prev) => ({
      ...prev,
      arabicState: {
        ...prev.arabicState,
        course: {
          docId: selectedDoc?.id || '',
          page: 1,
          mode: 'img',
          lessons: [],
          vocab: [],
          ...(prev.arabicState.course || {}),
          ...patch,
        },
      },
    }));
  };

  const docLessons = useMemo(
    () =>
      pdfLessons
        .filter((l) => !selectedDoc || l.docId === selectedDoc.id)
        .sort((a, b) => a.lessonOrder - b.lessonOrder),
    [pdfLessons, selectedDoc]
  );

  const docVocab = useMemo(() => {
    return pdfVocabCards.filter((v) => {
      if (selectedDoc && v.docId !== selectedDoc.id) return false;
      if (activeLessonFilter !== 'all' && v.lessonId !== activeLessonFilter) return false;
      if (vocabSearch.trim()) {
        const q = vocabSearch.trim().toLowerCase();
        return (
          v.arabicVoweled.includes(q) ||
          v.arabicPlain.includes(q) ||
          v.translation.toLowerCase().includes(q) ||
          v.transliteration.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pdfVocabCards, selectedDoc, activeLessonFilter, vocabSearch]);

  const dueCards = useMemo(() => {
    const t = today();
    return pdfVocabCards
      .filter((v) => {
        if (selectedDoc && v.docId !== selectedDoc.id) return false;
        if (activeLessonFilter !== 'all' && v.lessonId !== activeLessonFilter) return false;
        return !v.nextDue || v.nextDue <= t;
      })
      .sort((a, b) => (requeueOrder[a.id] ?? 0) - (requeueOrder[b.id] ?? 0));
  }, [pdfVocabCards, selectedDoc, activeLessonFilter, requeueOrder]);

  const filteredExercises = useMemo(() => {
    return pdfExercises.filter((ex) => {
      if (selectedDoc && ex.docId !== selectedDoc.id) return false;
      if (activeLessonFilter !== 'all' && ex.lessonId !== activeLessonFilter) return false;
      return true;
    });
  }, [pdfExercises, selectedDoc, activeLessonFilter]);

  const handleUploadBook = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    const title = uploadTitle.trim() || file.name.replace(/\.pdf$/i, '');
    const doc = await addPdfToLibrary(
      file,
      title,
      'Lehrbuch',
      'Arabische Sprache',
      'PDF-Lernen'
    );
    setUploading(false);
    if (doc) {
      setUploadTitle('');
      setCourseField({ docId: doc.id, page: 1, mode: 'img' });
      setAnalyzeFrom('1');
      setAnalyzeTo(String(Math.max(1, doc.pages.length || doc.pageCount || 1)));
    }
  };

  const handleStopAnalyze = () => {
    analyzeStopRef.current = true;
    analyzeAbortRef.current?.abort();
  };

  const handleAiAnalyze = async (overrideFrom?: number, overrideTo?: number) => {
    if (!selectedDoc) {
      setBanner('Bitte lade zuerst ein arabisches PDF-Lehrbuch hoch.');
      return;
    }
    const from = Math.max(
      1,
      Math.min(totalPages, overrideFrom ?? (Number(analyzeFrom) || 1))
    );
    const to = Math.max(
      from,
      Math.min(totalPages, overrideTo ?? (Number(analyzeTo) || from))
    );

    /* Process 1 page at a time when sending page images/OCR or dense text so every request stays fast & complete */
    const chunks: number[][] = [];
    let cursor = from;
    while (cursor <= to) {
      const curText = (selectedDoc.pages?.find((x) => x.p === cursor)?.text || '').trim();
      const nextText =
        cursor + 1 <= to
          ? (selectedDoc.pages?.find((x) => x.p === cursor + 1)?.text || '').trim()
          : '';
      const needsSinglePage =
        sendPageImages ||
        curText.replace(/\s/g, '').length < 40 ||
        nextText.replace(/\s/g, '').length < 40 ||
        curText.length >= 900 ||
        nextText.length >= 900 ||
        curText.split(/\n/).length >= 22;
      if (needsSinglePage || cursor === to) {
        chunks.push([cursor]);
        cursor += 1;
      } else {
        chunks.push([cursor, cursor + 1]);
        cursor += 2;
      }
    }

    analyzeStopRef.current = false;
    setAnalyzing(true);
    setAnalyzeStatus(
      `Starte vollständige Vokabel-Extraktion für Seiten ${from}–${to} (${chunks.length} Schritte) …`
    );

    const t = today();
    let totalNewVocab = 0;
    let totalNewLessons = 0;
    let nextOrder = pdfLessons.filter((l) => l.docId === selectedDoc.id).length;
    const lessonIdByNormTitle = new Map<string, PdfLesson>();
    pdfLessons
      .filter((l) => l.docId === selectedDoc.id)
      .forEach((l) => {
        lessonIdByNormTitle.set(l.title.trim().toLowerCase(), l);
      });

    try {
      for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
        if (analyzeStopRef.current) break;
        if (cIdx > 0) {
          await new Promise((r) => setTimeout(r, 350));
        }

        const batchPages = chunks[cIdx];
        const bFrom = batchPages[0];
        const bTo = batchPages[batchPages.length - 1];
        const rangeLabel = bFrom === bTo ? `Seite ${bFrom}` : `Seiten ${bFrom}–${bTo}`;

        const payloadPages: Array<{
          pageNumber: number;
          text?: string;
          imageBase64?: string;
          mimeType?: string;
        }> = [];

        for (const p of batchPages) {
          if (analyzeStopRef.current) break;
          const textObj = selectedDoc.pages?.find((x) => x.p === p);
          const pageText = (textObj?.text || '').trim();
          let imageBase64: string | undefined;

          if (sendPageImages || pageText.replace(/\s/g, '').length < 40) {
            setAnalyzeStatus(
              `Schritt ${cIdx + 1}/${chunks.length} (${rangeLabel}): Rendere Seite ${p} für OCR … (bisher ${totalNewVocab} Vokabeln)`
            );
            const img = await renderPdfPageToJpegBase64(selectedDoc.id, p);
            if (img) imageBase64 = img;
          }

          payloadPages.push({
            pageNumber: p,
            text: pageText,
            imageBase64,
            mimeType: imageBase64 ? 'image/jpeg' : undefined,
          });
        }

        if (analyzeStopRef.current) break;

        let data: AnalyzeApiResponse = {};
        let lastErrMsg = '';
        const maxRetries = 3;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
          if (analyzeStopRef.current) break;
          setAnalyzeStatus(
            `Schritt ${cIdx + 1}/${chunks.length} (${rangeLabel}): KI liest alle Vokabeln aus${attempt > 1 ? ` (Versuch ${attempt}/${maxRetries})` : ''} … (bisher ${totalNewVocab} Vokabeln)`
          );

          const controller = new AbortController();
          analyzeAbortRef.current = controller;

          try {
            const res = await fetch('/api/pdf/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                bookTitle: selectedDoc.title,
                pages: payloadPages,
              }),
            });

            const rawText = await res.text();
            data = {};
            try {
              data = rawText ? (JSON.parse(rawText) as AnalyzeApiResponse) : {};
            } catch {
              data = {};
            }

            if (res.ok && !data.error) {
              lastErrMsg = '';
              break;
            }

            lastErrMsg =
              data.error || `KI-Analyse bei ${rangeLabel} fehlgeschlagen (${res.status}).`;
            const retryable = res.status === 503 || res.status === 429 || res.status >= 500;
            if (!retryable || attempt === maxRetries) {
              setAnalyzeFrom(String(bFrom));
              setAnalyzeTo(String(to));
              throw new Error(lastErrMsg);
            }
          } catch (fetchErr) {
            if (
              analyzeStopRef.current ||
              (fetchErr instanceof Error && fetchErr.name === 'AbortError')
            ) {
              throw fetchErr;
            }
            if (lastErrMsg && attempt === maxRetries) {
              throw fetchErr;
            }
            if (attempt === maxRetries) {
              setAnalyzeFrom(String(bFrom));
              setAnalyzeTo(String(to));
              throw fetchErr;
            }
          }

          const waitSec = attempt === 1 ? 3 : 6;
          setAnalyzeStatus(
            `Schritt ${cIdx + 1}/${chunks.length} (${rangeLabel}): Server kurz ausgelastet – neuer Versuch in ${waitSec} Sek. …`
          );
          await new Promise((r) => setTimeout(r, waitSec * 1000));
        }

        if (analyzeStopRef.current) break;

        const batchLessons: PdfLesson[] = [];
        const batchVocab: PdfVocabCard[] = [];
        const stamp = `${Date.now()}_${cIdx}`;

        (data.lessons || []).forEach((les, lIdx) => {
          const cleanTitle = (les.title || `Seiten ${bFrom}–${bTo}`).trim();
          const normTitle = cleanTitle.toLowerCase();
          const existingLes = lessonIdByNormTitle.get(normTitle);

          let lid: string;
          if (existingLes) {
            lid = existingLes.id;
            const updated: PdfLesson = {
              ...existingLes,
              fromPage: Math.min(existingLes.fromPage, les.fromPage || bFrom),
              toPage: Math.max(existingLes.toPage, les.toPage || bTo),
              summary: existingLes.summary || les.summary || '',
              grammarNotes: existingLes.grammarNotes || les.grammarNotes || '',
            };
            lessonIdByNormTitle.set(normTitle, updated);
            batchLessons.push(updated);
          } else {
            nextOrder += 1;
            totalNewLessons += 1;
            lid = `les_${stamp}_${lIdx}`;
            const created: PdfLesson = {
              id: lid,
              docId: selectedDoc.id,
              title: cleanTitle,
              lessonOrder: nextOrder,
              fromPage: les.fromPage || bFrom,
              toPage: les.toPage || bTo,
              status: 'o',
              summary: les.summary || '',
              grammarNotes: les.grammarNotes || '',
            };
            lessonIdByNormTitle.set(normTitle, created);
            batchLessons.push(created);
          }

          (les.vocab || []).forEach((v, vIdx) => {
            const voweled = (v.arabicVoweled || v.arabicPlain || '').trim();
            if (!voweled) return;
            batchVocab.push({
              id: `voc_${stamp}_${lIdx}_${vIdx}`,
              docId: selectedDoc.id,
              lessonId: lid,
              arabicVoweled: voweled,
              arabicPlain: (v.arabicPlain || stripHar(voweled)).trim(),
              transliteration: v.transliteration || '',
              translation: v.translation || '',
              partOfSpeech: v.partOfSpeech || '',
              exampleAr: v.exampleAr || '',
              exampleDe: v.exampleDe || '',
              pageNumber: v.pageNumber || bFrom,
              box: 1,
              intervalDays: 1,
              nextDue: t,
              reps: 0,
              lapses: 0,
              sourceType: v.translationOrigin === 'book' ? 'book' : 'ai',
            });
          });
        });

        totalNewVocab += batchVocab.length;
        saveAiPdfAnalysis(selectedDoc.id, data.bookSummary || '', batchLessons, batchVocab);
        setAnalyzeStatus(
          `Paket ${cIdx + 1}/${chunks.length} fertig (${rangeLabel}: +${batchVocab.length} · Gesamt: ${totalNewVocab} Vokabeln)`
        );
      }

      if (analyzeStopRef.current) {
        const msg = `Analyse gestoppt: ${totalNewVocab} Vokabeln aus den bisherigen Seiten wurden gespeichert.`;
        setAnalyzeStatus(msg);
        setBanner(msg);
      } else {
        const msg = `Fertig (Seiten ${from}–${to}): ${totalNewVocab} Vokabeln und ${totalNewLessons} neue Lektionen gespeichert.`;
        setAnalyzeStatus(msg);
        setBanner(msg);
        if (to < totalPages) {
          setAnalyzeFrom(String(to + 1));
          setAnalyzeTo(String(Math.min(totalPages, to + 10)));
        }
      }
    } catch (err) {
      if (analyzeStopRef.current || (err instanceof Error && err.name === 'AbortError')) {
        const msg = `Analyse gestoppt: ${totalNewVocab} bereits erkannte Vokabeln wurden gespeichert.`;
        setAnalyzeStatus(msg);
        setBanner(msg);
      } else {
        const msg = err instanceof Error ? err.message : 'Unbekannter Fehler bei der KI-Analyse.';
        setAnalyzeStatus(
          totalNewVocab > 0
            ? `${msg} (${totalNewVocab} bisherige Vokabeln sind gespeichert – einfach erneut starten zum Fortsetzen.)`
            : `Fehler: ${msg}`
        );
        setBanner(msg);
      }
    } finally {
      analyzeAbortRef.current = null;
      setAnalyzing(false);
    }
  };

  const handleGenerateExercises = async () => {
    if (!selectedDoc) return;
    const sourceVocab = docVocab.length >= 2 ? docVocab : pdfVocabCards.filter((v) => v.docId === selectedDoc.id);
    if (sourceVocab.length < 2) {
      setBanner('Für Übungen werden mindestens 2 Vokabeln benötigt. Analysiere zuerst Seiten per KI oder füge Vokabeln hinzu.');
      return;
    }

    const lessonObj =
      activeLessonFilter !== 'all'
        ? docLessons.find((l) => l.id === activeLessonFilter)
        : docLessons[0];
    const lessonId = lessonObj?.id || '';
    const lessonTitle = lessonObj?.title || selectedDoc.title;

    setGeneratingQuiz(true);
    try {
      const res = await fetch('/api/pdf/exercises', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonTitle,
          vocabList: sourceVocab.slice(0, 25).map((v) => ({
            arabicVoweled: v.arabicVoweled,
            arabicPlain: v.arabicPlain,
            transliteration: v.transliteration,
            translation: v.translation,
            exampleAr: v.exampleAr,
            exampleDe: v.exampleDe,
          })),
        }),
      });
      const rawText = await res.text();
      let data: ExercisesApiResponse = {};
      try {
        data = rawText ? (JSON.parse(rawText) as ExercisesApiResponse) : {};
      } catch {
        data = {};
      }
      if (!res.ok || data.error || !data.exercises?.length) {
        throw new Error(data.error || `KI-Übungen konnten nicht erstellt werden (${res.status}).`);
      }
      const created: PdfExercise[] = data.exercises.map((ex, idx) => ({
        id: `ex_${Date.now()}_${idx}`,
        docId: selectedDoc.id,
        lessonId,
        exerciseType: ex.exerciseType,
        prompt: ex.prompt,
        promptAr: ex.promptAr || '',
        options: ex.options || [],
        correctAnswer: ex.correctAnswer,
        explanation: ex.explanation || '',
        attempts: 0,
        correctCount: 0,
        lastScore: null,
      }));
      saveGeneratedExercises(created);
      setQuizIndex(0);
      setSelectedOption(null);
      setSessionScore({ answered: 0, correct: 0 });
      setBanner(`${created.length} KI-Übungen für „${lessonTitle}“ erstellt.`);
    } catch (err) {
      if (!navigator.onLine) {
        const offlineEx = buildOfflineExercises(selectedDoc.id, lessonId, sourceVocab);
        if (offlineEx.length) {
          saveGeneratedExercises(offlineEx);
          setQuizIndex(0);
          setSelectedOption(null);
          setSessionScore({ answered: 0, correct: 0 });
          setBanner(
            `Offline-Modus: ${offlineEx.length} lokale Übungen aus deinen Vokabeln erstellt.`
          );
          return;
        }
      }
      setBanner(
        err instanceof Error
          ? err.message
          : 'KI-Übungen konnten aktuell nicht erstellt werden.'
      );
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleGenerateOfflineExercises = () => {
    if (!selectedDoc) return;
    const sourceVocab =
      docVocab.length >= 2
        ? docVocab
        : pdfVocabCards.filter((v) => v.docId === selectedDoc.id);
    if (sourceVocab.length < 2) {
      setBanner('Für Offline-Übungen werden mindestens 2 Vokabeln benötigt.');
      return;
    }
    const lessonId =
      activeLessonFilter !== 'all' ? activeLessonFilter : docLessons[0]?.id || '';
    const offlineEx = buildOfflineExercises(selectedDoc.id, lessonId, sourceVocab);
    if (offlineEx.length) {
      saveGeneratedExercises(offlineEx);
      setQuizIndex(0);
      setSelectedOption(null);
      setSessionScore({ answered: 0, correct: 0 });
      setBanner(`${offlineEx.length} lokale Offline-Übungen aus deinen Vokabeln erstellt.`);
    }
  };

  const renderPageTextClickable = () => {
    const pageObj = selectedDoc?.pages?.find((p) => p.p === curPage);
    const txt = (pageObj?.text || '').trim();
    if (!txt) {
      return (
        <div className="mu">
          Diese Seite enthält keinen eingebetteten Text (Scan-PDF). Nutze oben die Ansicht
          „Seitenbild“ und starte die KI-Analyse mit aktivierter Seitenbild-OCR.
        </div>
      );
    }
    const tokens = txt.split(/(\s+)/);
    return (
      <div className="ar-box" style={{ maxHeight: 340, overflow: 'auto', fontSize: 21 }}>
        {tokens.map((tok, i) => {
          if (/[\u0600-\u06FF]/.test(tok)) {
            const cleaned = tok.replace(/[،؛؟.,()«»"':]/g, '').trim();
            return (
              <span
                key={i}
                className="aw"
                title="Antippen um als Vokabel vorzufüllen"
                onClick={() => {
                  if (cleaned) {
                    setVocAr(cleaned);
                    setBanner(`Wort „${cleaned}“ in das Vokabelfeld übernommen.`);
                  }
                }}
              >
                {noHarakat ? stripHar(tok) : tok}
              </span>
            );
          }
          return <React.Fragment key={i}>{tok}</React.Fragment>;
        })}
      </div>
    );
  };

  const currentFlashcard = dueCards[0] || null;
  const currentExercise = filteredExercises[quizIndex] || null;

  const placementQuestions = [
    { q: 'Was bedeutet „كِتَابٌ“?', opts: ['Buch', 'Haus', 'Wasser'], ok: 0 },
    { q: 'Welche Bedeutung hat „عِلْمٌ“?', opts: ['Reise', 'Wissen', 'Markt'], ok: 1 },
    { q: 'Wofür stehen Ḥarakāt im Arabischen?', opts: ['Kurzvokale / Aussprachezeichen', 'Satzzeichen', 'Seitenzahlen'], ok: 0 },
    { q: 'Was ist eine Iḍāfa?', opts: ['Genitivverbindung zweier Nomina', 'Befehlsform', 'Fragepartikel'], ok: 0 },
  ];

  const evalPlacement = () => {
    let sc = 0;
    placementQuestions.forEach((q, i) => {
      if (placementAns[i] === q.ok) sc++;
    });
    const lvl = sc >= 4 ? 'Fortgeschritten' : sc >= 2 ? 'Mittelstufe' : 'Grundstufe';
    updateModules((prev) => ({
      ...prev,
      arabicState: { ...prev.arabicState, level: lvl, placementScore: sc },
    }));
    setBanner(`Einstufung abgeschlossen: ${lvl} (${sc}/${placementQuestions.length}).`);
  };

  return (
    <div>
      {/* Overview Metrics */}
      <div className="cards">
        <div>
          <b>{libDocs.length}</b>
          <span>PDF-Bücher</span>
        </div>
        <div>
          <b>{docLessons.length}</b>
          <span>Lektionen</span>
        </div>
        <div>
          <b>{pdfVocabCards.length}</b>
          <span>PDF-Vokabeln</span>
        </div>
        <div>
          <b>{dueCards.length}</b>
          <span>Flashcards fällig</span>
        </div>
        <div>
          <b>{filteredExercises.length}</b>
          <span>Übungen</span>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="hifz-bar">
        {(
          [
            ['pdf', 'PDF & KI-Analyse'],
            ['flashcards', `Flashcards (${dueCards.length})`],
            ['exercises', `Übungen & Test (${filteredExercises.length})`],
            ['vocab', `Vokabeln (${docVocab.length})`],
            ['basics', 'Grundkurs & Grammatik'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={`hifz-btn sm ${subTab === id ? 'pri' : ''}`}
            onClick={() => setSubTab(id)}
          >
            {label}
          </button>
        ))}
        <button
          className={`hifz-btn sm ${noHarakat ? 'pri' : ''}`}
          onClick={() => setNoHarakat((v) => !v)}
        >
          {noHarakat ? 'Ohne Ḥarakāt' : 'Mit Ḥarakāt'}
        </button>
      </div>

      {/* Book selector + Lesson filter bar (shared across PDF tabs) */}
      {subTab !== 'basics' && (
        <div className="box">
          <div className="box-hd">
            <span>Aktives PDF-Lehrbuch (z. B. Al-ʿArabiyya bayna yadayk)</span>
            {selectedDoc && (
              <span>
                {totalPages} Seiten · {selectedDoc.fileName}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="hifz-select"
              style={{ flex: 1, minWidth: 180 }}
              value={selectedDoc?.id || ''}
              onChange={(e) => {
                setCourseField({ docId: e.target.value, page: 1 });
                setActiveLessonFilter('all');
                setCardFlipped(false);
                setQuizIndex(0);
              }}
            >
              {!libDocs.length && <option value="">Noch kein PDF hochgeladen</option>}
              {libDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.pages?.length || d.pageCount || 0} S.)
                </option>
              ))}
            </select>

            {docLessons.length > 0 && (
              <select
                className="hifz-select"
                style={{ minWidth: 170 }}
                value={activeLessonFilter}
                onChange={(e) => {
                  setActiveLessonFilter(e.target.value);
                  setCardFlipped(false);
                  setQuizIndex(0);
                  setSelectedOption(null);
                }}
              >
                <option value="all">Alle Lektionen ({docLessons.length})</option>
                {docLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} (S. {l.fromPage}–{l.toPage})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Upload new PDF */}
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              alignItems: 'center',
              marginTop: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--bd)',
            }}
          >
            <input
              className="hifz-input"
              style={{ flex: 1, minWidth: 160 }}
              placeholder="Buchtitel (optional, z. B. Al-Arabia Bayna Yadayk Kap. 1)"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
            <label className="hifz-btn sm pri" style={{ cursor: 'pointer' }}>
              {uploading ? 'Wird geladen…' : 'PDF hochladen'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                disabled={uploading}
                onChange={(e) => {
                  handleUploadBook(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 1: PDF Viewer & AI Analysis */}
      {subTab === 'pdf' && (
        <>
          {selectedDoc && (
            <>
              {/* AI PDF Analysis Box */}
              <div className="box">
                <div className="box-hd">
                  <span>KI-PDF-Analyse (Vokabeln, Übersetzungen, Beispielsätze & Lektionen)</span>
                  <span>Funktioniert für Text- & Scan-PDFs</span>
                </div>
                <div className="mu" style={{ marginBottom: 8 }}>
                  Wähle beliebige Seiten oder das gesamte PDF. Die KI arbeitet automatisch in
                  kleinen 1–2-Seiten-Paketen, damit wirklich <b>alle</b> Vokabeln jeder Seite
                  vollständig erkannt und fortlaufend gespeichert werden.
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>Von Seite</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={analyzeFrom}
                    onChange={(e) => setAnalyzeFrom(e.target.value)}
                  />
                  <span>bis</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={analyzeTo}
                    onChange={(e) => setAnalyzeTo(e.target.value)}
                  />
                  <button
                    type="button"
                    className="hifz-btn sm"
                    disabled={analyzing}
                    onClick={() => {
                      setAnalyzeFrom(String(curPage));
                      setAnalyzeTo(String(Math.min(totalPages, curPage + 2)));
                    }}
                  >
                    Ab Seite {curPage}
                  </button>
                  <button
                    type="button"
                    className="hifz-btn sm"
                    disabled={analyzing}
                    onClick={() => {
                      setAnalyzeFrom('1');
                      setAnalyzeTo(String(totalPages));
                    }}
                  >
                    Alle Seiten (1–{totalPages})
                  </button>
                  <button
                    type="button"
                    className="hifz-btn pri"
                    disabled={analyzing}
                    onClick={() => handleAiAnalyze()}
                  >
                    {analyzing ? 'KI analysiert…' : 'Seiten mit KI analysieren'}
                  </button>
                  {analyzing && (
                    <button
                      type="button"
                      className="hifz-btn sm er-btn"
                      onClick={handleStopAnalyze}
                    >
                      Abbrechen
                    </button>
                  )}
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 8,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={sendPageImages}
                    onChange={(e) => setSendPageImages(e.target.checked)}
                  />
                  <span>Seitenbilder mitsenden (empfohlen für arabische Scan-PDFs & Lehrbücher)</span>
                </label>
                {analyzeStatus && (
                  <div className="mu" style={{ marginTop: 6, color: 'var(--ac)' }}>
                    {analyzeStatus}
                  </div>
                )}
                {selectedDoc.aiSummary && (
                  <div className="box sub" style={{ marginTop: 8 }}>
                    <div className="box-hd">
                      <span>Buch-Zusammenfassung</span>
                    </div>
                    <div>{selectedDoc.aiSummary}</div>
                  </div>
                )}
              </div>

              {/* PDF Page Reader */}
              <div className="box">
                <div className="box-hd">
                  <span>
                    Buchansicht · Seite {curPage} / {totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className={`hifz-btn sm ${course.mode === 'img' ? 'pri' : ''}`}
                      onClick={() => setCourseField({ mode: 'img' })}
                    >
                      Seitenbild
                    </button>
                    <button
                      className={`hifz-btn sm ${course.mode === 'text' ? 'pri' : ''}`}
                      onClick={() => setCourseField({ mode: 'text' })}
                    >
                      Text (Wörter antippen)
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    marginBottom: 8,
                  }}
                >
                  <button
                    className="hifz-btn sm"
                    disabled={curPage <= 1}
                    onClick={() => setCourseField({ page: Math.max(1, curPage - 1) })}
                  >
                    Zurück
                  </button>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={curPage}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (n >= 1 && n <= totalPages) setCourseField({ page: n });
                    }}
                  />
                  <button
                    className="hifz-btn sm"
                    disabled={curPage >= totalPages}
                    onClick={() =>
                      setCourseField({ page: Math.min(totalPages, curPage + 1) })
                    }
                  >
                    Weiter
                  </button>
                </div>

                {course.mode === 'img' ? (
                  <PdfPageCanvas docId={selectedDoc.id} page={curPage} />
                ) : (
                  renderPageTextClickable()
                )}
              </div>

              {/* Lessons List */}
              <h3 className="hifz-h3">Lektionen ({docLessons.length})</h3>
              <div className="box">
                {!docLessons.length ? (
                  <div className="mu">
                    Noch keine Lektionen vorhanden. Starte oben die KI-Analyse oder lege
                    unten manuell eine Lektion an.
                  </div>
                ) : (
                  docLessons.map((l) => {
                    const count = pdfVocabCards.filter((v) => v.lessonId === l.id).length;
                    return (
                      <div key={l.id} className="box sub">
                        <div className="box-hd">
                          <span>
                            {l.title} · Seiten {l.fromPage}–{l.toPage} · {count} Vokabeln
                          </span>
                          <span>Status: {STATUS_LABELS[l.status]}</span>
                        </div>
                        {l.summary && <div style={{ marginBottom: 4 }}>{l.summary}</div>}
                        {l.grammarNotes && (
                          <div className="mu" style={{ marginBottom: 6 }}>
                            <b>Grammatik:</b> {l.grammarNotes}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="hifz-btn sm"
                            onClick={() => setCourseField({ page: l.fromPage })}
                          >
                            Zur Seite {l.fromPage}
                          </button>
                          <button
                            className="hifz-btn sm"
                            onClick={() => {
                              setActiveLessonFilter(l.id);
                              setSubTab('flashcards');
                            }}
                          >
                            Flashcards
                          </button>
                          <button
                            className="hifz-btn sm"
                            onClick={() => {
                              setActiveLessonFilter(l.id);
                              setSubTab('exercises');
                            }}
                          >
                            Übungen
                          </button>
                          {(['f', 'w', 'o'] as const).map((s) => (
                            <button
                              key={s}
                              className={`hifz-btn sm s${s} ${l.status === s ? 'on' : ''}`}
                              onClick={() => updateLessonStatus(l.id, s)}
                            >
                              {STATUS_LABELS[s]}
                            </button>
                          ))}
                          <button
                            className="hifz-btn sm er-btn"
                            onClick={() => deleteLesson(l.id)}
                          >
                            Löschen
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Add manual lesson */}
                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px solid var(--bd)',
                  }}
                >
                  <input
                    className="hifz-input"
                    style={{ flex: 1, minWidth: 150 }}
                    placeholder="Manuelle Lektion (z. B. Einheit 1: Begrüßung)"
                    value={manLesTitle}
                    onChange={(e) => setManLesTitle(e.target.value)}
                  />
                  <span className="mu">S.</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={manLesFrom}
                    onChange={(e) => setManLesFrom(e.target.value)}
                  />
                  <span className="mu">–</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={totalPages}
                    value={manLesTo}
                    onChange={(e) => setManLesTo(e.target.value)}
                  />
                  <button
                    className="hifz-btn sm"
                    onClick={() => {
                      if (!manLesTitle.trim()) return;
                      addManualLesson(
                        selectedDoc.id,
                        manLesTitle.trim(),
                        Number(manLesFrom) || 1,
                        Number(manLesTo) || 1
                      );
                      setManLesTitle('');
                    }}
                  >
                    Lektion anlegen
                  </button>
                </div>
              </div>
            </>
          )}

          {!selectedDoc && (
            <div className="box">
              <div className="mu">
                Lade oben dein arabisches Lehrbuch als PDF hoch (z. B.
                Al-Arabia-Bayna_Yadayk_Chapter_1.pdf). Danach kannst du Seiten direkt ansehen
                und per KI automatisch Lektionen, Vokabeln, Flashcards und Tests erzeugen.
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: Spaced Repetition Flashcards */}
      {subTab === 'flashcards' && (
        <div className="box">
          <div className="box-hd">
            <span>Flashcard-Training (6-Box Spaced Repetition)</span>
            <span>Heute fällig: {dueCards.length}</span>
          </div>

          {flashcardNotice && (
            <div
              className="mu"
              style={{
                marginBottom: 8,
                padding: '6px 10px',
                borderRadius: 8,
                background: 'color-mix(in srgb, var(--ac) 8%, var(--card))',
                border: '1px solid var(--bd)',
                fontSize: 13,
              }}
            >
              {flashcardNotice}
            </div>
          )}

          {!currentFlashcard ? (
            <div className="mu" style={{ padding: '16px 0' }}>
              Alle fälligen Flashcards für diese Auswahl sind erledigt. Analysiere weitere
              PDF-Seiten oder wechsle zu „Übungen & Test“.
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '12px 6px' }}>
              <div className="mu" style={{ marginBottom: 6 }}>
                Box {currentFlashcard.box}/6 · Intervall {currentFlashcard.intervalDays}T ·
                Seite {currentFlashcard.pageNumber}
                {currentFlashcard.partOfSpeech ? ` · ${currentFlashcard.partOfSpeech}` : ''}
              </div>

              <div
                className="ar-box"
                style={{
                  fontSize: 38,
                  textAlign: 'center',
                  padding: '18px 10px',
                  borderRadius: 10,
                  background: 'color-mix(in srgb, var(--ac) 6%, var(--card))',
                  border: '1px solid var(--bd)',
                  cursor: 'pointer',
                }}
                onClick={() => {
                  setCardFlipped((f) => !f);
                  if (flashcardNotice) setFlashcardNotice('');
                }}
              >
                {noHarakat
                  ? currentFlashcard.arabicPlain || stripHar(currentFlashcard.arabicVoweled)
                  : currentFlashcard.arabicVoweled}
              </div>

              {!cardFlipped ? (
                <div style={{ marginTop: 12 }}>
                  <button
                    className="hifz-btn pri"
                    onClick={() => {
                      setCardFlipped(true);
                      if (flashcardNotice) setFlashcardNotice('');
                    }}
                  >
                    Antwort & Beispielsatz zeigen
                  </button>
                </div>
              ) : (
                <div style={{ marginTop: 12, textAlign: 'left' }}>
                  <div className="box sub">
                    <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
                      {currentFlashcard.translation}
                    </div>
                    {currentFlashcard.transliteration && (
                      <div className="tr-line">{currentFlashcard.transliteration}</div>
                    )}
                    {currentFlashcard.exampleAr && (
                      <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--bd)' }}>
                        <div className="mu">Beispielsatz:</div>
                        <div className="ar-box" style={{ fontSize: 22 }}>
                          {noHarakat
                            ? stripHar(currentFlashcard.exampleAr)
                            : currentFlashcard.exampleAr}
                        </div>
                        {currentFlashcard.exampleDe && (
                          <div className="mu">{currentFlashcard.exampleDe}</div>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      justifyContent: 'center',
                      marginTop: 10,
                    }}
                  >
                    <button
                      className="hifz-btn sw-solid"
                      onClick={() => {
                        const cardId = currentFlashcard.id;
                        const label = currentFlashcard.arabicVoweled;
                        const hasMore = dueCards.length > 1;
                        reviewVocabCard(cardId, false);
                        requeueSeqRef.current += 1;
                        const nextSeq = requeueSeqRef.current;
                        setRequeueOrder((prev) => ({ ...prev, [cardId]: nextSeq }));
                        setCardFlipped(false);
                        setFlashcardNotice(
                          hasMore
                            ? `„${label}“ bleibt in Box 1 und kommt am Ende dieser Runde erneut.`
                            : `Letzte fällige Karte: „${label}“ bleibt in Box 1 zur direkten Wiederholung.`
                        );
                      }}
                    >
                      Nicht gewusst (Box 1)
                    </button>
                    <button
                      className="hifz-btn sf-solid"
                      onClick={() => {
                        reviewVocabCard(currentFlashcard.id, true);
                        setCardFlipped(false);
                        setFlashcardNotice('');
                      }}
                    >
                      Gewusst (Box {Math.min(6, currentFlashcard.box + 1)})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Auto-Generated Exercises & Tests */}
      {subTab === 'exercises' && (
        <div className="box">
          <div className="box-hd">
            <span>Automatische Übungen & Lektionstest</span>
            <span>
              Richtig in dieser Sitzung: {sessionScore.correct}/{sessionScore.answered}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <button
              className="hifz-btn pri"
              disabled={generatingQuiz || !selectedDoc}
              onClick={handleGenerateExercises}
            >
              {generatingQuiz
                ? 'Übungen werden erstellt…'
                : 'Neue KI-Übungen & Test generieren'}
            </button>
            <button
              className="hifz-btn sm"
              disabled={!selectedDoc}
              onClick={handleGenerateOfflineExercises}
            >
              Offline-Übungen erstellen
            </button>
            {filteredExercises.length > 0 && (
              <button
                className="hifz-btn sm"
                onClick={() => {
                  setQuizIndex(0);
                  setSelectedOption(null);
                  setSessionScore({ answered: 0, correct: 0 });
                }}
              >
                Test neu starten
              </button>
            )}
          </div>

          {!currentExercise ? (
            <div className="mu">
              Noch keine Übungen für diese Auswahl vorhanden. Klicke oben auf „Neue
              KI-Übungen & Test generieren“, um automatisch Multiple-Choice-, Lückentext-,
              Ohne-Ḥarakāt- und Satz-Übungen aus deinen PDF-Vokabeln zu erstellen.
            </div>
          ) : (
            <div className="box sub">
              <div className="box-hd">
                <span>
                  Aufgabe {quizIndex + 1} von {filteredExercises.length} · Typ:{' '}
                  {currentExercise.exerciseType === 'multiple_choice'
                    ? 'Bedeutung'
                    : currentExercise.exerciseType === 'cloze'
                      ? 'Lückentext'
                      : currentExercise.exerciseType === 'no_harakat'
                        ? 'Lesen ohne Ḥarakāt'
                        : 'Beispielsatz'}
                </span>
                <span>
                  Bisher: {currentExercise.correctCount}/{currentExercise.attempts} richtig
                </span>
              </div>

              <div style={{ fontWeight: 600, marginBottom: 8 }}>{currentExercise.prompt}</div>

              {currentExercise.promptAr && (
                <div
                  className="ar-box"
                  style={{
                    fontSize: 28,
                    textAlign: 'center',
                    padding: '10px 8px',
                    marginBottom: 10,
                    background: 'var(--card)',
                    borderRadius: 8,
                    border: '1px solid var(--bd)',
                  }}
                >
                  {currentExercise.promptAr}
                </div>
              )}

              <div style={{ display: 'grid', gap: 8 }}>
                {currentExercise.options.map((opt, idx) => {
                  const answered = selectedOption !== null;
                  const isCorrect = opt === currentExercise.correctAnswer;
                  const isPicked = opt === selectedOption;
                  let cls = 'hifz-btn';
                  if (answered && isCorrect) cls += ' sf-solid';
                  else if (answered && isPicked && !isCorrect) cls += ' er-btn';

                  return (
                    <button
                      key={idx}
                      className={cls}
                      style={{
                        justifyContent: 'flex-start',
                        whiteSpace: 'normal',
                        textAlign: /[\u0600-\u06FF]/.test(opt) ? 'right' : 'left',
                        fontFamily: /[\u0600-\u06FF]/.test(opt)
                          ? 'var(--af), serif'
                          : 'inherit',
                        fontSize: /[\u0600-\u06FF]/.test(opt) ? 20 : 15,
                      }}
                      disabled={answered}
                      onClick={() => {
                        setSelectedOption(opt);
                        const ok = opt === currentExercise.correctAnswer;
                        recordExerciseResult(currentExercise.id, ok);
                        setSessionScore((prev) => ({
                          answered: prev.answered + 1,
                          correct: prev.correct + (ok ? 1 : 0),
                        }));
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {selectedOption !== null && (
                <div style={{ marginTop: 10 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color:
                        selectedOption === currentExercise.correctAnswer
                          ? 'var(--fe)'
                          : 'var(--er)',
                    }}
                  >
                    {selectedOption === currentExercise.correctAnswer
                      ? 'Richtig!'
                      : `Nicht ganz. Richtige Antwort: ${currentExercise.correctAnswer}`}
                  </div>
                  {currentExercise.explanation && (
                    <div className="mu" style={{ marginTop: 4 }}>
                      {currentExercise.explanation}
                    </div>
                  )}
                  <div style={{ marginTop: 10 }}>
                    {quizIndex + 1 < filteredExercises.length ? (
                      <button
                        className="hifz-btn pri sm"
                        onClick={() => {
                          setQuizIndex((i) => i + 1);
                          setSelectedOption(null);
                        }}
                      >
                        Nächste Aufgabe
                      </button>
                    ) : (
                      <div style={{ fontWeight: 600 }}>
                        Test abgeschlossen: {sessionScore.correct} von {sessionScore.answered}{' '}
                        richtig!
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Vocab List & Manual Add */}
      {subTab === 'vocab' && (
        <>
          {selectedDoc && (
            <div className="box">
              <div className="box-hd">
                <span>Vokabel manuell ergänzen</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <input
                  className="hifz-input"
                  style={{ flex: 1, minWidth: 140 }}
                  dir="rtl"
                  placeholder="Arabisch (mit Ḥarakāt)"
                  value={vocAr}
                  onChange={(e) => setVocAr(e.target.value)}
                />
                <input
                  className="hifz-input"
                  style={{ flex: 1, minWidth: 150 }}
                  placeholder="Deutsche Übersetzung"
                  value={vocDe}
                  onChange={(e) => setVocDe(e.target.value)}
                />
                <input
                  className="hifz-input"
                  style={{ flex: 1, minWidth: 130 }}
                  placeholder="Umschrift (optional)"
                  value={vocTr}
                  onChange={(e) => setVocTr(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <input
                  className="hifz-input"
                  style={{ flex: 1, minWidth: 160 }}
                  dir="rtl"
                  placeholder="Beispielsatz Arabisch (optional)"
                  value={vocExAr}
                  onChange={(e) => setVocExAr(e.target.value)}
                />
                <input
                  className="hifz-input"
                  style={{ flex: 1, minWidth: 160 }}
                  placeholder="Beispielsatz Deutsch (optional)"
                  value={vocExDe}
                  onChange={(e) => setVocExDe(e.target.value)}
                />
                {docLessons.length > 0 && (
                  <select
                    className="hifz-select"
                    value={vocLessonId}
                    onChange={(e) => setVocLessonId(e.target.value)}
                  >
                    <option value="">Ohne Lektion</option>
                    {docLessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  className="hifz-btn pri sm"
                  onClick={() => {
                    if (!vocAr.trim() || !vocDe.trim()) return;
                    addManualVocabCard({
                      docId: selectedDoc.id,
                      lessonId: vocLessonId || (activeLessonFilter !== 'all' ? activeLessonFilter : ''),
                      arabicVoweled: vocAr.trim(),
                      arabicPlain: stripHar(vocAr.trim()),
                      transliteration: vocTr.trim(),
                      translation: vocDe.trim(),
                      partOfSpeech: '',
                      exampleAr: vocExAr.trim(),
                      exampleDe: vocExDe.trim(),
                      pageNumber: curPage,
                      sourceType: 'manual',
                    });
                    setVocAr('');
                    setVocDe('');
                    setVocTr('');
                    setVocExAr('');
                    setVocExDe('');
                  }}
                >
                  Speichern
                </button>
              </div>
            </div>
          )}

          <div className="box">
            <div className="box-hd">
              <span>Extrahierte & gespeicherte Vokabeln ({docVocab.length})</span>
              <input
                className="hifz-input"
                style={{ padding: '4px 8px', fontSize: 13 }}
                placeholder="Suchen (AR / DE)…"
                value={vocabSearch}
                onChange={(e) => setVocabSearch(e.target.value)}
              />
            </div>

            {!docVocab.length ? (
              <div className="mu">Keine Vokabeln für diese Auswahl gefunden.</div>
            ) : (
              docVocab.map((v) => {
                const lesName = docLessons.find((l) => l.id === v.lessonId)?.title;
                return (
                  <div key={v.id} className="box sub">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div className="ar-box" style={{ fontSize: 25, textAlign: 'left' }}>
                          {noHarakat ? v.arabicPlain || stripHar(v.arabicVoweled) : v.arabicVoweled}
                        </div>
                        <div style={{ fontWeight: 600 }}>{v.translation}</div>
                        {v.transliteration && (
                          <div className="tr-line">{v.transliteration}</div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="mu">
                          Box {v.box}/6 · S. {v.pageNumber}
                          {lesName ? ` · ${lesName}` : ''}
                        </div>
                        <button
                          className="hifz-btn sm er-btn"
                          style={{ marginTop: 4 }}
                          onClick={() => deleteVocabCard(v.id)}
                        >
                          Entfernen
                        </button>
                      </div>
                    </div>
                    {v.exampleAr && (
                      <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--bd)' }}>
                        <div className="ar-box" style={{ fontSize: 19 }}>
                          {noHarakat ? stripHar(v.exampleAr) : v.exampleAr}
                        </div>
                        {v.exampleDe && <div className="mu">{v.exampleDe}</div>}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* TAB 5: Preserved Classic Arabic Basics, Placement Test & Grammar */}
      {subTab === 'basics' && (
        <>
          <div className="box">
            <div className="box-hd">
              <span>Aktuelle Stufe: {modules.arabicState.level || 'Grundstufe'}</span>
              <button
                className="hifz-btn sm"
                onClick={() => setShowPlacement((s) => !s)}
              >
                {showPlacement ? 'Test schließen' : 'Einstufungstest'}
              </button>
            </div>
            {showPlacement && (
              <div style={{ marginTop: 8 }}>
                {placementQuestions.map((q, idx) => (
                  <div key={idx} className="box sub">
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>
                      {idx + 1}. {q.q}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {q.opts.map((opt, oIdx) => (
                        <button
                          key={oIdx}
                          className={`hifz-btn sm ${
                            placementAns[idx] === oIdx ? 'pri' : ''
                          }`}
                          onClick={() =>
                            setPlacementAns((prev) => ({ ...prev, [idx]: oIdx }))
                          }
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button className="hifz-btn pri sm" onClick={evalPlacement}>
                  Auswerten
                </button>
              </div>
            )}
          </div>

          <h3 className="hifz-h3">Grammatik-Grundlektionen</h3>
          {ARABIC_LESSONS.map((les, idx) => (
            <div key={idx} className="box">
              <div className="box-hd">
                <span>{les.title}</span>
              </div>
              <div style={{ marginBottom: 6 }}>{les.gram}</div>
              <div className="mu">
                <b>Übung:</b> {les.drill}
              </div>
            </div>
          ))}

          <h3 className="hifz-h3">Basis-Wortschatz (Quran & klassisches Arabisch)</h3>
          <div className="box">
            {ARABIC_VOCAB.map((v, idx) => (
              <div key={idx} className="rw" style={{ margin: '8px 0' }}>
                <span className="ar-box" style={{ fontSize: 24, minWidth: 90 }}>
                  {noHarakat ? v.noHar : v.ar}
                </span>
                <div style={{ flex: 1 }}>
                  <b>{v.de}</b> <span className="tr-line">({v.tr})</span>
                  <div className="mu">{v.src}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
