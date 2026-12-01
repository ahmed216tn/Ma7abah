import React, { useMemo, useState } from 'react';
import { PdfPageCanvas } from '../components/PdfPageCanvas';
import { useHifz } from '../context/HifzContext';
import { LIB_CATS } from '../data/staticContent';

export const LibraryView: React.FC = () => {
  const {
    libDocs,
    addPdfToLibrary,
    deletePdfDoc,
    toggleDocBookmark,
    updateModules,
    setView,
  } = useHifz();

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState(LIB_CATS[6]);
  const [uploading, setUploading] = useState(false);

  const [filterCat, setFilterCat] = useState('Alle');
  const [search, setSearch] = useState('');

  const [openDocId, setOpenDocId] = useState('');
  const [openPage, setOpenPage] = useState(1);
  const [viewMode, setViewMode] = useState<'img' | 'text'>('img');

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    const doc = await addPdfToLibrary(
      file,
      title.trim() || file.name.replace(/\.pdf$/i, ''),
      author.trim() || 'Nicht angegeben',
      category,
      'Bibliothek'
    );
    setUploading(false);
    if (doc) {
      setTitle('');
      setAuthor('');
      setOpenDocId(doc.id);
      setOpenPage(1);
    }
  };

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libDocs.filter((d) => {
      if (filterCat !== 'Alle' && d.category !== filterCat) return false;
      if (!q) return true;
      if (
        d.title.toLowerCase().includes(q) ||
        d.author.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      ) {
        return true;
      }
      return (d.pages || []).some((p) => (p.text || '').toLowerCase().includes(q));
    });
  }, [libDocs, filterCat, search]);

  const activeDoc = libDocs.find((d) => d.id === openDocId) || null;
  const activeTotal = activeDoc
    ? Math.max(1, activeDoc.pages?.length || activeDoc.pageCount || 1)
    : 1;

  return (
    <div>
      <div className="box">
        <div className="box-hd">
          <span>Neues Buch / PDF zur Bibliothek hinzufügen</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="hifz-input"
            style={{ flex: 1, minWidth: 150 }}
            placeholder="Buchtitel"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="hifz-input"
            style={{ flex: 1, minWidth: 130 }}
            placeholder="Autor (optional)"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
          />
          <select
            className="hifz-select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {LIB_CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="hifz-btn pri sm" style={{ cursor: 'pointer' }}>
            {uploading ? 'Wird gelesen…' : 'PDF hochladen'}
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
      </div>

      <div className="hifz-bar">
        <select
          className="hifz-select"
          style={{ maxWidth: 200 }}
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
        >
          <option value="Alle">Alle Kategorien ({libDocs.length})</option>
          {LIB_CATS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          className="hifz-input"
          style={{ flex: 1, minWidth: 160 }}
          placeholder="Volltextsuche in Büchern…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {activeDoc && (
        <div className="box">
          <div className="box-hd">
            <span>
              {activeDoc.title} · Seite {openPage}/{activeTotal}
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                className="hifz-btn sm"
                onClick={() => toggleDocBookmark(activeDoc.id, openPage)}
              >
                {(activeDoc.bookmarks || []).includes(openPage)
                  ? '★ Lesezeichen'
                  : '☆ Lesezeichen'}
              </button>
              <button
                className="hifz-btn sm pri"
                onClick={() => {
                  updateModules((prev) => ({
                    ...prev,
                    arabicState: {
                      ...prev.arabicState,
                      course: {
                        docId: activeDoc.id,
                        page: openPage,
                        mode: 'img',
                        lessons: prev.arabicState.course?.lessons || [],
                        vocab: prev.arabicState.course?.vocab || [],
                      },
                    },
                  }));
                  setView('a');
                }}
              >
                In Arabisch KI-Lernen öffnen
              </button>
              <button
                className="hifz-btn sm"
                onClick={() => {
                  try {
                    sessionStorage.setItem('mahabba_pdf_chat_focus_doc', activeDoc.id);
                  } catch {
                    /* ignore */
                  }
                  setView('chat');
                }}
              >
                Im PDF-Chat fragen
              </button>
              <button className="hifz-btn sm" onClick={() => setOpenDocId('')}>
                Schließen
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <button
              className="hifz-btn sm"
              disabled={openPage <= 1}
              onClick={() => setOpenPage((p) => Math.max(1, p - 1))}
            >
              Zurück
            </button>
            <input
              className="hifz-input hifz-num"
              type="number"
              min={1}
              max={activeTotal}
              value={openPage}
              onChange={(e) =>
                setOpenPage(Math.max(1, Math.min(activeTotal, Number(e.target.value) || 1)))
              }
            />
            <button
              className="hifz-btn sm"
              disabled={openPage >= activeTotal}
              onClick={() => setOpenPage((p) => Math.min(activeTotal, p + 1))}
            >
              Weiter
            </button>
            {(activeDoc.bookmarks || []).map((bm) => (
              <button
                key={bm}
                className="hifz-btn sm"
                onClick={() => setOpenPage(bm)}
              >
                ★ S. {bm}
              </button>
            ))}
          </div>

          {viewMode === 'img' ? (
            <PdfPageCanvas docId={activeDoc.id} page={openPage} />
          ) : (
            <div style={{ whiteSpace: 'pre-wrap', maxHeight: 380, overflow: 'auto' }}>
              {activeDoc.pages?.find((p) => p.p === openPage)?.text ||
                'Kein eingebetteter Text auf dieser Seite.'}
            </div>
          )}
        </div>
      )}

      <div className="box">
        <div className="box-hd">
          <span>Gespeicherte PDF-Dokumente ({filteredDocs.length})</span>
        </div>
        {!filteredDocs.length ? (
          <div className="mu">Keine PDF-Bücher gefunden. Lade oben dein erstes PDF hoch.</div>
        ) : (
          filteredDocs.map((d) => (
            <div key={d.id} className="box sub">
              <div className="box-hd">
                <span>
                  {d.title} · {d.category}
                </span>
                <span>{d.pages?.length || d.pageCount || 0} Seiten</span>
              </div>
              <div className="mu" style={{ marginBottom: 6 }}>
                Autor: {d.author} · Datei: {d.fileName}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className="hifz-btn sm pri"
                  onClick={() => {
                    setOpenDocId(d.id);
                    setOpenPage(1);
                  }}
                >
                  Lesen
                </button>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    updateModules((prev) => ({
                      ...prev,
                      arabicState: {
                        ...prev.arabicState,
                        course: {
                          docId: d.id,
                          page: 1,
                          mode: 'img',
                          lessons: prev.arabicState.course?.lessons || [],
                          vocab: prev.arabicState.course?.vocab || [],
                        },
                      },
                    }));
                    setView('a');
                  }}
                >
                  In Arabisch KI-Lernen öffnen
                </button>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    try {
                      sessionStorage.setItem('mahabba_pdf_chat_focus_doc', d.id);
                    } catch {
                      /* ignore */
                    }
                    setView('chat');
                  }}
                >
                  Im PDF-Chat fragen
                </button>
                <button
                  className="hifz-btn sm er-btn"
                  onClick={() => {
                    if (openDocId === d.id) setOpenDocId('');
                    deletePdfDoc(d.id);
                  }}
                >
                  Löschen
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
