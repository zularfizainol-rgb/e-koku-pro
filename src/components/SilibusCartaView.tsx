import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Save,
  Upload,
  ExternalLink,
} from 'lucide-react';
import {
  CartaRow,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  MINGGU_OPTIONS,
  SilibusRow,
  UnitCatalogItem,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import { compressImageToBase64, readFileAsBase64 } from '../utils/imageCompress';
import { normalizeUnitKey } from '../utils/unitCatalog';
import { ImageWithFallback } from './ImageWithFallback';

interface SilibusCartaViewProps {
  silibus: SilibusRow[];
  carta: CartaRow[];
  units: UnitCatalogItem[];
  onRefresh: () => Promise<void>;
}

interface EditableTopic {
  week: string;
  topic: string;
  skill: string;
  done: boolean;
}

export const SilibusCartaView: React.FC<SilibusCartaViewProps> = ({
  silibus,
  carta,
  units,
  onRefresh,
}) => {
  const [selectedMainUnit, setSelectedMainUnit] = useState<'Semua' | KategoriUnit>('Semua');
  const [selectedUnit, setSelectedUnit] = useState(units[0]?.name || '');
  const [topics, setTopics] = useState<EditableTopic[]>([]);
  const [pdfData, setPdfData] = useState('');
  const [pdfName, setPdfName] = useState('');
  const [savingSilibus, setSavingSilibus] = useState(false);
  const [uploadingCarta, setUploadingCarta] = useState(false);
  const [feedback, setFeedback] = useState('');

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
    setFeedback('');
  }, [selectedUnit, silibus]);

  const targetSelectedUnitKey = normalizeUnitKey(selectedUnit);
  const currentPdfUrl =
    silibus.find(
      (s) => normalizeUnitKey(s.unit) === targetSelectedUnitKey && s.pdfUrl
    )?.pdfUrl || '';
  const currentCarta = carta.find(
    (c) => normalizeUnitKey(c.unit) === targetSelectedUnitKey
  );

  function updateTopic(idx: number, patch: Partial<EditableTopic>) {
    setTopics((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }

  async function handlePdfUpload(file?: File | null) {
    if (!file) return;
    const base64 = await readFileAsBase64(file);
    setPdfData(base64);
    setPdfName(file.name);
  }

  async function handleSaveSilibus() {
    if (!selectedUnit) return;
    setSavingSilibus(true);
    setFeedback('');
    try {
      await postEkokuAction('SAVE_SILIBUS', {
        unit: selectedUnit,
        topics,
        pdfData,
        pdfName,
      });
      await onRefresh();
      setFeedback(`Rancangan tahunan 12 minggu bagi ${selectedUnit} berjaya disimpan.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menyimpan silibus.');
    } finally {
      setSavingSilibus(false);
    }
  }

  async function handleUploadCarta(file?: File | null) {
    if (!file || !selectedUnit) return;
    setUploadingCarta(true);
    setFeedback('');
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
      setFeedback(`Carta organisasi ${selectedUnit} telah dikemas kini.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal memuat naik carta organisasi.');
    } finally {
      setUploadingCarta(false);
    }
  }

  const completedCount = topics.filter((t) => t.done).length;

  return (
    <div className="space-y-6">
      {/* Header & Unit Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Silibus 12-Minggu & Carta Organisasi Unit
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kemaskini rancangan tahunan perjumpaan mingguan serta muat naik dokumen silibus dan carta organisasi unit.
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
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/70 rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>{pdfName ? pdfName : 'Muat Naik PDF Silibus'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => handlePdfUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>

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

          {currentPdfUrl && (
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <FileText className="w-3.5 h-3.5 text-[#0F3D5E]" />
                <span>Dokumen PDF Silibus Rasmi telah dimuat naik</span>
              </span>
              <a
                href={currentPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#0F3D5E] hover:underline"
              >
                <span>Buka PDF</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {topics.map((item, idx) => (
              <div
                key={item.week}
                className="px-6 py-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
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

                <div className="sm:col-span-6">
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
              </div>
            ))}
          </div>
        </section>

        {/* Right 4 Cols: Carta Organisasi Unit */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Carta Organisasi Unit
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Muat naik imej (JPG/PNG) atau PDF carta organisasi {selectedUnit}.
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

          <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>
              {uploadingCarta ? 'Memuat Naik Carta...' : 'Muat Naik Carta Baharu'}
            </span>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => handleUploadCarta(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </section>
      </div>
      )}
    </div>
  );
};
