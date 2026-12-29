import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  Info,
  Link2,
  Maximize2,
  Printer,
  RotateCcw,
  Trash2,
  Trophy,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SchoolProfile, TakwimSukanItem } from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import {
  detectBorangFileType,
  isExternalDriveUrl,
  isSafeBorangUrl,
  toDrivePreviewUrl,
} from '../utils/defaultBorang';
import {
  DEFAULT_TAKWIM_SUKAN_IDS,
  mergeTakwimSukanWithDefaults,
  suggestNextTakwimYear,
} from '../utils/defaultTakwimSukan';
import { compressImageToBase64, readFileAsBase64 } from '../utils/imageCompress';
import { ImageWithFallback } from './ImageWithFallback';
import { PdfPageRenderer } from './PdfPageRenderer';

interface TakwimSukanSectionProps {
  takwimSukan?: TakwimSukanItem[];
  schoolProfile?: SchoolProfile;
  onRefresh: () => Promise<void>;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const ZOOM_STEPS = [
  { pct: 100, widthClass: 'w-full max-w-full' },
  { pct: 125, widthClass: 'w-[125%] max-w-none' },
  { pct: 150, widthClass: 'w-[150%] max-w-none' },
  { pct: 185, widthClass: 'w-[185%] max-w-none' },
  { pct: 225, widthClass: 'w-[225%] max-w-none' },
  { pct: 270, widthClass: 'w-[270%] max-w-none' },
] as const;

function dataUrlToBlobUrl(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  try {
    const mime = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  } catch {
    return null;
  }
}

function canRenderWithPdfJs(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/assets/') || url.startsWith('/uploads/')) return true;
  if (url.startsWith('data:application/pdf;base64,')) return true;
  if (typeof window !== 'undefined' && url.startsWith(window.location.origin)) return true;
  return false;
}

export const TakwimSukanSection: React.FC<TakwimSukanSectionProps> = ({
  takwimSukan,
  schoolProfile,
  onRefresh,
}) => {
  const allItems = useMemo(
    () => mergeTakwimSukanWithDefaults(takwimSukan),
    [takwimSukan]
  );

  const [selectedId, setSelectedId] = useState<string>(allItems[0]?.id || '');
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [printHint, setPrintHint] = useState('');
  const [downloadBlobUrl, setDownloadBlobUrl] = useState<string | null>(null);

  // Upload modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [sourceMode, setSourceMode] = useState<'upload' | 'url'>('upload');
  const [formYear, setFormYear] = useState<string>('2028');
  const [formTitle, setFormTitle] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [formRefNo, setFormRefNo] = useState<string>('');
  const [formDesc, setFormDesc] = useState<string>('');
  const [pickedFileData, setPickedFileData] = useState('');
  const [pickedFileName, setPickedFileName] = useState('');
  const [pickedFileType, setPickedFileType] = useState<'pdf' | 'image'>('image');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkType, setLinkType] = useState<'pdf' | 'image'>('image');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<TakwimSukanItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!allItems.some((item) => item.id === selectedId)) {
      setSelectedId(allItems[0]?.id || '');
    }
  }, [allItems, selectedId]);

  const activeItem =
    allItems.find((item) => item.id === selectedId) || allItems[0] || null;

  useEffect(() => {
    setZoomIdx(0);
    setPdfReady(false);
    setPdfPageCount(0);
    setPrintHint('');
    if (!activeItem) {
      setDownloadBlobUrl(null);
      return;
    }
    if (activeItem.fileUrl.startsWith('data:')) {
      const nextBlob = dataUrlToBlobUrl(activeItem.fileUrl);
      setDownloadBlobUrl(nextBlob);
      return () => {
        if (nextBlob) URL.revokeObjectURL(nextBlob);
      };
    }
    setDownloadBlobUrl(null);
    return undefined;
  }, [activeItem?.id, activeItem?.fileUrl]);

  const activeFileType = activeItem
    ? detectBorangFileType(activeItem.fileUrl, activeItem.fileName, activeItem.fileType)
    : 'image';
  const isImage = activeFileType === 'image';
  const usesPdfJs = Boolean(activeItem && !isImage && canRenderWithPdfJs(activeItem.fileUrl));
  const canPrintDirect = Boolean(activeItem && (isImage || usesPdfJs));
  const isExternalLink = activeItem
    ? isExternalDriveUrl(activeItem.fileUrl) ||
      (activeItem.fileUrl.startsWith('http') &&
        typeof window !== 'undefined' &&
        !activeItem.fileUrl.startsWith(window.location.origin))
    : false;
  const externalPreviewSrc = activeItem
    ? isExternalDriveUrl(activeItem.fileUrl)
      ? toDrivePreviewUrl(activeItem.fileUrl)
      : activeItem.fileUrl
    : '';
  const isBuiltIn = activeItem
    ? Boolean(activeItem.isDefault || DEFAULT_TAKWIM_SUKAN_IDS.has(activeItem.id))
    : false;
  const zoomMeta = ZOOM_STEPS[zoomIdx] || ZOOM_STEPS[0];

  function openUploadModal(prefillYear?: number) {
    const targetYear = prefillYear || suggestNextTakwimYear(allItems);
    setFormYear(String(targetYear));
    setFormTitle(`Takwim Kejohanan Majlis Sukan Sekolah Tahun ${targetYear}`);
    setTitleTouched(false);
    setFormRefNo('');
    setFormDesc('');
    setSourceMode('upload');
    setPickedFileData('');
    setPickedFileName('');
    setPickedFileType('image');
    setLinkUrl('');
    setLinkType('image');
    setModalError('');
    setShowUploadModal(true);
  }

  function handleYearInputChange(raw: string) {
    setFormYear(raw);
    if (!titleTouched) {
      const y = Number(raw);
      if (Number.isFinite(y) && y >= 2020 && y <= 2100) {
        setFormTitle(`Takwim Kejohanan Majlis Sukan Sekolah Tahun ${Math.floor(y)}`);
      }
    }
  }

  async function handlePickFile(file?: File | null) {
    if (!file) return;
    setModalError('');
    const mime = (file.type || '').toLowerCase();
    const isPdfByExt = file.name.toLowerCase().endsWith('.pdf');
    const isImgByExt = /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!ALLOWED_MIME_TYPES.has(mime) && !isPdfByExt && !isImgByExt) {
      setModalError(
        'Format fail tidak disokong. Sila pilih fail imej (PNG, JPG, WebP) atau PDF sahaja.'
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setModalError(
        'Saiz fail melebihi had 15MB. Sila kecilkan saiz fail atau gunakan pautan Google Drive.'
      );
      return;
    }
    try {
      const isImg = mime.startsWith('image/') || (!isPdfByExt && isImgByExt);
      let dataUrl: string;
      if (isImg) {
        // Keep PNGs <= 3.5MB lossless so small schedule text and borders stay razor-sharp
        if (mime === 'image/png' && file.size <= 3.5 * 1024 * 1024) {
          dataUrl = await readFileAsBase64(file);
        } else {
          dataUrl = await compressImageToBase64(file, 2200, 0.92);
        }
      } else {
        dataUrl = await readFileAsBase64(file);
      }
      setPickedFileData(dataUrl);
      setPickedFileName(file.name);
      setPickedFileType(isImg ? 'image' : 'pdf');
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Gagal membaca fail yang dipilih.'
      );
    }
  }

  async function handleSaveUpload(e: React.FormEvent) {
    e.preventDefault();
    setModalError('');
    const yearNum = Math.floor(Number(formYear));
    const cleanTitle = formTitle.trim();

    if (!Number.isFinite(yearNum) || yearNum < 2020 || yearNum > 2100) {
      setModalError('Sila masukkan tahun yang sah antara 2020 hingga 2100.');
      return;
    }
    if (!cleanTitle) {
      setModalError('Sila masukkan tajuk takwim majlis sukan.');
      return;
    }

    let payload: Record<string, unknown>;
    if (sourceMode === 'upload') {
      if (!pickedFileData) {
        setModalError(
          'Sila pilih fail imej (PNG/JPG/WebP) atau PDF takwim untuk dimuat naik.'
        );
        return;
      }
      payload = {
        year: yearNum,
        title: cleanTitle,
        referenceNo: formRefNo.trim(),
        description: formDesc.trim(),
        fileData: pickedFileData,
        fileName:
          pickedFileName ||
          `Takwim_Majlis_Sukan_${yearNum}.${pickedFileType === 'pdf' ? 'pdf' : 'png'}`,
        fileType: pickedFileType,
      };
    } else {
      const cleanUrl = linkUrl.trim();
      if (!cleanUrl || !isSafeBorangUrl(cleanUrl) || cleanUrl.startsWith('data:')) {
        setModalError(
          'Sila masukkan pautan dokumen yang sah bermula dengan https:// atau http://.'
        );
        return;
      }
      payload = {
        year: yearNum,
        title: cleanTitle,
        referenceNo: formRefNo.trim(),
        description: formDesc.trim(),
        fileUrl: cleanUrl,
        fileName: `Takwim_Majlis_Sukan_${yearNum}`,
        fileType: linkType,
      };
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await postEkokuAction<{ takwimSukanItem?: TakwimSukanItem }>(
        'SAVE_TAKWIM_SUKAN',
        payload
      );
      await onRefresh();
      if (res.takwimSukanItem?.id) {
        setSelectedId(res.takwimSukanItem.id);
      }
      setShowUploadModal(false);
      setFeedback({
        type: 'success',
        text: `Takwim Kejohanan Majlis Sukan Tahun ${yearNum} berjaya dimuat naik dan sedia dilihat serta dicetak oleh guru.`,
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Gagal memuat naik takwim majlis sukan.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await postEkokuAction('DELETE_TAKWIM_SUKAN', { id: deleteTarget.id });
      await onRefresh();
      if (selectedId === deleteTarget.id) {
        setSelectedId('');
      }
      setFeedback({
        type: 'success',
        text: `Takwim Majlis Sukan Tahun ${deleteTarget.year} telah dipadam.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam takwim majlis sukan.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function handlePrint() {
    if (!activeItem) return;
    setPrintHint('');
    if (!canPrintDirect) {
      setPrintHint(
        'Takwim ini disimpan sebagai pautan luar (Google Drive). Sila tekan "Buka Fail" atau "Muat Turun" untuk mencetak dengan kualiti penuh.'
      );
      return;
    }
    if (usesPdfJs && !pdfReady) {
      setPrintHint(
        'Sila tunggu sebentar sehingga halaman PDF selesai dimuatkan sebelum mencetak.'
      );
      return;
    }
    window.print();
  }

  function renderScheduleMedia(isFullscreen: boolean) {
    if (!activeItem) return null;
    if (isImage) {
      return (
        <div
          className={`bg-white flex items-start justify-center ${
            isFullscreen ? 'p-3 sm:p-5 print:p-0' : 'p-2 sm:p-4 print:p-0'
          }`}
        >
          <div
            className={`${
              isFullscreen ? 'w-full' : zoomMeta.widthClass
            } print:w-full print:max-w-full transition-all`}
          >
            <ImageWithFallback
              src={activeItem.fileUrl}
              alt={activeItem.title}
              fallbackLabel="Gambar takwim tidak dapat dimuatkan"
              className="w-full h-auto rounded border border-slate-200 bg-white print:border-0 print:rounded-none"
            />
          </div>
        </div>
      );
    }
    if (usesPdfJs) {
      return (
        <PdfPageRenderer
          url={activeItem.fileUrl}
          title={activeItem.title}
          mode="full"
          zoom={isFullscreen ? 1 : zoomMeta.pct / 100}
          onReady={(count) => {
            setPdfPageCount(count);
            setPdfReady(true);
          }}
          onError={() => {
            setPdfReady(false);
          }}
        />
      );
    }
    return (
      <iframe
        src={externalPreviewSrc}
        title={activeItem.title}
        className="w-full h-[70vh] border-0 bg-white"
      />
    );
  }

  const existingYearSet = useMemo(
    () => new Set(allItems.map((i) => i.year)),
    [allItems]
  );
  const enteredYear = Math.floor(Number(formYear));
  const willReplaceYear =
    Number.isFinite(enteredYear) && existingYearSet.has(enteredYear);

  return (
    <div className="space-y-5">
      {/* Year Selector & Upload Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 pr-1">
            <CalendarDays className="w-4 h-4 text-[#0F3D5E]" />
            <span>Pilih Tahun Takwim:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {allItems.map((item) => {
              const isSelected = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors font-mono-tabular cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F3D5E] text-white border-[#0F3D5E] shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Tahun {item.year}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => openUploadModal()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Muat Naik Takwim Tahun Baharu</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 no-print ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Inline Schedule Viewer */}
      {activeItem ? (
        <section
          className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${
            fullscreenOpen
              ? 'no-print'
              : 'print-only-sheet print-sukan-landscape'
          }`}
        >
          {/* Viewer Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-start justify-between gap-4 no-print">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 text-white font-mono-tabular">
                  <Trophy className="w-3 h-3 text-amber-300" />
                  <span>{activeItem.year}</span>
                </span>
                {activeItem.referenceNo && (
                  <span className="text-slate-600 font-mono-tabular">
                    Ruj: {activeItem.referenceNo}
                  </span>
                )}
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-500 uppercase">
                  {isImage ? 'IMEJ' : 'PDF'}
                  {usesPdfJs && pdfPageCount > 0 ? ` (${pdfPageCount} hlm)` : ''}
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="text-slate-500 font-normal">
                  {isBuiltIn ? 'Takwim Rasmi' : `Dikemas kini: ${activeItem.updatedAt}`}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {activeItem.title}
              </h2>
              {activeItem.description && (
                <p className="text-xs text-slate-600 max-w-4xl">
                  {activeItem.description}
                </p>
              )}
            </div>

            {/* Viewer Toolbar */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canPrintDirect && (
                <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
                    disabled={zoomIdx === 0}
                    className="p-2 text-slate-700 hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer"
                    aria-label="Kecilkan paparan takwim"
                    title="Kecilkan"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-[11px] font-mono-tabular font-semibold text-slate-800 min-w-[44px] text-center">
                    {zoomMeta.pct}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))
                    }
                    disabled={zoomIdx === ZOOM_STEPS.length - 1}
                    className="p-2 text-slate-700 hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer"
                    aria-label="Besarkan paparan takwim"
                    title="Besarkan untuk lihat tarikh & venue dengan lebih jelas"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  {zoomIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => setZoomIdx(0)}
                      className="p-2 text-slate-600 hover:bg-slate-200/70 border-l border-slate-200 cursor-pointer"
                      aria-label="Set semula zum"
                      title="Sesuai lebar"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Paparan Penuh</span>
              </button>

              {canPrintDirect && (
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={usesPdfJs && !pdfReady}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Takwim (A4)</span>
                </button>
              )}

              {isExternalLink ? (
                <a
                  href={activeItem.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Fail</span>
                </a>
              ) : (
                <a
                  href={downloadBlobUrl || activeItem.fileUrl}
                  download={
                    activeItem.fileName ||
                    `Takwim_Majlis_Sukan_${activeItem.year}.${isImage ? 'png' : 'pdf'}`
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Muat Turun</span>
                </a>
              )}

              {!isBuiltIn && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(activeItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                  title={`Padam takwim tahun ${activeItem.year}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Padam</span>
                </button>
              )}
            </div>
          </div>

          {printHint && (
            <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2 no-print">
              <Info className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{printHint}</span>
            </div>
          )}

          {/* Print-only subtle header so teachers know which school & ref printed */}
          <div className="hidden print:flex items-end justify-between border-b border-slate-300 pb-2 mb-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                {schoolProfile?.schoolName || 'Takwim Kejohanan Majlis Sukan Sekolah'}
              </p>
              <p className="text-xs font-semibold text-slate-900">
                {activeItem.title}
              </p>
            </div>
            {activeItem.referenceNo && (
              <p className="text-[10px] font-mono-tabular text-slate-600">
                {activeItem.referenceNo}
              </p>
            )}
          </div>

          {/* Interactive Zoomable / Scrollable Schedule Canvas */}
          <div className="bg-slate-100 overflow-auto max-h-[78vh] print:bg-white print:max-h-none print:overflow-visible">
            {renderScheduleMedia(false)}
          </div>

          {/* Quick Tip Footer */}
          <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              Tip: Gunakan butang <strong>+ / −</strong> atau <strong>Paparan Penuh</strong> untuk membaca tarikh &amp; venue kecil dengan lebih jelas. Cetakan ditetapkan secara automatik ke <strong>A4 Landskap</strong>.
            </span>
            <button
              type="button"
              onClick={() => openUploadModal(activeItem.year)}
              className="font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
            >
              Ganti / Kemas kini fail Tahun {activeItem.year}
            </button>
          </div>
        </section>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
          <Trophy className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada takwim kejohanan majlis sukan dimuat naik.
          </p>
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {fullscreenOpen && activeItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-[1px] flex flex-col p-2 sm:p-4 print:static print:bg-white print:p-0 print:block">
          <div className="bg-white rounded-xl overflow-hidden flex flex-col flex-1 shadow-2xl print-only-sheet print-sukan-landscape">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono-tabular font-semibold">
                    {activeItem.year}
                  </span>
                  {activeItem.referenceNo && (
                    <span className="font-mono-tabular truncate">
                      {activeItem.referenceNo}
                    </span>
                  )}
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {activeItem.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canPrintDirect && (
                  <button
                    type="button"
                    onClick={handlePrint}
                    disabled={usesPdfJs && !pdfReady}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak (A4 Landskap)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(false)}
                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                  aria-label="Tutup paparan penuh"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="hidden print:flex items-end justify-between border-b border-slate-300 pb-2 mb-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                  {schoolProfile?.schoolName || 'Takwim Kejohanan Majlis Sukan Sekolah'}
                </p>
                <p className="text-xs font-semibold text-slate-900">
                  {activeItem.title}
                </p>
              </div>
              {activeItem.referenceNo && (
                <p className="text-[10px] font-mono-tabular text-slate-600">
                  {activeItem.referenceNo}
                </p>
              )}
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 print:bg-white print:overflow-visible">
              {renderScheduleMedia(true)}
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Muat Naik Takwim Majlis Sukan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tambah jadual tahun berikutnya atau kemas kini pindaan tahun sedia ada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUpload} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Takwim <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={formYear}
                    onChange={(e) => handleYearInputChange(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:border-[#0F3D5E]"
                  />
                  {willReplaceYear && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      Fail baharu ini akan menggantikan paparan Tahun {enteredYear}.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Rujukan Surat (Pilihan)
                  </label>
                  <input
                    type="text"
                    value={formRefNo}
                    onChange={(e) => setFormRefNo(e.target.value)}
                    placeholder="cth: JPWPKL. 600-4/2/28 Jld. 10"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tajuk Takwim <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => {
                    setTitleTouched(true);
                    setFormTitle(e.target.value);
                  }}
                  placeholder="cth: Takwim Kejohanan Majlis Sukan Sekolah Tahun 2028"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Ringkas (Pilihan)
                </label>
                <textarea
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  rows={2}
                  placeholder="cth: Pindaan terkini bagi fasa 1 & fasa 2 peringkat daerah dan negeri..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E] resize-none"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Sumber Fail Takwim <span className="text-rose-600">*</span>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSourceMode('upload')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      sourceMode === 'upload'
                        ? 'bg-[#0F3D5E] text-white border-[#0F3D5E]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Muat Naik Fail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('url')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      sourceMode === 'url'
                        ? 'bg-[#0F3D5E] text-white border-[#0F3D5E]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Pautan URL / Drive</span>
                  </button>
                </div>

                {sourceMode === 'upload' ? (
                  <label className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer text-center transition-colors">
                    <Upload className="w-6 h-6 text-[#0F3D5E]/70" />
                    <span className="text-xs font-semibold text-slate-800">
                      {pickedFileName ||
                        'Klik untuk pilih gambar jadual (PNG/JPG) atau fail PDF'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      PNG, JPG, WebP atau PDF (maksimum 15MB)
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={(e) => {
                        handlePickFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="space-y-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F3D5E]"
                    />
                    <div className="flex items-center gap-3 text-xs text-slate-600">
                      <span className="font-medium">Jenis Fail:</span>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="sukanLinkType"
                          checked={linkType === 'image'}
                          onChange={() => setLinkType('image')}
                        />
                        <span>Imej</span>
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="sukanLinkType"
                          checked={linkType === 'pdf'}
                          onChange={() => setLinkType('pdf')}
                        />
                        <span>PDF</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Takwim'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Padam Takwim Tahun {deleteTarget.year}?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Anda pasti mahu memadam{' '}
                  <strong className="text-slate-900">{deleteTarget.title}</strong>?
                  {deleteTarget.year === 2027
                    ? ' Paparan akan kembali kepada takwim rasmi Tahun 2027 asal.'
                    : ' Guru tidak lagi dapat melihat atau mencetak takwim ini.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Memadam...' : 'Ya, Padam'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
