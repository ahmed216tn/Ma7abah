import React, { useEffect, useRef, useState } from 'react';
import { renderPdfPageToCanvas } from '../lib/pdfClient';

interface PdfPageCanvasProps {
  docId: string;
  page: number;
}

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({ docId, page }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const canvas = canvasRef.current;
    if (!canvas) return;

    renderPdfPageToCanvas(docId, page, canvas)
      .then((ok) => {
        if (!active) return;
        setLoading(false);
        if (!ok) {
          setError(
            'Originalseite lokal nicht verfügbar (z. B. von anderem Gerät synchronisiert). Lade die PDF-Datei auf diesem Gerät erneut hoch, um das Seitenbild anzuzeigen.'
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoading(false);
        setError(
          `Seitenbild konnte nicht gerendert werden: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      });

    return () => {
      active = false;
    };
  }, [docId, page]);

  if (error) {
    return <div className="mu">{error}</div>;
  }

  return (
    <div style={{ position: 'relative' }}>
      {loading && (
        <div className="mu" style={{ padding: '12px 0' }}>
          Seite {page} wird gerendert…
        </div>
      )}
      <canvas ref={canvasRef} className="pdf-canvas" />
    </div>
  );
};
