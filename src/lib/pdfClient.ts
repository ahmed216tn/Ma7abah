import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPageText } from '../types/hifz';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/* IndexedDB helper for large PDF binary buffers & local library cache */
export const idb = {
  open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      const r = indexedDB.open('hifz_db', 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains('kv')) {
          r.result.createObjectStore('kv');
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  async get<T = unknown>(k: string): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((res, rej) => {
      const q = db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result as T | undefined);
      q.onerror = () => rej(q.error);
    });
  },
  async set(k: string, v: unknown): Promise<void> {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  },
  async del(k: string): Promise<void> {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(k);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  },
};

const pdfDocCache = new Map<string, pdfjsLib.PDFDocumentProxy>();

export function evictPdfCache(docId: string) {
  const existing = pdfDocCache.get(docId);
  if (existing) {
    existing.cleanup().catch(() => {});
    pdfDocCache.delete(docId);
  }
}

export async function extractPdfPagesLocal(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<{ pages: PdfPageText[]; buffer: ArrayBuffer }> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
  });
  const pdf = await loadingTask.promise;
  const pages: PdfPageText[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const pg = await pdf.getPage(i);
    const tc = await pg.getTextContent();
    let txt = '';
    for (const item of tc.items) {
      if ('str' in item && typeof item.str === 'string') {
        txt += item.str + (item.hasEOL ? '\n' : item.str ? ' ' : '');
      }
    }
    txt = txt
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    pages.push({ p: i, text: txt });
    pg.cleanup();
    if (onProgress) onProgress(i, pdf.numPages);
    if (i % 5 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  await loadingTask.destroy();
  return { pages, buffer };
}

export async function getPdfDocument(
  docId: string
): Promise<pdfjsLib.PDFDocumentProxy | null> {
  if (pdfDocCache.has(docId)) {
    return pdfDocCache.get(docId)!;
  }
  const buf = await idb.get<ArrayBuffer>(`pdf:${docId}`);
  if (!buf) return null;

  const pdf = await pdfjsLib.getDocument({
    data: new Uint8Array(buf.slice(0)),
  }).promise;
  pdfDocCache.set(docId, pdf);
  return pdf;
}

export async function renderPdfPageToCanvas(
  docId: string,
  pageNumber: number,
  canvas: HTMLCanvasElement
): Promise<boolean> {
  const pdf = await getPdfDocument(docId);
  if (!pdf) return false;

  const clamped = Math.max(1, Math.min(pdf.numPages, pageNumber));
  const page = await pdf.getPage(clamped);
  if (!canvas.isConnected) return true;

  const parentWidth = canvas.parentElement?.clientWidth || 360;
  const baseVp = page.getViewport({ scale: 1 });
  const scale = parentWidth / baseVp.width;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
  const vp = page.getViewport({ scale: scale * dpr });

  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  return true;
}

/**
 * Renders a PDF page to a compact JPEG base64 string for multimodal Gemini OCR/layout analysis
 * (handles scanned Arabic books & broken PDF font encodings like Al-Arabiyya Bayna Yadayk).
 */
export async function renderPdfPageToJpegBase64(
  docId: string,
  pageNumber: number,
  maxWidth = 1280
): Promise<string | null> {
  const pdf = await getPdfDocument(docId);
  if (!pdf) return null;

  const clamped = Math.max(1, Math.min(pdf.numPages, pageNumber));
  const page = await pdf.getPage(clamped);
  const baseVp = page.getViewport({ scale: 1 });
  const scale = Math.min(1.8, maxWidth / baseVp.width);
  const vp = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  page.cleanup();
  return dataUrl.split(',')[1] || null;
}
