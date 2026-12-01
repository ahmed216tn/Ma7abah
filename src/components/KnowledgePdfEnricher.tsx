import React, { useState } from 'react';
import { ChevronDown, ChevronUp, FileUp } from 'lucide-react';
import { useHifz } from '../context/HifzContext';
import { renderPdfPageToJpegBase64 } from '../lib/pdfClient';
import { formatCitation, type LocalPdfHit } from '../lib/pdfKnowledge';
import { today } from '../lib/quran';
import type { KnowledgeDomain, KnowledgePdfEntry, LibDoc } from '../types/hifz';
import { PdfPageCanvas } from './PdfPageCanvas';

interface DomainMeta {
  shortHeading: string;
  heading: string;
  category: string;
  logType: string;
  placeholder: string;
  helper: string;
}

const DOMAIN_META: Record<KnowledgeDomain, DomainMeta> = {
  tafsir: {
    shortHeading: 'Tafsīr-PDFs & Quellen',
    heading: 'Tafsīr-PDF erkennen & Verse mit Quellen ergänzen',
    category: 'Tafsīr',
    logType: 'Tafsīr-PDF',
    placeholder: 'Buchtitel (z. B. Tafsīr Ibn Kathīr, Tafsīr as-Saʿdī)',
    helper:
      'Erkennt besprochene Suren & Āyāt (auch aus arabischen Scans), ergänzt verständliche Erklärungen und zeigt exakt Buch & Seitenzahl als Quelle.',
  },
  hadith: {
    shortHeading: 'Hadith-PDFs & Quellen',
    heading: 'Hadith-PDF hochladen & mit exakter Quelle erkennen',
    category: 'Hadith',
    logType: 'Hadith-PDF',
    placeholder: 'Buchtitel (z. B. 40 Nawawī Sharḥ, Riyāḍ aṣ-Ṣāliḥīn)',
    helper:
      'Ordnet Erläuterungen automatisch passenden Hadithen zu oder übernimmt neue Hadithe direkt zum Lesen mit genauer Quellen- und Seitenangabe.',
  },
  prophets: {
    shortHeading: 'Propheten-PDFs & Quellen',
    heading: 'Prophetengeschichten-PDF hochladen & zum Lesen übernehmen',
    category: 'Propheten',
    logType: 'Propheten-PDF',
    placeholder: 'Buchtitel (z. B. Qiṣaṣ al-Anbiyāʾ – Ibn Kathīr)',
    helper:
      'Erkennt Abschnitte zu den Propheten (z. B. Ādam, Nūḥ, Ibrāhīm, Yūsuf, Mūsā) und fügt sie direkt lesbar mit exakter Seitenzahl ein.',
  },
  sira: {
    shortHeading: 'Sīra-PDFs & Quellen',
    heading: 'Sīra-PDF hochladen & direkt in den Lebensphasen lesen',
    category: 'Sīra',
    logType: 'Sīra-PDF',
    placeholder: 'Buchtitel (z. B. ar-Raḥīq al-Makhtūm / Der versiegelte Nektar)',
    helper:
      'Erkennt Kapitel & Ereignisse aus der Biographie des Propheten ﷺ und stellt sie geordnet mit exakter Quellen- und Seitenangabe zum Lesen bereit.',
  },
  sahaba: {
    shortHeading: 'Ṣaḥāba-PDFs & Quellen',
    heading: 'Ṣaḥāba-Sīra-PDF hochladen & Biographien direkt lesen',
    category: 'Ṣaḥāba',
    logType: 'Ṣaḥāba-PDF',
    placeholder: 'Buchtitel (z. B. Ṣuwar min Ḥayāt aṣ-Ṣaḥābah / Gefährten des Propheten)',
    helper:
      'Erkennt Biographien der Gefährten (Ṣaḥāba رضي الله عنهم) aus deinem PDF und bereitet sie direkt zum Lesen mit genauer Quellen- und Seitenangabe auf.',
  },
};

interface KnowledgePdfEnricherProps {
  domain: KnowledgeDomain;
  focusHint?: string;
  onOpenPage?: (docId: string, page: number) => void;
}

export const KnowledgePdfEnricher: React.FC<KnowledgePdfEnricherProps> = ({
  domain,
  focusHint,
  onOpenPage,
}) => {
  const { libDocs, addPdfToLibrary, addKnowledgeEntries, setBanner } = useHifz();
  const meta = DOMAIN_META[domain];

  const [expanded, setExpanded] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(5);
  const [useImages, setUseImages] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const sortedDocs = [...libDocs].sort((a, b) => {
    const aMatch = a.category === meta.category ? 0 : 1;
    const bMatch = b.category === meta.category ? 0 : 1;
    return aMatch - bMatch;
  });

  const matchingDocsCount = libDocs.filter((d) => d.category === meta.category).length;
  const activeDoc =
    sortedDocs.find((d) => d.id === selectedDocId) || sortedDocs[0] || null;
  const maxPages = activeDoc ? Math.max(1, activeDoc.pages?.length || activeDoc.pageCount || 1) : 1;
  const isOpen = expanded || uploading || analyzing || Boolean(statusMsg) || Boolean(errorMsg);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setExpanded(true);
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('PDF wird eingelesen und lokal gespeichert …');
    const title = uploadTitle.trim() || file.name.replace(/\.pdf$/i, '');
    const doc = await addPdfToLibrary(
      file,
      title,
      uploadAuthor.trim() || 'Nicht angegeben',
      meta.category,
      meta.logType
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
        `„${doc.title}“ (${total} Seiten) geladen. Lokale Quellentreffer sind sofort sichtbar – für KI-Zusammenfassung & Scan-OCR jetzt „Seiten erkennen“ tippen.`
      );
    } else {
      setStatusMsg('');
    }
  };

  const handleAnalyze = async () => {
    if (!activeDoc) return;
    const start = Math.max(1, Math.min(maxPages, Number(fromPage) || 1));
    const end = Math.max(start, Math.min(maxPages, Number(toPage) || start));
    const count = end - start + 1;
    if (count > 12) {
      setErrorMsg('Bitte maximal 12 Seiten pro Durchgang auswählen (z. B. 1–10).');
      return;
    }

    setExpanded(true);
    setAnalyzing(true);
    setErrorMsg('');
    setStatusMsg(`Bereite Seiten ${start}–${end} aus „${activeDoc.title}“ vor …`);

    try {
      const payloadPages: Array<{
        pageNumber: number;
        text?: string;
        imageBase64?: string;
        mimeType?: string;
      }> = [];

      for (let p = start; p <= end; p++) {
        const text = activeDoc.pages?.find((x) => x.p === p)?.text || '';
        const shouldSendImage = useImages || text.trim().length < 80;
        let imageBase64: string | undefined;
        if (shouldSendImage) {
          setStatusMsg(`Lese Seitenbild ${p} von ${end} (OCR) …`);
          const img = await renderPdfPageToJpegBase64(activeDoc.id, p, 1050);
          if (img) imageBase64 = img;
        }
        payloadPages.push({
          pageNumber: p,
          text,
          imageBase64,
          mimeType: imageBase64 ? 'image/jpeg' : undefined,
        });
      }

      setStatusMsg(`KI erkennt Inhalte & exakte Quellen für Seiten ${start}–${end} …`);
      const res = await fetch('/api/pdf/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain,
          bookTitle: activeDoc.title,
          bookAuthor: activeDoc.author || 'Nicht angegeben',
          pages: payloadPages,
          focusHint,
        }),
      });

      type RawKnowledgeEntry = {
        targetKey: string;
        title: string;
        contentDe: string;
        arabicQuote?: string;
        pageFrom?: number;
        pageTo?: number;
      };
      const rawText = await res.text();
      let data: { entries?: RawKnowledgeEntry[]; error?: string } = {};
      try {
        data = rawText
          ? (JSON.parse(rawText) as { entries?: RawKnowledgeEntry[]; error?: string })
          : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        throw new Error(data.error || `Serverfehler (${res.status}). Bitte kurz erneut versuchen.`);
      }

      const rawEntries = Array.isArray(data.entries) ? data.entries : [];
      if (!rawEntries.length) {
        setStatusMsg(
          `Auf den Seiten ${start}–${end} wurden keine passenden Abschnitte erkannt. Wähle ggf. den nächsten Seitenbereich.`
        );
      } else {
        const mapped: KnowledgePdfEntry[] = rawEntries.map(
          (
            item: {
              targetKey: string;
              title: string;
              contentDe: string;
              arabicQuote?: string;
              pageFrom?: number;
              pageTo?: number;
            },
            idx: number
          ) => {
            const pFrom = Math.max(start, Math.min(end, Number(item.pageFrom) || start));
            const pTo = Math.max(pFrom, Math.min(end, Number(item.pageTo) || pFrom));
            return {
              id: `kn_${domain}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
              domain,
              targetKey: (item.targetKey || item.title || 'Allgemein').trim(),
              title: (item.title || item.targetKey || activeDoc.title).trim(),
              contentDe: (item.contentDe || '').trim(),
              arabicQuote: (item.arabicQuote || '').trim(),
              docId: activeDoc.id,
              docTitle: activeDoc.title,
              docAuthor: activeDoc.author || 'Nicht angegeben',
              pageFrom: pFrom,
              pageTo: pTo,
              exactCitation: formatCitation(
                activeDoc.title,
                activeDoc.author || 'Nicht angegeben',
                pFrom,
                pTo
              ),
              createdAt: today(),
            };
          }
        );

        addKnowledgeEntries(mapped);
        const msg = `${mapped.length} Abschnitte aus „${activeDoc.title}“ (S. ${start}–${end}) mit exakter Quelle übernommen.`;
        setStatusMsg(msg);
        setBanner(msg);

        if (end < maxPages) {
          setFromPage(end + 1);
          setToPage(Math.min(maxPages, end + 5));
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erkennung fehlgeschlagen.'
      );
      setStatusMsg('');
    } finally {
      setAnalyzing(false);
    }
  };

  if (!isOpen) {
    return (
      <div
        className="box"
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <FileUp size={17} strokeWidth={1.85} style={{ color: 'var(--ac)', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{meta.shortHeading}</span>
            <span className="mu" style={{ marginLeft: 8 }}>
              {matchingDocsCount > 0
                ? `${matchingDocsCount} PDF${matchingDocsCount === 1 ? '' : 's'} verknüpft`
                : libDocs.length > 0
                  ? `${libDocs.length} PDF${libDocs.length === 1 ? '' : 's'} in Bibliothek`
                  : 'PDF hochladen & automatisch erkennen'}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="hifz-btn sm"
          onClick={() => setExpanded(true)}
        >
          <span>PDF hinzufügen / erkennen</span>
          <ChevronDown size={15} />
        </button>
      </div>
    );
  }

  return (
    <div className="box">
      <div className="box-hd">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <FileUp size={16} strokeWidth={1.85} style={{ color: 'var(--ac)' }} />
          {meta.heading}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeDoc && (
            <span className="mu">
              {activeDoc.pages?.length || activeDoc.pageCount || 0} Seiten
            </span>
          )}
          <button
            type="button"
            className="hifz-btn ghost sm"
            onClick={() => {
              setExpanded(false);
              setStatusMsg('');
              setErrorMsg('');
            }}
          >
            <span>Einklappen</span>
            <ChevronUp size={15} />
          </button>
        </div>
      </div>

      <div className="mu" style={{ marginBottom: 10 }}>
        {meta.helper}
      </div>

      {/* Upload a new PDF */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          className="hifz-input"
          style={{ flex: 2, minWidth: 150 }}
          placeholder={meta.placeholder}
          value={uploadTitle}
          onChange={(e) => setUploadTitle(e.target.value)}
        />
        <input
          className="hifz-input"
          style={{ flex: 1, minWidth: 110 }}
          placeholder="Autor (optional)"
          value={uploadAuthor}
          onChange={(e) => setUploadAuthor(e.target.value)}
        />
        <label className="hifz-btn sm pri" style={{ cursor: 'pointer' }}>
          {uploading ? 'Wird geladen…' : 'PDF hochladen'}
          <input
            type="file"
            accept="application/pdf,.pdf"
            style={{ display: 'none' }}
            disabled={uploading || analyzing}
            onChange={(e) => {
              handleUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {/* Select existing PDF & analyze page range */}
      {sortedDocs.length > 0 && activeDoc && (
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--bd)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="hifz-select"
              style={{ flex: 2, minWidth: 170 }}
              value={activeDoc.id}
              onChange={(e) => {
                const doc = sortedDocs.find((d) => d.id === e.target.value);
                setSelectedDocId(e.target.value);
                if (doc) {
                  const total = doc.pages?.length || doc.pageCount || 1;
                  setFromPage(1);
                  setToPage(Math.min(total, 5));
                }
              }}
            >
              {sortedDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.category} · {d.pages?.length || d.pageCount || 0} S.)
                </option>
              ))}
            </select>

            <span className="mu">Seiten:</span>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={maxPages}
              value={fromPage}
              onChange={(e) => setFromPage(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Von Seite"
            />
            <span className="mu">bis</span>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={maxPages}
              value={toPage}
              onChange={(e) => setToPage(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Bis Seite"
            />

            <button
              type="button"
              className="hifz-btn sm pri"
              disabled={analyzing || uploading}
              onClick={handleAnalyze}
            >
              {analyzing ? 'Erkenne PDF…' : 'Seiten erkennen & ergänzen'}
            </button>

            {onOpenPage && (
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => onOpenPage(activeDoc.id, fromPage)}
              >
                PDF lesen
              </button>
            )}
          </div>

          <label
            className="mu"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={useImages}
              onChange={(e) => setUseImages(e.target.checked)}
            />
            Seitenbilder für OCR mitsenden (empfohlen für arabische Bücher & Scans)
          </label>
        </div>
      )}

      {statusMsg && (
        <div style={{ marginTop: 10, fontSize: 13, color: 'var(--ac)', fontWeight: 500 }}>
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div style={{ marginTop: 10, fontSize: 13, color: 'var(--er)' }}>
          {errorMsg}
        </div>
      )}
    </div>
  );
};

interface KnowledgeCitationListProps {
  entries: KnowledgePdfEntry[];
  localHits?: LocalPdfHit[];
  onOpenPage: (docId: string, page: number) => void;
  onDeleteEntry?: (id: string) => void;
}

export const KnowledgeCitationList: React.FC<KnowledgeCitationListProps> = ({
  entries,
  localHits = [],
  onOpenPage,
  onDeleteEntry,
}) => {
  if (!entries.length && !localHits.length) return null;

  return (
    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {entries.map((e) => (
        <div key={e.id} className="box sub">
          <div className="box-hd" style={{ marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>{e.title}</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => onOpenPage(e.docId, e.pageFrom)}
              >
                Originalseite {e.pageFrom} lesen
              </button>
              {onDeleteEntry && (
                <button
                  type="button"
                  className="hifz-btn sm er-btn"
                  onClick={() => onDeleteEntry(e.id)}
                  title="Eintrag entfernen"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {e.arabicQuote && (
            <div
              className="ar-box"
              style={{ fontSize: 'calc(18px * var(--fs))', padding: '4px 0' }}
            >
              {e.arabicQuote}
            </div>
          )}

          <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {e.contentDe}
          </div>

          <div
            className="mu"
            style={{
              marginTop: 6,
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <b>Quelle:</b> <span>{e.exactCitation}</span>
          </div>
        </div>
      ))}

      {localHits.map((hit, idx) => (
        <div key={`${hit.doc.id}_${hit.page}_${idx}`} className="box sub">
          <div className="box-hd" style={{ marginBottom: 4 }}>
            <span>PDF-Fundstelle (lokal erkannt)</span>
            <button
              type="button"
              className="hifz-btn sm"
              onClick={() => onOpenPage(hit.doc.id, hit.page)}
            >
              Originalseite {hit.page} öffnen
            </button>
          </div>
          <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
            {hit.snippet}
          </div>
          <div className="mu" style={{ marginTop: 6, fontSize: 12.5 }}>
            <b>Quelle:</b> {hit.citation}
          </div>
        </div>
      ))}
    </div>
  );
};

interface InlinePdfReaderModalProps {
  doc: LibDoc | null;
  page: number;
  onChangePage: (page: number) => void;
  onClose: () => void;
}

export const InlinePdfReaderModal: React.FC<InlinePdfReaderModalProps> = ({
  doc,
  page,
  onChangePage,
  onClose,
}) => {
  const [mode, setMode] = useState<'img' | 'text'>('img');
  if (!doc) return null;

  const totalPages = Math.max(1, doc.pages?.length || doc.pageCount || 1);
  const clamped = Math.max(1, Math.min(totalPages, page));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${doc.title} Seite ${clamped}`}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.52)',
        backdropFilter: 'blur(3px)',
        zIndex: 75,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
      onClick={onClose}
    >
      <div
        className="box"
        style={{
          maxWidth: 780,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          margin: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="box-hd">
          <span>
            {doc.title}
            {doc.author && doc.author !== 'Nicht angegeben' ? ` · ${doc.author}` : ''} ·
            Seite {clamped} / {totalPages}
          </span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`hifz-btn sm ${mode === 'img' ? 'pri' : ''}`}
              onClick={() => setMode('img')}
            >
              Seitenbild
            </button>
            <button
              type="button"
              className={`hifz-btn sm ${mode === 'text' ? 'pri' : ''}`}
              onClick={() => setMode('text')}
            >
              Text
            </button>
            <button type="button" className="hifz-btn sm" onClick={onClose}>
              Schließen
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10 }}>
          <button
            type="button"
            className="hifz-btn sm"
            disabled={clamped <= 1}
            onClick={() => onChangePage(Math.max(1, clamped - 1))}
          >
            Zurück
          </button>
          <input
            className="hifz-input hifz-num"
            type="number"
            min={1}
            max={totalPages}
            value={clamped}
            onChange={(e) =>
              onChangePage(Math.max(1, Math.min(totalPages, Number(e.target.value) || 1)))
            }
          />
          <button
            type="button"
            className="hifz-btn sm"
            disabled={clamped >= totalPages}
            onClick={() => onChangePage(Math.min(totalPages, clamped + 1))}
          >
            Weiter
          </button>
        </div>

        {mode === 'img' ? (
          <PdfPageCanvas docId={doc.id} page={clamped} />
        ) : (
          <div
            style={{
              whiteSpace: 'pre-wrap',
              fontSize: 14,
              lineHeight: 1.65,
              padding: 12,
              border: '1px solid var(--bd)',
              borderRadius: 10,
            }}
          >
            {doc.pages?.find((p) => p.p === clamped)?.text ||
              'Kein extrahierter Text auf dieser Seite (bitte „Seitenbild“ wählen).'}
          </div>
        )}
      </div>
    </div>
  );
};
