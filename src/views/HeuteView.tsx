import React from 'react';
import { ViennaPrayerStrip } from '../components/ViennaPrayerStrip';
import { useHifz } from '../context/HifzContext';
import { NAWAWI_40, STATUS_LABELS, TAJWID_VERSES } from '../data/staticContent';
import { jz, sura, today } from '../lib/quran';

export const HeuteView: React.FC = () => {
  const {
    quran,
    effPlan,
    modules,
    pdfVocabCards,
    calcTargetStats,
    calcStreak,
    getMurajaaSchedule,
    openInMushaf,
    openInAbfrage,
    completeNewHifzPage,
    completeMurajaaPage,
    setView,
  } = useHifz();

  if (!quran) {
    return (
      <div className="box">
        <div className="mu">Mushaf-Daten werden geladen…</div>
      </div>
    );
  }

  const ts = calcTargetStats();
  const sched = getMurajaaSchedule();
  const dueRev = [...sched.overdue, ...sched.due];
  const streak = calcStreak();
  const newQ = effPlan.weeklyQueue || [];
  const t = today();
  const doneNew = effPlan.doneToday?.date === t ? effPlan.doneToday.newPages.length : 0;
  const doneRev = effPlan.doneToday?.date === t ? effPlan.doneToday.revPages.length : 0;
  const weeklyGoal = effPlan.tracks.reduce((a, b) => a + (+b.pagesPerWeek || 0), 0);
  const estMin = Math.min(180, newQ.slice(0, 2).length * 20 + dueRev.slice(0, 8).length * 4);
  const tjOpen = TAJWID_VERSES.filter((v) => (modules.tajwidState.st[v.id] || 'o') !== 'f').length;
  const hdOpen = NAWAWI_40.filter((h) => (modules.hadithState.st[h.no] || 'o') !== 'f').length;
  const duePdfVocab = pdfVocabCards.filter((v) => !v.nextDue || v.nextDue <= t).length;

  const pageLabel = (pg: number) => {
    const ks = quran.PA[pg] || [];
    const s = ks.length ? quran.S[sura(ks[0]) - 1]?.[1] : '';
    return `Seite ${pg} (${s} · Juzʾ ${jz(pg, quran.Z) + 1})`;
  };

  return (
    <div>
      {/* Live Vienna Prayer Time, Austria Clock & Hijri Date */}
      <ViennaPrayerStrip onOpenFull={() => setView('pt')} />

      {/* 4 Primary KPIs */}
      <div className="cards">
        <div>
          <b>{ts.learnedPages}/604</b>
          <span>Seiten gelernt</span>
        </div>
        <div>
          <b>{streak}</b>
          <span>Tage in Folge</span>
        </div>
        <div>
          <b>
            {dueRev.length}
            {sched.overdue.length ? ` (${sched.overdue.length} überf.)` : ''}
          </b>
          <span>Murājaʿa fällig</span>
        </div>
        <div>
          <b>~{estMin} Min</b>
          <span>Geschätzt heute</span>
        </div>
      </div>

      {/* Quiet Secondary Metadata Strip */}
      <div className="hifz-meta-strip">
        <span>
          Wochenziel: {doneNew}/{weeklyGoal} neu
        </span>
        <span>·</span>
        <span>Tajwīd: {tjOpen} offen</span>
        <span>·</span>
        <span>Hadith: {hdOpen} offen</span>
        <span>·</span>
        <span>Arabisch: {modules.arabicState.level || 'Grundstufe'}</span>
        <span>·</span>
        <button
          type="button"
          className="hifz-meta-link"
          onClick={() => setView('a')}
          title="Zu PDF-Vokabeln & Flashcards wechseln"
        >
          PDF-Karten: {duePdfVocab} fällig ({pdfVocabCards.length})
        </button>
      </div>

      <div className="box">
        <div className="box-hd">
          <span>Zieldatum & Tempo</span>
          <span>
            {effPlan.targetDate ? `Ziel: ${effPlan.targetDate}` : 'Kein Zieldatum'}
          </span>
        </div>
        {!ts.hasTarget ? (
          <div className="mu">
            Du kannst im Bereich „Plan“ ein Zieldatum festlegen, um dein erforderliches Wochen-
            und Tagestempo berechnen zu lassen.
          </div>
        ) : ts.expired ? (
          <div className="mu">
            Das eingestellte Zieldatum ({effPlan.targetDate}) liegt in der Vergangenheit oder
            heute. Noch offen: {ts.remaining} Seiten.
          </div>
        ) : (
          <div>
            Noch <b>{ts.remaining} Seiten</b> in <b>{ts.daysLeft} Tagen</b> · Erforderlich:{' '}
            <b>{ts.reqPerWeek!.toFixed(1)} Seiten/Woche</b> ({ts.reqPerDay!.toFixed(2)}{' '}
            Seiten/Tag) · Aktuelles Ziel: <b>{ts.weeklyPace} Seiten/Woche</b> (
            {ts.diffWeek! >= 0
              ? `+${ts.diffWeek!.toFixed(1)} Puffer`
              : `${ts.diffWeek!.toFixed(1)} hinter Ziel`}
            )
          </div>
        )}
      </div>

      <h3 className="hifz-h3">1. Neuer Hifz (diese Woche offen: {newQ.length})</h3>
      <div className="box">
        {!newQ.length ? (
          <div className="mu">
            Alle geplanten neuen Seiten dieser Woche sind erledigt. Neue Seiten lassen sich
            im Bereich „Plan“ anpassen.
          </div>
        ) : (
          newQ.slice(0, 6).map((item) => (
            <div key={`${item.trackId}-${item.page}`} className="rw">
              <div style={{ flex: 1, minWidth: 160 }}>
                <b>{pageLabel(item.page)}</b>
                <br />
                <span className="mu">
                  {item.trackName}
                  {item.carried ? ' · aus letzter Woche übernommen' : ''}
                </span>
              </div>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => openInMushaf(item.page)}
              >
                Mushaf
              </button>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => openInAbfrage(item.page)}
              >
                Abfrage
              </button>
              <button
                type="button"
                className="hifz-btn sm sf-solid"
                onClick={() => completeNewHifzPage(item.page)}
              >
                Als gelernt
              </button>
            </div>
          ))
        )}
      </div>

      <h3 className="hifz-h3">
        2. Murājaʿa – Fällig & Überfällig (heute erledigt: {doneRev})
      </h3>
      <div className="box">
        {!dueRev.length ? (
          <div className="mu">
            Aktuell keine Murājaʿa-Seiten fällig. Sobald du Seiten lernst oder im Fortschritt
            markierst, werden sie automatisch nach Spaced Repetition eingeplant.
          </div>
        ) : (
          dueRev.slice(0, 10).map((r) => (
            <div key={r.page} className="rw">
              <div style={{ flex: 1, minWidth: 160 }}>
                <b>{pageLabel(r.page)}</b>
                <br />
                <span className="mu">
                  {r.daysOver > 0 ? `${r.daysOver} Tage überfällig · ` : 'Heute fällig · '}
                  Status: {STATUS_LABELS[r.status]} · Abstand: {r.interval} Tage
                  {r.errCnt ? ` · ${r.errCnt} Wortfehler` : ''}
                </span>
              </div>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => openInAbfrage(r.page)}
              >
                Abfragen
              </button>
              <button
                type="button"
                className="hifz-btn sm sf-solid"
                onClick={() => completeMurajaaPage(r.page, 'f')}
              >
                Fest
              </button>
              <button
                type="button"
                className="hifz-btn sm sw-solid"
                onClick={() => completeMurajaaPage(r.page, 'w')}
              >
                Wackelig
              </button>
            </div>
          ))
        )}
      </div>

      <h3 className="hifz-h3">
        3. Schwache Seiten & Fehlerstellen ({sched.weak.length})
      </h3>
      <div className="box">
        {!sched.weak.length ? (
          <div className="mu">
            Keine schwachen Seiten oder offenen Fehlerstellen erkannt.
          </div>
        ) : (
          sched.weak.slice(0, 8).map((r) => (
            <div key={r.page} className="rw">
              <div style={{ flex: 1, minWidth: 160 }}>
                <b>{pageLabel(r.page)}</b>
                <br />
                <span className="mu">
                  Status: {STATUS_LABELS[r.status]} · {r.errCnt} markierte Wortfehler
                </span>
              </div>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => openInMushaf(r.page)}
              >
                Ansehen
              </button>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => openInAbfrage(r.page)}
              >
                Üben
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
