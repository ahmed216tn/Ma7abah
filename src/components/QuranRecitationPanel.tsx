import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useHifz } from '../context/HifzContext';
import {
  alignRecitationToQuran,
  type RecitationAlignmentResult,
} from '../lib/recitationAlign';
import { kk } from '../lib/quran';

export interface SavedRecitationRecord {
  id: string | number;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  accuracy: number;
  wrongCount: number;
  missingCount: number;
  repeatedCount: number;
  createdAt: string;
}

interface SpeechRecResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecResultLike>;
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface QuranRecitationPanelProps {
  currentPage: number;
  defaultLockMode?: 'auto' | 'page';
  showHistory?: boolean;
  onPageDetected?: (page: number) => void;
  onAlignmentChange: (alignment: RecitationAlignmentResult | null) => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      resolve(str.includes(',') ? str.split(',')[1] : str);
    };
    reader.onerror = () => reject(reader.error || new Error('Audio konnte nicht gelesen werden.'));
    reader.readAsDataURL(blob);
  });
}

const LOCAL_HISTORY_KEY = 'hifz_recitation_history';

export const QuranRecitationPanel: React.FC<QuranRecitationPanelProps> = ({
  currentPage,
  defaultLockMode = 'auto',
  showHistory = false,
  onPageDetected,
  onAlignmentChange,
}) => {
  const { user, getIdToken } = useAuth();
  const { quran, markErrorsForVerse, addLog, setBanner } = useHifz();

  const [engine, setEngine] = useState<'gemini' | 'browser'>('gemini');
  const [trackMode, setTrackMode] = useState<'auto' | 'page'>(defaultLockMode);
  const [autoFollowPage, setAutoFollowPage] = useState(true);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [transcript, setTranscript] = useState('');
  const [alignment, setAlignment] = useState<RecitationAlignmentResult | null>(null);
  const [errorsSaved, setErrorsSaved] = useState(false);
  const [sessionSaved, setSessionSaved] = useState(false);

  const [history, setHistory] = useState<SavedRecitationRecord[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [canRetryLastAudio, setCanRetryLastAudio] = useState(false);

  // Refs for clean async recording & closure safety
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const lastAudioBlobRef = useRef<Blob | null>(null);
  const mimeTypeRef = useRef<string>('audio/webm');
  const timerRef = useRef<number | null>(null);
  const liveIntervalRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const livePausedDueToLoadRef = useRef(false);
  const browserRecRef = useRef<SpeechRecLike | null>(null);
  const finalBrowserTextRef = useRef('');
  const currentPageRef = useRef(currentPage);
  const trackModeRef = useRef(trackMode);
  const autoFollowRef = useRef(autoFollowPage);
  const lockedStartKeyRef = useRef<number>(0);

  currentPageRef.current = currentPage;
  trackModeRef.current = trackMode;
  autoFollowRef.current = autoFollowPage;

  // Hydrate server recitation history when signed in
  useEffect(() => {
    if (!showHistory || !user) return;
    let active = true;
    (async () => {
      const token = await getIdToken();
      if (!token || !active) return;
      try {
        const res = await fetch('/api/recitation/sessions', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          sessions?: Array<{
            id: number;
            surahNumber: number;
            startAyah: number;
            endAyah: number;
            accuracy: number;
            wrongWords?: unknown[];
            missingWords?: unknown[];
            repeatedWords?: unknown[];
            createdAt: string;
          }>;
        };
        if (Array.isArray(data.sessions) && data.sessions.length) {
          const mapped: SavedRecitationRecord[] = data.sessions.map((s) => ({
            id: s.id,
            surahNumber: s.surahNumber,
            startAyah: s.startAyah,
            endAyah: s.endAyah,
            accuracy: s.accuracy,
            wrongCount: Array.isArray(s.wrongWords) ? s.wrongWords.length : 0,
            missingCount: Array.isArray(s.missingWords) ? s.missingWords.length : 0,
            repeatedCount: Array.isArray(s.repeatedWords) ? s.repeatedWords.length : 0,
            createdAt: s.createdAt,
          }));
          setHistory(mapped);
        }
      } catch {
        /* stay on local cache */
      }
    })();
    return () => {
      active = false;
    };
  }, [showHistory, user, getIdToken]);

  const applyTranscript = useCallback(
    (rawText: string) => {
      if (!quran) return;
      const cleaned = rawText.trim();
      setTranscript(cleaned);
      if (!cleaned) return;

      const pageAyat = quran.PA[currentPageRef.current] || [];
      const lockStart =
        trackModeRef.current === 'page'
          ? lockedStartKeyRef.current || pageAyat[0] || 0
          : lockedStartKeyRef.current || 0;

      const res = alignRecitationToQuran(quran, cleaned, {
        lockedStartAyahKey: lockStart || undefined,
        hintPage: currentPageRef.current,
        maxAyatWindow: 25,
      });

      // Once auto-detection locks onto a high-confidence start Ayah, keep tracking forward smoothly
      if (
        !lockedStartKeyRef.current &&
        res.detected &&
        res.detected.confidence >= 0.45 &&
        res.totalAlignedWords >= 3
      ) {
        lockedStartKeyRef.current = res.detected.startAyahKey;
      }

      setAlignment(res);
      onAlignmentChange(res);

      if (
        autoFollowRef.current &&
        res.currentPage &&
        res.currentPage !== currentPageRef.current &&
        onPageDetected
      ) {
        onPageDetected(res.currentPage);
      }
    },
    [quran, onAlignmentChange, onPageDetected]
  );

  const sendCurrentAudioToGemini = useCallback(
    async (isFinal: boolean, overrideBlob?: Blob) => {
      const blob =
        overrideBlob ||
        (chunksRef.current.length
          ? new Blob(chunksRef.current, {
              type: mimeTypeRef.current || 'audio/webm',
            })
          : null);
      if (!blob || blob.size < 1200) return;

      if (!isFinal && (inFlightRef.current || livePausedDueToLoadRef.current)) {
        return;
      }

      if (isFinal) {
        lastAudioBlobRef.current = blob;
        setCanRetryLastAudio(false);
        // Cancel any lingering interim rolling request so we never double-hit Gemini
        if (abortCtrlRef.current) {
          abortCtrlRef.current.abort();
          abortCtrlRef.current = null;
        }
      }

      const controller = new AbortController();
      abortCtrlRef.current = controller;
      inFlightRef.current = true;
      setTranscribing(true);
      if (isFinal) setStatusMsg('Gemini KI wertet deine Rezitation aus …');

      const postOnce = async (audioBase64: string) => {
        const res = await fetch('/api/quran/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType: mimeTypeRef.current || blob.type || 'audio/webm',
          }),
        });
        const data = (await res.json()) as { transcript?: string; error?: string };
        return { res, data };
      };

      try {
        const audioBase64 = await blobToBase64(blob);
        let { res, data } = await postOnce(audioBase64);

        // Automatic single retry on final pass if Gemini is momentarily overloaded (503)
        if (isFinal && (res.status === 503 || res.status === 500)) {
          setStatusMsg('Gemini kurz ausgelastet – starte automatischen Neuversuch …');
          await new Promise((r) => setTimeout(r, 2200));
          ({ res, data } = await postOnce(audioBase64));
        }

        if (!res.ok || data.error) {
          if (!isFinal && (res.status === 503 || res.status === 429)) {
            livePausedDueToLoadRef.current = true;
            setStatusMsg(
              'Aufnahme läuft weiter – Auswertung erfolgt direkt beim Stoppen.'
            );
            return;
          }
          throw new Error(data.error || 'Transkription fehlgeschlagen.');
        }

        if (data.transcript) {
          applyTranscript(data.transcript);
          setStatusMsg(
            isFinal
              ? 'Auswertung abgeschlossen.'
              : 'Live-Verfolgung aktiv – rezitiere weiter …'
          );
        } else if (isFinal) {
          setStatusMsg(
            'Keine arabische Rezitation erkannt. Bitte etwas näher am Mikrofon sprechen.'
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'Fehler bei der Spracherkennung.';
        if (!isFinal) {
          livePausedDueToLoadRef.current = true;
          setStatusMsg(
            'Aufnahme läuft weiter – Auswertung erfolgt direkt beim Stoppen.'
          );
          return;
        }
        setCanRetryLastAudio(Boolean(lastAudioBlobRef.current));
        setStatusMsg(msg);
        setBanner(msg);
      } finally {
        if (abortCtrlRef.current === controller) {
          abortCtrlRef.current = null;
          inFlightRef.current = false;
        }
        setTranscribing(false);
      }
    },
    [applyTranscript, setBanner]
  );

  const cleanupRecording = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (liveIntervalRef.current) {
      window.clearInterval(liveIntervalRef.current);
      liveIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (browserRecRef.current) {
      try {
        browserRecRef.current.stop();
      } catch {
        /* ignore */
      }
      browserRecRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecording();
    };
  }, [cleanupRecording]);

  const startGeminiRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMsg(
        'Mikrofonzugriff wird in diesem Browser nicht unterstützt. Bitte prüfe die Browser-Berechtigungen.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      lockedStartKeyRef.current =
        trackMode === 'page' && quran ? quran.PA[currentPage]?.[0] || 0 : 0;

      const mime = pickSupportedAudioMime();
      mimeTypeRef.current = mime || 'audio/webm';
      const mr = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mr.onstop = () => {
        cleanupRecording();
        setRecording(false);
        sendCurrentAudioToGemini(true);
      };

      // Emit chunks every 1 second so rolling Gemini live updates have clean media segments
      livePausedDueToLoadRef.current = false;
      setCanRetryLastAudio(false);
      mr.start(1000);
      setRecording(true);
      setElapsedSec(0);
      setErrorsSaved(false);
      setSessionSaved(false);
      setStatusMsg(
        trackMode === 'auto'
          ? 'Mikrofon aktiv – rezitiere eine beliebige Sūra/Āya (Position wird automatisch erkannt)…'
          : `Mikrofon aktiv – rezitiere Seite ${currentPage} …`
      );

      timerRef.current = window.setInterval(() => {
        setElapsedSec((s) => s + 1);
      }, 1000);

      // Gentle rolling live update every 8s while reciting (avoids rate-limit/503 spikes)
      liveIntervalRef.current = window.setInterval(() => {
        if (chunksRef.current.length >= 3 && !inFlightRef.current) {
          sendCurrentAudioToGemini(false);
        }
      }, 8000);
    } catch (err) {
      cleanupRecording();
      setRecording(false);
      setStatusMsg(
        `Mikrofon konnte nicht gestartet werden: ${
          err instanceof Error ? err.message : 'Zugriff verweigert'
        }`
      );
    }
  };

  const startBrowserRecording = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setStatusMsg(
        'Browser-Spracherkennung wird auf diesem Gerät nicht unterstützt. Bitte nutze den Modus „Gemini KI“.'
      );
      return;
    }

    const r = new SR();
    r.lang = 'ar-SA';
    r.continuous = true;
    r.interimResults = true;
    browserRecRef.current = r;
    finalBrowserTextRef.current = '';
    lockedStartKeyRef.current =
      trackMode === 'page' && quran ? quran.PA[currentPage]?.[0] || 0 : 0;

    setRecording(true);
    setElapsedSec(0);
    setErrorsSaved(false);
    setSessionSaved(false);
    setStatusMsg('Browser-Live-Erkennung (ar-SA) aktiv – rezitiere jetzt …');

    timerRef.current = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    r.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalBrowserTextRef.current += `${res[0]?.transcript || ''} `;
        } else {
          interim += `${res[0]?.transcript || ''} `;
        }
      }
      const combined = `${finalBrowserTextRef.current} ${interim}`.trim();
      if (combined) applyTranscript(combined);
    };

    r.onerror = (ev) => {
      setStatusMsg(`Browser-Spracherkennung: ${ev.error}`);
    };

    r.onend = () => {
      cleanupRecording();
      setRecording(false);
      setStatusMsg('Aufnahme beendet.');
    };

    r.start();
  };

  const handleToggleRec = () => {
    if (recording) {
      if (engine === 'gemini' && mediaRecorderRef.current) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          cleanupRecording();
          setRecording(false);
        }
      } else {
        cleanupRecording();
        setRecording(false);
        setStatusMsg('Aufnahme beendet.');
      }
      return;
    }

    setTranscript('');
    setAlignment(null);
    onAlignmentChange(null);

    if (engine === 'gemini' && navigator.onLine) {
      startGeminiRecording();
    } else {
      if (engine === 'gemini' && !navigator.onLine) {
        setBanner('Offline erkannt – wechsle automatisch auf Browser-Spracherkennung.');
      }
      startBrowserRecording();
    }
  };

  const handleReset = () => {
    lockedStartKeyRef.current = 0;
    setTranscript('');
    setAlignment(null);
    setStatusMsg('');
    setErrorsSaved(false);
    setSessionSaved(false);
    onAlignmentChange(null);
  };

  const handleSaveErrorsToHifz = () => {
    if (!alignment) return;
    const byVerse = new Map<number, number[]>();
    [...alignment.wrongWords, ...alignment.missingWords].forEach((err) => {
      const list = byVerse.get(err.ayaKey) || [];
      if (!list.includes(err.wordPos)) list.push(err.wordPos);
      byVerse.set(err.ayaKey, list);
    });
    byVerse.forEach((positions, ayaKey) => {
      markErrorsForVerse(ayaKey, positions);
    });
    setErrorsSaved(true);
    setBanner(
      `${alignment.wrongWords.length + alignment.missingWords.length} fehlerhafte/ausgelassene Wörter wurden in deiner Hifz-Fehlerliste gespeichert.`
    );
  };

  const handleSaveSession = async () => {
    if (!alignment || !alignment.detected || !quran) return;
    const surahNum = alignment.detected.surahNumber;
    const startAyah = alignment.detected.startAyahKey % 1000;
    const endAyah = alignment.endAyahKey % 1000;

    const record: SavedRecitationRecord = {
      id: `rec_${Date.now()}`,
      surahNumber: surahNum,
      startAyah,
      endAyah,
      accuracy: alignment.accuracy,
      wrongCount: alignment.wrongWords.length,
      missingCount: alignment.missingWords.length,
      repeatedCount: alignment.repeatedWords.length,
      createdAt: new Date().toISOString(),
    };

    const nextHist = [record, ...history].slice(0, 25);
    setHistory(nextHist);
    try {
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(nextHist));
    } catch {
      /* ignore */
    }

    const sName = quran.S[surahNum - 1]?.[1] || `Sūra ${surahNum}`;
    addLog(
      'KI-Rezitation',
      `${sName} ${startAyah}–${endAyah} (${alignment.accuracy}% Genauigkeit)`
    );

    if (user) {
      const token = await getIdToken();
      if (token) {
        fetch('/api/recitation/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            surahNumber: surahNum,
            startAyah,
            endAyah,
            accuracy: alignment.accuracy,
            missingWords: alignment.missingWords,
            wrongWords: alignment.wrongWords,
            repeatedWords: alignment.repeatedWords,
            transcript,
          }),
        }).catch(() => {});
      }
    }

    setSessionSaved(true);
    setBanner(`Rezitation gespeichert: ${sName} ${startAyah}–${endAyah} (${alignment.accuracy}%).`);
  };

  const detectedSurahName =
    alignment?.detected && quran
      ? quran.S[alignment.detected.surahNumber - 1]?.[1] ||
        `Sūra ${alignment.detected.surahNumber}`
      : '';

  const totalErrorWords =
    (alignment?.wrongWords.length || 0) + (alignment?.missingWords.length || 0);

  return (
    <div className="box">
      <div className="box-hd">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {recording && <span className="rec-dot" />}
          <span>KI-Quran-Rezitation (Mikrofon)</span>
        </span>
        <span>
          {recording
            ? `Aufnahme: ${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(
                2,
                '0'
              )}`
            : transcribing
              ? 'Analysiert…'
              : 'Verifizierter Mushaf-Abgleich'}
        </span>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          className={`hifz-btn ${recording ? 'er-btn' : 'pri'}`}
          onClick={handleToggleRec}
          disabled={transcribing && !recording}
        >
          {recording ? 'Rezitation stoppen & prüfen' : 'Mikrofon starten'}
        </button>

        <select
          className="hifz-select"
          style={{ padding: '5px 8px', fontSize: 13 }}
          value={engine}
          disabled={recording}
          onChange={(e) => setEngine(e.target.value as 'gemini' | 'browser')}
        >
          <option value="gemini">Gemini KI (sehr genau, gratis)</option>
          <option value="browser">Browser Live (sofort / offline)</option>
        </select>

        <select
          className="hifz-select"
          style={{ padding: '5px 8px', fontSize: 13 }}
          value={trackMode}
          disabled={recording}
          onChange={(e) => setTrackMode(e.target.value as 'auto' | 'page')}
        >
          <option value="auto">Sūra & Āya automatisch erkennen</option>
          <option value="page">Ab aktueller Seite ({currentPage}) prüfen</option>
        </select>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={autoFollowPage}
            onChange={(e) => setAutoFollowPage(e.target.checked)}
          />
          <span>Seite automatisch folgen</span>
        </label>

        {(alignment || transcript) && !recording && (
          <button className="hifz-btn sm" onClick={handleReset}>
            Zurücksetzen
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          className="mu"
          style={{
            marginTop: 6,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <span>{statusMsg}</span>
          {canRetryLastAudio && !recording && !transcribing && (
            <>
              <button
                type="button"
                className="hifz-btn sm pri"
                onClick={() => {
                  if (lastAudioBlobRef.current) {
                    sendCurrentAudioToGemini(true, lastAudioBlobRef.current);
                  }
                }}
              >
                Aufnahme erneut prüfen
              </button>
              <button
                type="button"
                className="hifz-btn sm"
                onClick={() => {
                  setEngine('browser');
                  setCanRetryLastAudio(false);
                  setStatusMsg(
                    'Auf „Browser Live (sofort / offline)“ umgestellt – tippe auf „Mikrofon starten“.'
                  );
                }}
              >
                Browser-Live nutzen
              </button>
            </>
          )}
        </div>
      )}

      {/* Live / Final Alignment Metrics */}
      {alignment && alignment.detected && (
        <div style={{ marginTop: 10 }}>
          <div className="box sub" style={{ marginBottom: 8 }}>
            <div className="box-hd">
              <span>
                Erkannt: <b>{detectedSurahName}</b> · Āya{' '}
                {alignment.detected.startAyahKey % 1000}
                {alignment.endAyahKey !== alignment.detected.startAyahKey
                  ? `–${alignment.endAyahKey % 1000}`
                  : ''}{' '}
                (Seite {alignment.currentPage})
              </span>
              <span style={{ color: alignment.accuracy >= 85 ? 'var(--fe)' : 'var(--wa)' }}>
                Genauigkeit: {alignment.accuracy}%
              </span>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
              <span style={{ color: 'var(--fe)', fontWeight: 600 }}>
                Richtig: {alignment.correctCount}
              </span>
              <span style={{ color: 'var(--er)', fontWeight: 600 }}>
                Falsch: {alignment.wrongWords.length}
              </span>
              <span style={{ color: 'var(--er)', fontWeight: 600 }}>
                Ausgelassen: {alignment.missingWords.length}
              </span>
              <span style={{ color: 'var(--wa)', fontWeight: 600 }}>
                Wiederholt/Zusätzlich: {alignment.repeatedWords.length}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {totalErrorWords > 0 && (
                <button
                  className="hifz-btn sm er-btn"
                  disabled={errorsSaved}
                  onClick={handleSaveErrorsToHifz}
                >
                  {errorsSaved
                    ? '✓ Fehler im Hifz gespeichert'
                    : `${totalErrorWords} Fehler in Hifz-Liste übernehmen`}
                </button>
              )}
              <button
                className="hifz-btn sm pri"
                disabled={sessionSaved}
                onClick={handleSaveSession}
              >
                {sessionSaved ? '✓ Sitzung gespeichert' : 'Ergebnis speichern'}
              </button>
            </div>
          </div>

          {/* Detailed Mistake Breakdown */}
          {(alignment.wrongWords.length > 0 ||
            alignment.missingWords.length > 0 ||
            alignment.repeatedWords.length > 0) && (
            <details className="hifz-details" style={{ margin: '6px 0' }} open>
              <summary>Details zu Abweichungen & Wiederholungen</summary>
              <div style={{ marginTop: 6, display: 'grid', gap: 6, fontSize: 13 }}>
                {alignment.wrongWords.length > 0 && (
                  <div>
                    <b style={{ color: 'var(--er)' }}>Falsch rezitierte Wörter:</b>{' '}
                    {alignment.wrongWords.map((w, i) => (
                      <span key={i} style={{ marginRight: 8 }}>
                        <span dir="rtl" style={{ fontFamily: 'var(--af), serif', fontSize: 18 }}>
                          {w.expected}
                        </span>{' '}
                        <span className="mu">
                          (gehört: <span dir="rtl">{w.spoken}</span> · {kk(w.ayaKey)})
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {alignment.missingWords.length > 0 && (
                  <div>
                    <b style={{ color: 'var(--er)' }}>Ausgelassene Wörter:</b>{' '}
                    {alignment.missingWords.map((w, i) => (
                      <span key={i} style={{ marginRight: 8 }}>
                        <span dir="rtl" style={{ fontFamily: 'var(--af), serif', fontSize: 18 }}>
                          {w.expected}
                        </span>{' '}
                        <span className="mu">({kk(w.ayaKey)})</span>
                      </span>
                    ))}
                  </div>
                )}

                {alignment.repeatedWords.length > 0 && (
                  <div>
                    <b style={{ color: 'var(--wa)' }}>Wiederholte / zusätzliche Wörter:</b>{' '}
                    {alignment.repeatedWords.map((w, i) => (
                      <span key={i} style={{ marginRight: 8 }}>
                        <span dir="rtl" style={{ fontFamily: 'var(--af), serif', fontSize: 18 }}>
                          {w.word}
                        </span>{' '}
                        <span className="mu">(bei {kk(w.nearAyaKey)})</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Spoken Transcript Preview */}
      {transcript && (
        <div className="mu" style={{ marginTop: 6 }}>
          <b>Erkannter Text:</b>{' '}
          <span dir="rtl" style={{ fontFamily: 'var(--af), serif', fontSize: 19, color: 'var(--fg)' }}>
            {transcript}
          </span>
        </div>
      )}

      {/* Optional Saved Recitation History */}
      {showHistory && history.length > 0 && quran && (
        <details className="hifz-details" style={{ margin: '10px 0 0' }}>
          <summary>Letzte Rezitations-Auswertungen ({history.length})</summary>
          <div style={{ marginTop: 6 }}>
            {history.slice(0, 10).map((h) => {
              const sName = quran.S[h.surahNumber - 1]?.[1] || `Sūra ${h.surahNumber}`;
              const startKey = h.surahNumber * 1000 + h.startAyah;
              const pg = quran.A[startKey]?.pg;
              return (
                <div key={String(h.id)} className="log-item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <b>
                      {sName} {h.startAyah}
                      {h.endAyah !== h.startAyah ? `–${h.endAyah}` : ''}
                    </b>{' '}
                    · <span style={{ color: h.accuracy >= 85 ? 'var(--fe)' : 'var(--wa)', fontWeight: 600 }}>{h.accuracy}%</span>{' '}
                    <span className="mu">
                      ({h.wrongCount} falsch · {h.missingCount} fehlend · {h.repeatedCount} wdh.)
                    </span>
                  </div>
                  {pg && onPageDetected && (
                    <button
                      className="hifz-btn sm"
                      onClick={() => onPageDetected(pg)}
                    >
                      Seite {pg}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
};
