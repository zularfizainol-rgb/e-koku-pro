import React, { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const pageCache = new Map<string, string[]>();

function decodeDataUrlToBytes(dataUrl: string): Uint8Array {
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  if (!match) {
    throw new Error('Format data PDF tidak sah.');
  }
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fetchPdfBytes(url: string): Promise<Uint8Array> {
  if (url.startsWith('data:')) {
    return decodeDataUrlToBytes(url);
  }
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) {
    throw new Error(`Gagal memuat turun PDF (${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

interface PdfPageRendererProps {
  url: string;
  title: string;
  mode: 'thumbnail' | 'full';
  zoom?: number;
  onReady?: (pageCount: number) => void;
  onError?: (message: string) => void;
}

export const PdfPageRenderer: React.FC<PdfPageRendererProps> = ({
  url,
  title,
  mode,
  zoom = 1,
  onReady,
  onError,
}) => {
  const cacheKey = `${mode}::${url}`;
  const [pages, setPages] = useState<string[]>(() => pageCache.get(cacheKey) || []);
  const [loading, setLoading] = useState<boolean>(() => !pageCache.has(cacheKey));
  const [error, setError] = useState('');

  const onReadyRef = React.useRef(onReady);
  const onErrorRef = React.useRef(onError);
  onReadyRef.current = onReady;
  onErrorRef.current = onError;

  useEffect(() => {
    const cached = pageCache.get(cacheKey);
    if (cached && cached.length > 0) {
      setPages(cached);
      setLoading(false);
      setError('');
      onReadyRef.current?.(cached.length);
      return;
    }

    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function render() {
      setLoading(true);
      setError('');
      setPages([]);
      try {
        const bytes = await fetchPdfBytes(url);
        if (cancelled) return;

        activeTask = pdfjsLib.getDocument({
          data: bytes,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
        });
        const pdfDoc = await activeTask.promise;
        if (cancelled) {
          await activeTask.destroy();
          return;
        }

        const totalPages = mode === 'thumbnail' ? 1 : pdfDoc.numPages;
        const scale = mode === 'thumbnail' ? 0.55 : 2.0;
        const rendered: string[] = [];

        for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvasContext: ctx,
            viewport,
            canvas,
          }).promise;

          const dataUrl =
            mode === 'thumbnail'
              ? canvas.toDataURL('image/jpeg', 0.82)
              : canvas.toDataURL('image/png');
          rendered.push(dataUrl);
          page.cleanup();
        }

        await activeTask.destroy();
        activeTask = null;

        if (!cancelled) {
          pageCache.set(cacheKey, rendered);
          setPages(rendered);
          setLoading(false);
          onReadyRef.current?.(rendered.length);
        }
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memaparkan halaman PDF.';
        setError(msg);
        setLoading(false);
        onErrorRef.current?.(msg);
      }
    }

    void render();

    return () => {
      cancelled = true;
      if (activeTask) {
        void activeTask.destroy().catch(() => undefined);
      }
    };
  }, [cacheKey, mode, url]);

  if (mode === 'thumbnail') {
    if (loading) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 text-slate-400 gap-1.5">
          <Loader2 className="w-5 h-5 animate-spin text-[#0F3D5E]/60" />
          <span className="text-[11px] font-medium">Memuat pratonton...</span>
        </div>
      );
    }
    if (error || pages.length === 0) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-rose-50/60 text-rose-700 gap-1 p-3 text-center">
          <FileText className="w-7 h-7 opacity-80" />
          <span className="text-[11px] font-semibold">Dokumen PDF</span>
        </div>
      );
    }
    return (
      <img
        src={pages[0]}
        alt={`Pratonton ${title}`}
        className="w-full h-full object-contain object-top bg-white"
      />
    );
  }

  if (loading) {
    return (
      <div className="w-full min-h-[420px] flex flex-col items-center justify-center gap-3 text-slate-500 p-8 no-print">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F3D5E]" />
        <p className="text-sm font-medium text-slate-700">
          Menjana paparan borang yang jelas...
        </p>
      </div>
    );
  }

  if (error || pages.length === 0) {
    return (
      <div className="w-full min-h-[360px] flex flex-col items-center justify-center gap-2 text-center p-8 text-slate-600 no-print">
        <FileText className="w-9 h-9 text-rose-400" />
        <p className="text-sm font-semibold text-slate-800">
          Tidak dapat memaparkan pratonton PDF terus di dalam pelayar.
        </p>
        <p className="text-xs text-slate-500 max-w-md">
          {error || 'Sila gunakan butang "Muat Turun" atau "Buka Tab Baharu" di atas untuk memapar dan mencetak borang.'}
        </p>
      </div>
    );
  }

  const widthPct = Math.round(Math.min(180, Math.max(50, zoom * 100)));

  return (
    <div className="w-full flex flex-col items-center gap-5 py-5 px-3 sm:px-6 print:p-0 print:gap-0 print:block">
      {pages.map((src, idx) => (
        <div
          key={`${url}-p-${idx}`}
          style={{ width: `${widthPct}%`, maxWidth: zoom <= 1 ? '860px' : 'none' }}
          className="bg-white shadow-md border border-slate-200 rounded-md overflow-hidden print:!w-full print:!max-w-none print:shadow-none print:border-0 print:rounded-none print:break-after-page last:print:break-after-auto"
        >
          <img
            src={src}
            alt={`${title} - Halaman ${idx + 1}`}
            className="w-full h-auto block select-none"
          />
        </div>
      ))}
    </div>
  );
};
