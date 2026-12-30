import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AhliJawatan,
  BULAN_OPTIONS,
  JenisLaporanOPR,
  KategoriUnit,
  KBAT_OPTIONS,
  LaporanOPR,
  MINGGU_OPTIONS,
  PENCAPAIAN_OPTIONS,
  PerananPengguna,
  PERINGKAT_PROGRAM_OPTIONS,
  PIKEBM_OPTIONS,
  RekodKehadiran,
  REPORT_CATEGORY_OPTIONS,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import { compressImageToBase64 } from '../utils/imageCompress';
import {
  findUnitKategori,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { ImageWithFallback } from './ImageWithFallback';
import { OprDocumentSheet } from './OprDocumentSheet';

interface ReportsViewProps {
  reports: LaporanOPR[];
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  role: PerananPengguna;
  selectedReport: LaporanOPR | null;
  onSelectReport: (rep: LaporanOPR | null) => void;
  showNewModal: boolean;
  onSetShowNewModal: (val: boolean) => void;
  onRefresh: () => Promise<void>;
}

const UNIT_BESAR_LIST: KategoriUnit[] = [
  'Unit Beruniform',
  'Kelab & Persatuan',
  'Sukan & Permainan',
  'Rumah Sukan',
];

const ASSEMBLY_ALL_OPTION = 'Semua Unit (Perhimpunan Sekolah)';
const MANUAL_UNIT_SENTINEL = '__MANUAL_UNIT__';
const MAX_REPORT_IMAGES = 4;

const normalizeReportCategory = (cat?: string): JenisLaporanOPR => {
  if (cat === 'Laporan Perhimpunan Kokurikulum Bulanan') {
    return 'Laporan Perhimpunan Bulanan Kokurikulum';
  }
  if (
    cat === 'Laporan Perjumpaan Mingguan' ||
    cat === 'Laporan Perhimpunan Bulanan Kokurikulum' ||
    cat === 'Laporan Pertandingan / Program'
  ) {
    return cat;
  }
  return 'Laporan Perjumpaan Mingguan';
};

function parseStreamAttendance(attendanceStr?: string): {
  h4: string;
  j4: string;
  h5: string;
  j5: string;
  h6: string;
  j6: string;
} {
  const s = String(attendanceStr || '');
  const pick = (label: string) => {
    const m = s.match(new RegExp(`Thn\\s*${label}:\\s*(\\d+)\\s*/\\s*(\\d+)`, 'i'));
    return m ? { h: m[1], j: m[2] } : { h: '', j: '' };
  };
  const t4 = pick('4');
  const t5 = pick('5');
  const t6 = pick('6');
  return { h4: t4.h, j4: t4.j, h5: t5.h, j5: t5.j, h6: t6.h, j6: t6.j };
}

function emptyImageSlots(): string[] {
  return Array.from({ length: MAX_REPORT_IMAGES }, () => '');
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  reports,
  ahli,
  kehadiran,
  units,
  schoolProfile,
  role,
  selectedReport,
  onSelectReport,
  showNewModal,
  onSetShowNewModal,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');
  const [reportTypeFilter, setReportTypeFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Verify state
  const [verifierName, setVerifierName] = useState(
    'Pn. Hajah Rosnah binti Ismail (GPK Kokurikulum)'
  );
  const [verifying, setVerifying] = useState(false);

  // Delete confirmation modal state
  const [reportToDelete, setReportToDelete] = useState<LaporanOPR | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Create / Edit Modal State
  const [editingReport, setEditingReport] = useState<LaporanOPR | null>(null);
  const [isPreviewStep, setIsPreviewStep] = useState(false);
  const [manualUnitMode, setManualUnitMode] = useState(false);

  const [reportCategory, setReportCategory] = useState<JenisLaporanOPR>(
    'Laporan Perjumpaan Mingguan'
  );
  const [unitBesar, setUnitBesar] = useState<KategoriUnit>('Unit Beruniform');
  const [unit, setUnit] = useState(
    () => units.find((u) => u.type === 'Unit Beruniform')?.name || ''
  );
  const [week, setWeek] = useState('Minggu 1');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  // 3-Aliran Attendance (Tahun 4 / 5 / 6)
  const [hadirT4, setHadirT4] = useState('');
  const [jumlahT4, setJumlahT4] = useState('');
  const [hadirT5, setHadirT5] = useState('');
  const [jumlahT5, setJumlahT5] = useState('');
  const [hadirT6, setHadirT6] = useState('');
  const [jumlahT6, setJumlahT6] = useState('');

  const [pikebm, setPikebm] = useState(PIKEBM_OPTIONS[0]);
  const [kbat, setKbat] = useState(KBAT_OPTIONS[0]);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [administrator, setAdministrator] = useState('');
  const [objective, setObjective] = useState('');
  const [constraints, setConstraints] = useState('');
  const [participantCount, setParticipantCount] = useState('');
  const [achievement, setAchievement] = useState(PENCAPAIAN_OPTIONS[0]);
  const [summary, setSummary] = useState('');
  const [impact, setImpact] = useState('');
  const [teacher, setTeacher] = useState('');
  const [images, setImages] = useState<string[]>(() => emptyImageSlots());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const filteredSmallUnits = useMemo(
    () => units.filter((u) => u.type === unitBesar),
    [units, unitBesar]
  );

  const isWeeklyReport = reportCategory === 'Laporan Perjumpaan Mingguan';
  const isAssemblyReport = reportCategory === 'Laporan Perhimpunan Bulanan Kokurikulum';
  const isCompetitionReport = reportCategory === 'Laporan Pertandingan / Program';

  // Ensure default unit only fills in when creating a new report with empty unit and NOT manual entry
  useEffect(() => {
    if (!showNewModal || editingReport || manualUnitMode || isCompetitionReport) return;
    if (isAssemblyReport) {
      if (!unit) setUnit(ASSEMBLY_ALL_OPTION);
      return;
    }
    if (
      !unit &&
      filteredSmallUnits.length > 0
    ) {
      setUnit(filteredSmallUnits[0].name);
    }
  }, [
    showNewModal,
    editingReport,
    manualUnitMode,
    isCompetitionReport,
    isAssemblyReport,
    unit,
    filteredSmallUnits,
  ]);

  const periodOptions = isAssemblyReport
    ? BULAN_OPTIONS
    : isCompetitionReport
      ? PERINGKAT_PROGRAM_OPTIONS
      : MINGGU_OPTIONS;

  function resetFormFields() {
    setEditingReport(null);
    setIsPreviewStep(false);
    setManualUnitMode(false);
    setReportCategory('Laporan Perjumpaan Mingguan');
    setUnitBesar('Unit Beruniform');
    setUnit(units.find((u) => u.type === 'Unit Beruniform')?.name || '');
    setWeek('Minggu 1');
    setDate(new Date().toISOString().slice(0, 10));
    setHadirT4('');
    setJumlahT4('');
    setHadirT5('');
    setJumlahT5('');
    setHadirT6('');
    setJumlahT6('');
    setPikebm(PIKEBM_OPTIONS[0]);
    setKbat(KBAT_OPTIONS[0]);
    setTitle('');
    setLocation('');
    setAdministrator('');
    setObjective('');
    setConstraints('');
    setParticipantCount('');
    setAchievement(PENCAPAIAN_OPTIONS[0]);
    setSummary('');
    setImpact('');
    setTeacher('');
    setImages(emptyImageSlots());
    setFormError('');
  }

  function handleOpenNewReportModal() {
    resetFormFields();
    onSetShowNewModal(true);
  }

  function handleCloseFormModal() {
    onSetShowNewModal(false);
    setIsPreviewStep(false);
    setEditingReport(null);
    setFormError('');
  }

  function handleOpenEditReport(rep: LaporanOPR) {
    const normalizedCat = normalizeReportCategory(rep.reportCategory);
    const isRepComp = normalizedCat === 'Laporan Pertandingan / Program';
    const isRepAssembly = normalizedCat === 'Laporan Perhimpunan Bulanan Kokurikulum';
    const inferredUnitBesar: KategoriUnit = UNIT_BESAR_LIST.includes(rep.type as KategoriUnit)
      ? (rep.type as KategoriUnit)
      : findUnitKategori(rep.unit, units, rep.type);

    const parsedAtt = parseStreamAttendance(rep.attendance);
    const nextImgs = Array.from({ length: MAX_REPORT_IMAGES }, (_, i) => rep.customImages?.[i] || '');

    setEditingReport(rep);
    setIsPreviewStep(false);
    setFormError('');
    setReportCategory(normalizedCat);
    setUnitBesar(inferredUnitBesar);
    setUnit(isRepComp ? '' : rep.unit || (isRepAssembly ? ASSEMBLY_ALL_OPTION : ''));

    // Check if existing unit belongs to the selected unit besar dropdown list
    if (isRepAssembly) {
      const inList =
        rep.unit === ASSEMBLY_ALL_OPTION ||
        units.some(
          (u) =>
            u.type === inferredUnitBesar &&
            normalizeUnitKey(u.name) === normalizeUnitKey(rep.unit)
        );
      setManualUnitMode(!inList && Boolean(rep.unit));
    } else if (!isRepComp) {
      const inList = units.some(
        (u) =>
          u.type === inferredUnitBesar &&
          normalizeUnitKey(u.name) === normalizeUnitKey(rep.unit)
      );
      setManualUnitMode(!inList && Boolean(rep.unit));
    } else {
      setManualUnitMode(false);
    }

    setWeek(
      rep.week ||
        (isRepAssembly
          ? BULAN_OPTIONS[new Date().getMonth()] || 'Bulan Januari'
          : isRepComp
            ? PERINGKAT_PROGRAM_OPTIONS[0]
            : 'Minggu 1')
    );
    setDate(rep.date || new Date().toISOString().slice(0, 10));
    setHadirT4(parsedAtt.h4);
    setJumlahT4(parsedAtt.j4);
    setHadirT5(parsedAtt.h5);
    setJumlahT5(parsedAtt.j5);
    setHadirT6(parsedAtt.h6);
    setJumlahT6(parsedAtt.j6);
    setPikebm(
      rep.pikebm && rep.pikebm !== '-' && PIKEBM_OPTIONS.includes(rep.pikebm)
        ? rep.pikebm
        : PIKEBM_OPTIONS[0]
    );
    setKbat(
      rep.kbat && rep.kbat !== '-' && KBAT_OPTIONS.includes(rep.kbat)
        ? rep.kbat
        : KBAT_OPTIONS[0]
    );
    setTitle(rep.title || '');
    setLocation(rep.location || '');
    setAdministrator(rep.administrator || '');
    setObjective(rep.objective || '');
    setConstraints(rep.constraints || '');
    setParticipantCount(rep.participantCount || '');
    setAchievement(
      rep.achievement && PENCAPAIAN_OPTIONS.includes(rep.achievement)
        ? rep.achievement
        : PENCAPAIAN_OPTIONS[0]
    );
    setSummary(rep.summary || '');
    setImpact(rep.impact || '');
    setTeacher(rep.teacher || '');
    setImages(nextImgs);

    onSelectReport(null);
    onSetShowNewModal(true);
  }

  function handleChangeReportCategory(nextCategory: JenisLaporanOPR) {
    setReportCategory(nextCategory);
    setManualUnitMode(false);
    setFormError('');
    if (nextCategory === 'Laporan Perhimpunan Bulanan Kokurikulum') {
      setUnitBesar('Unit Beruniform');
      setUnit(ASSEMBLY_ALL_OPTION);
      setWeek(BULAN_OPTIONS[new Date().getMonth()] || 'Bulan Januari');
    } else if (nextCategory === 'Laporan Pertandingan / Program') {
      setWeek(PERINGKAT_PROGRAM_OPTIONS[0]);
    } else {
      setWeek('Minggu 1');
      const matchesCurrent = units.some(
        (u) =>
          u.type === unitBesar &&
          normalizeUnitKey(u.name) === normalizeUnitKey(unit)
      );
      if (!matchesCurrent) {
        const firstUnit = units.find((u) => u.type === unitBesar);
        setUnit(firstUnit?.name || '');
      }
    }
  }

  function handleChangeUnitBesar(nextCat: KategoriUnit) {
    setUnitBesar(nextCat);
    setManualUnitMode(false);
    if (isAssemblyReport) {
      setUnit(ASSEMBLY_ALL_OPTION);
    } else {
      const firstUnit = units.find((u) => u.type === nextCat);
      setUnit(firstUnit?.name || '');
    }
  }

  function handleUnitSmallSelect(value: string) {
    if (value === MANUAL_UNIT_SENTINEL) {
      setManualUnitMode(true);
      setUnit('');
    } else {
      setManualUnitMode(false);
      setUnit(value);
    }
  }

  const filteredReports = reports.filter((r) => {
    const matchCat =
      catFilter === 'Semua' ||
      r.type === catFilter ||
      findUnitKategori(r.unit, units, r.type) === catFilter;
    const effectiveCategory = normalizeReportCategory(r.reportCategory);
    const matchReportType =
      reportTypeFilter === 'Semua' || effectiveCategory === reportTypeFilter;
    const matchStatus =
      statusFilter === 'Semua' || String(r.status || '').trim() === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.unit.toLowerCase().includes(q) ||
      r.teacher.toLowerCase().includes(q);
    return matchCat && matchReportType && matchStatus && matchSearch;
  });

  function pullAttendanceFromLog() {
    setFormError('');
    const targetUnitKey = normalizeUnitKey(unit);
    const unitMembers = ahli.filter((a) => normalizeUnitKey(a.unit) === targetUnitKey);
    const log = kehadiran.find(
      (k) => normalizeUnitKey(k.unit) === targetUnitKey && k.week === week
    );

    if (unitMembers.length === 0 && !log) {
      setFormError(`Tiada rekod ahli atau kehadiran ditemui untuk ${unit} (${week}).`);
      return;
    }

    const absentSet = new Set(
      (log?.absentIds || []).map((id) => String(id).trim().toLowerCase())
    );
    const calcStream = (streamName: string) => {
      const list = unitMembers.filter(
        (m) => normalizeTahunLabel(m.tahun, m.kelas) === streamName
      );
      const total = list.length;
      const present = list.filter(
        (m) => !absentSet.has(String(m.studentId || '').trim().toLowerCase())
      ).length;
      return { present, total };
    };

    const t4 = calcStream('Tahun 4');
    const t5 = calcStream('Tahun 5');
    const t6 = calcStream('Tahun 6');

    setHadirT4(String(t4.present));
    setJumlahT4(String(t4.total));
    setHadirT5(String(t5.present));
    setJumlahT5(String(t5.total));
    setHadirT6(String(t6.present));
    setJumlahT6(String(t6.total));
  }

  function buildFormattedAttendance(): string {
    const h4 = Number(hadirT4 || 0);
    const j4 = Number(jumlahT4 || 0);
    const h5 = Number(hadirT5 || 0);
    const j5 = Number(jumlahT5 || 0);
    const h6 = Number(hadirT6 || 0);
    const j6 = Number(jumlahT6 || 0);
    const totalHadir = h4 + h5 + h6;
    const totalJumlah = j4 + j5 + j6;

    if (totalJumlah === 0 && totalHadir === 0) {
      return editingReport?.attendance && editingReport.attendance !== '-'
        ? editingReport.attendance
        : 'Direkodkan';
    }

    const parts: string[] = [];
    if (j4 > 0 || h4 > 0) parts.push(`Thn 4: ${h4}/${j4}`);
    if (j5 > 0 || h5 > 0) parts.push(`Thn 5: ${h5}/${j5}`);
    if (j6 > 0 || h6 > 0) parts.push(`Thn 6: ${h6}/${j6}`);

    return `${totalHadir} / ${totalJumlah} Murid (${parts.join(', ')})`;
  }

  async function handleImageSlotChange(index: number, file?: File | null) {
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 960, 0.72);
      setImages((prev) => {
        const next = [...prev];
        next[index] = compressed;
        return next;
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  }

  function clearImageSlot(index: number) {
    setImages((prev) => {
      const next = [...prev];
      next[index] = '';
      return next;
    });
  }

  function validateReportForm(): string | null {
    if (isCompetitionReport) {
      if (!title.trim() || !participantCount.trim() || !summary.trim() || !teacher.trim()) {
        return 'Sila lengkapkan Nama Pertandingan/Program, Bilangan Murid, Laporan Pertandingan dan Nama Guru Pengiring.';
      }
      return null;
    }
    if (!unit.trim() || (isWeeklyReport && !title.trim()) || !summary.trim() || !teacher.trim()) {
      return isWeeklyReport
        ? 'Sila lengkapkan nama unit, tajuk aktiviti, ringkasan pelaksanaan aktiviti dan nama guru penasihat.'
        : 'Sila pilih atau taip subunit bertugas, isi ringkasan pelaksanaan aktiviti dan nama guru bertugas.';
    }
    return null;
  }

  function buildDraftReport(): LaporanOPR {
    const cleanUnit = unit.trim();
    const resolvedTitle =
      isWeeklyReport || isCompetitionReport
        ? title.trim()
        : `${reportCategory} — ${cleanUnit} (${week})`;

    return {
      id: editingReport ? editingReport.id : Date.now(),
      reportCategory,
      type: isCompetitionReport ? 'Pertandingan / Program' : unitBesar,
      unit: isCompetitionReport ? `Peringkat ${week}` : cleanUnit,
      week,
      date,
      attendance: isWeeklyReport ? buildFormattedAttendance() : '-',
      location: isWeeklyReport ? location.trim() || undefined : undefined,
      administrator: isAssemblyReport ? administrator.trim() || undefined : undefined,
      objective: isAssemblyReport ? objective.trim() || undefined : undefined,
      constraints: isAssemblyReport ? constraints.trim() || undefined : undefined,
      participantCount: isCompetitionReport ? participantCount.trim() : undefined,
      achievement: isCompetitionReport ? achievement : undefined,
      pikebm: isWeeklyReport ? pikebm : '-',
      kbat: isWeeklyReport ? kbat : '-',
      title: resolvedTitle,
      summary: summary.trim(),
      impact: impact.trim() || 'Objektif pelaksanaan aktiviti tercapai dengan jayanya.',
      teacher: teacher.trim(),
      status: editingReport ? editingReport.status : 'Menunggu Pengesahan',
      verifiedBy: editingReport ? editingReport.verifiedBy : '',
      verifiedDate: editingReport ? editingReport.verifiedDate : '',
      customImages: Array.from({ length: MAX_REPORT_IMAGES }, (_, i) => images[i] || ''),
    };
  }

  function handleOpenPreview() {
    const err = validateReportForm();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setIsPreviewStep(true);
  }

  async function handleSaveReport(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const err = validateReportForm();
    if (err) {
      setFormError(err);
      setIsPreviewStep(false);
      return;
    }

    setFormError('');
    setSubmitting(true);
    setBanner(null);
    try {
      const payload = buildDraftReport();
      if (editingReport) {
        await postEkokuAction('UPDATE_REPORT', payload);
        setBanner({
          type: 'success',
          text: `Laporan "${payload.title}" berjaya dikemas kini.`,
        });
      } else {
        await postEkokuAction('SUBMIT_REPORT', payload);
        setBanner({
          type: 'success',
          text: `Laporan "${payload.title}" berjaya dihantar ke arkib.`,
        });
      }
      await onRefresh();
      handleCloseFormModal();
      resetFormFields();
    } catch (errObj) {
      setFormError(
        errObj instanceof Error
          ? errObj.message
          : editingReport
            ? 'Gagal mengemas kini laporan OPR.'
            : 'Gagal menghantar laporan OPR.'
      );
      setIsPreviewStep(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteReport() {
    if (!reportToDelete) return;
    setDeleting(true);
    setBanner(null);
    try {
      await postEkokuAction('DELETE_REPORT', { id: reportToDelete.id });
      await onRefresh();
      if (selectedReport?.id === reportToDelete.id) {
        onSelectReport(null);
      }
      setBanner({
        type: 'success',
        text: `Laporan "${reportToDelete.title}" telah dipadam.`,
      });
      setReportToDelete(null);
    } catch (errObj) {
      setBanner({
        type: 'error',
        text: errObj instanceof Error ? errObj.message : 'Gagal memadam laporan OPR.',
      });
      setReportToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleVerifyReport(report: LaporanOPR) {
    if (!verifierName.trim()) return;
    setVerifying(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await postEkokuAction('VERIFY_REPORT', {
        id: report.id,
        verifiedBy: verifierName.trim(),
        verifiedDate: today,
      });
      await onRefresh();
      onSelectReport({
        ...report,
        status: 'Disahkan',
        verifiedBy: verifierName.trim(),
        verifiedDate: today,
      });
      setBanner({
        type: 'success',
        text: `Laporan "${report.title}" berjaya disahkan secara digital.`,
      });
    } finally {
      setVerifying(false);
    }
  }

  // Compute dropdown value strictly scoped to selected unitBesar
  const assemblySelectValue = useMemo(() => {
    if (manualUnitMode) return MANUAL_UNIT_SENTINEL;
    if (!unit) return ASSEMBLY_ALL_OPTION;
    if (unit === ASSEMBLY_ALL_OPTION) return ASSEMBLY_ALL_OPTION;
    const matchInCategory = filteredSmallUnits.find(
      (u) => normalizeUnitKey(u.name) === normalizeUnitKey(unit)
    );
    return matchInCategory ? matchInCategory.name : MANUAL_UNIT_SENTINEL;
  }, [manualUnitMode, unit, filteredSmallUnits]);

  const weeklySelectValue = useMemo(() => {
    if (manualUnitMode) return MANUAL_UNIT_SENTINEL;
    if (filteredSmallUnits.length === 0) return MANUAL_UNIT_SENTINEL;
    const matchInCategory = filteredSmallUnits.find(
      (u) => normalizeUnitKey(u.name) === normalizeUnitKey(unit)
    );
    return matchInCategory ? matchInCategory.name : MANUAL_UNIT_SENTINEL;
  }, [manualUnitMode, unit, filteredSmallUnits]);

  const previewReport = isPreviewStep ? buildDraftReport() : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Arkib & Pengesahan Laporan OPR
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            One Page Report mingguan, perhimpunan bulanan & pertandingan lengkap dengan pratonton sebelum hantar, suntingan, dan 4 gambar evidens.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNewReportModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Hantar Laporan OPR</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 no-print ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari unit, tajuk aktiviti atau guru..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {['Semua', ...UNIT_BESAR_LIST].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === c
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <select
            value={reportTypeFilter}
            onChange={(e) => setReportTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="Semua">Semua Jenis Laporan</option>
            {REPORT_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="Semua">Semua Status</option>
            <option value="Menunggu Pengesahan">Menunggu Pengesahan</option>
            <option value="Disahkan">Disahkan</option>
          </select>
        </div>
      </div>

      {/* Reports Grid */}
      {filteredReports.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center no-print">
          <p className="text-sm text-slate-600 mb-3">
            Tiada laporan OPR sepadan dengan kriteria carian anda.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCatFilter('Semua');
              setReportTypeFilter('Semua');
              setStatusFilter('Semua');
            }}
            className="px-4 py-2 text-xs font-semibold text-[#0F3D5E] border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Set Semula Tapisan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 no-print">
          {filteredReports.map((rep) => {
            const visibleImgs = (rep.customImages || []).slice(0, MAX_REPORT_IMAGES);
            const coverImg = visibleImgs.find((img) => Boolean(img));
            const imgCount = visibleImgs.filter(Boolean).length;
            const isVerified = rep.status === 'Disahkan';
            const isWeeklyCard =
              !rep.reportCategory ||
              rep.reportCategory === 'Laporan Perjumpaan Mingguan';
            const isCompCard = rep.reportCategory === 'Laporan Pertandingan / Program';

            return (
              <article
                key={rep.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 hover:shadow-sm transition-all"
              >
                <div className="aspect-[16/10] w-full overflow-hidden border-b border-slate-200 bg-slate-100 relative">
                  <ImageWithFallback
                    src={coverImg}
                    alt={rep.title}
                    fallbackLabel={isCompCard ? rep.title : rep.unit}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 text-[10px] font-semibold font-mono-tabular bg-slate-900/75 text-white rounded">
                    {imgCount} / 4 gambar
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    {!isWeeklyCard && (
                      <div className="text-[11px] font-semibold text-[#0F3D5E] mb-1">
                        {normalizeReportCategory(rep.reportCategory)}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mb-2">
                      {isCompCard ? (
                        <>
                          <span className="font-semibold text-slate-800">
                            Peringkat {rep.week}
                          </span>
                          {rep.achievement && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-700">
                                {rep.achievement}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{rep.date}</span>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-slate-800">{rep.unit}</span>
                          <span aria-hidden="true">·</span>
                          <span>{rep.week}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{rep.date}</span>
                        </>
                      )}
                    </div>

                    {(isWeeklyCard || isCompCard) && (
                      <h2 className="text-base font-semibold text-slate-900 leading-snug mb-2">
                        {rep.title}
                      </h2>
                    )}

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {rep.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 gap-2">
                      {isWeeklyCard ? (
                        <span className="font-mono-tabular truncate">
                          Hadir: {rep.attendance}
                        </span>
                      ) : isCompCard && rep.participantCount ? (
                        <span className="font-mono-tabular truncate">
                          Penyertaan: {rep.participantCount} Murid
                        </span>
                      ) : (
                        <span className="truncate">{rep.teacher}</span>
                      )}
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Disahkan</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Menunggu</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditReport(rep)}
                          title="Edit Laporan"
                          aria-label={`Edit laporan ${rep.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F3D5E] bg-slate-50 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportToDelete(rep)}
                          title="Padam Laporan"
                          aria-label={`Padam laporan ${rep.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-slate-50 hover:bg-rose-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Padam</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectReport(rep)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {role === 'GPK / SU Koku' && !isVerified
                          ? 'Semak & Sahkan'
                          : 'Buka OPR'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Paparan & Pengesahan OPR Lengkap */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto print:static print:p-0 print:bg-white">
          <div className="w-full max-w-4xl my-4 sm:my-6 space-y-3 print-only-sheet print:my-0">
            {/* Modal Toolbar (Hidden when printing) */}
            <div className="px-5 py-3 bg-white border border-slate-200 rounded-xl shadow-lg flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="text-xs font-semibold text-slate-600 font-mono-tabular">
                Rujukan: #OPR-{selectedReport.id} · {selectedReport.type}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenEditReport(selectedReport)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-slate-200 rounded-lg hover:bg-sky-50 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportToDelete(selectedReport)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-slate-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Padam</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak OPR (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectReport(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                  aria-label="Tutup paparan OPR"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Professional Printable A4 OPR Document Sheet */}
            <OprDocumentSheet
              report={selectedReport}
              schoolProfile={schoolProfile}
              verifierSlot={
                <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-md space-y-2">
                  <p className="text-[11px] font-semibold text-amber-800">
                    Status: Menunggu Pengesahan
                  </p>
                  {role === 'GPK / SU Koku' ? (
                    <div className="space-y-2 no-print">
                      <input
                        type="text"
                        value={verifierName}
                        onChange={(e) => setVerifierName(e.target.value)}
                        placeholder="Nama & Jawatan Pengesah"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                      />
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => handleVerifyReport(selectedReport)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {verifying ? 'Mengesahkan...' : 'Sahkan Laporan Ini'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-600 no-print">
                      Tukar peranan kepada <span className="font-semibold">GPK / SU Koku</span>{' '}
                      untuk pengesahan digital.
                    </p>
                  )}
                </div>
              }
            />
          </div>
        </div>
      )}

      {/* Modal Hantar / Edit Laporan OPR (dengan Langkah Pratonton) */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl my-6 overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {isPreviewStep
                    ? editingReport
                      ? 'Pratonton Sebelum Simpan Kemas Kini'
                      : 'Pratonton Laporan OPR Sebelum Hantar'
                    : editingReport
                      ? `Edit Laporan OPR (#OPR-${editingReport.id})`
                      : 'Hantar Laporan OPR Baharu'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isPreviewStep
                    ? 'Semak susunan rasmi laporan A4 di bawah. Jika ada kesilapan, tekan Kembali Edit.'
                    : isWeeklyReport
                      ? 'Pilih Unit Besar & Unit Kecil, rekod kehadiran 3 aliran (Tahun 4/5/6), isi aktiviti serta sehingga 4 gambar evidens.'
                      : isCompetitionReport
                        ? 'Isi butiran pertandingan/program, peringkat, bilangan murid, pencapaian, laporan serta sehingga 4 gambar evidens.'
                        : 'Pilih Unit Besar & unit kecil bertugas, bulan perhimpunan, isi Nama Pentadbir, Objektif, Program/Aktiviti, Kekangan, Refleksi/Impak serta 4 gambar aktiviti.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseFormModal}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                aria-label="Tutup borang"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPreviewStep && previewReport ? (
              <div className="p-5 sm:p-6 bg-slate-100/70 space-y-4">
                <OprDocumentSheet
                  report={previewReport}
                  schoolProfile={schoolProfile}
                  isPreview
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsPreviewStep(false)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali Edit</span>
                  </button>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCloseFormModal}
                      disabled={submitting}
                      className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveReport()}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {submitting
                          ? editingReport
                            ? 'Menyimpan...'
                            : 'Menghantar...'
                          : editingReport
                            ? 'Sahkan & Simpan Kemas Kini'
                            : 'Sahkan & Hantar Laporan'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveReport} className="p-6 space-y-5">
                {formError && (
                  <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {editingReport && editingReport.status === 'Disahkan' && (
                  <div className="p-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                    Nota: Laporan ini telah disahkan oleh <strong>{editingReport.verifiedBy}</strong>. Suntingan akan mengekalkan status pengesahan sedia ada.
                  </div>
                )}

                {/* Jenis Laporan Dropdown */}
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Jenis Laporan OPR
                  </label>
                  <select
                    value={reportCategory}
                    onChange={(e) =>
                      handleChangeReportCategory(e.target.value as JenisLaporanOPR)
                    }
                    className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
                  >
                    {REPORT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {isCompetitionReport ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Pertandingan / Program
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="cth: Kejohanan Bola Sepak MSSD / Karnival STEM Peringkat Daerah"
                        required
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Peringkat
                        </label>
                        <select
                          value={week}
                          onChange={(e) => setWeek(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {PERINGKAT_PROGRAM_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tarikh Pertandingan / Program
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Bilangan Murid
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={participantCount}
                          onChange={(e) => setParticipantCount(e.target.value)}
                          placeholder="cth: 15"
                          required
                          className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Pencapaian
                        </label>
                        <select
                          value={achievement}
                          onChange={(e) => setAchievement(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {PENCAPAIAN_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : isAssemblyReport ? (
                  /* Laporan Perhimpunan Bulanan: Unit Kecil ditapis ikut Unit Besar */
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          1. Unit Besar Kokurikulum
                        </label>
                        <select
                          value={unitBesar}
                          onChange={(e) => handleChangeUnitBesar(e.target.value as KategoriUnit)}
                          className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
                        >
                          {UNIT_BESAR_LIST.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          2. Unit Kecil ({unitBesar})
                        </label>
                        <select
                          value={assemblySelectValue}
                          onChange={(e) => handleUnitSmallSelect(e.target.value)}
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          <option value={ASSEMBLY_ALL_OPTION}>
                            {ASSEMBLY_ALL_OPTION}
                          </option>
                          {filteredSmallUnits.map((u) => (
                            <option key={`${unitBesar}-${u.name}`} value={u.name}>
                              {u.name}
                            </option>
                          ))}
                          <option value={MANUAL_UNIT_SENTINEL}>
                            Lain-lain (Taip Nama Unit Manual)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Bulan Perhimpunan
                        </label>
                        <select
                          value={week}
                          onChange={(e) => setWeek(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {BULAN_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tarikh Pelaksanaan
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                        />
                      </div>
                    </div>

                    {manualUnitMode && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Taip Nama Unit ({unitBesar})
                        </label>
                        <input
                          type="text"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder={`Taip nama unit bagi kategori ${unitBesar}...`}
                          required
                          className="w-full px-3 py-2 text-sm border border-[#0F3D5E]/40 rounded-lg bg-white"
                        />
                      </div>
                    )}

                    {filteredSmallUnits.length === 0 && !manualUnitMode && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Belum ada unit <strong>{unitBesar}</strong> didaftarkan dalam sistem. Pilih <strong>Lain-lain (Taip Nama Unit Manual)</strong> di atas atau daftarkan unit di menu <strong>Tetapan &amp; GAS</strong>.
                      </p>
                    )}
                  </div>
                ) : (
                  /* Laporan Perjumpaan Mingguan: Unit Kecil ditapis ketat ikut Unit Besar */
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          1. Unit Besar Kokurikulum
                        </label>
                        <select
                          value={unitBesar}
                          onChange={(e) => handleChangeUnitBesar(e.target.value as KategoriUnit)}
                          className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
                        >
                          {UNIT_BESAR_LIST.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          2. Unit Kecil ({unitBesar})
                        </label>
                        {filteredSmallUnits.length > 0 ? (
                          <select
                            value={weeklySelectValue}
                            onChange={(e) => handleUnitSmallSelect(e.target.value)}
                            required
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                          >
                            {filteredSmallUnits.map((u) => (
                              <option key={`${unitBesar}-${u.name}`} value={u.name}>
                                {u.name}
                              </option>
                            ))}
                            <option value={MANUAL_UNIT_SENTINEL}>
                              Lain-lain (Taip Nama Unit Manual)
                            </option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                            placeholder={`Taip nama unit (${unitBesar})...`}
                            required
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Minggu Perjumpaan
                        </label>
                        <select
                          value={week}
                          onChange={(e) => setWeek(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {periodOptions.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tarikh Pelaksanaan
                        </label>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                        />
                      </div>
                    </div>

                    {manualUnitMode && filteredSmallUnits.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Taip Nama Unit ({unitBesar})
                        </label>
                        <input
                          type="text"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder={`Taip nama unit bagi kategori ${unitBesar}...`}
                          required
                          className="w-full px-3 py-2 text-sm border border-[#0F3D5E]/40 rounded-lg bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Kehadiran 3 Aliran (Hanya untuk Laporan Perjumpaan Mingguan) */}
                {isWeeklyReport && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          Kehadiran Murid Mengikut Aliran (Tahun 4, Tahun 5 & Tahun 6)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Masukkan bilangan hadir dan jumlah ahli bagi setiap aliran atau tarik terus daripada rekod kehadiran.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={pullAttendanceFromLog}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-100 self-start sm:self-auto cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Tarik Rekod Kehadiran Unit</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="bg-white border border-slate-200 rounded-lg p-3">
                        <span className="block text-xs font-semibold text-slate-800 mb-2">
                          Tahun 4
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={hadirT4}
                            onChange={(e) => setHadirT4(e.target.value)}
                            placeholder="Hadir"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                          <span className="text-slate-400 text-xs">/</span>
                          <input
                            type="number"
                            min={0}
                            value={jumlahT4}
                            onChange={(e) => setJumlahT4(e.target.value)}
                            placeholder="Jumlah"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3">
                        <span className="block text-xs font-semibold text-slate-800 mb-2">
                          Tahun 5
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={hadirT5}
                            onChange={(e) => setHadirT5(e.target.value)}
                            placeholder="Hadir"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                          <span className="text-slate-400 text-xs">/</span>
                          <input
                            type="number"
                            min={0}
                            value={jumlahT5}
                            onChange={(e) => setJumlahT5(e.target.value)}
                            placeholder="Jumlah"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3">
                        <span className="block text-xs font-semibold text-slate-800 mb-2">
                          Tahun 6
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={hadirT6}
                            onChange={(e) => setHadirT6(e.target.value)}
                            placeholder="Hadir"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                          <span className="text-slate-400 text-xs">/</span>
                          <input
                            type="number"
                            min={0}
                            value={jumlahT6}
                            onChange={(e) => setJumlahT6(e.target.value)}
                            placeholder="Jumlah"
                            className="w-full px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-200 rounded-md"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* PIKeBM, KBAT, Guru & Nama Pentadbir */}
                <div
                  className={`grid grid-cols-1 gap-4 ${
                    isWeeklyReport
                      ? 'sm:grid-cols-2 lg:grid-cols-4'
                      : isAssemblyReport
                        ? 'sm:grid-cols-2'
                        : ''
                  }`}
                >
                  {isWeeklyReport && (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Aktiviti PIKeBM
                        </label>
                        <select
                          value={pikebm}
                          onChange={(e) => setPikebm(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {PIKEBM_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tahap KBAT
                        </label>
                        <select
                          value={kbat}
                          onChange={(e) => setKbat(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {KBAT_OPTIONS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  <div className={isWeeklyReport ? 'sm:col-span-2' : ''}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {isCompetitionReport
                        ? 'Nama Guru Pengiring'
                        : isAssemblyReport
                          ? 'Nama Guru Bertugas'
                          : 'Nama Guru Penasihat Bertugas'}
                    </label>
                    <input
                      type="text"
                      value={teacher}
                      onChange={(e) => setTeacher(e.target.value)}
                      placeholder="cth: Cikgu Siti Noraini binti Harun"
                      required
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>

                  {isAssemblyReport && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Pentadbir
                      </label>
                      <input
                        type="text"
                        list="opr-admin-suggestions"
                        value={administrator}
                        onChange={(e) => setAdministrator(e.target.value)}
                        placeholder="cth: En. Zulkaimi bin Mohamad (Guru Besar)"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      />
                      <datalist id="opr-admin-suggestions">
                        {schoolProfile?.headmasterName && (
                          <option value={schoolProfile.headmasterName} />
                        )}
                      </datalist>
                    </div>
                  )}
                </div>

                {isWeeklyReport && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tajuk Aktiviti / Perjumpaan
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="cth: Latihan Kawad Kaki, Ikatan Buku Sila & Permainan Pengukuhan"
                        required
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tempat Perjumpaan
                      </label>
                      <input
                        type="text"
                        list="opr-location-suggestions"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="cth: Padang Sekolah, Dewan Terbuka..."
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      />
                      <datalist id="opr-location-suggestions">
                        <option value="Padang Sekolah" />
                        <option value="Dewan Terbuka" />
                        <option value="Dataran Perhimpunan" />
                        <option value="Gelanggang Serbaguna" />
                        <option value="Makmal Komputer" />
                        <option value="Bilik Darjah" />
                        <option value="Bilik PSV" />
                        <option value="Kantin Sekolah" />
                      </datalist>
                    </div>
                  </div>
                )}

                {/* Kandungan Laporan */}
                {isAssemblyReport ? (
                  <div className="space-y-4">
                    {/* OBJEKTIF */}
                    <div className="border border-neutral-800 rounded-xl overflow-hidden bg-white">
                      <div className="px-4 py-1.5 bg-[#23201F] text-white flex items-center justify-between gap-2">
                        <label
                          htmlFor="assembly-objective"
                          className="text-[11px] font-bold uppercase tracking-wide"
                        >
                          OBJEKTIF
                        </label>
                        <span className="text-[10px] text-neutral-300 font-mono-tabular">
                          {objective.length} aksara
                        </span>
                      </div>
                      <textarea
                        id="assembly-objective"
                        rows={3}
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                        placeholder={`1. Melatih murid mematuhi arahan, menepati masa, dan berpakaian kemas mengikut peraturan unit masing-masing.\n2. Memberi ruang kepada pemimpin pelajar memimpin perbarisan dan kawad kaki.`}
                        className="w-full px-4 py-3 text-sm bg-white border-0 min-h-[88px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F3D5E]/25"
                      />
                    </div>

                    {/* PROGRAM / AKTIVITI */}
                    <div className="border border-neutral-800 rounded-xl overflow-hidden bg-white">
                      <div className="px-4 py-1.5 bg-[#23201F] text-white flex items-center justify-between gap-2">
                        <label
                          htmlFor="assembly-summary"
                          className="text-[11px] font-bold uppercase tracking-wide"
                        >
                          PROGRAM / AKTIVITI
                        </label>
                        <span className="text-[10px] text-neutral-300 font-mono-tabular">
                          {summary.length} aksara
                        </span>
                      </div>
                      <textarea
                        id="assembly-summary"
                        rows={6}
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        required
                        placeholder={`1. Nyanyian lagu Negaraku, Wilayah dan Sekolah.\n2. Bacaan ikrar Rukun Negara, Visi dan Misi Sekolah.\n3. Tabik hormat dan pelaporan perhimpunan.\n4. Penyampaian hadiah / penghargaan.\n5. Ucapan pentadbir.\n6. Tabik hormat dan kebenaran untuk keluar baris.`}
                        className="w-full px-4 py-3 text-sm bg-white border-0 min-h-[156px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F3D5E]/25"
                      />
                    </div>

                    {/* KEKANGAN & PENILAIAN / REFLEKSI / IMPAK */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="border border-neutral-800 rounded-xl overflow-hidden bg-white">
                        <div className="px-4 py-1.5 bg-[#23201F] text-white flex items-center justify-between gap-2">
                          <label
                            htmlFor="assembly-constraints"
                            className="text-[11px] font-bold uppercase tracking-wide"
                          >
                            KEKANGAN
                          </label>
                          <span className="text-[10px] text-neutral-300 font-mono-tabular">
                            {constraints.length} aksara
                          </span>
                        </div>
                        <textarea
                          id="assembly-constraints"
                          rows={4}
                          value={constraints}
                          onChange={(e) => setConstraints(e.target.value)}
                          placeholder={`1. Masih ramai murid yang tidak memakai baju uniform lengkap.\n2. Perjalanan perhimpunan kurang lancar disebabkan kekangan masa latihan.`}
                          className="w-full px-4 py-3 text-sm bg-white border-0 min-h-[118px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F3D5E]/25"
                        />
                      </div>

                      <div className="border border-neutral-800 rounded-xl overflow-hidden bg-white">
                        <div className="px-4 py-1.5 bg-[#23201F] text-white flex items-center justify-between gap-2">
                          <label
                            htmlFor="assembly-impact"
                            className="text-[11px] font-bold uppercase tracking-wide"
                          >
                            PENILAIAN / REFLEKSI / IMPAK
                          </label>
                          <span className="text-[10px] text-neutral-300 font-mono-tabular">
                            {impact.length} aksara
                          </span>
                        </div>
                        <textarea
                          id="assembly-impact"
                          rows={4}
                          value={impact}
                          onChange={(e) => setImpact(e.target.value)}
                          placeholder={`1. Murid-murid diberi masa untuk melengkapkan uniform.\n2. Latihan menguruskan perhimpunan perlu dibuat lebih awal sebelum tiba minggu ke-3.`}
                          className="w-full px-4 py-3 text-sm bg-white border-0 min-h-[118px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F3D5E]/25"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-800">
                          {isCompetitionReport
                            ? 'Laporan Pertandingan / Program'
                            : 'Perincian & Ringkasan Aktiviti Yang Dilaksanakan'}
                        </label>
                        <span className="text-[11px] text-slate-500 font-mono-tabular">
                          {summary.length} aksara
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        placeholder={
                          isCompetitionReport
                            ? `Huraikan perjalanan pertandingan atau program (pendaftaran, pusingan/acara yang disertai, penglibatan murid dan keputusan keseluruhan)...`
                            : `Senaraikan dan huraikan semua aktiviti yang dijalankan secara terperinci (boleh guna senarai bernombor):\n1. Aktiviti pemanasan / taklimat keselamatan\n2. Latihan amali kemahiran teras unit\n3. Sisipan aktiviti PIKeBM dan refleksi kumpulan...`
                        }
                        required
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg min-h-[140px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-800">
                          {isCompetitionReport
                            ? 'Impak (Keberhasilan, Refleksi Pencapaian Murid & Penambahbaikan)'
                            : 'Impak, Keberhasilan & Refleksi Pencapaian Murid'}
                        </label>
                        <span className="text-[11px] text-slate-500 font-mono-tabular">
                          {impact.length} aksara
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={impact}
                        onChange={(e) => setImpact(e.target.value)}
                        placeholder={
                          isCompetitionReport
                            ? `Nyatakan dengan jelas:\n• Keberhasilan program/pertandingan\n• Refleksi pencapaian murid\n• Cadangan penambahbaikan untuk penyertaan akan datang...`
                            : `Nyatakan impak pembelajaran, peratusan penguasaan kemahiran mengikut aliran Tahun 4/5/6, sahsiah murid serta cadangan penambahbaikan untuk perjumpaan berikutnya...`
                        }
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg min-h-[120px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
                      />
                    </div>
                  </div>
                )}

                {/* 4-Photo Upload Grid (2x2 Balanced) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-semibold text-slate-800">
                      {isAssemblyReport
                        ? 'Gambar Aktiviti (Maksimum 4 Keping)'
                        : 'Muat Naik Gambar Evidens (Maksimum 4 Keping)'}
                    </label>
                    <span className="text-[11px] text-slate-500 font-mono-tabular">
                      {images.filter(Boolean).length} / 4 dipilih
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {images.map((img, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-[16/10] border border-dashed border-slate-300 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center"
                      >
                        {img ? (
                          <>
                            <img
                              src={img}
                              alt={`Pratonton gambar ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-2 left-2 px-2 py-0.5 text-[10px] font-semibold bg-slate-900/75 text-white rounded">
                              Gambar {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => clearImageSlot(idx)}
                              className="absolute top-2 right-2 p-1 bg-slate-900/75 text-white rounded-md hover:bg-slate-900 cursor-pointer"
                              aria-label={`Padam gambar ${idx + 1}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100/80 transition-colors p-3 text-center">
                            <Upload className="w-5 h-5 text-slate-400 mb-1.5" />
                            <span className="text-xs font-semibold text-slate-700">
                              Muat Naik Gambar {idx + 1}
                            </span>
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              JPG / PNG · Dimampatkan automatik
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                handleImageSlotChange(idx, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Footer with Preview Before Submit */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleCloseFormModal}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleOpenPreview}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#0F3D5E] bg-sky-50 border border-[#0F3D5E]/25 rounded-lg hover:bg-sky-100/80 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Lihat Paparan Sebelum Hantar</span>
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting
                        ? editingReport
                          ? 'Menyimpan...'
                          : 'Menghantar...'
                        : editingReport
                          ? 'Simpan Kemas Kini'
                          : 'Hantar Laporan OPR'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Pengesahan Padam Laporan */}
      {reportToDelete && (
        <div className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Padam Laporan OPR?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Adakah anda pasti ingin memadam laporan{' '}
                  <span className="font-semibold text-slate-900">
                    "{reportToDelete.title}"
                  </span>{' '}
                  ({reportToDelete.unit} · {reportToDelete.date})? Tindakan ini tidak boleh
                  diundur.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReportToDelete(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteReport}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Memadam...' : 'Ya, Padam Laporan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
