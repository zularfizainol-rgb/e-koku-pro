import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { UnitDocumentCategory, UnitDocumentItem } from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import { detectBorangFileType, isSafeBorangUrl } from '../utils/defaultBorang';
import { compressImageToBase64, readFileAsBase64 } from '../utils/imageCompress';
import { ImageWithFallback } from './ImageWithFallback';
import { PdfPageRenderer } from './PdfPageRenderer';

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function canRenderWithPdfJs(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/assets/') || url.startsWith('/uploads/')) return true;
  if (url.startsWith('data:application/pdf;base64,')) return true;
  if (typeof window !== 'undefined' && url.startsWith(window.location.origin)) return true;
  return false;
}

interface UnitDocPreviewModalProps {
  title: string;
  fileUrl: string;
  fileName: string;
  fileType?: 'pdf' | 'image';
  onClose: () => void;
}

export const UnitDocPreviewModal: React.FC<UnitDocPreviewModalProps> = ({
  title,
  fileUrl,
  fileName,
  fileType,
  onClose,
}) => {
  const [pdfReady, setPdfReady] = useState(false);
  const resolvedType =
    fileType === 'image' || detectBorangFileType(fileName || fileUrl) === 'image'
      ? 'image'
      : 'pdf';
  const usePdfJs = resolvedType === 'pdf' && canRenderWithPdfJs(fileUrl);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/75 backdrop-blur-[1px] flex flex-col overflow-y-auto print:static print:bg-white print:overflow-visible print:block">
      <div className="sticky top-0 z-10 bg-white border-b border-slate-200 shadow-sm px-4 py-3 no-print">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {title}
            </h2>
            <p className="text-[11px] text-slate-500 truncate">{fileName}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Fail</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={usePdfJs && !pdfReady}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{usePdfJs && !pdfReady ? 'Memuatkan...' : 'Cetak (A4)'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-6 print:p-0 print-only-sheet print-dokumen-portrait">
        <div className="mx-auto max-w-4xl bg-white rounded-lg shadow-lg overflow-hidden p-4 print:shadow-none print:rounded-none print:p-0 print:max-w-full">
          {resolvedType === 'image' ? (
            <ImageWithFallback
              src={fileUrl}
              alt={title}
              fallbackLabel={title}
              className="w-full h-auto object-contain mx-auto max-h-[80vh] print:max-h-none"
            />
          ) : usePdfJs ? (
            <PdfPageRenderer
              url={fileUrl}
              title={title}
              mode="full"
              onReady={() => setPdfReady(true)}
            />
          ) : (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-10 h-10 text-[#0F3D5E] mx-auto" />
              <p className="text-sm font-semibold text-slate-900">{title}</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Fail ini dipautkan dari sumber luar. Sila tekan butang <strong>Buka Fail</strong> untuk memaparkan dan mencetak dokumen.
              </p>
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Fail Luar</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface UnitDocumentSectionProps {
  unitName: string;
  category: UnitDocumentCategory;
  categoryLabel: string;
  placeholderTitle: string;
  emptyText: string;
  documents: UnitDocumentItem[];
  onRefresh: () => Promise<void>;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
  templateCard?: React.ReactNode;
}

export const UnitDocumentSection: React.FC<UnitDocumentSectionProps> = ({
  unitName,
  category,
  categoryLabel,
  placeholderTitle,
  emptyText,
  documents,
  onRefresh,
  onFeedback,
  templateCard,
}) => {
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [sourceMode, setSourceMode] = useState<'upload' | 'url'>('upload');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fileData, setFileData] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState<'pdf' | 'image'>('pdf');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkType, setLinkType] = useState<'pdf' | 'image'>('pdf');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const [previewDoc, setPreviewDoc] = useState<UnitDocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitDocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedDocs = useMemo(() => [...documents], [documents]);

  function openUploadModal() {
    setTitle(`${categoryLabel} — ${unitName}`);
    setDescription('');
    setFileData('');
    setFileName('');
    setFileType('pdf');
    setLinkUrl('');
    setLinkType('pdf');
    setSourceMode('upload');
    setModalError('');
    setShowUploadModal(true);
  }

  async function handleFilePick(file?: File | null) {
    if (!file) return;
    setModalError('');
    const mime = String(file.type || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      setModalError('Hanya fail PDF, PNG, JPG dan WebP dibenarkan.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setModalError('Saiz fail melebihi had 15MB.');
      return;
    }
    try {
      const encoded = mime.startsWith('image/')
        ? await compressImageToBase64(file, 1400, 0.85)
        : await readFileAsBase64(file);
      setFileData(encoded);
      setFileName(file.name);
      setFileType(mime.startsWith('image/') ? 'image' : 'pdf');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal membaca fail.');
    }
  }

  async function handleSaveDoc(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setModalError('Sila masukkan tajuk dokumen.');
      return;
    }
    if (sourceMode === 'upload' && !fileData) {
      setModalError('Sila pilih fail PDF atau imej terlebih dahulu.');
      return;
    }
    if (sourceMode === 'url') {
      const cleanUrl = linkUrl.trim();
      if (!cleanUrl || !isSafeBorangUrl(cleanUrl)) {
        setModalError('Sila masukkan pautan URL yang sah bermula dengan https:// atau http://.');
        return;
      }
    }
    setSaving(true);
    setModalError('');
    try {
      await postEkokuAction('SAVE_UNIT_DOCUMENT', {
        unit: unitName,
        category,
        title: cleanTitle,
        description: description.trim() || undefined,
        fileData: sourceMode === 'upload' ? fileData : undefined,
        fileUrl: sourceMode === 'url' ? linkUrl.trim() : undefined,
        fileName:
          sourceMode === 'upload'
            ? fileName
            : cleanTitle + (linkType === 'pdf' ? '.pdf' : '.png'),
        fileType: sourceMode === 'upload' ? fileType : linkType,
      });
      await onRefresh();
      setShowUploadModal(false);
      onFeedback({
        type: 'success',
        text: `Dokumen "${cleanTitle}" berjaya dimuat naik.`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal menyimpan dokumen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await postEkokuAction('DELETE_UNIT_DOCUMENT', { id: deleteTarget.id });
      await onRefresh();
      setDeleteTarget(null);
      onFeedback({
        type: 'success',
        text: `Dokumen "${deleteTarget.title}" telah dipadam.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam dokumen.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {templateCard}

      {/* Uploaded Files Card */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
              Fail {categoryLabel} yang Dimuat Naik — {unitName}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Simpan salinan imbasan PDF/imej yang telah ditandatangani atau disahkan ({sortedDocs.length} fail).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sortedDocs.length > 0 && (
              <button
                type="button"
                onClick={() => setPreviewDoc(sortedDocs[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white hover:bg-sky-50 border border-[#0F3D5E]/30 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Terkini</span>
              </button>
            )}
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Muat Naik {categoryLabel}</span>
            </button>
          </div>
        </div>

        {sortedDocs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-medium">{emptyText}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sortedDocs.map((doc) => {
              const isImage =
                doc.fileType === 'image' ||
                detectBorangFileType(doc.fileName || doc.fileUrl) === 'image';
              return (
                <div
                  key={doc.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-slate-100 text-[#0F3D5E] shrink-0">
                      {isImage ? (
                        <ImageIcon className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {doc.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {doc.fileName}
                        {doc.updatedAt ? ` · Dikemas kini ${doc.updatedAt}` : ''}
                      </p>
                      {doc.description && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                          {doc.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                      aria-label={`Padam ${doc.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Padam</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                Muat Naik {categoryLabel}
              </h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDoc} className="p-5 space-y-4">
              {modalError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tajuk Dokumen
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={placeholderTitle}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan / Keterangan (Pilihan)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="cth: Telah disahkan Guru Besar pada Januari 2026"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSourceMode('upload')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Muat Naik Fail</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('url')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'url'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Pautan URL / Drive</span>
                </button>
              </div>

              {sourceMode === 'upload' ? (
                <label className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-6 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-700">
                    {fileName || 'Pilih fail PDF atau imej (PNG / JPG / WebP)'}
                  </span>
                  <span className="text-[10px] text-slate-400">Saiz maksimum 15MB</span>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      handleFilePick(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Pautan Dokumen (HTTPS)
                    </label>
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={linkType === 'pdf'}
                        onChange={() => setLinkType('pdf')}
                      />
                      <span>Fail PDF</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={linkType === 'image'}
                        onChange={() => setLinkType('image')}
                      />
                      <span>Fail Imej</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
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
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Dokumen'}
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
                <h3 className="text-base font-bold text-slate-900">Padam Dokumen?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Adakah anda pasti mahu memadam{' '}
                  <span className="font-semibold text-slate-900">{deleteTarget.title}</span>?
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
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Memadam...' : 'Ya, Padam'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {previewDoc && (
        <UnitDocPreviewModal
          title={previewDoc.title}
          fileUrl={previewDoc.fileUrl}
          fileName={previewDoc.fileName}
          fileType={previewDoc.fileType}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};
