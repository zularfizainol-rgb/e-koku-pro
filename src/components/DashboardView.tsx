import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Printer,
  X as CrossIcon,
  Users,
  UserCheck,
  Shield,
  Target,
  Trophy,
  Flag,
  ClipboardCheck,
} from 'lucide-react';
import {
  EkokuDataset,
  KategoriUnit,
  LaporanOPR,
  MINGGU_OPTIONS,
  resolveJantina,
} from '../types/ekoku';
import { DEFAULT_SCHOOL_PROFILE } from '../services/ekokuApi';
import {
  deriveEffectiveUnitCatalog,
  findUnitKategori,
  isPendingUnit,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';
import { PrintReportHeader } from './PrintReportHeader';

interface DashboardViewProps {
  data: EkokuDataset;
  onNavigate: (
    tab:
      | 'dashboard'
      | 'reports'
      | 'students'
      | 'attendance'
      | 'parent-check'
      | 'takwim'
      | 'silibus'
      | 'settings'
  ) => void;
  onSelectReport: (report: LaporanOPR) => void;
}

const UNIT_BESAR_LIST: KategoriUnit[] = [
  'Unit Beruniform',
  'Kelab & Persatuan',
  'Sukan & Permainan',
  'Rumah Sukan',
];

const SHORT_TAB_LABEL: Record<KategoriUnit, string> = {
  'Unit Beruniform': 'UNIFORM',
  'Kelab & Persatuan': 'KELAB',
  'Sukan & Permainan': 'SUKAN',
  'Rumah Sukan': 'RUMAH',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
  onSelectReport,
}) => {
  // Interactive tabs for each analytical table
  const [distUnitBesar, setDistUnitBesar] = useState<KategoriUnit>('Unit Beruniform');
  const [attUnitBesar, setAttUnitBesar] = useState<KategoriUnit>('Unit Beruniform');
  const [attWeek, setAttWeek] = useState<string>('Terkini');
  const [oprUnitBesar, setOprUnitBesar] = useState<'Semua' | KategoriUnit>('Semua');
  const [isPrintingAttendance, setIsPrintingAttendance] = useState(false);

  useEffect(() => {
    const onAfterPrint = () => setIsPrintingAttendance(false);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  function handlePrintAnalisisKehadiran() {
    setIsPrintingAttendance(true);
    setTimeout(() => {
      window.print();
    }, 60);
  }

  // Unique students deduplicated by studentId
  const uniqueStudents = useMemo(() => {
    const map = new Map<
      string,
      { studentId: string; name: string; tahun: string; jantina: 'L' | 'P' }
    >();
    for (const row of data.ahli) {
      const sid = String(row.studentId || '').trim();
      if (!sid) continue;
      const key = sid.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          studentId: sid,
          name: row.name,
          tahun: normalizeTahunLabel(row.tahun, row.kelas),
          jantina: resolveJantina(row.name, row.jantina),
        });
      }
    }
    return Array.from(map.values());
  }, [data.ahli]);

  const totalUniqueStudents = uniqueStudents.length;
  const totalLelaki = uniqueStudents.filter((s) => s.jantina === 'L').length;
  const totalPerempuan = uniqueStudents.filter((s) => s.jantina === 'P').length;

  // Latest Attendance KPI
  const latestAttendance = useMemo(() => {
    if (data.kehadiran.length === 0) return { pct: 0, date: 'Tiada Rekod' };
    const sorted = [...data.kehadiran].sort((a, b) => b.date.localeCompare(a.date));
    const latestDate = sorted[0].date;
    const sameDayLogs = sorted.filter((k) => k.date === latestDate);
    const sumHadir = sameDayLogs.reduce((acc, k) => acc + k.totalHadir, 0);
    const sumAhli = sameDayLogs.reduce((acc, k) => acc + k.totalAhli, 0);
    const pct = sumAhli > 0 ? Math.round((sumHadir / sumAhli) * 100) : 0;
    return { pct, date: latestDate };
  }, [data.kehadiran]);

  const effectiveUnits = useMemo(() => deriveEffectiveUnitCatalog(data), [data]);

  // Count students who are only marked 'Belum Didaftar' (no real unit assigned yet)
  const pendingOnlyCount = useMemo(() => {
    const hasRealUnit = new Set<string>();
    const hasPending = new Set<string>();
    for (const a of data.ahli) {
      const sid = String(a.studentId || '').trim().toLowerCase();
      if (!sid) continue;
      if (!a.unit || !String(a.unit).trim() || isPendingUnit(a.unit)) {
        hasPending.add(sid);
      } else {
        hasRealUnit.add(sid);
      }
    }
    let count = 0;
    hasPending.forEach((sid) => {
      if (!hasRealUnit.has(sid)) count++;
    });
    return count;
  }, [data.ahli]);

  // Registration summary per Unit Besar (excluding 'Belum Didaftar' placeholders)
  const registrationSummary = useMemo(() => {
    return UNIT_BESAR_LIST.map((cat) => {
      const registeredIds = new Set(
        data.ahli
          .filter(
            (a) =>
              Boolean(String(a.unit || '').trim()) &&
              !isPendingUnit(a.unit) &&
              findUnitKategori(a.unit, effectiveUnits, a.kategori) === cat
          )
          .map((a) => String(a.studentId || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const count = registeredIds.size;
      const pct =
        totalUniqueStudents > 0
          ? Math.round((count / totalUniqueStudents) * 100)
          : 0;
      return { cat, count, pct };
    });
  }, [data.ahli, effectiveUnits, totalUniqueStudents]);

  // 1. Analisis Agihan Murid Mengikut Unit (Aliran Tahun 4/5/6 & Jantina L/P)
  const distributionRows = useMemo(() => {
    const units = effectiveUnits.filter((u) => u.type === distUnitBesar);
    return units.map((u) => {
      const targetKey = normalizeUnitKey(u.name);
      const members = data.ahli.filter((a) => normalizeUnitKey(a.unit) === targetKey);
      const countStream = (stream: string, gender: 'L' | 'P') =>
        members.filter(
          (m) =>
            normalizeTahunLabel(m.tahun, m.kelas) === stream &&
            resolveJantina(m.name, m.jantina) === gender
        ).length;

      const t4L = countStream('Tahun 4', 'L');
      const t4P = countStream('Tahun 4', 'P');
      const t5L = countStream('Tahun 5', 'L');
      const t5P = countStream('Tahun 5', 'P');
      const t6L = countStream('Tahun 6', 'L');
      const t6P = countStream('Tahun 6', 'P');
      const total = members.length;

      return {
        unit: u.name,
        t4L,
        t4P,
        t5L,
        t5P,
        t6L,
        t6P,
        total,
      };
    });
  }, [data.ahli, effectiveUnits, distUnitBesar]);

  // 2. Analisis Kehadiran dalam Bentuk Jadual (Pilih Unit Besar, Aliran Tahun 4/5/6 & L/P)
  const attendanceTableRows = useMemo(() => {
    const units = effectiveUnits.filter((u) => u.type === attUnitBesar);
    return units.map((u) => {
      const targetKey = normalizeUnitKey(u.name);
      const members = data.ahli.filter((a) => normalizeUnitKey(a.unit) === targetKey);
      const unitLogs = data.kehadiran
        .filter((k) => normalizeUnitKey(k.unit) === targetKey)
        .sort((a, b) => b.date.localeCompare(a.date));

      const targetLog =
        attWeek === 'Terkini'
          ? unitLogs[0]
          : unitLogs.find((k) => k.week === attWeek);

      const absentSet = new Set(
        (targetLog?.absentIds || []).map((id) => String(id).trim().toLowerCase())
      );
      const hasLog = Boolean(targetLog);

      const countPresent = (stream: string, gender: 'L' | 'P') => {
        if (!hasLog) return null;
        return members.filter(
          (m) =>
            normalizeTahunLabel(m.tahun, m.kelas) === stream &&
            resolveJantina(m.name, m.jantina) === gender &&
            !absentSet.has(String(m.studentId || '').trim().toLowerCase())
        ).length;
      };

      const t4L = countPresent('Tahun 4', 'L');
      const t4P = countPresent('Tahun 4', 'P');
      const t5L = countPresent('Tahun 5', 'L');
      const t5P = countPresent('Tahun 5', 'P');
      const t6L = countPresent('Tahun 6', 'L');
      const t6P = countPresent('Tahun 6', 'P');

      const totalHadir = targetLog ? targetLog.totalHadir : null;
      const totalAhli = targetLog ? targetLog.totalAhli : members.length;
      const pct =
        targetLog && targetLog.totalAhli > 0
          ? Math.round((targetLog.totalHadir / targetLog.totalAhli) * 100)
          : null;

      return {
        unit: u.name,
        weekLabel: targetLog ? targetLog.week : 'Tiada Rekod',
        dateLabel: targetLog ? targetLog.date : '',
        hasLog,
        t4L,
        t4P,
        t5L,
        t5P,
        t6L,
        t6P,
        totalHadir,
        totalAhli,
        pct,
      };
    });
  }, [data.ahli, data.kehadiran, effectiveUnits, attUnitBesar, attWeek]);

  const attendanceSummary = useMemo(() => {
    const recorded = attendanceTableRows.filter((r) => r.hasLog && r.totalHadir !== null);
    const sum = (picker: (r: (typeof attendanceTableRows)[number]) => number | null) =>
      recorded.reduce((acc, r) => acc + (picker(r) || 0), 0);

    const t4L = sum((r) => r.t4L);
    const t4P = sum((r) => r.t4P);
    const t5L = sum((r) => r.t5L);
    const t5P = sum((r) => r.t5P);
    const t6L = sum((r) => r.t6L);
    const t6P = sum((r) => r.t6P);
    const totalHadir = recorded.reduce((acc, r) => acc + (r.totalHadir || 0), 0);
    const totalAhliRecorded = recorded.reduce((acc, r) => acc + (r.totalAhli || 0), 0);
    const totalAhliAll = attendanceTableRows.reduce((acc, r) => acc + (r.totalAhli || 0), 0);
    const overallPct =
      totalAhliRecorded > 0 ? Math.round((totalHadir / totalAhliRecorded) * 100) : null;
    const bestUnit = recorded.reduce<(typeof attendanceTableRows)[number] | null>(
      (best, cur) => {
        if (!best) return cur;
        return (cur.pct ?? -1) > (best.pct ?? -1) ? cur : best;
      },
      null
    );
    const needAttentionCount = recorded.filter((r) => (r.pct ?? 0) < 75).length;

    return {
      totalUnits: attendanceTableRows.length,
      recordedUnits: recorded.length,
      t4L,
      t4P,
      t5L,
      t5P,
      t6L,
      t6P,
      totalHadir,
      totalAhliRecorded,
      totalAhliAll,
      overallPct,
      bestUnit,
      needAttentionCount,
    };
  }, [attendanceTableRows]);

  // 3. Matriks Penghantaran OPR Mingguan (Minggu 1 hingga Minggu 12)
  const oprMatrixUnits = useMemo(() => {
    return oprUnitBesar === 'Semua'
      ? effectiveUnits
      : effectiveUnits.filter((u) => u.type === oprUnitBesar);
  }, [effectiveUnits, oprUnitBesar]);

  const oprMatrix = useMemo(() => {
    return oprMatrixUnits.map((u) => {
      const targetKey = normalizeUnitKey(u.name);
      const cells = MINGGU_OPTIONS.map((w) => {
        const rep =
          data.reports.find(
            (r) =>
              normalizeUnitKey(r.unit) === targetKey &&
              r.week === w &&
              (!r.reportCategory || r.reportCategory === 'Laporan Perjumpaan Mingguan')
          ) || null;
        return { week: w, report: rep };
      });
      const submittedCount = cells.filter((c) => c.report !== null).length;
      return {
        unit: u.name,
        type: u.type,
        cells,
        submittedCount,
      };
    });
  }, [oprMatrixUnits, data.reports]);

  return (
    <div className="space-y-7">
      {/* Header Sekolah, Logo Sekolah & Logo TS25 + Tajuk Dashboard */}
      <div
        className={`bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
          isPrintingAttendance ? 'no-print' : ''
        }`}
      >
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <SchoolCrestLogo
              src={data.schoolProfile?.schoolLogo}
              alt="Logo Sekolah"
              className="w-12 h-12 sm:w-14 sm:h-14"
            />
            <Ts25BadgeLogo
              src={data.schoolProfile?.ts25Logo}
              alt="Logo TS25"
              className="w-12 h-12 sm:w-14 sm:h-14"
            />
          </div>

          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F3D5E] font-mono-tabular">
              DASHBOARD UTAMA KOKURIKULUM
              {data.schoolProfile?.schoolCode
                ? ` · KOD: ${data.schoolProfile.schoolCode}`
                : DEFAULT_SCHOOL_PROFILE.schoolCode
                  ? ` · KOD: ${DEFAULT_SCHOOL_PROFILE.schoolCode}`
                  : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-0.5 break-words">
              {data.schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Ringkasan agihan murid, analisis kehadiran mengikut aliran & jantina serta pemantauan OPR Mingguan (M1–M12).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 no-print">
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Urus Data Murid
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Arkib Laporan OPR
          </button>
        </div>
      </div>

      {/* 4 Vibrant KPI Cards matching screenshot layout */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 ${
          isPrintingAttendance ? 'no-print' : ''
        }`}
      >
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-indigo-600 to-violet-700 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-indigo-100">
              JUMLAH MURID
            </p>
            <p className="text-3xl sm:text-4xl font-bold font-mono-tabular mt-1.5">
              {totalUniqueStudents}
            </p>
            <p className="text-[11px] text-indigo-100 mt-1">
              Berdaftar dalam sistem
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-blue-600 to-sky-600 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-blue-100">
              PELAJAR LELAKI
            </p>
            <p className="text-3xl sm:text-4xl font-bold font-mono-tabular mt-1.5">
              {totalLelaki}
            </p>
            <p className="text-[11px] text-blue-100 mt-1 font-mono-tabular">
              {totalUniqueStudents > 0
                ? Math.round((totalLelaki / totalUniqueStudents) * 100)
                : 0}
              % daripada jumlah
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-pink-600 to-rose-600 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-pink-100">
              PELAJAR PEREMPUAN
            </p>
            <p className="text-3xl sm:text-4xl font-bold font-mono-tabular mt-1.5">
              {totalPerempuan}
            </p>
            <p className="text-[11px] text-pink-100 mt-1 font-mono-tabular">
              {totalUniqueStudents > 0
                ? Math.round((totalPerempuan / totalUniqueStudents) * 100)
                : 0}
              % daripada jumlah
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-emerald-600 to-teal-600 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-emerald-100">
              KEHADIRAN TERKINI
            </p>
            <p className="text-3xl sm:text-4xl font-bold font-mono-tabular mt-1.5">
              {latestAttendance.pct}%
            </p>
            <p className="text-[11px] text-emerald-100 mt-1 font-mono-tabular">
              {latestAttendance.date}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-6 h-6 text-white" />
          </div>
        </div>
      </div>

      {/* SECTION A: Analisis Agihan Murid Mengikut Unit (4 Summary Cards + Detailed L/P Table) */}
      <section
        className={`bg-white border border-slate-200 rounded-2xl p-6 space-y-6 ${
          isPrintingAttendance ? 'no-print' : ''
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[#0F3D5E]" />
            <h2 className="text-base font-bold text-slate-900">
              Analisis Agihan Murid Mengikut Unit Kokurikulum
            </h2>
          </div>
          {pendingOnlyCount > 0 && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 font-mono-tabular">
              {pendingOnlyCount} murid belum berdaftar unit (tidak termasuk dalam 4 kategori di bawah)
            </p>
          )}
        </div>

        {/* 4 Unit Besar Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {registrationSummary.map((item) => {
            const Icon =
              item.cat === 'Unit Beruniform'
                ? Shield
                : item.cat === 'Kelab & Persatuan'
                  ? Target
                  : item.cat === 'Sukan & Permainan'
                    ? Trophy
                    : Flag;
            const tint =
              item.cat === 'Unit Beruniform'
                ? 'bg-indigo-50/70 border-indigo-100 text-indigo-700'
                : item.cat === 'Kelab & Persatuan'
                  ? 'bg-emerald-50/70 border-emerald-100 text-emerald-700'
                  : item.cat === 'Sukan & Permainan'
                    ? 'bg-amber-50/70 border-amber-100 text-amber-700'
                    : 'bg-rose-50/70 border-rose-100 text-rose-700';

            return (
              <div
                key={item.cat}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${tint}`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-white border border-slate-200/70 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{item.cat}</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      SISTEM REKOD PAJSK
                    </p>
                  </div>
                </div>

                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-2xl font-bold text-slate-900 font-mono-tabular">
                      {item.count}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      MURID BERDAFTAR
                    </p>
                  </div>
                  <p className="text-base font-bold text-slate-900 font-mono-tabular">
                    {item.pct}%
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Jadual Analisis Agihan Terperinci (Aliran & Jantina) */}
        <div className="pt-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Agihan Murid Mengikut Unit Kecil (Aliran Tahun 4/5/6 & Jantina L/P)
              </h3>
              <p className="text-xs text-slate-500">
                Pilih Unit Besar di sebelah kanan untuk menyemak pecahan murid lelaki (L) dan perempuan (P).
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {UNIT_BESAR_LIST.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDistUnitBesar(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    distUnitBesar === cat
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {SHORT_TAB_LABEL[cat]}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th rowSpan={2} className="py-3 px-5 border-r border-slate-200/70">
                      NAMA UNIT
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center border-r border-slate-200/70">
                      TAHUN 4
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center border-r border-slate-200/70">
                      TAHUN 5
                    </th>
                    <th colSpan={2} className="py-2 px-3 text-center border-r border-slate-200/70">
                      TAHUN 6
                    </th>
                    <th rowSpan={2} className="py-3 px-5 text-center">
                      JUMLAH KESELURUHAN
                    </th>
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold">
                    <th className="py-2 px-3 text-center text-blue-700">L</th>
                    <th className="py-2 px-3 text-center text-pink-600 border-r border-slate-200/70">
                      P
                    </th>
                    <th className="py-2 px-3 text-center text-blue-700">L</th>
                    <th className="py-2 px-3 text-center text-pink-600 border-r border-slate-200/70">
                      P
                    </th>
                    <th className="py-2 px-3 text-center text-blue-700">L</th>
                    <th className="py-2 px-3 text-center text-pink-600 border-r border-slate-200/70">
                      P
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {distributionRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-5 text-center text-xs text-slate-500">
                        Tiada unit didaftarkan dalam kategori {distUnitBesar}. Tambah unit di{' '}
                        <button
                          type="button"
                          onClick={() => onNavigate('settings')}
                          className="font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
                        >
                          Tetapan &amp; GAS
                        </button>{' '}
                        atau muat naik Excel di{' '}
                        <button
                          type="button"
                          onClick={() => onNavigate('students')}
                          className="font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
                        >
                          Data Murid
                        </button>
                        .
                      </td>
                    </tr>
                  ) : (
                    distributionRows.map((row) => (
                      <tr key={row.unit} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-semibold text-slate-900 border-r border-slate-100 whitespace-nowrap">
                          {row.unit}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-blue-700">
                          {row.t4L}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100">
                          {row.t4P}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-blue-700">
                          {row.t5L}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100">
                          {row.t5P}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-blue-700">
                          {row.t6L}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100">
                          {row.t6P}
                        </td>
                        <td className="py-3.5 px-5 text-center font-mono-tabular font-bold text-slate-900">
                          {row.total}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B: Analisis Kehadiran dalam Bentuk Jadual (Pilih Unit Besar, Aliran & Lelaki/Perempuan) */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden print-only-sheet print:rounded-none print:border-0">
        {/* Top Institutional Accent Bar (PDF / Print) */}
        <div className="hidden print:block h-2 bg-[#0F3D5E]" />
        <div className="hidden print:block h-1 bg-amber-500/90" />

        <div className="p-6 space-y-4 print:p-3 print:space-y-3">
          {/* Printable School Letterhead for Analisis Kehadiran */}
          <PrintReportHeader
            schoolProfile={data.schoolProfile}
            title={`LAPORAN ANALISIS KEHADIRAN KOKURIKULUM`}
            subtitle={`KATEGORI: ${attUnitBesar.toUpperCase()}`}
            meta={`Pilihan Minggu: ${attWeek === 'Terkini' ? 'Perjumpaan Terkini' : attWeek} · Tarikh Cetakan: ${new Date().toLocaleDateString('ms-MY')}`}
            className="mb-0 pb-3 border-b-2 border-[#0F3D5E]"
          />

          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Analisis Kehadiran Mengikut Unit Besar, Aliran & Jantina (L / P)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih Unit Besar dan minggu perjumpaan untuk menyemak bilangan murid hadir mengikut Tahun 4, Tahun 5, Tahun 6 serta Lelaki dan Perempuan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={attWeek}
                onChange={(e) => setAttWeek(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                <option value="Terkini">Perjumpaan Terkini</option>
                {MINGGU_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {UNIT_BESAR_LIST.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAttUnitBesar(cat)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      attUnitBesar === cat
                        ? 'bg-[#0F172A] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {SHORT_TAB_LABEL[cat]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handlePrintAnalisisKehadiran}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Analisis Kehadiran</span>
              </button>
            </div>
          </div>

          {/* Print-only Executive Summary KPI Cards for Monitors */}
          <div className="hidden print:grid grid-cols-4 gap-2.5 text-left">
            <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                Unit Direkod
              </div>
              <div className="text-lg font-bold font-mono-tabular text-[#0F3D5E] leading-tight mt-0.5">
                {attendanceSummary.recordedUnits} / {attendanceSummary.totalUnits}
              </div>
              <div className="text-[9px] text-slate-500 mt-0.5">
                {attendanceSummary.recordedUnits === attendanceSummary.totalUnits && attendanceSummary.totalUnits > 0
                  ? 'Lengkap sepenuhnya'
                  : `${attendanceSummary.totalUnits - attendanceSummary.recordedUnits} belum direkod`}
              </div>
            </div>

            <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                Jumlah Hadir
              </div>
              <div className="text-lg font-bold font-mono-tabular text-slate-900 leading-tight mt-0.5">
                {attendanceSummary.totalHadir}{' '}
                <span className="text-xs font-semibold text-slate-500">
                  / {attendanceSummary.totalAhliRecorded}
                </span>
              </div>
              <div className="text-[9px] text-slate-500 mt-0.5">
                Jumlah ahli berdaftar: {attendanceSummary.totalAhliAll}
              </div>
            </div>

            <div className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                Purata Kehadiran
              </div>
              <div
                className={`text-lg font-bold font-mono-tabular leading-tight mt-0.5 ${
                  attendanceSummary.overallPct === null
                    ? 'text-slate-400'
                    : attendanceSummary.overallPct >= 90
                      ? 'text-emerald-700'
                      : attendanceSummary.overallPct >= 75
                        ? 'text-[#0F3D5E]'
                        : 'text-rose-700'
                }`}
              >
                {attendanceSummary.overallPct !== null ? `${attendanceSummary.overallPct}%` : '—'}
              </div>
              <div className="text-[9px] text-slate-500 mt-0.5">
                {attendanceSummary.overallPct === null
                  ? 'Tiada rekod kehadiran'
                  : attendanceSummary.overallPct >= 90
                    ? 'Tahap: Cemerlang'
                    : attendanceSummary.overallPct >= 75
                      ? 'Tahap: Baik'
                      : 'Tahap: Perlu Perhatian'}
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-emerald-700">
                Unit Tertinggi
              </div>
              <div className="text-xs font-bold text-emerald-950 leading-snug mt-0.5 truncate">
                {attendanceSummary.bestUnit ? attendanceSummary.bestUnit.unit : '—'}
              </div>
              <div className="text-[10px] font-semibold font-mono-tabular text-emerald-700 mt-0.5">
                {attendanceSummary.bestUnit && attendanceSummary.bestUnit.pct !== null
                  ? `${attendanceSummary.bestUnit.pct}% (${attendanceSummary.bestUnit.totalHadir}/${attendanceSummary.bestUnit.totalAhli})`
                  : 'Belum ada data'}
              </div>
            </div>
          </div>

          {/* Structured Analytical Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden print:rounded-lg print:border-slate-300">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm print:text-[10.5px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 print:bg-[#0F3D5E] print:text-white print:text-[9.5px]">
                    <th rowSpan={2} className="py-3 px-4 border-r border-slate-200/70 print:border-slate-500/50 text-center w-10">
                      Bil.
                    </th>
                    <th rowSpan={2} className="py-3 px-4 border-r border-slate-200/70 print:border-slate-500/50">
                      NAMA UNIT
                    </th>
                    <th rowSpan={2} className="py-3 px-3 border-r border-slate-200/70 print:border-slate-500/50 whitespace-nowrap">
                      MINGGU / TARIKH
                    </th>
                    <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200/70 print:border-slate-500/50">
                      TAHUN 4
                    </th>
                    <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200/70 print:border-slate-500/50">
                      TAHUN 5
                    </th>
                    <th colSpan={2} className="py-2 px-2 text-center border-r border-slate-200/70 print:border-slate-500/50">
                      TAHUN 6
                    </th>
                    <th rowSpan={2} className="py-3 px-4 text-center whitespace-nowrap min-w-[140px]">
                      KEHADIRAN (%)
                    </th>
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold print:bg-slate-100 print:text-slate-800 print:text-[9.5px]">
                    <th className="py-2 px-2.5 text-center text-blue-700 print:border-r print:border-slate-200">L</th>
                    <th className="py-2 px-2.5 text-center text-pink-600 border-r border-slate-200/70 print:border-slate-300">P</th>
                    <th className="py-2 px-2.5 text-center text-blue-700 print:border-r print:border-slate-200">L</th>
                    <th className="py-2 px-2.5 text-center text-pink-600 border-r border-slate-200/70 print:border-slate-300">P</th>
                    <th className="py-2 px-2.5 text-center text-blue-700 print:border-r print:border-slate-200">L</th>
                    <th className="py-2 px-2.5 text-center text-pink-600 border-r border-slate-200/70 print:border-slate-300">P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 print:divide-slate-200">
                  {attendanceTableRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 px-5 text-center text-xs text-slate-500">
                        Tiada unit didaftarkan dalam kategori {attUnitBesar}.
                      </td>
                    </tr>
                  ) : (
                    attendanceTableRows.map((row, idx) => {
                      const pctVal = row.pct ?? 0;
                      const barColor =
                        pctVal >= 90
                          ? 'bg-emerald-600'
                          : pctVal >= 75
                            ? 'bg-[#0F3D5E]'
                            : 'bg-rose-600';
                      const pctTextColor =
                        pctVal >= 90
                          ? 'text-emerald-700'
                          : pctVal >= 75
                            ? 'text-[#0F3D5E]'
                            : 'text-rose-700';

                      return (
                        <tr
                          key={row.unit}
                          className={`hover:bg-slate-50/70 ${idx % 2 === 1 ? 'print:bg-slate-50/60' : 'bg-white'}`}
                        >
                          <td className="py-3 px-3 text-center font-mono-tabular text-xs text-slate-500 border-r border-slate-100 print:border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 border-r border-slate-100 print:border-slate-200 whitespace-nowrap">
                            {row.unit}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 border-r border-slate-100 print:border-slate-200 whitespace-nowrap font-mono-tabular">
                            {row.hasLog ? (
                              <>
                                <span className="font-sans font-medium text-slate-800">
                                  {row.weekLabel}
                                </span>
                                <span className="text-slate-400"> · {row.dateLabel}</span>
                              </>
                            ) : (
                              <span className="text-slate-400 font-sans italic">Belum direkod</span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-blue-700 print:border-r print:border-slate-100">
                            {row.t4L !== null ? row.t4L : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100 print:border-slate-200">
                            {row.t4P !== null ? row.t4P : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-blue-700 print:border-r print:border-slate-100">
                            {row.t5L !== null ? row.t5L : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100 print:border-slate-200">
                            {row.t5P !== null ? row.t5P : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-blue-700 print:border-r print:border-slate-100">
                            {row.t6L !== null ? row.t6L : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-semibold text-pink-600 border-r border-slate-100 print:border-slate-200">
                            {row.t6P !== null ? row.t6P : '—'}
                          </td>
                          <td className="py-3 px-4">
                            {row.hasLog && row.totalHadir !== null ? (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular print:text-[10px]">
                                  <span className="font-semibold text-slate-900">
                                    {row.totalHadir} / {row.totalAhli}
                                  </span>
                                  <span className={`font-bold ${pctTextColor}`}>
                                    {row.pct}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${barColor}`}
                                    style={{ width: `${Math.min(100, Math.max(0, pctVal))}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="text-center text-xs text-slate-400">—</div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {attendanceTableRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100/90 border-t-2 border-slate-300 text-xs font-bold text-slate-900 print:text-[10px]">
                      <td colSpan={3} className="py-2.5 px-4 uppercase tracking-wide border-r border-slate-200">
                        Jumlah Keseluruhan ({attendanceSummary.recordedUnits} Unit Direkod)
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-blue-800 print:border-r print:border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t4L : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-pink-700 border-r border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t4P : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-blue-800 print:border-r print:border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t5L : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-pink-700 border-r border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t5P : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-blue-800 print:border-r print:border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t6L : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono-tabular text-pink-700 border-r border-slate-200">
                        {attendanceSummary.recordedUnits > 0 ? attendanceSummary.t6P : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono-tabular whitespace-nowrap">
                        {attendanceSummary.overallPct !== null
                          ? `${attendanceSummary.totalHadir} / ${attendanceSummary.totalAhliRecorded} (${attendanceSummary.overallPct}%)`
                          : '—'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Performance Legend & Monitor Notes */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1 print:text-[9.5px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-slate-700">Petunjuk Prestasi:</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                <span>Cemerlang (≥ 90%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0F3D5E] inline-block" />
                <span>Baik (75% – 89%)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
                <span>Perlu Perhatian (&lt; 75%)</span>
              </span>
            </div>
            {attendanceSummary.needAttentionCount > 0 && (
              <span className="font-semibold text-rose-700">
                {attendanceSummary.needAttentionCount} unit memerlukan tindakan susulan (&lt; 75%)
              </span>
            )}
          </div>

          {/* Formal Signature Block for PDF / Pemantau */}
          <div className="hidden print:grid grid-cols-2 gap-6 pt-6 break-inside-avoid">
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
              <p className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                Disediakan oleh
              </p>
              <div className="h-9 border-b border-dashed border-slate-300 mt-1.5 mb-2" />
              <p className="text-xs font-bold text-slate-900">
                Setiausaha Kokurikulum
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Tarikh: ..............................
              </p>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
              <p className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                Disemak &amp; Disahkan oleh
              </p>
              <div className="h-9 border-b border-dashed border-slate-300 mt-1.5 mb-2" />
              <p className="text-xs font-bold text-slate-900">
                GPK Kokurikulum / Guru Besar
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Tarikh: ..............................
              </p>
            </div>
          </div>

          <footer className="hidden print:flex items-center justify-between pt-2 border-t border-slate-200 text-[8.5px] text-slate-400 font-mono-tabular">
            <span>Sistem e-Koku Pro 2026 · {data.schoolProfile?.schoolCode || ''}</span>
            <span>Laporan Rasmi Analisis Kehadiran Kokurikulum</span>
          </footer>
        </div>
      </section>

      {/* SECTION C: Paparan Penghantaran OPR Mingguan (Minggu 1 hingga Minggu 12) */}
      <section
        className={`bg-white border border-slate-200 rounded-2xl overflow-hidden ${
          isPrintingAttendance ? 'no-print' : ''
        }`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Pemantauan Penghantaran OPR Mingguan (Minggu 1 – Minggu 12)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tanda ✓ bermaksud laporan OPR telah dihantar (klik untuk semak), manakala ✗ bermaksud belum dihantar.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto overflow-x-auto">
            {(['Semua', ...UNIT_BESAR_LIST] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setOprUnitBesar(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  oprUnitBesar === cat
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'Semua' ? 'SEMUA UNIT' : SHORT_TAB_LABEL[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 font-semibold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">Nama Unit Kokurikulum</th>
                {MINGGU_OPTIONS.map((m, idx) => (
                  <th
                    key={m}
                    className="py-3 px-2 text-center font-mono-tabular whitespace-nowrap"
                  >
                    M{idx + 1}
                  </th>
                ))}
                <th className="py-3 px-4 text-right font-mono-tabular whitespace-nowrap">
                  Jumlah
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {oprMatrix.length === 0 ? (
                <tr>
                  <td
                    colSpan={MINGGU_OPTIONS.length + 2}
                    className="py-8 px-5 text-center text-xs text-slate-500"
                  >
                    Belum ada unit sekolah didaftarkan. Masukkan unit di{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('settings')}
                      className="font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
                    >
                      Tetapan &amp; GAS
                    </button>{' '}
                    atau muat naik Excel murid.
                  </td>
                </tr>
              ) : (
                oprMatrix.map((row) => (
                  <tr key={row.unit} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 text-sm">{row.unit}</div>
                      <div className="text-[11px] text-slate-500">{row.type}</div>
                    </td>

                    {row.cells.map((cell) => (
                      <td key={cell.week} className="py-3 px-2 text-center">
                        {cell.report ? (
                          <button
                            type="button"
                            onClick={() => onSelectReport(cell.report!)}
                            title={`${row.unit} · ${cell.week} (${cell.report.status}) — Klik untuk buka OPR`}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
                              cell.report.status === 'Disahkan'
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                : 'bg-sky-100 text-[#0F3D5E] hover:bg-sky-200'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        ) : (
                          <span
                            title={`${row.unit} · ${cell.week} — Belum dihantar`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded-md text-rose-400 bg-rose-50/60"
                          >
                            <CrossIcon className="w-3.5 h-3.5 stroke-[2.25]" />
                          </span>
                        )}
                      </td>
                    ))}

                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                      {row.submittedCount} / 12
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-emerald-100 text-emerald-700">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </span>
              <span>Dihantar & Disahkan</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-sky-100 text-[#0F3D5E]">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </span>
              <span>Dihantar (Menunggu Pengesahan)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-rose-50 text-rose-400">
                <CrossIcon className="w-3 h-3 stroke-[2.25]" />
              </span>
              <span>Belum Dihantar</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="font-semibold text-[#0F3D5E] hover:underline cursor-pointer"
          >
            Lihat Arkib Laporan OPR
          </button>
        </div>
      </section>
    </div>
  );
};
