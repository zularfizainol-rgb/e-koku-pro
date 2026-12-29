import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Link2,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BORANG_KATEGORI_LIST,
  BorangItem,
  PerananPengguna,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import {
  DEFAULT_BORANG_IDS,
  detectBorangFileType,
  isExternalDriveUrl,
  isSafeBorangUrl,
  mergeBorangWithDefaults,
  toDrivePreviewUrl,
} from '../utils/defaultBorang';
import { compressImageToBase64, readFileAsBase64 } from '../utils/imageCompress';
import { PdfPageRenderer } from './PdfPageRenderer';

interface BorangViewProps {
  borang?: BorangItem[];
  role: PerananPengguna;
  onRefresh: () => Promise<void>;
}

const MAX_BORANG_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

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
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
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

export const BorangView: React.FC<BorangViewProps> = ({
  borang,
  role,
  onRefresh,
}) => {
  const isGuruMode = role === 'Guru Penasihat';
  const allBorang = useMemo(() => mergeBorangWithDefaults(borang), [borang]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');

  const [previewItem, setPreviewItem] = useState<BorangItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [previewPageCount, setPreviewPageCount] = useState<number>(0);
  const [previewReady, setPreviewReady] = useState<boolean>(false);
  const [printHint, setPrintHint] = useState('');

  // Add form modal state (GPK only)
  const [showAddModal, setShowAddModal] = useState(false);
  const [sourceMode, setSourceMode] = useState<'upload' | 'url'>('upload');
  const [formTitle, setFormTitle] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCategory, setFormCategory] = useState<string>(BORANG_KATEGORI_LIST[0]);
  const [formDescription, setFormDescription] = useState('');
  const [pickedFileData, setPickedFileData] = useState('');
  const [pickedFileName, setPickedFileName] = useState('');
  const [pickedFileType, setPickedFileType] = useState<'pdf' | 'image'>('pdf');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkType, setLinkType] = useState<'pdf' | 'image'>('pdf');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<BorangItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const categoryOptions = useMemo(() => {
    const extra = new Set<string>(BORANG_KATEGORI_LIST);
    for (const item of allBorang) {
      if (item.category?.trim()) extra.add(item.category.trim());
    }
    return Array.from(extra);
  }, [allBorang]);

  const filteredBorang = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBorang.filter((item) => {
      if (selectedCategory !== 'Semua' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = `${item.code || ''} ${item.title} ${item.category} ${item.description || ''} ${item.fileName}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allBorang, searchQuery, selectedCategory]);

  // Create download blob URL when previewing base64 PDFs
  useEffect(() => {
    setPrintHint('');
    setPreviewZoom(1);
    setPreviewPageCount(0);
    setPreviewReady(false);
    if (!previewItem) {
      setPreviewBlobUrl(null);
      return;
    }
    if (previewItem.fileUrl.startsWith('data:application/pdf;base64,')) {
      const nextBlob = dataUrlToBlobUrl(previewItem.fileUrl);
      setPreviewBlobUrl(nextBlob);
      return () => {
        if (nextBlob) URL.revokeObjectURL(nextBlob);
      };
    }
    setPreviewBlobUrl(null);
    return undefined;
  }, [previewItem]);

  function openAddModal() {
    setModalError('');
    setFormTitle('');
    setFormCode('');
    setFormCategory(BORANG_KATEGORI_LIST[0]);
    setFormDescription('');
    setSourceMode('upload');
    setPickedFileData('');
    setPickedFileName('');
    setPickedFileType('pdf');
    setLinkUrl('');
    setLinkType('pdf');
    setShowAddModal(true);
  }

  async function handlePickFile(file?: File | null) {
    if (!file) return;
    setModalError('');
    const mime = (file.type || '').toLowerCase();
    const isPdfByExt = file.name.toLowerCase().endsWith('.pdf');
    if (!ALLOWED_MIME_TYPES.has(mime) && !isPdfByExt) {
      setModalError('Format fail tidak disokong. Sila pilih fail PDF, PNG, JPG atau WebP sahaja.');
      return;
    }
    if (file.size > MAX_BORANG_FILE_BYTES) {
      setModalError('Saiz fail melebihi had 15MB. Sila kecilkan saiz fail atau gunakan pautan Google Drive.');
      return;
    }
    try {
      const isImg = mime.startsWith('image/');
      const dataUrl = isImg
        ? await compressImageToBase64(file, 1600, 0.88)
        : await readFileAsBase64(file);
      setPickedFileData(dataUrl);
      setPickedFileName(file.name);
      setPickedFileType(isImg ? 'image' : 'pdf');
      if (!formTitle.trim()) {
        const cleanedTitle = file.name
          .replace(/\.(pdf|png|jpe?g|webp)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        setFormTitle(cleanedTitle);
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal membaca fail yang dipilih.');
    }
  }

  async function handleSaveNewBorang(e: React.FormEvent) {
    e.preventDefault();
    setModalError('');
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      setModalError('Sila masukkan tajuk borang.');
      return;
    }

    let payload: Record<string, unknown>;
    if (sourceMode === 'upload') {
      if (!pickedFileData) {
        setModalError('Sila pilih fail borang (PDF atau imej) untuk dimuat naik.');
        return;
      }
      payload = {
        title: cleanTitle,
        code: formCode.trim(),
        category: formCategory,
        description: formDescription.trim(),
        fileData: pickedFileData,
        fileName: pickedFileName || `${cleanTitle}.pdf`,
        fileType: pickedFileType,
      };
    } else {
      const cleanUrl = linkUrl.trim();
      if (!cleanUrl || !isSafeBorangUrl(cleanUrl) || cleanUrl.startsWith('data:')) {
        setModalError('Sila masukkan pautan dokumen yang sah bermula dengan https:// atau http://.');
        return;
      }
      payload = {
        title: cleanTitle,
        code: formCode.trim(),
        category: formCategory,
        description: formDescription.trim(),
        fileUrl: cleanUrl,
        fileName: cleanTitle,
        fileType: linkType,
      };
    }

    setSaving(true);
    setFeedback(null);
    try {
      await postEkokuAction('ADD_BORANG', payload);
      await onRefresh();
      setShowAddModal(false);
      setFeedback({
        type: 'success',
        text: `Borang "${cleanTitle}" berjaya ditambah dan sedia dicetak oleh guru.`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal menambah borang baharu.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await postEkokuAction('DELETE_BORANG', { id: deleteTarget.id });
      await onRefresh();
      if (previewItem?.id === deleteTarget.id) {
        setPreviewItem(null);
      }
      setFeedback({
        type: 'success',
        text: `Borang "${deleteTarget.title}" telah dipadam.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam borang.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function handlePrintPreview() {
    if (!previewItem) return;
    setPrintHint('');
    const fileType = detectBorangFileType(previewItem.fileUrl, previewItem.fileName, previewItem.fileType);
    const canInlinePrint = fileType === 'image' || canRenderWithPdfJs(previewItem.fileUrl);
    if (!canInlinePrint) {
      setPrintHint(
        'Borang ini berada pada pautan luar (Google Drive). Sila tekan "Buka Tab Baharu" atau "Muat Turun" untuk mencetak dengan kualiti penuh.'
      );
      return;
    }
    if (fileType === 'pdf' && !previewReady) {
      setPrintHint('Sila tunggu sebentar sehingga paparan borang selesai dimuatkan sebelum mencetak.');
      return;
    }
    window.print();
  }

  const previewIsImage = previewItem
    ? detectBorangFileType(previewItem.fileUrl, previewItem.fileName, previewItem.fileType) === 'image'
    : false;
  const previewUsesPdfJs = previewItem
    ? !previewIsImage && canRenderWithPdfJs(previewItem.fileUrl)
    : false;
  const previewCanPrintDirect = previewIsImage || previewUsesPdfJs;
  const previewExternalSrc = previewItem
    ? isExternalDriveUrl(previewItem.fileUrl)
      ? toDrivePreviewUrl(previewItem.fileUrl)
      : previewItem.fileUrl
    : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Borang Rasmi Kokurikulum
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Papar, muat turun dan cetak borang rasmi sekolah serta MSSM. GPK / SU Koku boleh menambah borang baharu pada bila-bila masa.
          </p>
        </div>

        {!isGuruMode && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Borang</span>
          </button>
        )}
      </div>

      {/* Mode note for teachers */}
      {isGuruMode && (
        <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/70 text-xs text-sky-900 flex items-start gap-2.5 no-print">
          <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
          <span>
            <strong>Mod Guru Penasihat:</strong> Anda boleh memapar, memuat turun, dan mencetak semua borang di bawah. Untuk menambah atau memadam borang, sila buka <strong>Mod GPK / SU Koku</strong> menggunakan PIN.
          </span>
        </div>
      )}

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

      {/* Search & Category Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari tajuk borang, kod (cth: R01, R02), atau penerangan..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label="Tapis kategori borang"
          className="px-3.5 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F3D5E]"
        >
          <option value="Semua">Semua Kategori</option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <span className="text-xs font-medium text-slate-500 font-mono-tabular whitespace-nowrap px-1">
          {filteredBorang.length} borang
        </span>
      </div>

      {/* Forms Grid with Live Visual Previews */}
      {filteredBorang.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
          <FileText className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Tiada borang ditemui bagi carian ini
          </p>
          <p className="text-xs text-slate-500">
            Cuba tukar kata kunci atau pilih kategori &ldquo;Semua Kategori&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 no-print">
          {filteredBorang.map((item) => {
            const fileType = detectBorangFileType(item.fileUrl, item.fileName, item.fileType);
            const isBuiltIn = Boolean(item.isDefault || DEFAULT_BORANG_IDS.has(item.id));
            const isExternal =
              isExternalDriveUrl(item.fileUrl) ||
              (item.fileUrl.startsWith('http') &&
                typeof window !== 'undefined' &&
                !item.fileUrl.startsWith(window.location.origin));
            const canShowPdfThumb = fileType === 'pdf' && canRenderWithPdfJs(item.fileUrl);

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col sm:flex-row hover:border-slate-300 transition-colors"
              >
                {/* Live Form Thumbnail */}
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  aria-label={`Papar borang ${item.title}`}
                  className="sm:w-40 w-full aspect-[3/4] sm:aspect-auto sm:min-h-[210px] bg-slate-100 border-b sm:border-b-0 sm:border-r border-slate-200 overflow-hidden shrink-0 cursor-pointer group relative"
                >
                  {fileType === 'image' ? (
                    <img
                      src={item.fileUrl}
                      alt={`Pratonton ${item.title}`}
                      className="w-full h-full object-contain object-top bg-white"
                    />
                  ) : canShowPdfThumb ? (
                    <PdfPageRenderer
                      url={item.fileUrl}
                      title={item.title}
                      mode="thumbnail"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-500 bg-slate-50 gap-1.5">
                      <FileText className="w-7 h-7 text-rose-600" />
                      <span className="text-[11px] font-semibold">Buka Pautan</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-[#0F3D5E]/0 group-hover:bg-[#0F3D5E]/15 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      <span>Lihat</span>
                    </span>
                  </div>
                </button>

                {/* Form Info & Actions */}
                <div className="flex-1 p-5 flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      {item.code && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono-tabular">
                          {item.code}
                        </span>
                      )}
                      <span className="text-[#0F3D5E]">{item.category}</span>
                      <span className="text-slate-300">&bull;</span>
                      <span className="text-slate-500 uppercase">
                        {fileType === 'image' ? 'IMEJ' : 'PDF'}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h2>

                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-400 font-mono-tabular pt-0.5">
                      {isBuiltIn ? 'Borang Rasmi Sekolah' : `Ditambah: ${item.updatedAt || '-'}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Papar &amp; Cetak</span>
                    </button>

                    {isExternal ? (
                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka Fail</span>
                      </a>
                    ) : (
                      <a
                        href={item.fileUrl}
                        download={item.fileName || `${item.title}.pdf`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Muat Turun</span>
                      </a>
                    )}

                    {!isGuruMode && !isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title={`Padam ${item.title}`}
                        aria-label={`Padam ${item.title}`}
                        className="inline-flex items-center justify-center p-2 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Preview & Print Modal */}
      {previewItem && (
        <div
          className={`fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-5 ${
            previewCanPrintDirect ? 'print:static print:bg-white print:p-0 print:block' : 'no-print'
          }`}
        >
          <div
            className={`bg-white border border-slate-200 rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden shadow-2xl ${
              previewCanPrintDirect ? 'print-only-sheet print:h-auto' : ''
            }`}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {previewItem.code && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono-tabular text-[11px] font-semibold">
                      {previewItem.code}
                    </span>
                  )}
                  <span className="font-medium truncate">{previewItem.category}</span>
                  {previewUsesPdfJs && previewPageCount > 0 && (
                    <>
                      <span className="text-slate-300">&bull;</span>
                      <span className="font-mono-tabular">{previewPageCount} halaman</span>
                    </>
                  )}
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">
                  {previewItem.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {previewUsesPdfJs && (
                  <div className="hidden sm:inline-flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                      className="p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label="Kecilkan paparan"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 text-[11px] font-mono-tabular font-semibold text-slate-700">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                      className="p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label="Besarkan paparan"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {previewCanPrintDirect && (
                  <button
                    type="button"
                    onClick={handlePrintPreview}
                    disabled={previewUsesPdfJs && !previewReady}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak Borang</span>
                  </button>
                )}

                {!previewItem.fileUrl.startsWith('data:') && (
                  <a
                    href={previewItem.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Buka Tab Baharu</span>
                    <span className="sm:hidden">Buka</span>
                  </a>
                )}

                <a
                  href={previewBlobUrl || previewItem.fileUrl}
                  download={previewItem.fileName || `${previewItem.title}.${previewIsImage ? 'png' : 'pdf'}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Muat Turun</span>
                </a>

                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                  aria-label="Tutup paparan borang"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {printHint && (
              <div className="px-4 sm:px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2 no-print">
                <Info className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{printHint}</span>
              </div>
            )}

            {/* Document Preview Body */}
            <div
              className={`flex-1 bg-slate-100 overflow-auto ${
                previewCanPrintDirect
                  ? 'print:bg-white print:p-0 print:overflow-visible'
                  : 'p-0'
              }`}
            >
              {previewIsImage ? (
                <div className="w-full flex items-start justify-center p-4 sm:p-6 print:p-0">
                  <img
                    src={previewItem.fileUrl}
                    alt={previewItem.title}
                    className="max-w-full h-auto bg-white shadow-md rounded-md print:shadow-none print:rounded-none print:w-full"
                  />
                </div>
              ) : previewUsesPdfJs ? (
                <PdfPageRenderer
                  url={previewItem.fileUrl}
                  title={previewItem.title}
                  mode="full"
                  zoom={previewZoom}
                  onReady={(count) => {
                    setPreviewPageCount(count);
                    setPreviewReady(true);
                  }}
                  onError={() => {
                    setPreviewReady(false);
                  }}
                />
              ) : (
                <iframe
                  src={previewExternalSrc}
                  title={previewItem.title}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Form Modal (GPK Only) */}
      {showAddModal && !isGuruMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Tambah Borang Baharu
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Muat naik fail PDF / imej atau masukkan pautan dokumen rasmi untuk cetakan guru.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewBorang} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tajuk Borang <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="cth: Borang Pelepasan Murid Pertandingan MSSD"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kod Borang (Pilihan)
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="cth: R03 / PK-02"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori Borang
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F3D5E]"
                  >
                    {BORANG_KATEGORI_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Penerangan Ringkas (Pilihan)
                </label>
                <textarea
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  rows={2}
                  placeholder="Kegunaan ringkas borang ini untuk panduan guru..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E] resize-none"
                />
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Sumber Dokumen <span className="text-rose-600">*</span>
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
                      {pickedFileName || 'Klik untuk pilih fail PDF atau imej borang'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      PDF, PNG, JPG atau WebP (maksimum 15MB)
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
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
                          name="linkType"
                          checked={linkType === 'pdf'}
                          onChange={() => setLinkType('pdf')}
                        />
                        <span>PDF</span>
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="radio"
                          name="linkType"
                          checked={linkType === 'image'}
                          onChange={() => setLinkType('image')}
                        />
                        <span>Imej</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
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
                  <Plus className="w-3.5 h-3.5" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Borang'}</span>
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
                  Padam Borang Ini?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Adakah anda pasti mahu memadam borang{' '}
                  <span className="font-semibold text-slate-900">
                    {deleteTarget.title}
                  </span>
                  ? Guru tidak lagi dapat melihat atau mencetak borang ini selepas dipadam.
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
