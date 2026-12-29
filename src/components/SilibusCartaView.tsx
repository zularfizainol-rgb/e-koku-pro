import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ExternalLink,
  FileText,
  Network,
  Pencil,
  Printer,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AhliJawatan,
  CartaRow,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  MINGGU_OPTIONS,
  SchoolProfile,
  SilibusRow,
  UnitCatalogItem,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import { compressImageToBase64, readFileAsBase64 } from '../utils/imageCompress';
import { normalizeUnitKey } from '../utils/unitCatalog';
import { ImageWithFallback } from './ImageWithFallback';
import { UnitOrgChartModal } from './UnitOrgChartModal';
import { CertificatePrintModal } from './CertificatePrintModal';
import { RancanganTahunanModal } from './RancanganTahunanModal';

interface SilibusCartaViewProps {
  silibus: SilibusRow[];
  carta: CartaRow[];
  units: UnitCatalogItem[];
  ahli?: AhliJawatan[];
  schoolProfile?: SchoolProfile;
  onRefresh: () => Promise<void>;
}

interface EditableTopic {
  week: string;
  topic: string;
  skill: string;
  done: boolean;
}

type ConfirmDeleteTarget =
  | { kind: 'carta' }
  | { kind: 'silibus-pdf' }
  | { kind: 'silibus-all' }
  | null;

export const SilibusCartaView: React.FC<SilibusCartaViewProps> = ({
  silibus,
  carta,
  units,
  ahli = [],
  schoolProfile,
  onRefresh,
}) => {
  const [selectedMainUnit, setSelectedMainUnit] = useState<'Semua' | KategoriUnit>('Semua');
  const [selectedUnit, setSelectedUnit] = useState(units[0]?.name || '');
  const [topics, setTopics] = useState<EditableTopic[]>([]);
  const [pdfData, setPdfData] = useState('');
  const [pdfName, setPdfName] = useState('');
  const [hasUnsavedSilibus, setHasUnsavedSilibus] = useState(false);

  const [savingSilibus, setSavingSilibus] = useState(false);
  const [uploadingCarta, setUploadingCarta] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Edit Carta modal state
  const [showEditCartaModal, setShowEditCartaModal] = useState(false);
  const [editCartaName, setEditCartaName] = useState('');
  const [editCartaFileData, setEditCartaFileData] = useState('');
  const [editCartaPickedName, setEditCartaPickedName] = useState('');
  const [savingEditCarta, setSavingEditCarta] = useState(false);

  // Delete confirmation modal state
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);
  const [showOrgChartModal, setShowOrgChartModal] = useState(false);
  const [showCertModal, setShowCertModal] = useState(false);
  const [showRancanganModal, setShowRancanganModal] = useState(false);

  const filteredSubUnits = useMemo(() => {
    if (selectedMainUnit === 'Semua') return units;
    return units.filter((u) => u.type === selectedMainUnit);
  }, [units, selectedMainUnit]);

  const selectedUnitMeta = useMemo(
    () => units.find((u) => u.name === selectedUnit),
    [units, selectedUnit]
  );

  useEffect(() => {
    if (filteredSubUnits.length === 0) {
      if (selectedUnit !== '') setSelectedUnit('');
    } else if (!filteredSubUnits.some((u) => u.name === selectedUnit)) {
      setSelectedUnit(filteredSubUnits[0].name);
    }
  }, [filteredSubUnits, selectedUnit]);

  function handleMainUnitChange(nextMain: 'Semua' | KategoriUnit) {
    setSelectedMainUnit(nextMain);
    if (nextMain !== 'Semua') {
      const valid = units.filter((u) => u.type === nextMain);
      if (!valid.some((u) => u.name === selectedUnit)) {
        setSelectedUnit(valid[0]?.name || '');
      }
    }
  }

  useEffect(() => {
    if (!selectedUnit) {
      setTopics([]);
      setPdfData('');
      setPdfName('');
      setHasUnsavedSilibus(false);
      return;
    }
    const targetUnitKey = normalizeUnitKey(selectedUnit);
    const unitRows = silibus.filter((s) => normalizeUnitKey(s.unit) === targetUnitKey);
    const merged: EditableTopic[] = MINGGU_OPTIONS.map((w) => {
      const found = unitRows.find((r) => r.week === w);
      return {
        week: w,
        topic: found?.topic || '',
        skill: found?.skill || '',
        done: Boolean(found?.done === true || found?.done === 'true' || found?.done === 'TRUE'),
      };
    });
    setTopics(merged);
    setPdfData('');
    setPdfName('');
    setHasUnsavedSilibus(false);
  }, [selectedUnit, silibus]);

  const targetSelectedUnitKey = normalizeUnitKey(selectedUnit);
  const unitSavedSilibusRows = useMemo(
    () => silibus.filter((s) => normalizeUnitKey(s.unit) === targetSelectedUnitKey),
    [silibus, targetSelectedUnitKey]
  );
  const hasSavedSilibus = unitSavedSilibusRows.some(
    (s) => Boolean(s.topic?.trim() || s.skill?.trim() || s.pdfUrl || s.done === true || s.done === 'true' || s.done === 'TRUE')
  );
  const currentPdfUrl =
    unitSavedSilibusRows.find((s) => s.pdfUrl)?.pdfUrl || '';
  const currentCarta = carta.find(
    (c) => normalizeUnitKey(c.unit) === targetSelectedUnitKey
  );

  function updateTopic(idx: number, patch: Partial<EditableTopic>) {
    setTopics((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
    setHasUnsavedSilibus(true);
  }

  function clearWeekTopic(idx: number) {
    setTopics((prev) =>
      prev.map((t, i) =>
        i === idx ? { ...t, topic: '', skill: '', done: false } : t
      )
    );
    setHasUnsavedSilibus(true);
  }

  async function handlePdfUpload(file?: File | null) {
    if (!file) return;
    try {
      const base64 = await readFileAsBase64(file);
      setPdfData(base64);
      setPdfName(file.name);
      setHasUnsavedSilibus(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca fail PDF silibus.',
      });
    }
  }

  async function handleSaveSilibus() {
    if (!selectedUnit) return;
    setSavingSilibus(true);
    setFeedback(null);
    try {
      await postEkokuAction('SAVE_SILIBUS', {
        unit: selectedUnit,
        topics,
        pdfData,
        pdfName,
      });
      await onRefresh();
      setPdfData('');
      setPdfName('');
      setHasUnsavedSilibus(false);
      setFeedback({
        type: 'success',
        text: `Rancangan tahunan 12 minggu bagi ${selectedUnit} berjaya disimpan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan silibus.',
      });
    } finally {
      setSavingSilibus(false);
    }
  }

  async function handleUploadCarta(file?: File | null) {
    if (!file || !selectedUnit) return;
    setUploadingCarta(true);
    setFeedback(null);
    try {
      const fileData = file.type.startsWith('image/')
        ? await compressImageToBase64(file, 1400, 0.85)
        : await readFileAsBase64(file);

      await postEkokuAction('UPLOAD_CARTA', {
        unit: selectedUnit,
        fileData,
        fileName: file.name,
      });
      await onRefresh();
      setFeedback({
        type: 'success',
        text: `Carta organisasi ${selectedUnit} telah dimuat naik.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memuat naik carta organisasi.',
      });
    } finally {
      setUploadingCarta(false);
    }
  }

  function handleOpenEditCarta() {
    if (!currentCarta) return;
    setEditCartaName(currentCarta.fileName || '');
    setEditCartaFileData('');
    setEditCartaPickedName('');
    setShowEditCartaModal(true);
  }

  async function handlePickReplacementCarta(file?: File | null) {
    if (!file) return;
    try {
      const fileData = file.type.startsWith('image/')
        ? await compressImageToBase64(file, 1400, 0.85)
        : await readFileAsBase64(file);
      setEditCartaFileData(fileData);
      setEditCartaPickedName(file.name);
      if (!editCartaName.trim() || editCartaName === currentCarta?.fileName) {
        setEditCartaName(file.name);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses fail carta baharu.',
      });
    }
  }

  async function handleSaveEditCarta(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUnit || !currentCarta) return;
    const finalName = editCartaName.trim() || editCartaPickedName || currentCarta.fileName;
    setSavingEditCarta(true);
    setFeedback(null);
    try {
      await postEkokuAction('UPLOAD_CARTA', {
        unit: selectedUnit,
        fileData: editCartaFileData || '',
        fileName: finalName,
      });
      await onRefresh();
      setShowEditCartaModal(false);
      setEditCartaFileData('');
      setEditCartaPickedName('');
      setFeedback({
        type: 'success',
        text: `Carta organisasi ${selectedUnit} berjaya dikemas kini.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mengemas kini carta organisasi.',
      });
    } finally {
      setSavingEditCarta(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete || !selectedUnit) return;
    setDeleting(true);
    setFeedback(null);
    try {
      if (confirmDelete.kind === 'carta') {
        await postEkokuAction('DELETE_CARTA', { unit: selectedUnit });
        await onRefresh();
        setFeedback({
          type: 'success',
          text: `Carta organisasi ${selectedUnit} telah dipadam.`,
        });
      } else if (confirmDelete.kind === 'silibus-pdf') {
        await postEkokuAction('DELETE_SILIBUS', {
          unit: selectedUnit,
          mode: 'pdf',
        });
        await onRefresh();
        setPdfData('');
        setPdfName('');
        setFeedback({
          type: 'success',
          text: `Dokumen PDF silibus ${selectedUnit} telah dipadam.`,
        });
      } else if (confirmDelete.kind === 'silibus-all') {
        await postEkokuAction('DELETE_SILIBUS', {
          unit: selectedUnit,
          mode: 'all',
        });
        await onRefresh();
        setPdfData('');
        setPdfName('');
        setHasUnsavedSilibus(false);
        setFeedback({
          type: 'success',
          text: `Semua rekod silibus bagi ${selectedUnit} telah dipadam.`,
        });
      }
      setConfirmDelete(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam rekod.',
      });
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const completedCount = topics.filter((t) => t.done).length;

  return (
    <div className="space-y-6">
      {/* Header & Unit Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Silibus 12-Minggu & Carta Organisasi Unit
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kemaskini, edit atau padam rancangan tahunan mingguan, dokumen PDF silibus serta carta organisasi unit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label
              htmlFor="silibus-unit-utama"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Unit Utama:
            </label>
            <select
              id="silibus-unit-utama"
              value={selectedMainUnit}
              onChange={(e) =>
                handleMainUnitChange(e.target.value as 'Semua' | KategoriUnit)
              }
              className="px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
            >
              <option value="Semua">Semua Unit Utama</option>
              {KATEGORI_UNIT_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="silibus-sub-unit"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Sub Unit:
            </label>
            <select
              id="silibus-sub-unit"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              disabled={filteredSubUnits.length === 0}
              className="px-3.5 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white disabled:opacity-50"
            >
              {filteredSubUnits.length === 0 ? (
                <option value="">Tiada Unit Berdaftar</option>
              ) : (
                filteredSubUnits.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowOrgChartModal(true)}
            disabled={ahli.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Network className="w-3.5 h-3.5" />
            <span>Jana Carta Automatik</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCertModal(true)}
            disabled={ahli.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white hover:bg-slate-50 border border-[#0F3D5E]/30 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <Award className="w-3.5 h-3.5" />
            <span>Cetak Sijil Jawatan</span>
          </button>
        </div>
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

      {!selectedUnit ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            Tiada unit kokurikulum berdaftar bagi pilihan ini
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Sila masukkan senarai unit sekolah di menu <strong>Tetapan &amp; GAS</strong> atau muat naik data murid (Excel/CSV) di menu <strong>Data Murid</strong> terlebih dahulu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
          {/* Left 8 Cols: 12-Week Syllabus */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Rancangan Tahunan — {selectedUnit}
                  {selectedUnitMeta ? ` (${selectedUnitMeta.type})` : ''}
                </h2>
                <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                  Kemajuan Pelaksanaan: {completedCount} / 12 Minggu Selesai
                  {hasUnsavedSilibus ? ' · Perubahan belum disimpan' : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRancanganModal(true)}
                  disabled={!selectedUnit}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 rounded-lg shadow-xs disabled:opacity-50 whitespace-nowrap cursor-pointer transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak &amp; Muat Turun</span>
                </button>

                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/70 rounded-lg cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {pdfName
                      ? pdfName
                      : currentPdfUrl
                        ? 'Tukar PDF Silibus'
                        : 'Muat Naik PDF Silibus'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => {
                      handlePdfUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                {hasSavedSilibus && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ kind: 'silibus-all' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Padam Silibus</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={savingSilibus || !selectedUnit}
                  onClick={handleSaveSilibus}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingSilibus ? 'Menyimpan...' : 'Simpan Silibus'}</span>
                </button>
              </div>
            </div>

            {pdfData && (
              <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-amber-900 font-medium truncate">
                  <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="truncate">
                    PDF baharu dipilih: <strong>{pdfName}</strong> (tekan{' '}
                    <strong>Simpan Silibus</strong> untuk muat naik)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPdfData('');
                    setPdfName('');
                  }}
                  className="inline-flex items-center gap-1 text-amber-800 hover:text-amber-950 font-semibold shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Batal</span>
                </button>
              </div>
            )}

            {currentPdfUrl && (
              <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                  <FileText className="w-3.5 h-3.5 text-[#0F3D5E]" />
                  <span>Dokumen PDF Silibus Rasmi telah dimuat naik</span>
                </span>
                <div className="flex items-center gap-3">
                  <a
                    href={currentPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F3D5E] hover:underline"
                  >
                    <span>Buka PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ kind: 'silibus-pdf' })}
                    className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Padam PDF</span>
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {topics.map((item, idx) => {
                const hasRowData = Boolean(item.topic.trim() || item.skill.trim() || item.done);
                return (
                  <div
                    key={item.week}
                    className="px-6 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <div className="sm:col-span-2 flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) => updateTopic(idx, { done: e.target.checked })}
                        id={`week-done-${idx}`}
                        className="w-4 h-4 rounded border-slate-300 text-[#0F3D5E] cursor-pointer"
                      />
                      <label
                        htmlFor={`week-done-${idx}`}
                        className="text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {item.week}
                      </label>
                    </div>

                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        value={item.topic}
                        onChange={(e) => updateTopic(idx, { topic: e.target.value })}
                        placeholder={`Topik aktiviti ${item.week}...`}
                        className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={item.skill}
                        onChange={(e) => updateTopic(idx, { skill: e.target.value })}
                        placeholder="Kemahiran / Fokus"
                        className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={!hasRowData}
                        onClick={() => clearWeekTopic(idx)}
                        title={`Kosongkan ${item.week}`}
                        aria-label={`Kosongkan ${item.week}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-slate-400 cursor-pointer disabled:cursor-default transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right 4 Cols: Carta Organisasi Unit */}
          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Carta Organisasi Unit
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Muat naik, edit nama/fail atau padam carta organisasi {selectedUnit}.
              </p>
            </div>

            <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
              {currentCarta?.fileUrl && !currentCarta.fileUrl.endsWith('.pdf') ? (
                <ImageWithFallback
                  src={currentCarta.fileUrl}
                  alt={`Carta Organisasi ${selectedUnit}`}
                  fallbackLabel="Carta Organisasi"
                  className="w-full h-full object-contain bg-white"
                />
              ) : currentCarta?.fileUrl ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                  <FileText className="w-8 h-8 text-[#0F3D5E] mb-2" />
                  <p className="text-xs font-semibold text-slate-800 truncate max-w-full">
                    {currentCarta.fileName}
                  </p>
                  <a
                    href={currentCarta.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D5E] hover:underline"
                  >
                    <span>Papar Dokumen</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-400">
                  <FileText className="w-7 h-7 mb-1.5" />
                  <span className="text-xs font-medium text-slate-500">
                    Belum ada carta dimuat naik
                  </span>
                </div>
              )}
            </div>

            {currentCarta && (
              <div className="text-xs text-slate-500 space-y-0.5">
                <p className="truncate font-medium text-slate-700">
                  Fail: {currentCarta.fileName}
                </p>
                <p className="font-mono-tabular">Dikemas kini: {currentCarta.updatedAt}</p>
              </div>
            )}

            <div className="space-y-2">
              {currentCarta && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleOpenEditCarta}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F3D5E] bg-slate-50 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Carta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ kind: 'carta' })}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-slate-50 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Padam Carta</span>
                  </button>
                </div>
              )}

              <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>
                  {uploadingCarta
                    ? 'Memuat Naik Carta...'
                    : currentCarta
                      ? 'Ganti Fail Carta Baharu'
                      : 'Muat Naik Carta Baharu'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => {
                    handleUploadCarta(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* Modal Edit Carta Organisasi */}
      {showEditCartaModal && currentCarta && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                Edit Carta Organisasi
              </h3>
              <button
                type="button"
                onClick={() => setShowEditCartaModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditCarta} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unit
                </label>
                <input
                  type="text"
                  value={selectedUnit}
                  disabled
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Fail / Tajuk Carta
                </label>
                <input
                  type="text"
                  value={editCartaName}
                  onChange={(e) => setEditCartaName(e.target.value)}
                  placeholder="cth: Carta Organisasi Pengakap 2026"
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tukar Fail Imej / PDF (Pilihan)
                </label>
                <label className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-4 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-700">
                    {editCartaPickedName
                      ? editCartaPickedName
                      : 'Pilih fail baharu jika mahu menggantikan carta sedia ada'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    JPG, PNG atau PDF
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      handlePickReplacementCarta(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditCartaModal(false)}
                  disabled={savingEditCarta}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEditCarta}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {savingEditCarta ? 'Menyimpan...' : 'Simpan Kemas Kini'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pengesahan Padam (Carta / PDF Silibus / Semua Silibus) */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {confirmDelete.kind === 'carta'
                    ? 'Padam Carta Organisasi?'
                    : confirmDelete.kind === 'silibus-pdf'
                      ? 'Padam Dokumen PDF Silibus?'
                      : 'Padam Semua Silibus Unit?'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmDelete.kind === 'carta' ? (
                    <>
                      Adakah anda pasti mahu memadam carta organisasi bagi{' '}
                      <span className="font-semibold text-slate-900">{selectedUnit}</span>?
                    </>
                  ) : confirmDelete.kind === 'silibus-pdf' ? (
                    <>
                      Dokumen PDF silibus bagi{' '}
                      <span className="font-semibold text-slate-900">{selectedUnit}</span>{' '}
                      akan dibuang, tetapi senarai topik 12 minggu akan dikekalkan.
                    </>
                  ) : (
                    <>
                      Semua topik 12 minggu dan dokumen PDF silibus bagi{' '}
                      <span className="font-semibold text-slate-900">{selectedUnit}</span>{' '}
                      akan dipadam daripada pangkalan data.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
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

      <UnitOrgChartModal
        isOpen={showOrgChartModal}
        onClose={() => setShowOrgChartModal(false)}
        ahli={ahli}
        units={units}
        schoolProfile={schoolProfile}
        initialMainUnit={selectedMainUnit}
        initialSubUnit={selectedUnit || 'Semua'}
      />

      <CertificatePrintModal
        isOpen={showCertModal}
        onClose={() => setShowCertModal(false)}
        ahli={ahli}
        units={units}
        schoolProfile={schoolProfile}
        initialMainUnit={selectedMainUnit}
        initialSubUnit={selectedUnit || 'Semua'}
      />

      <RancanganTahunanModal
        isOpen={showRancanganModal}
        onClose={() => setShowRancanganModal(false)}
        unitName={selectedUnit}
        unitCategory={selectedUnitMeta?.type}
        topics={topics}
        schoolProfile={schoolProfile}
        pdfUrl={currentPdfUrl}
        hasUnsavedChanges={hasUnsavedSilibus}
      />
    </div>
  );
};
