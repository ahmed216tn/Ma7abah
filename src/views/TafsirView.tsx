import React, { useEffect, useState } from 'react';
import {
  KnowledgeCitationList,
  KnowledgePdfEnricher,
} from '../components/KnowledgePdfEnricher';
import { PdfPageCanvas } from '../components/PdfPageCanvas';
import { useHifz } from '../context/HifzContext';
import { docHitsForVerse, kk, sura } from '../lib/quran';
import type { LibDoc, VerseApiResponse } from '../types/hifz';

export const TafsirView: React.FC = () => {
  const {
    quran,
    tafsirVerse,
    setTafsirVerse,
    openInMushaf,
    libDocs,
    addPdfToLibrary,
    deletePdfDoc,
    mapVerseToPdfPage,
    unmapVerseFromPdfPage,
    modules,
    updateModules,
    effNt,
    setNote,
    fetchVerseInfo,
    deleteKnowledgeEntry,
  } = useHifz();

  const [col1Id, setCol1Id] = useState('');
  const [col2Id, setCol2Id] = useState('');
  const [viewDocId, setViewDocId] = useState('');
  const [viewPage, setViewPage] = useState(1);
  const [viewMode, setViewMode] = useState<'img' | 'text'>('img');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [uploading, setUploading] = useState(false);
  const [verseInfo, setVerseInfo] = useState<VerseApiResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchVerseInfo(tafsirVerse).then((d) => {
      if (active) setVerseInfo(d);
    });
    return () => {
      active = false;
    };
  }, [tafsirVerse, fetchVerseInfo]);

  if (!quran) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const s = sura(tafsirVerse);
  const a = tafsirVerse % 1000;
  const suraAyat = quran.SA[s] || [];
  const tafsirDocs = libDocs.filter((d) => d.category === 'Tafsīr' || libDocs.length > 0);
  const doc1 = tafsirDocs.find((d) => d.id === col1Id) || tafsirDocs[0] || null;
  const doc2 =
    tafsirDocs.find((d) => d.id === col2Id) ||
    tafsirDocs.find((d) => d.id !== doc1?.id) ||
    null;

  const activeViewDoc = libDocs.find((d) => d.id === viewDocId) || null;
  const verseKey = kk(tafsirVerse);
  const isMarked = Boolean(modules.tafsirMarks[verseKey]);
  const arText = (quran.A[tafsirVerse]?.w || []).map((w) => w[0]).join(' ');
  const transText = (verseInfo?.translations?.[0]?.text || '').replace(/<[^>]+>/g, '');
  const suraName = quran.S[s - 1]?.[1] || `Sūra ${s}`;

  const tafsirEntriesAll = (modules.knowledgeEntries || []).filter(
    (e) => e.domain === 'tafsir'
  );
  const matchingTafsirEntries = tafsirEntriesAll.filter((e) => {
    const tk = e.targetKey.trim().toLowerCase();
    return (
      tk === verseKey ||
      tk === `${s}:allgemein` ||
      tk.startsWith(`${verseKey} `) ||
      tk.includes(verseKey)
    );
  });

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    const title = uploadTitle.trim() || file.name.replace(/\.pdf$/i, '');
    const doc = await addPdfToLibrary(
      file,
      title,
      uploadAuthor.trim() || 'Nicht angegeben',
      'Tafsīr',
      'Tafsīr-PDF'
    );
    setUploading(false);
    if (doc) {
      setUploadTitle('');
      setUploadAuthor('');
      if (!col1Id) setCol1Id(doc.id);
      else if (!col2Id) setCol2Id(doc.id);
    }
  };

  const renderDocColumn = (label: string, doc: LibDoc | null) => {
    if (!doc) {
      return (
        <div className="box" style={{ margin: 0 }}>
          <div className="box-hd">
            <span>{label}</span>
          </div>
          <div className="mu">Kein Tafsīr-Werk ausgewählt.</div>
        </div>
      );
    }
    const hits = docHitsForVerse(quran, doc, tafsirVerse, true);
    const mappedPages = (doc.map && doc.map[verseKey]) || [];
    return (
      <div className="box" style={{ margin: 0 }}>
        <div className="box-hd">
          <span>
            {label}: {doc.title}
          </span>
          <span>{hits.length} Treffer</span>
        </div>
        {mappedPages.length > 0 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
            <span className="mu">Zugeordnet:</span>
            {mappedPages.map((pg) => (
              <span key={pg} style={{ display: 'inline-flex', gap: 2 }}>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    setViewDocId(doc.id);
                    setViewPage(pg);
                  }}
                >
                  S. {pg}
                </button>
                <button
                  className="hifz-btn sm er-btn"
                  onClick={() => unmapVerseFromPdfPage(doc.id, verseKey, pg)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {!hits.length ? (
          <div className="mu">
            Kein automatischer Treffer für {verseKey}. Du kannst unten im Seitenleser jede
            Seite manuell diesem Vers zuordnen.
          </div>
        ) : (
          hits.slice(0, 4).map((h, i) => (
            <div key={i} className="box sub">
              <div className="box-hd">
                <span>Seite {h.page}</span>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    setViewDocId(doc.id);
                    setViewPage(h.page);
                  }}
                >
                  Seite öffnen
                </button>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>
                {h.txt.slice(0, 420)}
                {h.txt.length > 420 ? '…' : ''}
              </div>
            </div>
          ))
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="hifz-bar">
        <select
          className="hifz-select"
          value={s}
          onChange={(e) => {
            const ns = Number(e.target.value);
            const first = quran.SA[ns]?.[0];
            if (first) setTafsirVerse(first);
          }}
        >
          {quran.S.map((meta) => (
            <option key={meta[0]} value={meta[0]}>
              {meta[0]}. {meta[1]} · {meta[2]}
            </option>
          ))}
        </select>

        <select
          className="hifz-select"
          style={{ maxWidth: 130 }}
          value={a}
          onChange={(e) => setTafsirVerse(s * 1000 + Number(e.target.value))}
        >
          {suraAyat.map((k) => (
            <option key={k} value={k % 1000}>
              Āya {k % 1000}
            </option>
          ))}
        </select>

        <button
          className="hifz-btn sm"
          onClick={() =>
            openInMushaf(quran.A[tafsirVerse]?.pg || 1, tafsirVerse)
          }
        >
          Im Mushaf öffnen
        </button>

        <button
          className={`hifz-btn sm ${isMarked ? 'pri' : ''}`}
          onClick={() =>
            updateModules((prev) => ({
              ...prev,
              tafsirMarks: { ...prev.tafsirMarks, [verseKey]: !isMarked },
            }))
          }
        >
          {isMarked ? '✓ Erklärung studiert' : 'Als studiert markieren'}
        </button>
      </div>

      <div className="box">
        <div className="box-hd">
          <span>
            {quran.S[s - 1]?.[1]} · Āya {a} (Seite {quran.A[tafsirVerse]?.pg || 1})
          </span>
        </div>
        <div className="ar-box">{arText}</div>
        {transText && <div className="mu" style={{ marginTop: 6 }}>{transText}</div>}

        {matchingTafsirEntries.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Aus deinen Tafsīr-PDFs erkannt ({matchingTafsirEntries.length}):
            </div>
            <KnowledgeCitationList
              entries={matchingTafsirEntries}
              onOpenPage={(docId, page) => {
                setViewDocId(docId);
                setViewPage(page);
              }}
              onDeleteEntry={deleteKnowledgeEntry}
            />
          </div>
        )}
      </div>

      {/* AI Knowledge PDF Enricher for Tafsir */}
      <KnowledgePdfEnricher
        domain="tafsir"
        focusHint={`${suraName} ${verseKey}`}
        onOpenPage={(docId, page) => {
          setViewDocId(docId);
          setViewPage(page);
        }}
      />

      {/* Upload & Manage Tafsir PDFs */}
      <div className="box">
        <div className="box-hd">
          <span>Tafsīr-PDFs hochladen & vergleichen</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="hifz-input"
            style={{ flex: 1, minWidth: 140 }}
            placeholder="Titel (z. B. Tafsīr Ibn Kathīr)"
            value={uploadTitle}
            onChange={(e) => setUploadTitle(e.target.value)}
          />
          <input
            className="hifz-input"
            style={{ flex: 1, minWidth: 120 }}
            placeholder="Autor (optional)"
            value={uploadAuthor}
            onChange={(e) => setUploadAuthor(e.target.value)}
          />
          <label className="hifz-btn sm pri" style={{ cursor: 'pointer' }}>
            {uploading ? 'Wird geladen…' : 'Tafsīr-PDF wählen'}
            <input
              type="file"
              accept="application/pdf,.pdf"
              style={{ display: 'none' }}
              disabled={uploading}
              onChange={(e) => {
                handleUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {tafsirDocs.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {tafsirDocs.map((d) => (
              <div key={d.id} className="rw" style={{ margin: '5px 0' }}>
                <div style={{ flex: 1 }}>
                  <b>{d.title}</b>{' '}
                  <span className="mu">({d.pages?.length || d.pageCount || 0} S.)</span>
                </div>
                <button
                  className={`hifz-btn sm ${doc1?.id === d.id ? 'pri' : ''}`}
                  onClick={() => setCol1Id(d.id)}
                >
                  Spalte 1
                </button>
                <button
                  className={`hifz-btn sm ${doc2?.id === d.id ? 'pri' : ''}`}
                  onClick={() => setCol2Id(d.id)}
                >
                  Spalte 2
                </button>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    setViewDocId(d.id);
                    setViewPage(1);
                  }}
                >
                  Lesen
                </button>
                <button
                  className="hifz-btn sm er-btn"
                  onClick={() => deletePdfDoc(d.id)}
                >
                  Löschen
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="cmp-grid">
        {renderDocColumn('Spalte 1', doc1)}
        {renderDocColumn('Spalte 2', doc2)}
      </div>

      {/* Inline PDF Page Viewer & Manual Mapping */}
      {activeViewDoc && (
        <div className="box" style={{ marginTop: 10 }}>
          <div className="box-hd">
            <span>
              {activeViewDoc.title} · Seite {viewPage} /{' '}
              {activeViewDoc.pages?.length || activeViewDoc.pageCount || 1}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`hifz-btn sm ${viewMode === 'img' ? 'pri' : ''}`}
                onClick={() => setViewMode('img')}
              >
                Seitenbild
              </button>
              <button
                className={`hifz-btn sm ${viewMode === 'text' ? 'pri' : ''}`}
                onClick={() => setViewMode('text')}
              >
                Text
              </button>
              <button
                className="hifz-btn sm pri"
                onClick={() => mapVerseToPdfPage(activeViewDoc.id, verseKey, viewPage)}
              >
                Seite zu {verseKey} zuordnen
              </button>
              <button className="hifz-btn sm" onClick={() => setViewDocId('')}>
                Schließen
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <button
              className="hifz-btn sm"
              disabled={viewPage <= 1}
              onClick={() => setViewPage((p) => Math.max(1, p - 1))}
            >
              Zurück
            </button>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={activeViewDoc.pages?.length || activeViewDoc.pageCount || 1}
              value={viewPage}
              onChange={(e) => setViewPage(Math.max(1, Number(e.target.value) || 1))}
            />
            <button
              className="hifz-btn sm"
              onClick={() =>
                setViewPage((p) =>
                  Math.min(activeViewDoc.pages?.length || activeViewDoc.pageCount || 1, p + 1)
                )
              }
            >
              Weiter
            </button>
          </div>

          {viewMode === 'img' ? (
            <PdfPageCanvas docId={activeViewDoc.id} page={viewPage} />
          ) : (
            <div style={{ whiteSpace: 'pre-wrap', maxHeight: 360, overflow: 'auto' }}>
              {activeViewDoc.pages?.find((p) => p.p === viewPage)?.text ||
                'Kein Text auf dieser Seite.'}
            </div>
          )}
        </div>
      )}

      {/* Personal Tafsir Note */}
      <div className="box">
        <div className="box-hd">
          <span>Persönliche Tafsīr-Notiz zu {verseKey}</span>
        </div>
        <textarea
          className="hifz-textarea"
          style={{ width: '100%', minHeight: 74 }}
          placeholder="Eigene Notizen zur Auslegung dieser Āya …"
          value={effNt[`tafsir:${verseKey}`] || ''}
          onChange={(e) => setNote(`tafsir:${verseKey}`, e.target.value)}
        />
      </div>
    </div>
  );
};
