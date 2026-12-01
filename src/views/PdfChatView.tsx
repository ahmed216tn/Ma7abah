import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  MessageSquareText,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { useHifz } from '../context/HifzContext';
import { renderPdfPageToJpegBase64 } from '../lib/pdfClient';
import { stripHar } from '../lib/quran';
import type { LibDoc } from '../types/hifz';

interface ChatCitation {
  docTitle: string;
  pageNumber: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatCitation[];
  grounded?: boolean;
  ts: number;
}

interface PdfChatApiResponse {
  answer?: string;
  grounded?: boolean;
  sources?: ChatCitation[];
  error?: string;
}

const STORAGE_KEY = 'mahabba_pdf_chat_v1';
const FOCUS_DOC_STORAGE_KEY = 'mahabba_pdf_chat_focus_doc';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'what', 'when', 'where', 'which',
  'about', 'into', 'your', 'have', 'does', 'mean', 'explain', 'tell', 'please', 'could',
  'would', 'should', 'there', 'their', 'they', 'them', 'then', 'than', 'also', 'just',
  'der', 'die', 'das', 'und', 'oder', 'aber', 'ein', 'eine', 'einen', 'einem', 'einer',
  'was', 'wie', 'wer', 'wo', 'wann', 'warum', 'ist', 'sind', 'war', 'wird', 'kann',
  'über', 'fuer', 'für', 'mit', 'von', 'aus', 'auf', 'dem', 'den', 'des', 'bei', 'nach',
  'bitte', 'erkläre', 'erklare', 'sag', 'mir', 'mich', 'zum', 'zur', 'buch', 'pdf', 'seite',
]);

function normalizeForSearch(input: string): string {
  return stripHar(input || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(input: string): string[] {
  const norm = normalizeForSearch(input);
  if (!norm) return [];
  const words = norm.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function parseExplicitPages(input: string): number[] {
  const found = new Set<number>();
  /* Range like "12-15" or "S. 4-6" or "pages 3-5" */
  const rangeRegex = /(\d{1,4})\s*[-–]\s*(\d{1,4})/g;
  let m: RegExpExecArray | null;
  while ((m = rangeRegex.exec(input)) !== null) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (start > 0 && end >= start && end - start <= 15) {
      for (let p = start; p <= end; p++) found.add(p);
    }
  }
  /* Explicit page keywords like "page 7", "p. 7", "seite 7", "s. 7", "صفحة 7" */
  const kwRegex = /(?:pages?|p\.?|seiten?|s\.?|صفح(?:ة|ه))\s*(\d{1,4})/gi;
  while ((m = kwRegex.exec(input)) !== null) {
    const n = Number(m[1]);
    if (n > 0) found.add(n);
  }
  /* Standalone numbers inside the dedicated page focus input */
  if (/^[\d\s,–-]+$/.test(input.trim())) {
    const numRegex = /\d{1,4}/g;
    while ((m = numRegex.exec(input)) !== null) {
      const n = Number(m[0]);
      if (n > 0) found.add(n);
    }
  }
  return Array.from(found).sort((a, b) => a - b);
}

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function docTextStats(doc: LibDoc): { totalPages: number; textPages: number; totalChars: number } {
  const pages = doc.pages || [];
  const totalPages = Math.max(pages.length, doc.pageCount || 0);
  let textPages = 0;
  let totalChars = 0;
  for (const pg of pages) {
    const len = (pg.text || '').trim().length;
    if (len >= 35) textPages += 1;
    totalChars += len;
  }
  return { totalPages, textPages, totalChars };
}

export const PdfChatView: React.FC = () => {
  const { libDocs, pdfLessons, pdfVocabCards, addPdfToLibrary, setBanner } = useHifz();

  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() => {
    try {
      const focused = sessionStorage.getItem(FOCUS_DOC_STORAGE_KEY);
      if (focused) {
        sessionStorage.removeItem(FOCUS_DOC_STORAGE_KEY);
        return [focused];
      }
    } catch {
      /* ignore */
    }
    return [];
  });
  const [initializedSelection, setInitializedSelection] = useState(false);
  const [sourcesExpanded, setSourcesExpanded] = useState(true);
  const [pageFocus, setPageFocus] = useState('');
  const [uploading, setUploading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-40) : [];
    } catch {
      return [];
    }
  });
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  /* Auto-select all uploaded PDFs on first load (unless a specific doc was focused from Library) */
  useEffect(() => {
    if (!libDocs.length) return;
    setSelectedDocIds((prev) => {
      const validIds = new Set(libDocs.map((d) => d.id));
      const kept = prev.filter((id) => validIds.has(id));
      if (!initializedSelection && kept.length === 0) {
        return libDocs.map((d) => d.id);
      }
      return kept;
    });
    setInitializedSelection(true);
  }, [libDocs, initializedSelection]);

  /* Persist chat history locally */
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      /* ignore quota */
    }
  }, [messages]);

  /* Scroll to latest message */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const selectedDocs = useMemo(
    () => libDocs.filter((d) => selectedDocIds.includes(d.id)),
    [libDocs, selectedDocIds]
  );

  const hasScannedSelected = useMemo(
    () =>
      selectedDocs.some((d) => {
        const st = docTextStats(d);
        return st.totalPages > 0 && st.textPages < Math.max(1, Math.floor(st.totalPages * 0.4));
      }),
    [selectedDocs]
  );

  const toggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleUploadPdfs = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setUploading(true);
    const addedIds: string[] = [];
    for (const file of Array.from(files)) {
      const title = file.name.replace(/\.pdf$/i, '');
      const doc = await addPdfToLibrary(file, title, 'Hochgeladen', 'PDF-Chat', 'PDF-Chat');
      if (doc) addedIds.push(doc.id);
    }
    setUploading(false);
    if (addedIds.length > 0) {
      setSelectedDocIds((prev) => Array.from(new Set([...prev, ...addedIds])));
      setBanner(
        addedIds.length === 1
          ? 'PDF hinzugefügt und für den KI-Chat ausgewählt.'
          : `${addedIds.length} PDFs hinzugefügt und für den KI-Chat ausgewählt.`
      );
    }
  };

  const buildGroundedPayload = async (questionText: string) => {
    const queryTokens = tokenizeQuery(questionText);
    const explicitPages = Array.from(
      new Set([...parseExplicitPages(pageFocus), ...parseExplicitPages(questionText)])
    );

    interface CandidatePage {
      doc: LibDoc;
      pageNumber: number;
      text: string;
      score: number;
      isExplicit: boolean;
      isScanned: boolean;
    }

    const candidates: CandidatePage[] = [];
    let totalAllTextChars = 0;

    for (const doc of selectedDocs) {
      const totalPages = Math.max(doc.pages?.length || 0, doc.pageCount || 1);
      const pageMap = new Map<number, string>();
      for (const pg of doc.pages || []) {
        const txt = (pg.text || '').trim();
        pageMap.set(pg.p, txt);
        totalAllTextChars += txt.length;
      }

      const docTitleNorm = normalizeForSearch(doc.title);
      const titleBoost = queryTokens.some((t) => docTitleNorm.includes(t)) ? 3 : 0;

      for (let p = 1; p <= totalPages; p++) {
        const text = pageMap.get(p) || '';
        const isScanned = text.length < 35;
        const isExplicit = explicitPages.includes(p);
        const normText = text ? normalizeForSearch(text) : '';

        let score = titleBoost;
        if (isExplicit) score += 100;
        if (normText && queryTokens.length > 0) {
          for (const tok of queryTokens) {
            if (normText.includes(tok)) {
              score += tok.length >= 5 ? 6 : 3;
            }
          }
        }
        /* Slight boost for opening pages (TOC / intro) when no keywords match strongly */
        if (p <= 3) score += 0.5;

        candidates.push({
          doc,
          pageNumber: p,
          text,
          score,
          isExplicit,
          isScanned,
        });
      }
    }

    /* Choose pages to send */
    const MAX_PAGES = 18;
    const MAX_CHARS = 34000;
    let chosen: CandidatePage[] = [];

    if (candidates.length <= MAX_PAGES && totalAllTextChars <= MAX_CHARS) {
      /* Small PDF(s): send every single page! */
      chosen = candidates;
    } else {
      const sorted = [...candidates].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.pageNumber - b.pageNumber;
      });
      let charBudget = 0;
      const pickedKeys = new Set<string>();

      for (const c of sorted) {
        if (chosen.length >= MAX_PAGES) break;
        const key = `${c.doc.id}#${c.pageNumber}`;
        if (pickedKeys.has(key)) continue;
        const len = Math.min(c.text.length, 3800);
        if (chosen.length > 0 && charBudget + len > MAX_CHARS) continue;
        pickedKeys.add(key);
        chosen.push(c);
        charBudget += len;
      }

      /* Ensure each selected doc has at least 1 representative page */
      for (const doc of selectedDocs) {
        if (!chosen.some((c) => c.doc.id === doc.id)) {
          const first = candidates.find((c) => c.doc.id === doc.id);
          if (first) chosen.push(first);
        }
      }

      /* Sort chosen cleanly by doc order then page number */
      const docOrder = new Map(selectedDocs.map((d, idx) => [d.id, idx]));
      chosen.sort((a, b) => {
        const da = docOrder.get(a.doc.id) ?? 0;
        const db = docOrder.get(b.doc.id) ?? 0;
        if (da !== db) return da - db;
        return a.pageNumber - b.pageNumber;
      });
    }

    /* Render page images for scanned pages or explicitly focused pages (up to 3 images for speed) */
    const pagesToRender = chosen
      .filter((c) => c.isScanned || (explicitPages.length > 0 && c.isExplicit))
      .sort((a, b) => {
        if (a.isExplicit !== b.isExplicit) return a.isExplicit ? -1 : 1;
        return a.pageNumber - b.pageNumber;
      })
      .slice(0, 3);

    const renderedImages = new Map<string, string>();
    if (pagesToRender.length > 0) {
      setStatusNote(
        `Lese ${pagesToRender.length} gescannte/fokussierte PDF-Seite${pagesToRender.length > 1 ? 'n' : ''}…`
      );
      for (const item of pagesToRender) {
        try {
          const img = await renderPdfPageToJpegBase64(item.doc.id, item.pageNumber, 1080);
          if (img) {
            renderedImages.set(`${item.doc.id}#${item.pageNumber}`, img);
          }
        } catch {
          /* continue without image if local blob unavailable */
        }
      }
    }

    /* Include already-extracted lessons & vocabulary for selected PDFs as bonus grounded context */
    const selectedIdSet = new Set(selectedDocs.map((d) => d.id));
    const relatedLessons = pdfLessons.filter((l) => selectedIdSet.has(l.docId));
    const relatedVocab = pdfVocabCards.filter((v) => selectedIdSet.has(v.docId));
    const noteParts: string[] = [];

    for (const doc of selectedDocs) {
      if (doc.aiSummary) {
        noteParts.push(`Buch-Zusammenfassung (${doc.title}): ${doc.aiSummary}`);
      }
    }
    if (relatedLessons.length > 0) {
      noteParts.push(
        relatedLessons
          .slice(0, 12)
          .map(
            (l) =>
              `Lektion "${l.title}" (S. ${l.fromPage}-${l.toPage}): ${l.summary}${l.grammarNotes ? ` | Grammatik: ${l.grammarNotes}` : ''}`
          )
          .join('\n')
      );
    }
    if (relatedVocab.length > 0) {
      /* Prioritize vocab matching the query if any, else include top entries */
      const scoredVocab = [...relatedVocab].sort((a, b) => {
        const aNorm = normalizeForSearch(`${a.arabicVoweled} ${a.translation} ${a.transliteration}`);
        const bNorm = normalizeForSearch(`${b.arabicVoweled} ${b.translation} ${b.transliteration}`);
        const aHit = queryTokens.some((t) => aNorm.includes(t)) ? 1 : 0;
        const bHit = queryTokens.some((t) => bNorm.includes(t)) ? 1 : 0;
        return bHit - aHit;
      });
      noteParts.push(
        'Extrahierte Vokabeln:\n' +
          scoredVocab
            .slice(0, 60)
            .map((v) => `- ${v.arabicVoweled} (${v.transliteration || ''}) = ${v.translation} [S. ${v.pageNumber}]`)
            .join('\n')
      );
    }

    const payloadPages = chosen.map((c) => {
      const img = renderedImages.get(`${c.doc.id}#${c.pageNumber}`);
      return {
        docTitle: c.doc.title,
        pageNumber: c.pageNumber,
        text: c.text.slice(0, 3800),
        ...(img ? { imageBase64: img, mimeType: 'image/jpeg' } : {}),
      };
    });

    return {
      docTitles: selectedDocs.map((d) => d.title),
      pages: payloadPages,
      extractedNotes: noteParts.join('\n\n').slice(0, 6000),
    };
  };

  const handleSend = async (overrideText?: string) => {
    const questionText = (overrideText ?? draft).trim();
    if (!questionText || sending) return;

    if (selectedDocs.length === 0) {
      setBanner('Bitte lade zuerst mindestens ein PDF hoch oder wähle ein PDF als Quelle aus.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: questionText,
      ts: Date.now(),
    };

    const priorHistory = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setDraft('');
    setSending(true);
    setStatusNote('Durchsuche ausgewählte PDFs…');

    try {
      const payload = await buildGroundedPayload(questionText);
      setStatusNote('KI liest deine PDF-Stellen…');

      let data: PdfChatApiResponse | null = null;
      let lastErrMsg = '';
      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const res = await fetch('/api/pdf/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: questionText,
              docTitles: payload.docTitles,
              pages: payload.pages,
              extractedNotes: payload.extractedNotes,
              history: priorHistory,
            }),
          });

          const parsed = (await res.json().catch(() => ({}))) as PdfChatApiResponse;
          if (res.ok && parsed.answer) {
            data = parsed;
            break;
          }

          lastErrMsg = parsed.error || `Fehler (HTTP ${res.status})`;
          const retryable = res.status === 503 || res.status === 429 || res.status >= 500;
          if (retryable && attempt < maxAttempts) {
            const waitSec = attempt * 3;
            setStatusNote(`Server kurz ausgelastet – neuer Versuch in ${waitSec} Sek.…`);
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            continue;
          }
          break;
        } catch (err) {
          lastErrMsg = err instanceof Error ? err.message : 'Verbindungsfehler';
          if (attempt < maxAttempts) {
            const waitSec = attempt * 3;
            setStatusNote(`Verbindung kurz unterbrochen – neuer Versuch in ${waitSec} Sek.…`);
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            continue;
          }
        }
      }

      if (!data || !data.answer) {
        setBanner(lastErrMsg || 'PDF-Chat konnte gerade keine Antwort erzeugen.');
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content:
              lastErrMsg ||
              'Die KI konnte gerade nicht antworten. Bitte versuche es in wenigen Sekunden erneut.',
            grounded: false,
            ts: Date.now(),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: data!.answer!,
            sources: Array.isArray(data!.sources) ? data!.sources : [],
            grounded: data!.grounded !== false,
            ts: Date.now(),
          },
        ]);
      }
    } finally {
      setSending(false);
      setStatusNote('');
      textareaRef.current?.focus();
    }
  };

  const starterPrompts = useMemo(() => {
    const firstTitle = selectedDocs[0]?.title;
    if (!firstTitle) return [];
    return [
      `Fasse die wichtigsten Punkte aus „${firstTitle}“ zusammen.`,
      'Welche wichtigen Begriffe, Regeln oder Definitionen stehen in den ausgewählten PDFs?',
      'Stelle mir 3 Verständnisfragen basierend auf diesen PDFs (mit Lösungen).',
    ];
  }, [selectedDocs]);

  return (
    <div className="flex flex-col gap-3">
      {/* Collapsible PDF Sources Card */}
      <section className="box" style={{ marginBottom: 0 }}>
        <div className="box-hd" style={{ marginBottom: sourcesExpanded ? 10 : 0 }}>
          <button
            type="button"
            className="flex items-center gap-2 bg-transparent border-0 p-0 cursor-pointer text-left text-[var(--fg)] font-semibold text-sm"
            onClick={() => setSourcesExpanded((v) => !v)}
          >
            <BookOpen size={16} className="text-[var(--ac)] shrink-0" />
            <span>
              PDF-Quellen ({selectedDocs.length}/{libDocs.length} aktiv)
            </span>
            {sourcesExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          <div className="flex items-center gap-2">
            <label
              className="hifz-btn sm pri cursor-pointer"
              title="Ein oder mehrere PDFs direkt in den Chat laden"
            >
              <Upload size={14} />
              <span>{uploading ? 'Wird geladen…' : 'PDF hinzufügen'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  handleUploadPdfs(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {sourcesExpanded && (
          <div className="flex flex-col gap-2.5">
            {libDocs.length === 0 ? (
              <div className="text-sm text-[var(--mu)] py-2">
                Noch keine PDFs vorhanden. Lade oben ein oder mehrere PDFs hoch – die KI
                antwortet ausschließlich auf Basis deiner hochgeladenen Dokumente.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {libDocs.map((doc) => {
                    const active = selectedDocIds.includes(doc.id);
                    const stats = docTextStats(doc);
                    const isScan =
                      stats.totalPages > 0 &&
                      stats.textPages < Math.max(1, Math.floor(stats.totalPages * 0.4));
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDoc(doc.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                          active
                            ? 'bg-[color-mix(in_srgb,var(--ac)_14%,var(--card))] border-[var(--ac)] text-[var(--fg)]'
                            : 'bg-[var(--card)] border-[var(--bd)] text-[var(--mu)] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded ${
                            active
                              ? 'bg-[var(--ac)] text-white'
                              : 'border border-[var(--bd)] bg-transparent'
                          }`}
                        >
                          {active && <Check size={10} strokeWidth={3} />}
                        </span>
                        <FileText size={13} className="shrink-0 opacity-75" />
                        <span className="max-w-[180px] truncate">{doc.title}</span>
                        <span className="opacity-65">
                          ({stats.totalPages} S.{isScan ? ' · Scan' : ''})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--bd)]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      className="text-xs text-[var(--ac)] bg-transparent border-0 p-0 cursor-pointer hover:underline"
                      onClick={() =>
                        setSelectedDocIds(
                          selectedDocIds.length === libDocs.length
                            ? []
                            : libDocs.map((d) => d.id)
                        )
                      }
                    >
                      {selectedDocIds.length === libDocs.length
                        ? 'Auswahl aufheben'
                        : 'Alle PDFs auswählen'}
                    </button>
                    <span className="text-xs text-[var(--mu)]">·</span>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--mu)]">
                      <span>Seite fokussieren (optional):</span>
                      <input
                        type="text"
                        className="hifz-input"
                        style={{ width: 92, padding: '3px 8px', fontSize: 12, minHeight: 28 }}
                        placeholder="z. B. 5 oder 4-6"
                        value={pageFocus}
                        onChange={(e) => setPageFocus(e.target.value)}
                      />
                    </label>
                  </div>
                  {hasScannedSelected && (
                    <span className="text-xs text-[var(--mu)]">
                      Tipp bei gescannten PDFs: Seitenzahl angeben, damit die KI genau diese
                      Seiten als Bild liest.
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Main Chat Window */}
      <section
        className="box flex flex-col"
        style={{ marginBottom: 0, minHeight: 'min(62vh, 560px)' }}
      >
        <div className="box-hd">
          <span className="inline-flex items-center gap-2">
            <MessageSquareText size={16} className="text-[var(--ac)]" />
            <span>KI-Chat mit deinen PDFs</span>
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              className="hifz-btn sm ghost"
              disabled={sending}
              onClick={() => {
                setMessages([]);
                setStatusNote('');
              }}
            >
              <Trash2 size={13} />
              <span>Neuer Chat</span>
            </button>
          )}
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-3 py-2 pr-0.5 max-h-[54vh]">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3 gap-4">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[color-mix(in_srgb,var(--ac)_12%,var(--card))] text-[var(--ac)]">
                <MessageSquareText size={22} />
              </div>
              <div className="max-w-md">
                <div className="font-semibold text-base text-[var(--fg)] mb-1">
                  Stelle Fragen direkt an deine PDFs
                </div>
                <p className="text-sm text-[var(--mu)] m-0">
                  Die KI antwortet streng quellengetreu anhand der oben ausgewählten PDFs und
                  nennt immer Buchtitel und Seitenzahl. Du kannst auf Deutsch, Englisch oder
                  Arabisch fragen.
                </p>
              </div>

              {starterPrompts.length > 0 && (
                <div className="flex flex-col sm:flex-row flex-wrap gap-2 justify-center max-w-xl w-full mt-1">
                  {starterPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={sending}
                      onClick={() => handleSend(prompt)}
                      className="text-left text-xs px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-[var(--fg)] hover:border-[var(--ac)] transition cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const arabicHeavy =
                hasArabicScript(msg.content) &&
                (msg.content.match(/[\u0600-\u06FF]/g)?.length || 0) > msg.content.length * 0.45;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    dir={arabicHeavy ? 'rtl' : 'auto'}
                    className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? 'bg-[var(--ac)] text-white rounded-br-sm'
                        : 'bg-[var(--bg)] border border-[var(--bd)] text-[var(--fg)] rounded-bl-sm'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[88%]">
                      {msg.sources.map((src, i) => (
                        <span
                          key={`${src.docTitle}_${src.pageNumber}_${i}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[color-mix(in_srgb,var(--ac)_10%,var(--card))] text-[var(--ac)] border border-[color-mix(in_srgb,var(--ac)_25%,transparent)]"
                        >
                          <FileText size={11} />
                          <span className="max-w-[180px] truncate">{src.docTitle}</span>
                          <span>· S. {src.pageNumber}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {!isUser && msg.grounded === false && (!msg.sources || msg.sources.length === 0) && (
                    <div className="text-[11px] text-[var(--mu)] mt-1">
                      Nicht in den aktuell ausgewählten PDF-Auszügen gefunden.
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm bg-[var(--bg)] border border-[var(--bd)] text-[var(--mu)]">
                <Loader2 size={15} className="animate-spin text-[var(--ac)]" />
                <span>{statusNote || 'KI antwortet…'}</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Composer */}
        <form
          className="mt-2 pt-2.5 border-t border-[var(--bd)] flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            className="hifz-input flex-1 resize-none leading-snug"
            style={{ minHeight: 42, maxHeight: 120, padding: '10px 12px' }}
            placeholder={
              selectedDocs.length > 0
                ? 'Frage zu deinen PDFs stellen… (Enter zum Senden)'
                : 'Lade zuerst oben ein PDF hoch…'
            }
            disabled={sending || selectedDocs.length === 0}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <button
            type="submit"
            className="hifz-btn pri shrink-0"
            style={{ minHeight: 42, padding: '0 14px' }}
            disabled={sending || !draft.trim() || selectedDocs.length === 0}
            aria-label="Nachricht senden"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            <span className="hidden sm:inline">Senden</span>
          </button>
        </form>
      </section>
    </div>
  );
};
