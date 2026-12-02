import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  FileUp,
  HelpCircle,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquareText,
  Sparkles,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  InlinePdfReaderModal,
  KnowledgeCitationList,
} from '../components/KnowledgePdfEnricher';
import { useHifz } from '../context/HifzContext';
import { SIRA_STAGES } from '../data/staticContent';
import { renderPdfPageToJpegBase64 } from '../lib/pdfClient';
import {
  findLocalPdfHits,
  getSiraStageKeywords,
  matchKnowledgeEntries,
} from '../lib/pdfKnowledge';
import { today } from '../lib/quran';
import type { SiraStudioEvent, SiraStudioQuizItem } from '../types/hifz';

type SiraTab = 'timeline' | 'quiz' | 'index';

interface SiraStudioApiResponse {
  chapterSummary?: string;
  events?: Array<{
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
  }>;
  quiz?: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    pageNumber: number;
  }>;
  error?: string;
}

function normalizeStageName(raw: string): string {
  const lower = (raw || '').toLowerCase();
  const exact = SIRA_STAGES.find((s) => s.stage.toLowerCase() === lower);
  if (exact) return exact.stage;
  const numMatch = raw.match(/^(\d{1,2})/);
  if (numMatch) {
    const idx = Number(numMatch[1]) - 1;
    if (SIRA_STAGES[idx]) return SIRA_STAGES[idx].stage;
  }
  const byKeyword = SIRA_STAGES.find((s) =>
    getSiraStageKeywords(s.stage).some((kw) => kw.length >= 4 && lower.includes(kw.toLowerCase()))
  );
  return byKeyword ? byKeyword.stage : SIRA_STAGES[4].stage;
}

function parseQuranRefKey(ref: string): { sura: number; aya: number; key: number } | null {
  const m = (ref || '').match(/(\d{1,3})\s*[:：]\s*(\d{1,3})/);
  if (!m) return null;
  const s = Number(m[1]);
  const a = Number(m[2]);
  if (s < 1 || s > 114 || a < 1) return null;
  return { sura: s, aya: a, key: s * 1000 + a };
}

export const SiraStudioView: React.FC = () => {
  const {
    quran,
    modules,
    updateModules,
    libDocs,
    addPdfToLibrary,
    deleteKnowledgeEntry,
    openInMushaf,
    setView,
    setBanner,
  } = useHifz();

  const [activeTab, setActiveTab] = useState<SiraTab>('timeline');
  const [studioOpen, setStudioOpen] = useState(false);

  /* PDF Upload & Transform state */
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(5);
  const [useImages, setUseImages] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const stopRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  /* Filters & Reader */
  const [search, setSearch] = useState('');
  const [personFilter, setPersonFilter] = useState('');
  const [placeFilter, setPlaceFilter] = useState('');
  const [onlyExtractedStages, setOnlyExtractedStages] = useState(false);
  const [readerState, setReaderState] = useState<{ docId: string; page: number } | null>(null);

  /* Quiz Runner state */
  const [quizOnlyWeak, setQuizOnlyWeak] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);

  const studio = modules.siraStudio || { events: [], quiz: [] };
  const studioEvents = studio.events || [];
  const studioQuiz = studio.quiz || [];

  const legacySiraEntries = useMemo(
    () => (modules.knowledgeEntries || []).filter((e) => e.domain === 'sira'),
    [modules.knowledgeEntries]
  );

  const sortedDocs = useMemo(
    () =>
      [...libDocs].sort((a, b) => {
        const aMatch = a.category === 'Sīra' ? 0 : 1;
        const bMatch = b.category === 'Sīra' ? 0 : 1;
        return aMatch - bMatch;
      }),
    [libDocs]
  );

  const siraDocs = useMemo(() => libDocs.filter((d) => d.category === 'Sīra'), [libDocs]);
  const activeDoc = sortedDocs.find((d) => d.id === selectedDocId) || sortedDocs[0] || null;
  const maxPages = activeDoc ? Math.max(1, activeDoc.pages?.length || activeDoc.pageCount || 1) : 1;

  const isPanelExpanded =
    studioOpen ||
    uploading ||
    analyzing ||
    Boolean(statusMsg) ||
    Boolean(errorMsg) ||
    studioEvents.length === 0;

  /* Aggregate People & Places Directory from all extracted Sira events */
  const peopleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of studioEvents) {
      for (const raw of ev.people || []) {
        const name = raw.trim();
        if (!name) continue;
        map.set(name, (map.get(name) || 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [studioEvents]);

  const placeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of studioEvents) {
      const place = (ev.place || '').trim();
      if (!place) continue;
      map.set(place, (map.get(place) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [studioEvents]);

  const reflectedCount = useMemo(
    () => studioEvents.filter((e) => e.reflected).length,
    [studioEvents]
  );

  const masteredQuizCount = useMemo(
    () => studioQuiz.filter((q) => q.mastered).length,
    [studioQuiz]
  );

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studioEvents.filter((ev) => {
      if (
        personFilter &&
        !(ev.people || []).some((p) => p.toLowerCase() === personFilter.toLowerCase())
      ) {
        return false;
      }
      if (placeFilter && (ev.place || '').toLowerCase() !== placeFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.lifeLesson.toLowerCase().includes(q) ||
        ev.place.toLowerCase().includes(q) ||
        ev.yearLabel.toLowerCase().includes(q) ||
        (ev.people || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [studioEvents, personFilter, placeFilter, search]);

  const activeQuizPool = useMemo(() => {
    if (!quizOnlyWeak) return studioQuiz;
    const weak = studioQuiz.filter((q) => !q.mastered || q.lastWrong);
    return weak.length ? weak : studioQuiz;
  }, [studioQuiz, quizOnlyWeak]);

  const currentQuiz = activeQuizPool[quizIdx % Math.max(1, activeQuizPool.length)] || null;

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setStudioOpen(true);
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('Sīra-PDF wird geladen und lokal gespeichert …');
    const title = uploadTitle.trim() || file.name.replace(/\.pdf$/i, '');
    const doc = await addPdfToLibrary(
      file,
      title,
      uploadAuthor.trim() || 'Nicht angegeben',
      'Sīra',
      'Sīra-PDF'
    );
    setUploading(false);
    if (doc) {
      setUploadTitle('');
      setUploadAuthor('');
      setSelectedDocId(doc.id);
      const total = doc.pages?.length || doc.pageCount || 1;
      setFromPage(1);
      setToPage(Math.min(total, 5));
      setStatusMsg(
        `„${doc.title}“ (${total} Seiten) bereit. Klicke auf „In Zeitleiste, Lehren & Quiz verwandeln“, um Ereignisse, Lebenslehren, Personen-Register & Quizfragen direkt daraus zu erstellen.`
      );
    } else {
      setStatusMsg('');
    }
  };

  const handleStop = () => {
    stopRef.current = true;
    abortRef.current?.abort();
  };

  const handleTransformPdf = async () => {
    if (!activeDoc || analyzing) return;
    const start = Math.max(1, Math.min(maxPages, Number(fromPage) || 1));
    const end = Math.max(start, Math.min(maxPages, Number(toPage) || start));

    stopRef.current = false;
    setAnalyzing(true);
    setErrorMsg('');
    setStatusMsg(`Verwandle Seiten ${start}–${end} aus „${activeDoc.title}“ …`);

    let totalNewEvents = 0;
    let totalNewQuiz = 0;
    let cursor = start;

    try {
      while (cursor <= end) {
        if (stopRef.current) break;

        /* Smart chunk size: 1–2 pages when sending OCR images, up to 4 pages for clean embedded text */
        const firstText = activeDoc.pages?.find((x) => x.p === cursor)?.text || '';
        const isImageMode = useImages || firstText.trim().length < 70;
        const batchSize = isImageMode ? 2 : 4;
        const batchEnd = Math.min(end, cursor + batchSize - 1);

        const payloadPages: Array<{
          pageNumber: number;
          text?: string;
          imageBase64?: string;
          mimeType?: string;
        }> = [];

        for (let p = cursor; p <= batchEnd; p++) {
          const txt = activeDoc.pages?.find((x) => x.p === p)?.text || '';
          const needImg = useImages || txt.trim().length < 70;
          let imageBase64: string | undefined;
          if (needImg) {
            setStatusMsg(`Lese Seitenbild ${p} von ${end} (OCR) …`);
            const img = await renderPdfPageToJpegBase64(activeDoc.id, p, 1120);
            if (img) imageBase64 = img;
          }
          payloadPages.push({
            pageNumber: p,
            text: txt,
            imageBase64,
            mimeType: imageBase64 ? 'image/jpeg' : undefined,
          });
        }

        setStatusMsg(
          `KI erstellt Ereigniskarten, Lebenslehren & Quiz für S. ${cursor}–${batchEnd} …`
        );

        let parsed: SiraStudioApiResponse | null = null;
        let lastErr = '';

        for (let attempt = 1; attempt <= 3; attempt++) {
          if (stopRef.current) break;
          const controller = new AbortController();
          abortRef.current = controller;
          try {
            const res = await fetch('/api/pdf/sira-studio', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                bookTitle: activeDoc.title,
                bookAuthor: activeDoc.author || 'Nicht angegeben',
                pages: payloadPages,
              }),
            });
            const raw = await res.text();
            let json: SiraStudioApiResponse = {};
            try {
              json = raw ? (JSON.parse(raw) as SiraStudioApiResponse) : {};
            } catch {
              json = {};
            }
            if (res.ok) {
              parsed = json;
              break;
            }
            lastErr = json.error || `Serverfehler (${res.status})`;
            if ((res.status === 503 || res.status === 429 || res.status >= 500) && attempt < 3) {
              const waitSec = attempt * 3;
              setStatusMsg(`Server kurz ausgelastet – neuer Versuch in ${waitSec} Sek. …`);
              await new Promise((r) => setTimeout(r, waitSec * 1000));
              continue;
            }
            break;
          } catch (e) {
            if (controller.signal.aborted) {
              lastErr = 'Abgebrochen';
              break;
            }
            lastErr = e instanceof Error ? e.message : 'Verbindungsfehler';
            if (attempt < 3) {
              const waitSec = attempt * 3;
              setStatusMsg(`Kurze Unterbrechung – neuer Versuch in ${waitSec} Sek. …`);
              await new Promise((r) => setTimeout(r, waitSec * 1000));
              continue;
            }
          }
        }

        if (stopRef.current) break;
        if (!parsed) {
          throw new Error(lastErr || 'Sīra-Studio konnte diesen Abschnitt nicht verarbeiten.');
        }

        const newEvents: SiraStudioEvent[] = (parsed.events || []).map((ev, idx) => {
          const pFrom = Math.max(cursor, Math.min(batchEnd, Number(ev.pageFrom) || cursor));
          const pTo = Math.max(pFrom, Math.min(batchEnd, Number(ev.pageTo) || pFrom));
          return {
            id: `se_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            docId: activeDoc.id,
            docTitle: activeDoc.title,
            docAuthor: activeDoc.author || 'Nicht angegeben',
            title: (ev.title || 'Sīra-Ereignis').trim(),
            stage: normalizeStageName(ev.stage),
            yearLabel: (ev.yearLabel || '').trim(),
            place: (ev.place || '').trim(),
            summary: (ev.summary || '').trim(),
            lifeLesson: (ev.lifeLesson || '').trim(),
            people: Array.isArray(ev.people)
              ? Array.from(new Set(ev.people.map((x) => x.trim()).filter(Boolean)))
              : [],
            quranRef: (ev.quranRef || '').trim(),
            arabicQuote: (ev.arabicQuote || '').trim(),
            pageFrom: pFrom,
            pageTo: pTo,
            reflected: false,
            createdAt: today(),
          };
        });

        const newQuiz: SiraStudioQuizItem[] = (parsed.quiz || []).map((q, idx) => ({
          id: `sq_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          docId: activeDoc.id,
          docTitle: activeDoc.title,
          question: q.question.trim(),
          options: q.options.slice(0, 4).map((o) => String(o).trim()),
          correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex) || 0)),
          explanation: (q.explanation || '').trim(),
          pageNumber: Math.max(cursor, Math.min(batchEnd, Number(q.pageNumber) || cursor)),
          mastered: false,
          lastWrong: false,
        }));

        if (newEvents.length || newQuiz.length) {
          totalNewEvents += newEvents.length;
          totalNewQuiz += newQuiz.length;

          updateModules((prev) => {
            const cur = prev.siraStudio || { events: [], quiz: [] };
            const existingEvKeys = new Set(
              cur.events.map((x) => `${x.docId}:${x.pageFrom}:${x.title.toLowerCase()}`)
            );
            const mergedEvents = [
              ...cur.events,
              ...newEvents.filter(
                (x) => !existingEvKeys.has(`${x.docId}:${x.pageFrom}:${x.title.toLowerCase()}`)
              ),
            ];
            const existingQKeys = new Set(
              cur.quiz.map((x) => `${x.docId}:${x.question.toLowerCase()}`)
            );
            const mergedQuiz = [
              ...cur.quiz,
              ...newQuiz.filter((x) => !existingQKeys.has(`${x.docId}:${x.question.toLowerCase()}`)),
            ];
            return {
              ...prev,
              siraStudio: { events: mergedEvents, quiz: mergedQuiz },
            };
          });
        }

        cursor = batchEnd + 1;
        if (cursor <= end) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }

      if (stopRef.current) {
        setStatusMsg(
          `Gestoppt. Bisher gespeichert: ${totalNewEvents} Ereigniskarten & ${totalNewQuiz} Quizfragen.`
        );
      } else {
        const doneMsg =
          totalNewEvents > 0 || totalNewQuiz > 0
            ? `Fertig! ${totalNewEvents} Ereigniskarten mit Lebenslehren & ${totalNewQuiz} Quizfragen aus „${activeDoc.title}“ (S. ${start}–${end}) erstellt.`
            : `Auf S. ${start}–${end} wurden keine neuen Sīra-Ereignisse erkannt (z. B. Titelblatt/Inhaltsverzeichnis). Wähle einfach die nächsten Seiten.`;
        setStatusMsg(doneMsg);
        setBanner(doneMsg);
        if (end < maxPages) {
          setFromPage(end + 1);
          setToPage(Math.min(maxPages, end + 5));
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sīra-Studio konnte die Seiten nicht verarbeiten.'
      );
      setStatusMsg(
        totalNewEvents > 0
          ? `${totalNewEvents} bisherige Ereignisse wurden bereits sicher gespeichert.`
          : ''
      );
    } finally {
      abortRef.current = null;
      setAnalyzing(false);
    }
  };

  const toggleEventReflected = (eventId: string) => {
    updateModules((prev) => {
      const cur = prev.siraStudio || { events: [], quiz: [] };
      return {
        ...prev,
        siraStudio: {
          ...cur,
          events: cur.events.map((e) =>
            e.id === eventId ? { ...e, reflected: !e.reflected } : e
          ),
        },
      };
    });
  };

  const deleteStudioEvent = (eventId: string) => {
    updateModules((prev) => {
      const cur = prev.siraStudio || { events: [], quiz: [] };
      return {
        ...prev,
        siraStudio: {
          ...cur,
          events: cur.events.filter((e) => e.id !== eventId),
        },
      };
    });
  };

  const answerQuiz = (optIdx: number) => {
    if (!currentQuiz || selectedOpt !== null) return;
    setSelectedOpt(optIdx);
    const ok = optIdx === currentQuiz.correctIndex;
    updateModules((prev) => {
      const cur = prev.siraStudio || { events: [], quiz: [] };
      return {
        ...prev,
        siraStudio: {
          ...cur,
          quiz: cur.quiz.map((q) =>
            q.id === currentQuiz.id
              ? { ...q, mastered: ok ? true : q.mastered, lastWrong: !ok }
              : q
          ),
        },
      };
    });
  };

  const openQuranLink = (refStr: string) => {
    if (!quran) return;
    const parsed = parseQuranRefKey(refStr);
    if (!parsed) return;
    const entry = quran.A[parsed.key];
    if (entry?.pg) {
      openInMushaf(entry.pg, parsed.key);
    }
  };

  const openInPdfChat = (docId: string) => {
    try {
      sessionStorage.setItem('mahabba_pdf_chat_focus_doc', docId);
    } catch {
      /* ignore */
    }
    setView('chat');
  };

  const readerDoc = readerState
    ? libDocs.find((d) => d.id === readerState.docId) || null
    : null;

  const hasActiveFilter = Boolean(personFilter || placeFilter || search.trim());

  const visibleStages = SIRA_STAGES.filter((st) => {
    const stageEvents = filteredEvents.filter((e) => e.stage === st.stage);
    if (personFilter || placeFilter) {
      return stageEvents.length > 0;
    }
    if (onlyExtractedStages) {
      return stageEvents.length > 0;
    }
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      stageEvents.length > 0 ||
      st.stage.toLowerCase().includes(q) ||
      st.summary.toLowerCase().includes(q) ||
      st.place.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-3">
      {/* KPI Overview */}
      <div className="cards" style={{ marginBottom: 0 }}>
        <div>
          <b>{studioEvents.length}</b>
          <span>Sīra-Ereignisse</span>
        </div>
        <div>
          <b>
            {reflectedCount}/{studioEvents.length}
          </b>
          <span>Lehren verinnerlicht</span>
        </div>
        <div>
          <b>
            {peopleCounts.length} · {placeCounts.length}
          </b>
          <span>Personen · Orte</span>
        </div>
        <div>
          <b>
            {masteredQuizCount}/{studioQuiz.length}
          </b>
          <span>Quiz gemeistert</span>
        </div>
      </div>

      {/* Sira PDF Studio Panel (Transform PDF into Timeline + Life Lessons + People Graph + Quiz) */}
      <section
        className="box"
        style={{
          marginBottom: 0,
          background: isPanelExpanded
            ? 'color-mix(in srgb, var(--ac) 5%, var(--card))'
            : 'var(--card)',
          borderColor: isPanelExpanded
            ? 'color-mix(in srgb, var(--ac) 26%, var(--bd))'
            : 'var(--bd)',
        }}
      >
        <div className="box-hd" style={{ marginBottom: isPanelExpanded ? 8 : 0 }}>
          <button
            type="button"
            className="flex items-center gap-2 bg-transparent border-0 p-0 cursor-pointer text-left text-[var(--fg)] font-semibold text-sm"
            onClick={() => setStudioOpen((v) => !v)}
          >
            <Sparkles size={16} className="text-[var(--ac)] shrink-0" />
            <span>Sīra-PDF-Studio · Aus PDF wird Zeitleiste, Lebenslehren, Personen-Netz &amp; Quiz</span>
            {isPanelExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {!isPanelExpanded && (
            <button
              type="button"
              className="hifz-btn sm pri"
              onClick={() => setStudioOpen(true)}
            >
              <FileUp size={14} />
              <span>Seiten verwandeln</span>
            </button>
          )}
        </div>

        {isPanelExpanded && (
          <div className="flex flex-col gap-2.5">
            <p className="text-xs text-[var(--mu)] m-0">
              Statt dein Sīra-PDF nur passiv zu lesen, extrahiert das Studio daraus automatisch{' '}
              <b>chronologische Ereigniskarten</b>, <b>konkrete Lebenslehren (ʿIbar)</b>, ein
              klickbares <b>Personen- &amp; Orts-Register</b>, direkte{' '}
              <b>Qurʾān-Verknüpfungen in deinen Mushaf</b> sowie <b>Active-Recall-Quizfragen</b>.
            </p>

            {/* Upload new Sira PDF */}
            <div className="flex flex-wrap gap-2 items-center">
              <input
                className="hifz-input flex-2 min-w-[160px]"
                placeholder="Sīra-Buchtitel (z. B. ar-Raḥīq al-Makhtūm)"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
              />
              <input
                className="hifz-input flex-1 min-w-[120px]"
                placeholder="Autor (optional)"
                value={uploadAuthor}
                onChange={(e) => setUploadAuthor(e.target.value)}
              />
              <label className="hifz-btn sm pri cursor-pointer">
                <FileUp size={14} />
                <span>{uploading ? 'Wird geladen…' : 'Sīra-PDF hochladen'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  disabled={uploading || analyzing}
                  onChange={(e) => {
                    handleUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {/* Select existing PDF & transform range */}
            {activeDoc && (
              <div className="pt-2.5 border-t border-[var(--bd)] flex flex-col gap-2">
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    className="hifz-select flex-2 min-w-[180px]"
                    value={activeDoc.id}
                    onChange={(e) => {
                      const doc = sortedDocs.find((d) => d.id === e.target.value);
                      setSelectedDocId(e.target.value);
                      if (doc) {
                        const tot = doc.pages?.length || doc.pageCount || 1;
                        setFromPage(1);
                        setToPage(Math.min(tot, 5));
                      }
                    }}
                  >
                    {sortedDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.category} · {d.pages?.length || d.pageCount || 0} S.)
                      </option>
                    ))}
                  </select>

                  <span className="text-xs text-[var(--mu)]">Seiten:</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={maxPages}
                    value={fromPage}
                    onChange={(e) => setFromPage(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Von Seite"
                  />
                  <span className="text-xs text-[var(--mu)]">bis</span>
                  <input
                    className="hifz-input hifz-num"
                    type="number"
                    min={1}
                    max={maxPages}
                    value={toPage}
                    onChange={(e) => setToPage(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Bis Seite"
                  />

                  {analyzing ? (
                    <button
                      type="button"
                      className="hifz-btn sm er-btn"
                      onClick={handleStop}
                    >
                      <Square size={12} />
                      <span>Stoppen</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="hifz-btn sm pri"
                      disabled={uploading}
                      onClick={handleTransformPdf}
                    >
                      <Sparkles size={14} />
                      <span>In Zeitleiste, Lehren &amp; Quiz verwandeln</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="hifz-btn sm"
                    onClick={() => setReaderState({ docId: activeDoc.id, page: fromPage })}
                  >
                    PDF öffnen
                  </button>

                  <button
                    type="button"
                    className="hifz-btn sm"
                    onClick={() => openInPdfChat(activeDoc.id)}
                  >
                    <MessageSquareText size={13} />
                    <span>Im PDF-Chat fragen</span>
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--mu)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useImages}
                    onChange={(e) => setUseImages(e.target.checked)}
                  />
                  <span>Seitenbilder per OCR mitlesen (für arabische Bücher &amp; gescannte PDFs)</span>
                </label>
              </div>
            )}

            {statusMsg && (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ac)]">
                {analyzing && <Loader2 size={14} className="animate-spin shrink-0" />}
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && <div className="text-xs text-[var(--er)]">{errorMsg}</div>}
          </div>
        )}
      </section>

      {/* Studio Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={`hifz-btn sm ${activeTab === 'timeline' ? 'pri' : ''}`}
          onClick={() => setActiveTab('timeline')}
        >
          <Compass size={14} />
          <span>Zeitleiste &amp; Lehren ({studioEvents.length})</span>
        </button>
        <button
          type="button"
          className={`hifz-btn sm ${activeTab === 'quiz' ? 'pri' : ''}`}
          onClick={() => setActiveTab('quiz')}
        >
          <HelpCircle size={14} />
          <span>Sīra-Quiz ({studioQuiz.length})</span>
        </button>
        <button
          type="button"
          className={`hifz-btn sm ${activeTab === 'index' ? 'pri' : ''}`}
          onClick={() => setActiveTab('index')}
        >
          <Users size={14} />
          <span>
            Personen, Orte &amp; ʿIbar ({peopleCounts.length + placeCounts.length})
          </span>
        </button>
      </div>

      {/* TAB 1: Interactive Timeline & Life Lessons */}
      {activeTab === 'timeline' && (
        <div className="flex flex-col gap-3">
          {/* Search + Active Filter Bar */}
          <div className="flex flex-wrap gap-2 items-center">
            <input
              className="hifz-input flex-1 min-w-[180px]"
              placeholder="Ereignis, Person, Ort, Lebenslehre oder Phase suchen…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {studioEvents.length > 0 && (
              <button
                type="button"
                className={`hifz-btn sm ${onlyExtractedStages ? 'pri' : ''}`}
                onClick={() => setOnlyExtractedStages((v) => !v)}
              >
                Nur meine PDF-Kapitel
              </button>
            )}
          </div>

          {(personFilter || placeFilter) && (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-[color-mix(in_srgb,var(--ac)_10%,var(--card))] border border-[color-mix(in_srgb,var(--ac)_30%,var(--bd))] text-xs">
              <span className="font-semibold text-[var(--fg)]">Aktiver Filter:</span>
              {personFilter && (
                <button
                  type="button"
                  onClick={() => setPersonFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--ac)] text-white border-0 cursor-pointer text-xs"
                >
                  <Users size={11} />
                  <span>{personFilter}</span>
                  <X size={11} />
                </button>
              )}
              {placeFilter && (
                <button
                  type="button"
                  onClick={() => setPlaceFilter('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--ac)] text-white border-0 cursor-pointer text-xs"
                >
                  <MapPin size={11} />
                  <span>{placeFilter}</span>
                  <X size={11} />
                </button>
              )}
              <span className="text-[var(--mu)]">
                ({filteredEvents.length} Treffer in deiner Zeitleiste)
              </span>
            </div>
          )}

          {visibleStages.length === 0 && hasActiveFilter && (
            <div className="box">
              <div className="mu">
                Keine passenden Sīra-Ereignisse für diesen Filter gefunden.
              </div>
            </div>
          )}

          {/* Chronological Timeline of Phases + Rich PDF Event Cards */}
          {visibleStages.map((st) => {
            const stageEvents = filteredEvents.filter((e) => e.stage === st.stage);
            const keywords = getSiraStageKeywords(st.stage);
            const legacyMatches = matchKnowledgeEntries(legacySiraEntries, 'sira', [
              st.stage,
              ...keywords,
            ]);
            const localHits =
              stageEvents.length === 0 && siraDocs.length
                ? findLocalPdfHits(siraDocs, keywords, ['Sīra'], 2)
                : [];

            return (
              <div key={st.stage} className="box" style={{ marginBottom: 0 }}>
                <div className="box-hd">
                  <span className="font-bold text-[var(--fg)]">{st.stage}</span>
                  <span className="text-xs text-[var(--mu)]">{st.period}</span>
                </div>
                <div className="text-xs text-[var(--mu)] mb-1">
                  <b>Ort:</b> {st.place} · <b>Referenz:</b> {st.ref}
                </div>
                <div className="text-sm text-[var(--fg)] mb-2">{st.summary}</div>

                {/* Rich Interactive Event Cards extracted from User's Sira PDF */}
                {stageEvents.length > 0 && (
                  <div className="mt-3 pl-3 border-l-2 border-[var(--ac)] flex flex-col gap-3">
                    {stageEvents.map((ev) => {
                      const qParsed = parseQuranRefKey(ev.quranRef);
                      const canOpenMushaf = Boolean(qParsed && quran?.A[qParsed.key]?.pg);

                      return (
                        <article
                          key={ev.id}
                          className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--bd)] flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-sm text-[var(--fg)]">{ev.title}</div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mu)] mt-0.5">
                                {ev.yearLabel && <span>{ev.yearLabel}</span>}
                                {ev.place && (
                                  <button
                                    type="button"
                                    onClick={() => setPlaceFilter(ev.place)}
                                    className="inline-flex items-center gap-0.5 text-[var(--ac)] bg-transparent border-0 p-0 cursor-pointer hover:underline text-xs"
                                    title="Alle Ereignisse an diesem Ort filtern"
                                  >
                                    <MapPin size={11} />
                                    <span>{ev.place}</span>
                                  </button>
                                )}
                                <span>
                                  · {ev.docTitle} (S.{' '}
                                  {ev.pageFrom === ev.pageTo
                                    ? ev.pageFrom
                                    : `${ev.pageFrom}–${ev.pageTo}`}
                                  )
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                className="hifz-btn sm"
                                onClick={() =>
                                  setReaderState({ docId: ev.docId, page: ev.pageFrom })
                                }
                              >
                                S. {ev.pageFrom} lesen
                              </button>
                              <button
                                type="button"
                                className="hifz-btn sm ghost"
                                onClick={() => deleteStudioEvent(ev.id)}
                                title="Ereigniskarte entfernen"
                                aria-label="Ereigniskarte entfernen"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {ev.arabicQuote && (
                            <div
                              dir="rtl"
                              className="ar-box"
                              style={{ fontSize: 'calc(18px * var(--fs))', padding: '4px 0' }}
                            >
                              {ev.arabicQuote}
                            </div>
                          )}

                          <p className="text-sm leading-relaxed text-[var(--fg)] m-0">
                            {ev.summary}
                          </p>

                          {/* Practical Life Lesson (Ibra) Callout */}
                          {ev.lifeLesson && (
                            <div
                              className="rounded-lg p-2.5 border flex items-start justify-between gap-2.5"
                              style={{
                                background: ev.reflected
                                  ? 'color-mix(in srgb, var(--fe) 10%, var(--card))'
                                  : 'color-mix(in srgb, var(--ac) 7%, var(--card))',
                                borderColor: ev.reflected
                                  ? 'color-mix(in srgb, var(--fe) 35%, var(--bd))'
                                  : 'color-mix(in srgb, var(--ac) 24%, var(--bd))',
                              }}
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <Lightbulb
                                  size={15}
                                  className="text-[var(--ac)] shrink-0 mt-0.5"
                                />
                                <div className="text-xs leading-relaxed text-[var(--fg)]">
                                  <span className="font-semibold text-[var(--ac)]">
                                    ʿIbra · Lehre für heute:{' '}
                                  </span>
                                  {ev.lifeLesson}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleEventReflected(ev.id)}
                                className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition ${
                                  ev.reflected
                                    ? 'bg-[var(--fe)] text-white border-transparent'
                                    : 'bg-[var(--card)] text-[var(--fg)] border-[var(--bd)] hover:border-[var(--ac)]'
                                }`}
                              >
                                {ev.reflected ? (
                                  <CheckCircle2 size={12} />
                                ) : (
                                  <Circle size={12} />
                                )}
                                <span>{ev.reflected ? 'Verinnerlicht' : 'Merken'}</span>
                              </button>
                            </div>
                          )}

                          {/* Clickable People Chips + Direct Mushaf Verse Jump */}
                          {(ev.people.length > 0 || ev.quranRef) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {ev.people.map((person) => (
                                <button
                                  key={person}
                                  type="button"
                                  onClick={() => setPersonFilter(person)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-[var(--card)] border border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)] cursor-pointer transition"
                                  title={`Alle Ereignisse mit ${person} anzeigen`}
                                >
                                  <Users size={10} className="text-[var(--ac)]" />
                                  <span>{person}</span>
                                </button>
                              ))}

                              {ev.quranRef &&
                                (canOpenMushaf ? (
                                  <button
                                    type="button"
                                    onClick={() => openQuranLink(ev.quranRef)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[color-mix(in_srgb,var(--ac)_14%,var(--card))] border border-[color-mix(in_srgb,var(--ac)_32%,transparent)] text-[var(--ac)] cursor-pointer hover:opacity-90"
                                  >
                                    <BookOpen size={11} />
                                    <span>Qurʾān {ev.quranRef} im Mushaf öffnen</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-[var(--card)] border border-[var(--bd)] text-[var(--mu)]">
                                    <BookOpen size={10} />
                                    <span>Qurʾān {ev.quranRef}</span>
                                  </span>
                                ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}

                <KnowledgeCitationList
                  entries={legacyMatches}
                  localHits={localHits}
                  onOpenPage={(docId, page) => setReaderState({ docId, page })}
                  onDeleteEntry={deleteKnowledgeEntry}
                />

                <textarea
                  className="hifz-textarea"
                  style={{ width: '100%', minHeight: 42, marginTop: 10 }}
                  placeholder="Eigene Notiz oder Reflexion zu dieser Lebensphase…"
                  value={modules.siraNotes[st.stage] || ''}
                  onChange={(e) =>
                    updateModules((prev) => ({
                      ...prev,
                      siraNotes: { ...prev.siraNotes, [st.stage]: e.target.value },
                    }))
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Active Recall Sira Quiz from User's PDF */}
      {activeTab === 'quiz' && (
        <section className="box" style={{ marginBottom: 0 }}>
          <div className="box-hd">
            <span className="inline-flex items-center gap-2">
              <HelpCircle size={16} className="text-[var(--ac)]" />
              <span>Sīra-Aktiv-Abfrage aus deinen PDFs</span>
            </span>
            {studioQuiz.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={`hifz-btn sm ${quizOnlyWeak ? 'pri' : ''}`}
                  onClick={() => {
                    setQuizOnlyWeak((v) => !v);
                    setQuizIdx(0);
                    setSelectedOpt(null);
                  }}
                >
                  Nur offene/falsche
                </button>
                <span className="text-xs text-[var(--mu)] tabular-nums">
                  Frage {(quizIdx % Math.max(1, activeQuizPool.length)) + 1}/
                  {activeQuizPool.length}
                </span>
              </div>
            )}
          </div>

          {!currentQuiz ? (
            <div className="py-6 text-center flex flex-col items-center gap-3">
              <div className="text-sm text-[var(--mu)] max-w-md">
                Noch keine Sīra-Quizfragen vorhanden. Lade oben ein Sīra-PDF hoch und klicke auf{' '}
                <b>„In Zeitleiste, Lehren &amp; Quiz verwandeln“</b> – dann prüft dich die App
                gezielt auf Ereignisse, Personen, Orte und Gründe aus deinem Buch.
              </div>
              <button
                type="button"
                className="hifz-btn sm pri"
                onClick={() => setStudioOpen(true)}
              >
                <Sparkles size={14} />
                <span>Sīra-PDF jetzt verwandeln</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mu)]">
                <span>
                  Quelle: {currentQuiz.docTitle} · S. {currentQuiz.pageNumber}
                </span>
                {currentQuiz.mastered && (
                  <span className="font-semibold text-[var(--fe)]">✓ Bereits gemeistert</span>
                )}
              </div>

              <div className="text-base font-semibold text-[var(--fg)] leading-snug">
                {currentQuiz.question}
              </div>

              <div className="flex flex-col gap-2">
                {currentQuiz.options.map((opt, idx) => {
                  const answered = selectedOpt !== null;
                  const isCorrect = idx === currentQuiz.correctIndex;
                  const isPicked = idx === selectedOpt;
                  let cls =
                    'text-left px-3.5 py-2.5 rounded-xl border text-sm transition cursor-pointer ';
                  if (!answered) {
                    cls +=
                      'bg-[var(--bg)] border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)]';
                  } else if (isCorrect) {
                    cls +=
                      'bg-[color-mix(in_srgb,var(--fe)_14%,var(--card))] border-[var(--fe)] text-[var(--fg)] font-semibold';
                  } else if (isPicked) {
                    cls +=
                      'bg-[color-mix(in_srgb,var(--er)_12%,var(--card))] border-[var(--er)] text-[var(--fg)]';
                  } else {
                    cls += 'bg-[var(--bg)] border-[var(--bd)] text-[var(--mu)] opacity-70';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={answered}
                      onClick={() => answerQuiz(idx)}
                      className={cls}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] flex flex-col gap-2">
                  <div
                    className={`text-sm font-bold ${
                      selectedOpt === currentQuiz.correctIndex
                        ? 'text-[var(--fe)]'
                        : 'text-[var(--er)]'
                    }`}
                  >
                    {selectedOpt === currentQuiz.correctIndex
                      ? 'Richtig!'
                      : 'Nicht ganz – schau dir die Erklärung an:'}
                  </div>
                  {currentQuiz.explanation && (
                    <div className="text-xs leading-relaxed text-[var(--fg)]">
                      {currentQuiz.explanation}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      className="hifz-btn sm pri"
                      onClick={() => {
                        setQuizIdx((i) => (i + 1) % activeQuizPool.length);
                        setSelectedOpt(null);
                      }}
                    >
                      Nächste Frage
                    </button>
                    <button
                      type="button"
                      className="hifz-btn sm"
                      onClick={() =>
                        setReaderState({
                          docId: currentQuiz.docId,
                          page: currentQuiz.pageNumber,
                        })
                      }
                    >
                      Im PDF (S. {currentQuiz.pageNumber}) nachlesen
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Interactive People, Places & Life Lessons Directory */}
      {activeTab === 'index' && (
        <div className="flex flex-col gap-3">
          {studioEvents.length === 0 ? (
            <div className="box">
              <div className="mu">
                Sobald du Seiten aus deinem Sīra-PDF verwandelst, entsteht hier automatisch ein
                klickbares Register aller Personen, Schauplätze und gesammelten Lebenslehren (ʿIbar)
                aus deinem Buch.
              </div>
            </div>
          ) : (
            <>
              <section className="box" style={{ marginBottom: 0 }}>
                <div className="box-hd">
                  <span className="inline-flex items-center gap-2">
                    <Users size={16} className="text-[var(--ac)]" />
                    <span>Personen-Register aus deinen Sīra-PDFs ({peopleCounts.length})</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {peopleCounts.map(([name, count]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setPersonFilter(name);
                        setPlaceFilter('');
                        setActiveTab('timeline');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg)] border border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)] cursor-pointer transition"
                    >
                      <span>{name}</span>
                      <span className="text-[11px] font-bold text-[var(--ac)]">{count}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="box" style={{ marginBottom: 0 }}>
                <div className="box-hd">
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={16} className="text-[var(--ac)]" />
                    <span>Schauplätze &amp; Orte ({placeCounts.length})</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {placeCounts.map(([place, count]) => (
                    <button
                      key={place}
                      type="button"
                      onClick={() => {
                        setPlaceFilter(place);
                        setPersonFilter('');
                        setActiveTab('timeline');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg)] border border-[var(--bd)] text-[var(--fg)] hover:border-[var(--ac)] cursor-pointer transition"
                    >
                      <MapPin size={12} className="text-[var(--ac)]" />
                      <span>{place}</span>
                      <span className="text-[11px] font-bold text-[var(--ac)]">{count}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="box" style={{ marginBottom: 0 }}>
                <div className="box-hd">
                  <span className="inline-flex items-center gap-2">
                    <Lightbulb size={16} className="text-[var(--ac)]" />
                    <span>
                      Gesammelte Lebenslehren (ʿIbar) · {reflectedCount}/{studioEvents.length}{' '}
                      verinnerlicht
                    </span>
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {studioEvents
                    .filter((ev) => ev.lifeLesson)
                    .map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl p-3 bg-[var(--bg)] border border-[var(--bd)] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ac)]">
                            {ev.title} · {ev.yearLabel || ev.stage} (S. {ev.pageFrom})
                          </div>
                          <div className="text-sm text-[var(--fg)] mt-0.5 leading-relaxed">
                            {ev.lifeLesson}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleEventReflected(ev.id)}
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition ${
                            ev.reflected
                              ? 'bg-[var(--fe)] text-white border-transparent'
                              : 'bg-[var(--card)] text-[var(--fg)] border-[var(--bd)] hover:border-[var(--ac)]'
                          }`}
                        >
                          {ev.reflected ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                          <span>{ev.reflected ? 'Verinnerlicht' : 'Merken'}</span>
                        </button>
                      </div>
                    ))}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      <InlinePdfReaderModal
        doc={readerDoc}
        page={readerState?.page || 1}
        onChangePage={(page) => setReaderState((prev) => (prev ? { ...prev, page } : null))}
        onClose={() => setReaderState(null)}
      />
    </div>
  );
};
