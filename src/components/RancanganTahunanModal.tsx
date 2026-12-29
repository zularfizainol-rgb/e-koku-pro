import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Palette,
  Printer,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { KategoriUnit, SchoolProfile } from '../types/ekoku';
import { DEFAULT_SCHOOL_PROFILE } from '../services/ekokuApi';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

export interface RancanganTopicRow {
  week: string;
  topic: string;
  skill: string;
  done: boolean;
}

interface RancanganTahunanModalProps {
  isOpen: boolean;
  onClose: () => void;
  unitName: string;
  unitCategory?: KategoriUnit | string;
  topics: RancanganTopicRow[];
  schoolProfile?: SchoolProfile;
  pdfUrl?: string;
  hasUnsavedChanges?: boolean;
}

type ThemeKey = 'ceria' | 'biru' | 'hijau' | 'oren';
type LayoutMode = 'jadual' | 'kad';

interface ThemeConfig {
  label: string;
  swatch: string;
  bannerBg: string;
  accentStrip: string;
  badgeBg: string;
  badgeText: string;
  progressFill: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  cardBorder: string;
  kpiPrimaryText: string;
  kpiPrimaryBg: string;
  footerRule: string;
}

const THEME_CONFIGS: Record<ThemeKey, ThemeConfig> = {
  ceria: {
    label: 'Ceria',
    swatch: 'bg-gradient-to-br from-sky-500 via-emerald-400 to-amber-400',
    bannerBg: 'bg-gradient-to-r from-[#0F3D5E] via-teal-700 to-sky-600',
    accentStrip: 'bg-gradient-to-r from-amber-400 via-rose-400 to-emerald-400',
    badgeBg: 'bg-amber-300',
    badgeText: 'text-slate-950',
    progressFill: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500',
    tableHeaderBg: 'bg-[#0F3D5E]',
    tableHeaderText: 'text-white',
    cardBorder: 'border-teal-200',
    kpiPrimaryText: 'text-teal-800',
    kpiPrimaryBg: 'bg-teal-50 border-teal-200',
    footerRule: 'border-teal-300',
  },
  biru: {
    label: 'Biru Rasmi',
    swatch: 'bg-gradient-to-br from-[#0F3D5E] to-sky-500',
    bannerBg: 'bg-gradient-to-r from-[#0B2E47] via-[#0F3D5E] to-sky-700',
    accentStrip: 'bg-gradient-to-r from-sky-400 via-amber-400 to-sky-500',
    badgeBg: 'bg-sky-200',
    badgeText: 'text-[#0B2E47]',
    progressFill: 'bg-gradient-to-r from-[#0F3D5E] to-sky-500',
    tableHeaderBg: 'bg-[#0F3D5E]',
    tableHeaderText: 'text-white',
    cardBorder: 'border-sky-200',
    kpiPrimaryText: 'text-[#0F3D5E]',
    kpiPrimaryBg: 'bg-sky-50 border-sky-200',
    footerRule: 'border-sky-300',
  },
  hijau: {
    label: 'Hijau Alam',
    swatch: 'bg-gradient-to-br from-emerald-700 to-lime-400',
    bannerBg: 'bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-600',
    accentStrip: 'bg-gradient-to-r from-lime-300 via-amber-300 to-emerald-400',
    badgeBg: 'bg-lime-200',
    badgeText: 'text-emerald-950',
    progressFill: 'bg-gradient-to-r from-emerald-600 to-lime-500',
    tableHeaderBg: 'bg-emerald-800',
    tableHeaderText: 'text-white',
    cardBorder: 'border-emerald-200',
    kpiPrimaryText: 'text-emerald-800',
    kpiPrimaryBg: 'bg-emerald-50 border-emerald-200',
    footerRule: 'border-emerald-300',
  },
  oren: {
    label: 'Sukan Ceria',
    swatch: 'bg-gradient-to-br from-orange-600 to-amber-400',
    bannerBg: 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-500',
    accentStrip: 'bg-gradient-to-r from-yellow-300 via-rose-400 to-orange-400',
    badgeBg: 'bg-yellow-200',
    badgeText: 'text-orange-950',
    progressFill: 'bg-gradient-to-r from-orange-500 to-amber-400',
    tableHeaderBg: 'bg-orange-700',
    tableHeaderText: 'text-white',
    cardBorder: 'border-orange-200',
    kpiPrimaryText: 'text-orange-800',
    kpiPrimaryBg: 'bg-orange-50 border-orange-200',
    footerRule: 'border-orange-300',
  },
};

const CHEERFUL_WEEK_PALETTE = [
  { badge: 'bg-sky-600 text-white', row: 'bg-sky-50/45', bar: 'border-l-sky-500' },
  { badge: 'bg-emerald-600 text-white', row: 'bg-emerald-50/45', bar: 'border-l-emerald-500' },
  { badge: 'bg-amber-500 text-white', row: 'bg-amber-50/45', bar: 'border-l-amber-400' },
  { badge: 'bg-indigo-600 text-white', row: 'bg-indigo-50/40', bar: 'border-l-indigo-500' },
  { badge: 'bg-rose-500 text-white', row: 'bg-rose-50/40', bar: 'border-l-rose-400' },
  { badge: 'bg-teal-600 text-white', row: 'bg-teal-50/45', bar: 'border-l-teal-500' },
] as const;

function pickProgressWidthClass(completed: number, total: number): string {
  if (total <= 0 || completed <= 0) return 'w-0';
  const ratio = completed / total;
  if (ratio >= 1) return 'w-full';
  const pct = Math.round(ratio * 12);
  const steps: Record<number, string> = {
    1: 'w-1/12',
    2: 'w-2/12',
    3: 'w-3/12',
    4: 'w-4/12',
    5: 'w-5/12',
    6: 'w-6/12',
    7: 'w-7/12',
    8: 'w-8/12',
    9: 'w-9/12',
    10: 'w-10/12',
    11: 'w-11/12',
  };
  return steps[pct] || 'w-full';
}

function pickDefaultTheme(category?: string): ThemeKey {
  if (category === 'Unit Beruniform') return 'hijau';
  if (category === 'Sukan & Permainan') return 'oren';
  if (category === 'Kelab & Persatuan') return 'ceria';
  if (category === 'Rumah Sukan') return 'oren';
  return 'ceria';
}

function safeFileSlug(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'Unit_Kokurikulum'
  );
}

export const RancanganTahunanModal: React.FC<RancanganTahunanModalProps> = ({
  isOpen,
  onClose,
  unitName,
  unitCategory,
  topics,
  schoolProfile,
  pdfUrl,
  hasUnsavedChanges = false,
}) => {
  const [themeKey, setThemeKey] = useState<ThemeKey>(() => pickDefaultTheme(unitCategory));
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('jadual');
  const [sessionYear, setSessionYear] = useState<string>(String(new Date().getFullYear()));
  const [exportNote, setExportNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setThemeKey(pickDefaultTheme(unitCategory));
      setExportNote('');
    }
  }, [isOpen, unitCategory, unitName]);

  const schoolName = schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName;
  const schoolCode = schoolProfile?.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode;
  const hasSchoolLogo = Boolean(schoolProfile?.schoolLogo?.trim());
  const hasTs25Logo = Boolean(schoolProfile?.ts25Logo?.trim());
  const rightUsesSchoolLogo = !hasTs25Logo && hasSchoolLogo;

  const stats = useMemo(() => {
    const total = topics.length || 12;
    const completed = topics.filter((t) => t.done).length;
    const filled = topics.filter((t) => Boolean(t.topic.trim() || t.skill.trim())).length;
    const percent = Math.round((completed / total) * 100);
    return { total, completed, filled, percent };
  }, [topics]);

  const printedDate = useMemo(
    () =>
      new Date().toLocaleDateString('ms-MY', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    [isOpen]
  );

  if (!isOpen) return null;

  const theme = THEME_CONFIGS[themeKey];

  function handlePrintPdf() {
    setExportNote('');
    window.print();
  }

  function handleDownloadExcel() {
    setExportNote('');
    const rows: Array<Array<string | number>> = [
      [schoolName.toUpperCase()],
      [`KOD SEKOLAH: ${schoolCode}`],
      [`RANCANGAN TAHUNAN KOKURIKULUM — SESI ${sessionYear}`],
      [
        `UNIT: ${unitName}`,
        unitCategory ? `KATEGORI: ${unitCategory}` : '',
        `KEMAJUAN: ${stats.completed}/${stats.total} Minggu (${stats.percent}%)`,
        `TARIKH JANA: ${printedDate}`,
      ],
      [],
      ['Bil.', 'Minggu', 'Tajuk / Aktiviti', 'Kemahiran / Fokus', 'Status'],
      ...topics.map((item, idx) => [
        idx + 1,
        item.week,
        item.topic.trim() || '-',
        item.skill.trim() || '-',
        item.done ? 'Selesai' : 'Dirancang',
      ]),
      [],
      ['Disediakan oleh:', '', 'Disahkan oleh:', '', 'Disemak oleh:'],
      ['Guru Penasihat', '', 'GPK Kokurikulum', '', schoolProfile?.headmasterName || 'Guru Besar'],
    ];

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 44 },
      { wch: 30 },
      { wch: 14 },
    ];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rancangan Tahunan');
    const fileName = `Rancangan_Tahunan_${safeFileSlug(unitName)}_${sessionYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
    setExportNote(`Fail Excel "${fileName}" berjaya dimuat turun.`);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex flex-col p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block print:overflow-visible">
      {/* Control Toolbar (Screen Only) */}
      <div className="w-full max-w-5xl mx-auto mb-3 bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-lg flex flex-col gap-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0F3D5E] to-teal-500 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Pratonton &amp; Muat Turun Rancangan Tahunan
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {unitName}
                {unitCategory ? ` · ${unitCategory}` : ''}
                {hasUnsavedChanges ? ' · (Mengandungi perubahan belum disimpan)' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Muat Turun Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>

            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF Asal</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              aria-label="Tutup pratonton rancangan tahunan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Theme Picker */}
            <div className="inline-flex items-center gap-2">
              <Palette className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-xs font-semibold text-slate-600">Tema:</span>
              <div className="flex items-center gap-1.5">
                {(Object.keys(THEME_CONFIGS) as ThemeKey[]).map((key) => {
                  const t = THEME_CONFIGS[key];
                  const active = themeKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setThemeKey(key)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${t.swatch}`} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout Switch */}
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setLayoutMode('jadual')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  layoutMode === 'jadual'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Jadual</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('kad')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  layoutMode === 'kad'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kad Ceria</span>
              </button>
            </div>
          </div>

          <div className="inline-flex items-center gap-2">
            <label
              htmlFor="rancangan-tahun-sesi"
              className="text-xs font-semibold text-slate-600"
            >
              Tahun Sesi:
            </label>
            <input
              id="rancangan-tahun-sesi"
              type="text"
              value={sessionYear}
              onChange={(e) => setSessionYear(e.target.value.slice(0, 12))}
              className="w-20 px-2.5 py-1 text-xs font-mono-tabular font-semibold border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            />
          </div>
        </div>

        {exportNote && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportNote}</span>
          </div>
        )}
      </div>

      {/* Printable A4 Sheet */}
      <article className="w-full max-w-[210mm] mx-auto bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden print-only-sheet print-rancangan-portrait print:rounded-none print:shadow-none print:border-0">
        {/* Top Cheerful Accent Bar */}
        <div className={`h-2.5 w-full ${theme.accentStrip}`} />

        {/* Masthead Banner */}
        <header className={`${theme.bannerBg} text-white px-5 py-4 sm:px-7 sm:py-5 print:px-5 print:py-3.5`}>
          <div className="flex items-center justify-between gap-3 sm:gap-5">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white p-1.5 shadow-md flex items-center justify-center shrink-0">
              <SchoolCrestLogo
                src={schoolProfile?.schoolLogo}
                alt="Logo Sekolah"
                className="w-full h-full"
              />
            </div>

            <div className="flex-1 text-center min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.12em] text-white/90 truncate">
                {schoolName}
                {schoolCode ? ` · ${schoolCode}` : ''}
              </p>
              <h1 className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight leading-tight mt-0.5 print:text-xl">
                Rancangan Tahunan Kokurikulum
              </h1>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold">
                <span className={`px-2.5 py-0.5 rounded-full ${theme.badgeBg} ${theme.badgeText} uppercase tracking-wide`}>
                  {unitName}
                </span>
                {unitCategory && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/30 text-white">
                    {unitCategory}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/30 text-white font-mono-tabular">
                  Sesi {sessionYear}
                </span>
              </div>
            </div>

            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white p-1.5 shadow-md flex items-center justify-center shrink-0">
              {rightUsesSchoolLogo ? (
                <SchoolCrestLogo
                  src={schoolProfile?.schoolLogo}
                  alt="Logo Sekolah"
                  className="w-full h-full"
                />
              ) : (
                <Ts25BadgeLogo
                  src={schoolProfile?.ts25Logo}
                  alt="Logo TS25"
                  className="w-full h-full"
                />
              )}
            </div>
          </div>
        </header>

        {/* Body Content */}
        <div className="px-5 py-4 sm:px-7 sm:py-5 print:px-5 print:py-3.5 space-y-4 print:space-y-3">
          {/* Summary KPI & Progress Strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5 print:gap-2.5">
            <div className={`rounded-xl border px-3 py-2.5 ${theme.kpiPrimaryBg}`}>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Jumlah Perjumpaan
              </p>
              <p className={`text-base sm:text-lg font-extrabold font-mono-tabular leading-tight mt-0.5 ${theme.kpiPrimaryText}`}>
                {stats.total} Minggu
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800/80">
                Topik Dirancang
              </p>
              <p className="text-base sm:text-lg font-extrabold font-mono-tabular text-amber-900 leading-tight mt-0.5">
                {stats.filled} / {stats.total}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800/80">
                  Selesai
                </p>
                <span className="text-xs font-extrabold font-mono-tabular text-emerald-900">
                  {stats.percent}%
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full rounded-full bg-emerald-200/80 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${theme.progressFill} ${pickProgressWidthClass(stats.completed, stats.total)}`}
                />
              </div>
              <p className="text-[10px] font-semibold font-mono-tabular text-emerald-800 mt-1">
                {stats.completed} / {stats.total} minggu dilaksanakan
              </p>
            </div>
          </div>

          {/* 12-Week Visual Schedule */}
          {layoutMode === 'jadual' ? (
            <div className={`rounded-xl border ${theme.cardBorder} overflow-hidden`}>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`${theme.tableHeaderBg} ${theme.tableHeaderText} text-[11px] uppercase tracking-wider`}>
                    <th className="py-2.5 px-3 w-[15%] font-bold text-center">Minggu</th>
                    <th className="py-2.5 px-3 w-[44%] font-bold">Tajuk / Aktiviti Perjumpaan</th>
                    <th className="py-2.5 px-3 w-[27%] font-bold">Kemahiran / Fokus</th>
                    <th className="py-2.5 px-3 w-[14%] font-bold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 text-[12px] print:text-[11px]">
                  {topics.map((item, idx) => {
                    const accent = CHEERFUL_WEEK_PALETTE[idx % CHEERFUL_WEEK_PALETTE.length];
                    const rowBg = themeKey === 'ceria' ? accent.row : idx % 2 === 1 ? 'bg-slate-50/75' : 'bg-white';
                    const weekBadgeClass =
                      themeKey === 'ceria'
                        ? accent.badge
                        : themeKey === 'hijau'
                          ? 'bg-emerald-700 text-white'
                          : themeKey === 'oren'
                            ? 'bg-orange-600 text-white'
                            : 'bg-[#0F3D5E] text-white';

                    return (
                      <tr key={item.week} className={rowBg}>
                        <td className="py-2 px-2.5 text-center align-middle">
                          <span
                            className={`inline-flex items-center justify-center w-9 h-7 rounded-lg text-[11px] font-extrabold font-mono-tabular shadow-xs ${weekBadgeClass}`}
                          >
                            M{idx + 1}
                          </span>
                        </td>
                        <td className="py-2 px-3 align-middle">
                          {item.topic.trim() ? (
                            <span className="font-semibold text-slate-900 leading-snug">
                              {item.topic}
                            </span>
                          ) : (
                            <span className="text-slate-300 italic text-[11px]">
                              ....................................................
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 align-middle">
                          {item.skill.trim() ? (
                            <span className="text-slate-700 leading-snug">
                              {item.skill}
                            </span>
                          ) : (
                            <span className="text-slate-300 italic text-[11px]">
                              ..............................
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                          {item.done ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Selesai</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>Dirancang</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5 print:gap-2">
              {topics.map((item, idx) => {
                const accent = CHEERFUL_WEEK_PALETTE[idx % CHEERFUL_WEEK_PALETTE.length];
                const barClass =
                  themeKey === 'ceria'
                    ? accent.bar
                    : themeKey === 'hijau'
                      ? 'border-l-emerald-600'
                      : themeKey === 'oren'
                        ? 'border-l-orange-500'
                        : 'border-l-[#0F3D5E]';
                const badgeClass =
                  themeKey === 'ceria'
                    ? accent.badge
                    : themeKey === 'hijau'
                      ? 'bg-emerald-700 text-white'
                      : themeKey === 'oren'
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#0F3D5E] text-white';

                return (
                  <div
                    key={item.week}
                    className={`rounded-xl border border-slate-200 border-l-4 ${barClass} bg-white px-3 py-2.5 flex items-start gap-2.5 shadow-2xs print:shadow-none break-inside-avoid`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl ${badgeClass} flex flex-col items-center justify-center shrink-0 leading-none`}
                    >
                      <span className="text-[9px] font-semibold opacity-90">M</span>
                      <span className="text-sm font-extrabold font-mono-tabular">{idx + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {item.week}
                        </span>
                        {item.done ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Selesai</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                            <Clock className="w-3 h-3" />
                            <span>Dirancang</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-900 mt-0.5 leading-snug">
                        {item.topic.trim() || '............................................'}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {item.skill.trim() || 'Fokus / Kemahiran: ........................'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Uploaded PDF Reference Note */}
          {pdfUrl && (
            <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-[11px] text-slate-600">
              <FileText className="w-3.5 h-3.5 text-[#0F3D5E] shrink-0" />
              <span>
                Unit ini juga mempunyai lampiran dokumen PDF Silibus Rasmi yang disimpan dalam sistem e-Koku.
              </span>
            </div>
          )}

          {/* Signature Block (Pengesahan Rasmi) */}
          <footer className={`pt-4 mt-2 border-t-2 border-dashed ${theme.footerRule} break-inside-avoid`}>
            <div className="grid grid-cols-3 gap-4 sm:gap-6 text-center text-[11px]">
              <div className="space-y-8">
                <p className="font-semibold text-slate-600">Disediakan oleh:</p>
                <div className="border-t border-slate-500 pt-1.5">
                  <p className="font-bold text-slate-900">Guru Penasihat</p>
                  <p className="text-[10px] text-slate-500">{unitName}</p>
                </div>
              </div>

              <div className="space-y-8">
                <p className="font-semibold text-slate-600">Disemak oleh:</p>
                <div className="border-t border-slate-500 pt-1.5">
                  <p className="font-bold text-slate-900">GPK Kokurikulum</p>
                  <p className="text-[10px] text-slate-500">{schoolCode || 'Pentadbiran'}</p>
                </div>
              </div>

              <div className="space-y-8">
                <p className="font-semibold text-slate-600">Disahkan oleh:</p>
                <div className="border-t border-slate-500 pt-1.5">
                  <p className="font-bold text-slate-900">
                    {schoolProfile?.headmasterName?.trim() || 'Guru Besar'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {schoolProfile?.headmasterName?.trim() ? 'Guru Besar' : schoolName}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
              <span>Rancangan Tahunan Kokurikulum · {schoolName}</span>
              <span className="font-mono-tabular">Tarikh Cetakan: {printedDate}</span>
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
};
