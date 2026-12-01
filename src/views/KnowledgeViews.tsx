import React, { useMemo, useState } from 'react';
import {
  InlinePdfReaderModal,
  KnowledgeCitationList,
  KnowledgePdfEnricher,
} from '../components/KnowledgePdfEnricher';
import { useHifz } from '../context/HifzContext';
import {
  ADHKAR_LIST,
  NAWAWI_40,
  PROPHETS,
  SAHABA_LIST,
  SIRA_STAGES,
  STATUS_LABELS,
  TAJWID_VERSES,
} from '../data/staticContent';
import {
  findLocalPdfHits,
  getProphetKeywords,
  getSiraStageKeywords,
  matchKnowledgeEntries,
} from '../lib/pdfKnowledge';
import { getVerseOfDayKey, sura, today } from '../lib/quran';
import type { HifzStatus } from '../types/hifz';

export const TajwidView: React.FC = () => {
  const { quran, modules, updateModules, openInMushaf } = useHifz();
  const [quizMode, setQuizMode] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const tj = modules.tajwidState;

  const fest = TAJWID_VERSES.filter((v) => tj.st[v.id] === 'f').length;

  return (
    <div>
      <div className="cards">
        <div>
          <b>
            {fest}/{TAJWID_VERSES.length}
          </b>
          <span>Verse fest</span>
        </div>
        <div>
          <b>{tj.ppw}</b>
          <span>Wochenziel (Verse)</span>
        </div>
      </div>

      <div className="hifz-bar">
        <span className="mu">Wochenziel:</span>
        <input
          className="hifz-input hifz-num"
          type="number"
          min={1}
          max={20}
          value={tj.ppw}
          onChange={(e) =>
            updateModules((prev) => ({
              ...prev,
              tajwidState: { ...prev.tajwidState, ppw: Math.max(1, Number(e.target.value) || 3) },
            }))
          }
        />
        <button
          className={`hifz-btn sm ${quizMode ? 'pri' : ''}`}
          onClick={() => {
            setQuizMode((q) => !q);
            setRevealed(false);
          }}
        >
          {quizMode ? 'Listenansicht' : 'Abfrage-Modus'}
        </button>
      </div>

      {quizMode ? (
        (() => {
          const item = TAJWID_VERSES[tj.qIdx % TAJWID_VERSES.length];
          return (
            <div className="box">
              <div className="box-hd">
                <span>
                  {item.poem} · Vers {item.no}
                </span>
                <span>
                  {(tj.qIdx % TAJWID_VERSES.length) + 1}/{TAJWID_VERSES.length}
                </span>
              </div>
              <div className="mu" style={{ marginBottom: 8 }}>
                {item.de}
              </div>
              <div className={`ar-box ${revealed ? '' : 'hid'}`}>{item.ar}</div>
              {revealed && <div className="tr-line">{item.tr}</div>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                <button className="hifz-btn pri sm" onClick={() => setRevealed(true)}>
                  Aufdecken
                </button>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    setRevealed(false);
                    updateModules((prev) => ({
                      ...prev,
                      tajwidState: {
                        ...prev.tajwidState,
                        qIdx: (prev.tajwidState.qIdx + 1) % TAJWID_VERSES.length,
                      },
                    }));
                  }}
                >
                  Nächster Vers
                </button>
              </div>
            </div>
          );
        })()
      ) : (
        TAJWID_VERSES.map((v) => {
          const cur = (tj.st[v.id] || 'o') as HifzStatus;
          return (
            <div key={v.id} className="box">
              <div className="box-hd">
                <span>
                  {v.poem} · Vers {v.no}
                </span>
                <span>{STATUS_LABELS[cur]}</span>
              </div>
              <div className="ar-box">{v.ar}</div>
              <div className="tr-line">{v.tr}</div>
              <div style={{ marginBottom: 6 }}>{v.de}</div>
              <div className="mu" style={{ marginBottom: 4 }}>
                <b>Erklärung:</b> {v.exp}
              </div>
              <div className="mu" style={{ marginBottom: 8 }}>
                <b>Fachbegriff:</b> {v.terms}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {(['f', 'w', 'o'] as const).map((s) => (
                  <button
                    key={s}
                    className={`hifz-btn sm s${s} ${cur === s ? 'on' : ''}`}
                    onClick={() =>
                      updateModules((prev) => ({
                        ...prev,
                        tajwidState: {
                          ...prev.tajwidState,
                          st: { ...prev.tajwidState.st, [v.id]: s },
                        },
                      }))
                    }
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ))}
                {quran && quran.A[v.exVerse] && (
                  <button
                    className="hifz-btn sm"
                    onClick={() => openInMushaf(quran.A[v.exVerse].pg, v.exVerse)}
                  >
                    Quran-Beispiel öffnen
                  </button>
                )}
              </div>
              <textarea
                className="hifz-textarea"
                style={{ width: '100%', minHeight: 48 }}
                placeholder="Persönliche Tajwīd-Notiz…"
                value={tj.nt[v.id] || ''}
                onChange={(e) =>
                  updateModules((prev) => ({
                    ...prev,
                    tajwidState: {
                      ...prev.tajwidState,
                      nt: { ...prev.tajwidState.nt, [v.id]: e.target.value },
                    },
                  }))
                }
              />
            </div>
          );
        })
      )}
    </div>
  );
};

export const HadithView: React.FC = () => {
  const { modules, updateModules, libDocs, deleteKnowledgeEntry } = useHifz();
  const [search, setSearch] = useState('');
  const [quizMode, setQuizMode] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [readerState, setReaderState] = useState<{ docId: string; page: number } | null>(
    null
  );
  const hd = modules.hadithState;

  const hadithEntries = useMemo(
    () => (modules.knowledgeEntries || []).filter((e) => e.domain === 'hadith'),
    [modules.knowledgeEntries]
  );

  const hadithDocs = useMemo(
    () => libDocs.filter((d) => d.category === 'Hadith' || d.pages?.length > 0),
    [libDocs]
  );

  const matchedIds = useMemo(() => {
    const ids = new Set<string>();
    NAWAWI_40.forEach((h) => {
      const m = matchKnowledgeEntries(hadithEntries, 'hadith', [
        `hadith:${h.no}`,
        `nr. ${h.no}`,
        h.title,
      ]);
      m.forEach((x) => ids.add(x.id));
    });
    return ids;
  }, [hadithEntries]);

  const extraHadithEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hadithEntries.filter((e) => {
      if (matchedIds.has(e.id)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.contentDe.toLowerCase().includes(q) ||
        e.arabicQuote.includes(q) ||
        e.exactCitation.toLowerCase().includes(q)
      );
    });
  }, [hadithEntries, matchedIds, search]);

  const fest = NAWAWI_40.filter((h) => hd.st[h.no] === 'f').length;
  const list = NAWAWI_40.filter((h) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(h.no).includes(q) ||
      h.title.toLowerCase().includes(q) ||
      h.de.toLowerCase().includes(q) ||
      h.ar.includes(q)
    );
  });

  const readerDoc = readerState
    ? libDocs.find((d) => d.id === readerState.docId) || null
    : null;

  return (
    <div>
      <div className="cards">
        <div>
          <b>
            {fest}/{NAWAWI_40.length}
          </b>
          <span>40 Nawawī-Hadithe fest</span>
        </div>
        <div>
          <b>{hadithEntries.length}</b>
          <span>PDF-Quellen erkannt</span>
        </div>
        <div>
          <b>{hd.ppw}</b>
          <span>Wochenziel</span>
        </div>
      </div>

      <KnowledgePdfEnricher
        domain="hadith"
        onOpenPage={(docId, page) => setReaderState({ docId, page })}
      />

      <div className="hifz-bar">
        <input
          className="hifz-input"
          style={{ flex: 1, minWidth: 160 }}
          placeholder="Hadith suchen (Nummer, Titel, Text, PDF-Quelle)…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          className={`hifz-btn sm ${quizMode ? 'pri' : ''}`}
          onClick={() => {
            setQuizMode((q) => !q);
            setRevealed(false);
          }}
        >
          {quizMode ? 'Listenansicht' : 'Abfrage'}
        </button>
      </div>

      {extraHadithEntries.length > 0 && !quizMode && (
        <div style={{ marginBottom: 12 }}>
          <h3 className="hifz-h3">
            Weitere Hadithe & Erläuterungen aus deinen PDFs ({extraHadithEntries.length})
          </h3>
          <KnowledgeCitationList
            entries={extraHadithEntries}
            onOpenPage={(docId, page) => setReaderState({ docId, page })}
            onDeleteEntry={deleteKnowledgeEntry}
          />
        </div>
      )}

      {quizMode ? (
        (() => {
          const item = NAWAWI_40[hd.qIdx % NAWAWI_40.length];
          return (
            <div className="box">
              <div className="box-hd">
                <span>
                  Hadith Nr. {item.no}: {item.title}
                </span>
              </div>
              <div className="mu" style={{ marginBottom: 8 }}>
                {item.de}
              </div>
              <div className={`ar-box ${revealed ? '' : 'hid'}`}>{item.ar}</div>
              {revealed && <div className="tr-line">{item.tr}</div>}
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <button className="hifz-btn pri sm" onClick={() => setRevealed(true)}>
                  Aufdecken
                </button>
                <button
                  className="hifz-btn sm"
                  onClick={() => {
                    setRevealed(false);
                    updateModules((prev) => ({
                      ...prev,
                      hadithState: {
                        ...prev.hadithState,
                        qIdx: (prev.hadithState.qIdx + 1) % NAWAWI_40.length,
                      },
                    }));
                  }}
                >
                  Nächster Hadith
                </button>
              </div>
            </div>
          );
        })()
      ) : (
        list.map((h) => {
          const cur = (hd.st[h.no] || 'o') as HifzStatus;
          const aiMatches = matchKnowledgeEntries(hadithEntries, 'hadith', [
            `hadith:${h.no}`,
            `nr. ${h.no}`,
            h.title,
          ]);
          const localHits =
            h.no <= 5 && hadithDocs.some((d) => d.category === 'Hadith')
              ? findLocalPdfHits(
                  hadithDocs.filter((d) => d.category === 'Hadith'),
                  [h.title, h.ar.split(' ').slice(0, 3).join(' ')],
                  ['Hadith'],
                  2
                )
              : [];

          return (
            <div key={h.no} className="box">
              <div className="box-hd">
                <span>
                  Nr. {h.no}: {h.title}
                </span>
                <span>{h.grade}</span>
              </div>
              <div className="ar-box">{h.ar}</div>
              <div className="tr-line">{h.tr}</div>
              <div style={{ marginBottom: 6 }}>{h.de}</div>
              <div className="mu" style={{ marginBottom: 4 }}>
                <b>Quelle:</b> {h.source}
              </div>
              <div className="mu" style={{ marginBottom: 8 }}>
                <b>Erläuterung:</b> {h.exp}
              </div>

              <KnowledgeCitationList
                entries={aiMatches}
                localHits={localHits}
                onOpenPage={(docId, page) => setReaderState({ docId, page })}
                onDeleteEntry={deleteKnowledgeEntry}
              />

              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  flexWrap: 'wrap',
                  marginTop: 8,
                  marginBottom: 6,
                }}
              >
                {(['f', 'w', 'o'] as const).map((s) => (
                  <button
                    key={s}
                    className={`hifz-btn sm s${s} ${cur === s ? 'on' : ''}`}
                    onClick={() =>
                      updateModules((prev) => ({
                        ...prev,
                        hadithState: {
                          ...prev.hadithState,
                          st: { ...prev.hadithState.st, [h.no]: s },
                        },
                      }))
                    }
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
              <textarea
                className="hifz-textarea"
                style={{ width: '100%', minHeight: 44 }}
                placeholder="Notiz zu diesem Hadith…"
                value={hd.nt[h.no] || ''}
                onChange={(e) =>
                  updateModules((prev) => ({
                    ...prev,
                    hadithState: {
                      ...prev.hadithState,
                      nt: { ...prev.hadithState.nt, [h.no]: e.target.value },
                    },
                  }))
                }
              />
            </div>
          );
        })
      )}

      <InlinePdfReaderModal
        doc={readerDoc}
        page={readerState?.page || 1}
        onChangePage={(page) =>
          setReaderState((prev) => (prev ? { ...prev, page } : null))
        }
        onClose={() => setReaderState(null)}
      />
    </div>
  );
};

export const ProphetsView: React.FC = () => {
  const { quran, modules, updateModules, openInMushaf, libDocs, deleteKnowledgeEntry } =
    useHifz();
  const [search, setSearch] = useState('');
  const [readerState, setReaderState] = useState<{ docId: string; page: number } | null>(
    null
  );

  const prophetEntries = useMemo(
    () => (modules.knowledgeEntries || []).filter((e) => e.domain === 'prophets'),
    [modules.knowledgeEntries]
  );

  const prophetDocs = useMemo(
    () =>
      libDocs.filter(
        (d) =>
          d.category === 'Propheten' ||
          d.category === 'Sīra' ||
          d.category === 'Tafsīr'
      ),
    [libDocs]
  );

  const matchedIds = useMemo(() => {
    const ids = new Set<string>();
    PROPHETS.forEach((p) => {
      const m = matchKnowledgeEntries(prophetEntries, 'prophets', [
        p.name,
        ...getProphetKeywords(p.name),
      ]);
      m.forEach((x) => ids.add(x.id));
    });
    return ids;
  }, [prophetEntries]);

  const extraProphetEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prophetEntries.filter((e) => {
      if (matchedIds.has(e.id)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.contentDe.toLowerCase().includes(q) ||
        e.targetKey.toLowerCase().includes(q)
      );
    });
  }, [prophetEntries, matchedIds, search]);

  const list = PROPHETS.filter(
    (p) =>
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.era.toLowerCase().includes(search.toLowerCase()) ||
      p.lesson.toLowerCase().includes(search.toLowerCase())
  );

  const readerDoc = readerState
    ? libDocs.find((d) => d.id === readerState.docId) || null
    : null;

  return (
    <div>
      <KnowledgePdfEnricher
        domain="prophets"
        onOpenPage={(docId, page) => setReaderState({ docId, page })}
      />

      <div className="hifz-bar">
        <input
          className="hifz-input"
          style={{ flex: 1 }}
          placeholder="Prophet, Epoche, Lehre oder PDF-Kapitel suchen…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {extraProphetEntries.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <h3 className="hifz-h3">
            Weitere Abschnitte aus deinen Propheten-PDFs ({extraProphetEntries.length})
          </h3>
          <KnowledgeCitationList
            entries={extraProphetEntries}
            onOpenPage={(docId, page) => setReaderState({ docId, page })}
            onDeleteEntry={deleteKnowledgeEntry}
          />
        </div>
      )}

      {list.map((p) => {
        const keywords = getProphetKeywords(p.name);
        const aiMatches = matchKnowledgeEntries(prophetEntries, 'prophets', [
          p.name,
          ...keywords,
        ]);
        const localHits = prophetDocs.length
          ? findLocalPdfHits(prophetDocs, keywords, ['Propheten', 'Sīra'], 2)
          : [];

        return (
          <div key={p.name} className="box">
            <div className="box-hd">
              <span>{p.name}</span>
              <span>{p.era}</span>
            </div>
            <div className="mu">
              <b>Ort:</b> {p.place}
            </div>
            <div style={{ margin: '4px 0' }}>
              <b>Zentrale Lehre:</b> {p.lesson}
            </div>
            <div className="mu" style={{ marginBottom: 6 }}>
              <b>Quellen:</b> {p.source}
            </div>
            {quran && p.verses.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
                {p.verses.map((k) => {
                  const entry = quran.A[k];
                  if (!entry) return null;
                  return (
                    <button
                      key={k}
                      className="hifz-btn sm"
                      onClick={() => openInMushaf(entry.pg, k)}
                    >
                      {quran.S[sura(k) - 1]?.[1]} {k % 1000}
                    </button>
                  );
                })}
              </div>
            )}

            <KnowledgeCitationList
              entries={aiMatches}
              localHits={localHits}
              onOpenPage={(docId, page) => setReaderState({ docId, page })}
              onDeleteEntry={deleteKnowledgeEntry}
            />

            <textarea
              className="hifz-textarea"
              style={{ width: '100%', minHeight: 44, marginTop: 8 }}
              placeholder={`Notiz zu ${p.name}…`}
              value={modules.prophetNotes[p.name] || ''}
              onChange={(e) =>
                updateModules((prev) => ({
                  ...prev,
                  prophetNotes: { ...prev.prophetNotes, [p.name]: e.target.value },
                }))
              }
            />
          </div>
        );
      })}

      <InlinePdfReaderModal
        doc={readerDoc}
        page={readerState?.page || 1}
        onChangePage={(page) =>
          setReaderState((prev) => (prev ? { ...prev, page } : null))
        }
        onClose={() => setReaderState(null)}
      />
    </div>
  );
};

export const SiraView: React.FC = () => {
  const { modules, updateModules, libDocs, deleteKnowledgeEntry } = useHifz();
  const [search, setSearch] = useState('');
  const [readerState, setReaderState] = useState<{ docId: string; page: number } | null>(
    null
  );

  const siraEntries = useMemo(
    () => (modules.knowledgeEntries || []).filter((e) => e.domain === 'sira'),
    [modules.knowledgeEntries]
  );

  const siraDocs = useMemo(
    () => libDocs.filter((d) => d.category === 'Sīra'),
    [libDocs]
  );

  const matchedIds = useMemo(() => {
    const ids = new Set<string>();
    SIRA_STAGES.forEach((st) => {
      const m = matchKnowledgeEntries(siraEntries, 'sira', [
        st.stage,
        ...getSiraStageKeywords(st.stage),
      ]);
      m.forEach((x) => ids.add(x.id));
    });
    return ids;
  }, [siraEntries]);

  const extraSiraEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return siraEntries.filter((e) => {
      if (matchedIds.has(e.id)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.contentDe.toLowerCase().includes(q) ||
        e.targetKey.toLowerCase().includes(q)
      );
    });
  }, [siraEntries, matchedIds, search]);

  const filteredStages = SIRA_STAGES.filter(
    (st) =>
      !search.trim() ||
      st.stage.toLowerCase().includes(search.toLowerCase()) ||
      st.summary.toLowerCase().includes(search.toLowerCase()) ||
      st.place.toLowerCase().includes(search.toLowerCase())
  );

  const readerDoc = readerState
    ? libDocs.find((d) => d.id === readerState.docId) || null
    : null;

  return (
    <div>
      <div className="box">
        <div className="box-hd">
          <span>Sīra an-Nabawiyya – Lebensphasen des Propheten Muḥammad ﷺ</span>
        </div>
        <div className="mu">
          Chronologische Übersicht (u. a. nach ar-Raḥīq al-Makhtūm & authentischen
          Überlieferungen). Lade unten ein Sīra-PDF hoch, um Kapitel direkt hier mit
          genauer Seitenangabe zu lesen.
        </div>
      </div>

      <KnowledgePdfEnricher
        domain="sira"
        onOpenPage={(docId, page) => setReaderState({ docId, page })}
      />

      <div className="hifz-bar">
        <input
          className="hifz-input"
          style={{ flex: 1 }}
          placeholder="Lebensphase, Ereignis oder Sīra-PDF-Kapitel suchen…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {extraSiraEntries.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <h3 className="hifz-h3">
            Weitere Kapitel aus deinen Sīra-PDFs ({extraSiraEntries.length})
          </h3>
          <KnowledgeCitationList
            entries={extraSiraEntries}
            onOpenPage={(docId, page) => setReaderState({ docId, page })}
            onDeleteEntry={deleteKnowledgeEntry}
          />
        </div>
      )}

      {filteredStages.map((st) => {
        const keywords = getSiraStageKeywords(st.stage);
        const aiMatches = matchKnowledgeEntries(siraEntries, 'sira', [
          st.stage,
          ...keywords,
        ]);
        const localHits = siraDocs.length
          ? findLocalPdfHits(siraDocs, keywords, ['Sīra'], 2)
          : [];

        return (
          <div key={st.stage} className="box">
            <div className="box-hd">
              <span>{st.stage}</span>
              <span>{st.period}</span>
            </div>
            <div className="mu">
              <b>Ort:</b> {st.place}
            </div>
            <div style={{ margin: '4px 0' }}>{st.summary}</div>
            <div className="mu" style={{ marginBottom: 6 }}>
              <b>Referenz:</b> {st.ref}
            </div>

            <KnowledgeCitationList
              entries={aiMatches}
              localHits={localHits}
              onOpenPage={(docId, page) => setReaderState({ docId, page })}
              onDeleteEntry={deleteKnowledgeEntry}
            />

            <textarea
              className="hifz-textarea"
              style={{ width: '100%', minHeight: 44, marginTop: 8 }}
              placeholder="Persönliche Notiz zu dieser Phase…"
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

      <InlinePdfReaderModal
        doc={readerDoc}
        page={readerState?.page || 1}
        onChangePage={(page) =>
          setReaderState((prev) => (prev ? { ...prev, page } : null))
        }
        onClose={() => setReaderState(null)}
      />
    </div>
  );
};

export const SahabaView: React.FC = () => {
  const { modules, updateModules, libDocs, deleteKnowledgeEntry } = useHifz();
  const [search, setSearch] = useState('');
  const [readerState, setReaderState] = useState<{ docId: string; page: number } | null>(
    null
  );

  const sahabaEntries = useMemo(
    () => (modules.knowledgeEntries || []).filter((e) => e.domain === 'sahaba'),
    [modules.knowledgeEntries]
  );

  const sahabaDocs = useMemo(
    () =>
      libDocs.filter((d) => d.category === 'Ṣaḥāba' || d.category === 'Sīra'),
    [libDocs]
  );

  const matchedIds = useMemo(() => {
    const ids = new Set<string>();
    SAHABA_LIST.forEach((s) => {
      const m = matchKnowledgeEntries(sahabaEntries, 'sahaba', [
        s.name,
        s.arabicName,
        ...s.keywords,
      ]);
      m.forEach((x) => ids.add(x.id));
    });
    return ids;
  }, [sahabaEntries]);

  const extraSahabaEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sahabaEntries.filter((e) => {
      if (matchedIds.has(e.id)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.targetKey.toLowerCase().includes(q) ||
        e.contentDe.toLowerCase().includes(q)
      );
    });
  }, [sahabaEntries, matchedIds, search]);

  const filteredList = SAHABA_LIST.filter((s) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.arabicName.includes(q) ||
      s.title.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q) ||
      s.virtues.toLowerCase().includes(q)
    );
  });

  const readerDoc = readerState
    ? libDocs.find((d) => d.id === readerState.docId) || null
    : null;

  return (
    <div>
      <div className="box">
        <div className="box-hd">
          <span>Ṣaḥāba-Sīra – Biographien der Gefährten رضي الله عنهم</span>
          <span>{sahabaEntries.length} PDF-Abschnitte</span>
        </div>
        <div className="mu">
          Lies die Biographien der Gefährten des Propheten ﷺ. Lade ein Ṣaḥāba-PDF (z. B.
          Ṣuwar min Ḥayāt aṣ-Ṣaḥābah) hoch, damit die Inhalte automatisch erkannt,
          geordnet und mit exakter Quellen- und Seitenangabe zum Lesen eingefügt werden.
        </div>
      </div>

      <KnowledgePdfEnricher
        domain="sahaba"
        onOpenPage={(docId, page) => setReaderState({ docId, page })}
      />

      <div className="hifz-bar">
        <input
          className="hifz-input"
          style={{ flex: 1 }}
          placeholder="Ṣaḥābī / Ṣaḥābiyyah, Beiname oder PDF-Episode suchen…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {extraSahabaEntries.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <h3 className="hifz-h3">
            Weitere Ṣaḥāba & Biographien aus deinen PDFs ({extraSahabaEntries.length})
          </h3>
          <KnowledgeCitationList
            entries={extraSahabaEntries}
            onOpenPage={(docId, page) => setReaderState({ docId, page })}
            onDeleteEntry={deleteKnowledgeEntry}
          />
        </div>
      )}

      {filteredList.map((sh) => {
        const aiMatches = matchKnowledgeEntries(sahabaEntries, 'sahaba', [
          sh.name,
          sh.arabicName,
          ...sh.keywords,
        ]);
        const localHits = sahabaDocs.length
          ? findLocalPdfHits(sahabaDocs, sh.keywords, ['Ṣaḥāba', 'Sīra'], 2)
          : [];

        return (
          <div key={sh.name} className="box">
            <div className="box-hd">
              <span>{sh.name}</span>
              <span
                style={{
                  fontFamily: 'var(--af)',
                  fontSize: 17,
                  direction: 'rtl',
                }}
              >
                {sh.arabicName}
              </span>
            </div>
            <div className="mu" style={{ marginBottom: 4 }}>
              <b>{sh.title}</b> · {sh.era}
            </div>
            <div style={{ margin: '4px 0' }}>{sh.summary}</div>
            <div className="mu" style={{ marginBottom: 4 }}>
              <b>Tugenden:</b> {sh.virtues}
            </div>
            <div className="mu" style={{ marginBottom: 6 }}>
              <b>Quellen:</b> {sh.ref}
            </div>

            <KnowledgeCitationList
              entries={aiMatches}
              localHits={localHits}
              onOpenPage={(docId, page) => setReaderState({ docId, page })}
              onDeleteEntry={deleteKnowledgeEntry}
            />

            <textarea
              className="hifz-textarea"
              style={{ width: '100%', minHeight: 44, marginTop: 8 }}
              placeholder={`Notiz zu ${sh.name}…`}
              value={modules.sahabaNotes?.[sh.name] || ''}
              onChange={(e) =>
                updateModules((prev) => ({
                  ...prev,
                  sahabaNotes: {
                    ...(prev.sahabaNotes || {}),
                    [sh.name]: e.target.value,
                  },
                }))
              }
            />
          </div>
        );
      })}

      <InlinePdfReaderModal
        doc={readerDoc}
        page={readerState?.page || 1}
        onChangePage={(page) =>
          setReaderState((prev) => (prev ? { ...prev, page } : null))
        }
        onClose={() => setReaderState(null)}
      />
    </div>
  );
};

export const AdhkarView: React.FC = () => {
  const { quran, modules, updateModules, openInMushaf } = useHifz();
  const t = today();
  const counts =
    modules.adhkarState.date === t ? modules.adhkarState.counts || {} : {};
  const favs = modules.adhkarState.favVerses || [];

  const votdKey = quran ? getVerseOfDayKey(quran) : 1001;
  const votdText = quran ? (quran.A[votdKey]?.w || []).map((w) => w[0]).join(' ') : '';

  const incrementDhikr = (id: string) => {
    updateModules((prev) => {
      const baseCounts = prev.adhkarState.date === t ? prev.adhkarState.counts : {};
      return {
        ...prev,
        adhkarState: {
          ...prev.adhkarState,
          date: t,
          counts: { ...baseCounts, [id]: (baseCounts[id] || 0) + 1 },
        },
      };
    });
  };

  return (
    <div>
      {quran && (
        <div className="box">
          <div className="box-hd">
            <span>Vers des Tages</span>
            <span>
              {quran.S[sura(votdKey) - 1]?.[1]} · Āya {votdKey % 1000}
            </span>
          </div>
          <div className="ar-box">{votdText}</div>
          <div style={{ marginTop: 8 }}>
            <button
              className="hifz-btn sm pri"
              onClick={() => openInMushaf(quran.A[votdKey]?.pg || 1, votdKey)}
            >
              Im Mushaf öffnen
            </button>
          </div>
        </div>
      )}

      <h3 className="hifz-h3">Tägliche Adhkār ({t})</h3>
      {ADHKAR_LIST.map((d) => {
        const cur = counts[d.id] || 0;
        const done = cur >= d.target;
        return (
          <div key={d.id} className="box">
            <div className="box-hd">
              <span>{d.cat}</span>
              <span>
                {cur} / {d.target} {done ? '✓' : ''}
              </span>
            </div>
            <div className="ar-box">{d.ar}</div>
            <div className="tr-line">{d.tr}</div>
            <div style={{ marginBottom: 6 }}>{d.de}</div>
            <div className="mu" style={{ marginBottom: 8 }}>
              Quelle: {d.src}
            </div>
            <button
              className={`hifz-btn sm ${done ? 'sf-solid' : 'pri'}`}
              onClick={() => incrementDhikr(d.id)}
            >
              +1 zählen ({cur}/{d.target})
            </button>
          </div>
        );
      })}

      {quran && favs.length > 0 && (
        <>
          <h3 className="hifz-h3">Favoriten-Āyāt ({favs.length})</h3>
          <div className="box">
            {favs.map((k) => {
              const entry = quran.A[k];
              if (!entry) return null;
              return (
                <div key={k} className="rw" style={{ margin: '6px 0' }}>
                  <div style={{ flex: 1 }}>
                    <b>
                      {quran.S[sura(k) - 1]?.[1]} · Āya {k % 1000} (S. {entry.pg})
                    </b>
                  </div>
                  <button
                    className="hifz-btn sm"
                    onClick={() => openInMushaf(entry.pg, k)}
                  >
                    Öffnen
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
