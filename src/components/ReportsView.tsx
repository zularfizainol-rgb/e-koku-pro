import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Plus,
  Printer,
  Search,
  Upload,
  X,
  ShieldCheck,
  Users,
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
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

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

  // Verify state
  const [verifierName, setVerifierName] = useState(
    'Pn. Hajah Rosnah binti Ismail (GPK Kokurikulum)'
  );
  const [verifying, setVerifying] = useState(false);

  // New Report Form State — Jenis Laporan + Cascading Unit Besar -> Unit Kecil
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
  const [participantCount, setParticipantCount] = useState('');
  const [achievement, setAchievement] = useState(PENCAPAIAN_OPTIONS[0]);
  const [summary, setSummary] = useState('');
  const [impact, setImpact] = useState('');
  const [teacher, setTeacher] = useState('');
  const [images, setImages] = useState<string[]>(['', '', '', '', '', '']);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const filteredSmallUnits = units.filter((u) => u.type === unitBesar);

  useEffect(() => {
    if (
      filteredSmallUnits.length > 0 &&
      (!unit || !filteredSmallUnits.some((u) => normalizeUnitKey(u.name) === normalizeUnitKey(unit)))
    ) {
      setUnit(filteredSmallUnits[0].name);
    }
  }, [unit, filteredSmallUnits]);

  const periodOptions =
    reportCategory === 'Laporan Perhimpunan Bulanan Kokurikulum'
      ? BULAN_OPTIONS
      : reportCategory === 'Laporan Pertandingan / Program'
        ? PERINGKAT_PROGRAM_OPTIONS
        : MINGGU_OPTIONS;

  function handleChangeReportCategory(nextCategory: JenisLaporanOPR) {
    setReportCategory(nextCategory);
    if (nextCategory === 'Laporan Perhimpunan Bulanan Kokurikulum') {
      setWeek(BULAN_OPTIONS[new Date().getMonth()] || 'Bulan Januari');
    } else if (nextCategory === 'Laporan Pertandingan / Program') {
      setWeek(PERINGKAT_PROGRAM_OPTIONS[0]);
    } else {
      setWeek('Minggu 1');
    }
  }

  function handleChangeUnitBesar(nextCat: KategoriUnit) {
    setUnitBesar(nextCat);
    const firstUnit = units.find((u) => u.type === nextCat);
    setUnit(firstUnit?.name || '');
  }

  const normalizeReportCategory = (cat?: string) =>
    cat === 'Laporan Perhimpunan Kokurikulum Bulanan'
      ? 'Laporan Perhimpunan Bulanan Kokurikulum'
      : cat || 'Laporan Perjumpaan Mingguan';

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

    if (totalJumlah === 0 && totalHadir === 0) return 'Direkodkan';

    const parts: string[] = [];
    if (j4 > 0 || h4 > 0) parts.push(`Thn 4: ${h4}/${j4}`);
    if (j5 > 0 || h5 > 0) parts.push(`Thn 5: ${h5}/${j5}`);
    if (j6 > 0 || h6 > 0) parts.push(`Thn 6: ${h6}/${j6}`);

    return `${totalHadir} / ${totalJumlah} Murid (${parts.join(', ')})`;
  }

  async function handleImageSlotChange(index: number, file?: File | null) {
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file, 1200, 0.78);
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

  const isWeeklyReport = reportCategory === 'Laporan Perjumpaan Mingguan';
  const isAssemblyReport = reportCategory === 'Laporan Perhimpunan Bulanan Kokurikulum';
  const isCompetitionReport = reportCategory === 'Laporan Pertandingan / Program';

  async function handleSubmitNewReport(e: React.FormEvent) {
    e.preventDefault();
    if (isCompetitionReport) {
      if (!title.trim() || !participantCount.trim() || !summary.trim() || !teacher.trim()) {
        setFormError(
          'Sila lengkapkan Nama Pertandingan/Program, Bilangan Murid, Laporan Pertandingan dan Nama Guru Pengiring.'
        );
        return;
      }
    } else if (!unit.trim() || (isWeeklyReport && !title.trim()) || !summary.trim() || !teacher.trim()) {
      setFormError(
        isWeeklyReport
          ? 'Sila lengkapkan nama unit, tajuk aktiviti, ringkasan pelaksanaan aktiviti dan nama guru penasihat.'
          : 'Sila lengkapkan nama unit, ringkasan pelaksanaan aktiviti dan nama guru bertugas.'
      );
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const cleanUnit = unit.trim();
      const resolvedTitle =
        isWeeklyReport || isCompetitionReport
          ? title.trim()
          : `${reportCategory} — ${cleanUnit} (${week})`;

      await postEkokuAction('SUBMIT_REPORT', {
        id: Date.now(),
        reportCategory,
        type: isCompetitionReport ? 'Pertandingan / Program' : unitBesar,
        unit: isCompetitionReport ? `Peringkat ${week}` : cleanUnit,
        week,
        date,
        attendance: isWeeklyReport ? buildFormattedAttendance() : '-',
        participantCount: isCompetitionReport ? participantCount.trim() : undefined,
        achievement: isCompetitionReport ? achievement : undefined,
        pikebm: isWeeklyReport ? pikebm : '-',
        kbat: isWeeklyReport ? kbat : '-',
        title: resolvedTitle,
        summary: summary.trim(),
        impact: impact.trim() || 'Objektif pelaksanaan aktiviti tercapai dengan jayanya.',
        teacher: teacher.trim(),
        status: 'Menunggu Pengesahan',
        customImages: images,
      });
      await onRefresh();
      onSetShowNewModal(false);
      setTitle('');
      setParticipantCount('');
      setAchievement(PENCAPAIAN_OPTIONS[0]);
      setSummary('');
      setImpact('');
      setHadirT4('');
      setJumlahT4('');
      setHadirT5('');
      setJumlahT5('');
      setHadirT6('');
      setJumlahT6('');
      setImages(['', '', '', '', '', '']);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghantar laporan OPR.');
    } finally {
      setSubmitting(false);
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
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Arkib & Pengesahan Laporan OPR
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            One Page Report mingguan mengikut unit besar dan unit kecil, kehadiran aliran Tahun 4/5/6 serta 6 gambar evidens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            onSetShowNewModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Hantar Laporan OPR</span>
        </button>
      </div>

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
            const coverImg = rep.customImages?.find((img) => Boolean(img));
            const imgCount = (rep.customImages || []).filter(Boolean).length;
            const isVerified = rep.status === 'Disahkan';
            const isWeeklyCard =
              !rep.reportCategory ||
              rep.reportCategory === 'Laporan Perjumpaan Mingguan';
            const isCompCard = rep.reportCategory === 'Laporan Pertandingan / Program';

            return (
              <article
                key={rep.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  <ImageWithFallback
                    src={coverImg}
                    alt={rep.title}
                    fallbackLabel={isCompCard ? rep.title : rep.unit}
                    className="w-full h-full object-cover"
                  />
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
                      <span className="font-mono-tabular shrink-0">
                        {imgCount} gambar
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Disahkan</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-4 h-4 text-amber-600" />
                          <span>Menunggu Pengesahan</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectReport(rep)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-slate-100 hover:bg-slate-200/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl my-6 overflow-hidden shadow-2xl print-only-sheet">
            {/* Modal Toolbar (Hidden when printing) */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50 no-print">
              <div className="text-xs font-medium text-slate-600 font-mono-tabular">
                ID Laporan: #{selectedReport.id} · {selectedReport.type}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak OPR (A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectReport(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                  aria-label="Tutup paparan OPR"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable OPR Sheet */}
            <div className="p-6 sm:p-8 space-y-6">
              {/* Official School & TS25 Letterhead */}
              {(schoolProfile?.schoolName ||
                schoolProfile?.schoolLogo ||
                schoolProfile?.ts25Logo) && (
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div className="w-16 h-16 flex items-center justify-center shrink-0">
                    {schoolProfile?.schoolLogo ? (
                      <SchoolCrestLogo
                        src={schoolProfile.schoolLogo}
                        alt="Logo Sekolah"
                        className="w-16 h-16"
                      />
                    ) : null}
                  </div>
                  <div className="text-center flex-1">
                    <p className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wide">
                      {schoolProfile?.schoolName || 'NAMA SEKOLAH'}
                    </p>
                    {schoolProfile?.schoolCode && (
                      <p className="text-xs font-semibold text-slate-600 font-mono-tabular mt-0.5">
                        KOD SEKOLAH: {schoolProfile.schoolCode}
                      </p>
                    )}
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                      UNIT KOKURIKULUM · ONE PAGE REPORT (OPR)
                    </p>
                  </div>
                  <div className="w-16 h-16 flex items-center justify-center shrink-0">
                    {schoolProfile?.ts25Logo ? (
                      <Ts25BadgeLogo
                        src={schoolProfile.ts25Logo}
                        alt="Logo TS25"
                        className="w-16 h-16"
                      />
                    ) : null}
                  </div>
                </div>
              )}

              {(() => {
                const selectedIsWeekly =
                  !selectedReport.reportCategory ||
                  selectedReport.reportCategory === 'Laporan Perjumpaan Mingguan';
                const selectedIsComp =
                  selectedReport.reportCategory === 'Laporan Pertandingan / Program';
                return (
                  <>
                    <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 uppercase">
                          {selectedIsWeekly
                            ? 'ONE PAGE REPORT (OPR) KOKURIKULUM 2026'
                            : selectedIsComp
                              ? 'LAPORAN PERTANDINGAN / PROGRAM KOKURIKULUM 2026'
                              : 'ONE PAGE REPORT (OPR) KHAS KOKURIKULUM 2026'}
                        </p>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                          {selectedIsWeekly || selectedIsComp
                            ? selectedReport.title
                            : normalizeReportCategory(selectedReport.reportCategory)}
                        </h2>
                      </div>
                      <div className="text-left sm:text-right text-xs text-slate-600 font-mono-tabular shrink-0">
                        <p className="font-semibold text-slate-900">
                          {selectedIsComp
                            ? `Peringkat ${selectedReport.week}`
                            : selectedReport.unit}
                        </p>
                        <p>
                          {selectedIsComp
                            ? selectedReport.date
                            : `${selectedReport.week} · ${selectedReport.date}`}
                        </p>
                      </div>
                    </div>

                    {selectedIsWeekly ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                        <div>
                          <span className="text-slate-500 block">Unit Besar</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.type}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Kehadiran Murid</span>
                          <span className="font-semibold text-slate-900 font-mono-tabular">
                            {selectedReport.attendance}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Sisipan PIKeBM</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.pikebm}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Elemen KBAT</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.kbat}
                          </span>
                        </div>
                      </div>
                    ) : selectedIsComp ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                        <div>
                          <span className="text-slate-500 block">Peringkat</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.week}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Bilangan Murid</span>
                          <span className="font-semibold text-slate-900 font-mono-tabular">
                            {selectedReport.participantCount || '-'} Murid
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Pencapaian</span>
                          <span className="font-semibold text-emerald-700">
                            {selectedReport.achievement || '-'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                        <div>
                          <span className="text-slate-500 block">Unit Besar</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.type}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Unit / Pasukan</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Bulan Perhimpunan</span>
                          <span className="font-semibold text-slate-900">
                            {selectedReport.week}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-5">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                          {selectedIsComp
                            ? 'Laporan Pertandingan / Program'
                            : 'Ringkasan Pelaksanaan Aktiviti'}
                        </h3>
                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {selectedReport.summary}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                          {selectedIsComp
                            ? 'Impak (Keberhasilan, Refleksi Pencapaian Murid & Penambahbaikan)'
                            : 'Impak & Pencapaian Murid'}
                        </h3>
                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {selectedReport.impact}
                        </p>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-3">
                  Dokumentasi Bergambar (Maksimum 6 Keping)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Array.from({ length: 6 }, (_, i) => {
                    const img = selectedReport.customImages?.[i] || '';
                    return (
                      <div
                        key={i}
                        className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                      >
                        <ImageWithFallback
                          src={img}
                          alt={`Evidens ${i + 1} - ${selectedReport.title}`}
                          fallbackLabel={`Slot Gambar ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    {selectedReport.reportCategory === 'Laporan Pertandingan / Program'
                      ? 'Disediakan oleh Guru Pengiring:'
                      : normalizeReportCategory(selectedReport.reportCategory) ===
                          'Laporan Perhimpunan Bulanan Kokurikulum'
                        ? 'Disediakan oleh Guru Bertugas:'
                        : 'Disediakan oleh Guru Penasihat:'}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedReport.teacher}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                    Tarikh: {selectedReport.date}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    Pengesahan Pentadbir (GPK / SU Koku):
                  </p>
                  {selectedReport.status === 'Disahkan' ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>Disahkan Secara Digital</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 mt-1">
                        {selectedReport.verifiedBy}
                      </p>
                      <p className="text-xs text-slate-600 font-mono-tabular">
                        Tarikh Sah: {selectedReport.verifiedDate}
                      </p>
                    </div>
                  ) : (
                    <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2.5">
                      <p className="text-xs font-medium text-amber-800">
                        Status: Menunggu Pengesahan
                      </p>
                      {role === 'GPK / SU Koku' ? (
                        <div className="space-y-2 no-print">
                          <input
                            type="text"
                            value={verifierName}
                            onChange={(e) => setVerifierName(e.target.value)}
                            placeholder="Nama & Jawatan Pengesah"
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          />
                          <button
                            type="button"
                            disabled={verifying}
                            onClick={() => handleVerifyReport(selectedReport)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {verifying ? 'Mengesahkan...' : 'Sahkan Laporan Ini'}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 no-print">
                          Tukar mod peranan kepada{' '}
                          <span className="font-semibold">GPK / SU Koku</span> di bar sisi
                          untuk mengesahkan laporan ini.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hantar Laporan OPR Baharu */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl my-6 overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Hantar Laporan OPR Baharu
                </h2>
                <p className="text-xs text-slate-500">
                  {isWeeklyReport
                    ? 'Pilih Unit Besar dahulu kemudian Unit Kecil, rekod kehadiran 3 aliran (Tahun 4/5/6) dan huraikan aktiviti serta impak.'
                    : isCompetitionReport
                      ? 'Isi butiran pertandingan atau program, peringkat, bilangan murid, pencapaian, laporan serta impak.'
                      : 'Pilih unit terlibat serta bulan perhimpunan dan huraikan laporan aktiviti serta impak.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSetShowNewModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Tutup borang"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewReport} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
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
                /* Borang Khusus Laporan Pertandingan / Program (Tiada Unit Kokurikulum / Unit Kecil) */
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
              ) : (
                /* Cascading Unit Besar -> Unit Kecil + Tempoh/Minggu + Tarikh */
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
                    <input
                      type="text"
                      list="opr-sub-unit-list"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="Pilih atau taip nama unit..."
                      required
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                    <datalist id="opr-sub-unit-list">
                      {isAssemblyReport && (
                        <option value="Semua Unit (Perhimpunan Sekolah)" />
                      )}
                      {filteredSmallUnits.map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {isAssemblyReport ? 'Bulan Perhimpunan' : 'Minggu Perjumpaan'}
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

              {/* PIKeBM, KBAT & Guru (PIKeBM & KBAT hanya untuk Laporan Perjumpaan Mingguan) */}
              <div
                className={`grid grid-cols-1 gap-4 ${
                  isWeeklyReport ? 'sm:grid-cols-2 lg:grid-cols-4' : ''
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
              </div>

              {isWeeklyReport && (
                <div>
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
              )}

              {/* Ruang Besar Untuk Pengisian Pelbagai Aktiviti & Impak */}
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
                    rows={6}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder={
                      isCompetitionReport
                        ? `Huraikan perjalanan pertandingan atau program (pendaftaran, pusingan/acara yang disertai, penglibatan murid dan keputusan keseluruhan)...`
                        : `Senaraikan dan huraikan semua aktiviti yang dijalankan secara terperinci (boleh guna senarai bernombor):\n1. Aktiviti pemanasan / taklimat keselamatan\n2. Latihan amali kemahiran teras unit\n3. Sisipan aktiviti PIKeBM dan refleksi kumpulan...`
                    }
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg min-h-[155px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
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
                    rows={5}
                    value={impact}
                    onChange={(e) => setImpact(e.target.value)}
                    placeholder={
                      isCompetitionReport
                        ? `Nyatakan dengan jelas:\n• Keberhasilan program/pertandingan\n• Refleksi pencapaian murid\n• Cadangan penambahbaikan untuk penyertaan akan datang...`
                        : `Nyatakan impak pembelajaran, peratusan penguasaan kemahiran mengikut aliran Tahun 4/5/6, sahsiah murid serta cadangan penambahbaikan untuk perjumpaan berikutnya...`
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg min-h-[135px] resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
                  />
                </div>
              </div>

              {/* 6-Photo Upload Grid */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Muat Naik Gambar Evidens (Sehingga 6 Keping)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {images.map((img, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-[4/3] border border-dashed border-slate-300 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center"
                    >
                      {img ? (
                        <>
                          <img
                            src={img}
                            alt={`Pratonton gambar ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => clearImageSlot(idx)}
                            className="absolute top-1.5 right-1.5 p-1 bg-slate-900/75 text-white rounded-md hover:bg-slate-900 cursor-pointer"
                            aria-label={`Padam gambar ${idx + 1}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer hover:bg-slate-100/80 transition-colors p-2 text-center">
                          <Upload className="w-4 h-4 text-slate-400 mb-1" />
                          <span className="text-xs font-medium text-slate-600">
                            Gambar {idx + 1}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageSlotChange(idx, e.target.files?.[0])
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => onSetShowNewModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Menghantar Laporan...' : 'Hantar Laporan OPR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
