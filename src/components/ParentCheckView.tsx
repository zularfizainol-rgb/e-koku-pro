import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  Flag,
  Printer,
  RotateCcw,
  Search,
  Shield,
  Target,
  Trophy,
  UserSearch,
} from 'lucide-react';
import {
  AhliJawatan,
  KategoriUnit,
  RegistrationSettings,
  RekodKehadiran,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import {
  DEFAULT_SCHOOL_PROFILE,
  getBackendMode,
  getSavedGasUrl,
  getShareBaseUrl,
  isDefaultSchoolCode,
  isDefaultSchoolName,
} from '../services/ekokuApi';
import {
  deriveEffectiveUnitCatalog,
  findUnitKategori,
  isPendingUnit,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import kokurikulumBanner from '../assets/images/kokurikulum_banner_sekolah_1797912005371.jpg';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';
import { PrintReportHeader } from './PrintReportHeader';
import { ParentRegistrationForm } from './ParentRegistrationForm';

interface ParentCheckViewProps {
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
  units?: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  registrationSettings?: RegistrationSettings;
  isParentPortal?: boolean;
  onRefresh?: () => Promise<void>;
}

interface StudentUnitDetail {
  kategori: KategoriUnit;
  unit: string;
  jawatan: string;
  skor: number;
  attended: number;
  totalSessions: number;
}

interface StudentSummary {
  studentId: string;
  noIc?: string;
  name: string;
  tahun: string;
  kelas: string;
  jantina: 'L' | 'P';
  units: Partial<Record<KategoriUnit, StudentUnitDetail>>;
}

const UNIT_CATEGORIES: Array<{
  key: KategoriUnit;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  cardBg: string;
  iconWrap: string;
  barFill: string;
  barTrack: string;
}> = [
  {
    key: 'Unit Beruniform',
    shortLabel: 'Beruniform',
    icon: Shield,
    cardBg: 'bg-sky-50/75 border-sky-200/80',
    iconWrap: 'bg-sky-600 text-white',
    barFill: 'bg-sky-600',
    barTrack: 'bg-sky-200/70',
  },
  {
    key: 'Kelab & Persatuan',
    shortLabel: 'Kelab',
    icon: Target,
    cardBg: 'bg-amber-50/75 border-amber-200/80',
    iconWrap: 'bg-amber-500 text-white',
    barFill: 'bg-amber-500',
    barTrack: 'bg-amber-200/70',
  },
  {
    key: 'Sukan & Permainan',
    shortLabel: 'Sukan',
    icon: Trophy,
    cardBg: 'bg-emerald-50/75 border-emerald-200/80',
    iconWrap: 'bg-emerald-600 text-white',
    barFill: 'bg-emerald-600',
    barTrack: 'bg-emerald-200/70',
  },
  {
    key: 'Rumah Sukan',
    shortLabel: 'Rumah Sukan',
    icon: Flag,
    cardBg: 'bg-rose-50/75 border-rose-200/80',
    iconWrap: 'bg-rose-500 text-white',
    barFill: 'bg-rose-500',
    barTrack: 'bg-rose-200/70',
  },
];

function normalizeIc(raw: string): string {
  return raw.replace(/[-\s]/g, '').trim().toLowerCase();
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ParentCheckView: React.FC<ParentCheckViewProps> = ({
  ahli,
  kehadiran,
  units,
  schoolProfile,
  registrationSettings,
  isParentPortal = false,
  onRefresh,
}) => {
  const [portalTab, setPortalTab] = useState<'check' | 'register'>(() => {
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam === 'daftar') return 'register';
    }
    return 'check';
  });
  const [icInput, setIcInput] = useState('');
  const [submittedIc, setSubmittedIc] = useState<string | null>(null);
  const [validationMsg, setValidationMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const effectiveUnits = useMemo(
    () =>
      units && units.length > 0
        ? units
        : deriveEffectiveUnitCatalog({ ahli, kehadiran }),
    [units, ahli, kehadiran]
  );

  // Build deduplicated student records with all 4 units & attendance stats
  const studentIndex = useMemo<StudentSummary[]>(() => {
    const map = new Map<string, StudentSummary>();
    const zeroPrefixed12 = new Set<string>();
    for (const row of ahli) {
      const candidate = normalizeStudentIc(row.noIc) || normalizeStudentIc(row.studentId);
      if (/^0\d{11}$/.test(candidate)) {
        zeroPrefixed12.add(candidate);
      }
    }

    const resolveCanonicalIc = (raw?: string | number | null): string => {
      const cleaned = normalizeStudentIc(raw);
      if (/^\d{11}$/.test(cleaned) && zeroPrefixed12.has(`0${cleaned}`)) {
        return `0${cleaned}`;
      }
      return cleaned;
    };

    for (const row of ahli) {
      const cleanNoIc = resolveCanonicalIc(row.noIc);
      const cleanSid = resolveCanonicalIc(row.studentId);
      const sid = cleanNoIc || cleanSid;
      if (!sid) continue;
      const mapKey = sid.toLowerCase();
      const existing = map.get(mapKey) || {
        studentId: sid,
        noIc: cleanNoIc || cleanSid || undefined,
        name: row.name,
        tahun: normalizeTahunLabel(row.tahun, row.kelas),
        kelas: row.kelas,
        jantina: resolveJantina(row.name, row.jantina),
        units: {},
      };

      if (!existing.noIc && (cleanNoIc || cleanSid)) {
        existing.noIc = cleanNoIc || cleanSid;
      }

      if (row.unit.trim() && !isPendingUnit(row.unit)) {
        const resolvedCat = findUnitKategori(row.unit, effectiveUnits, row.kategori);
        const targetUnitKey = normalizeUnitKey(row.unit);
        const unitLogs = kehadiran.filter(
          (k) => normalizeUnitKey(k.unit) === targetUnitKey
        );
        const totalSessions = unitLogs.length;
        const attended = unitLogs.filter(
          (k) =>
            !k.absentIds.some((id) => {
              const norm = resolveCanonicalIc(id).toLowerCase();
              if (!norm) return false;
              if (norm === mapKey) return true;
              if (mapKey.length === 12 && mapKey.startsWith('0') && norm === mapKey.slice(1)) {
                return true;
              }
              return false;
            })
        ).length;

        const rawJ = String(row.jawatan || '').trim();
        existing.units[resolvedCat] = {
          kategori: resolvedCat,
          unit: row.unit,
          jawatan: !rawJ || rawJ === '-' ? 'Ahli Aktif' : rawJ,
          skor: !rawJ || rawJ === '-' ? 4 : Number(row.skorJawatan || 4),
          attended,
          totalSessions,
        };
      }

      map.set(mapKey, existing);
    }

    return Array.from(map.values());
  }, [ahli, kehadiran, effectiveUnits]);

  const matchedStudent = useMemo(() => {
    if (!submittedIc) return null;
    const target = normalizeIc(submittedIc);
    if (!target) return null;

    return (
      studentIndex.find((s) => {
        const icNorm = s.noIc ? normalizeIc(s.noIc) : '';
        const idNorm = normalizeIc(s.studentId);
        if (icNorm === target || idNorm === target) return true;
        if (
          target.length === 12 &&
          target.startsWith('0') &&
          (icNorm === target.slice(1) || idNorm === target.slice(1))
        ) {
          return true;
        }
        if (target.length === 11 && (`0${target}` === icNorm || `0${target}` === idNorm)) {
          return true;
        }
        return false;
      }) || null
    );
  }, [studentIndex, submittedIc]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = normalizeIc(icInput);
    if (cleaned.length < 4) {
      setValidationMsg(
        'Sila masukkan No. Kad Pengenalan (No. IC / MyKid) murid yang sah.'
      );
      setSubmittedIc(null);
      return;
    }
    setValidationMsg('');
    setSubmittedIc(icInput.trim());
  }

  function handleReset() {
    setIcInput('');
    setSubmittedIc(null);
    setValidationMsg('');
  }

  const baseAppUrl = getShareBaseUrl();
  const backendMode = getBackendMode();
  const gasUrl = backendMode === 'gas' ? getSavedGasUrl() : '';
  const shareParams = new URLSearchParams();
  shareParams.set('role', 'ibubapa');
  if (portalTab === 'register') {
    shareParams.set('tab', 'daftar');
  }
  if (gasUrl) {
    shareParams.set('gas', gasUrl);
  }
  if (schoolProfile?.schoolName && !isDefaultSchoolName(schoolProfile.schoolName)) {
    shareParams.set('sn', schoolProfile.schoolName.trim());
  }
  if (schoolProfile?.schoolCode && !isDefaultSchoolCode(schoolProfile.schoolCode)) {
    shareParams.set('sc', schoolProfile.schoolCode.trim().toUpperCase());
  }
  const parentShareUrl = `${baseAppUrl}/?${shareParams.toString()}`;

  async function handleCopyShareLink() {
    try {
      await navigator.clipboard.writeText(parentShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  const resolvedSchoolName =
    schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName;
  const resolvedSchoolCode =
    schoolProfile?.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode;

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      {/* Cheerful Illustrated Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3D5E] via-[#13517C] to-sky-600 text-white shadow-sm no-print">
        {!bannerFailed && (
          <img
            src={kokurikulumBanner}
            alt="Ilustrasi aktiviti kokurikulum sekolah rendah"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-right opacity-95 select-none pointer-events-none"
          />
        )}
        {/* Contrast scrim guaranteeing >= 4.5:1 text legibility on phone, tablet, and desktop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B2E47]/95 via-[#0F3D5E]/85 to-[#0F3D5E]/35 sm:via-[#0F3D5E]/78 sm:to-transparent"
        />

        <div className="relative z-10 p-5 sm:p-8 flex flex-col justify-between gap-4 min-h-[168px] sm:min-h-[196px] max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 p-1.5 rounded-xl bg-white/95 shadow-xs shrink-0">
              <SchoolCrestLogo
                src={schoolProfile?.schoolLogo}
                alt="Logo Sekolah"
                className="w-9 h-9 sm:w-11 sm:h-11"
              />
              <Ts25BadgeLogo
                src={schoolProfile?.ts25Logo}
                alt="Logo TS25"
                className="w-9 h-9 sm:w-11 sm:h-11"
              />
            </div>
            <div className="min-w-0 text-xs sm:text-sm font-medium text-sky-100 leading-snug">
              <p className="font-semibold text-white truncate">{resolvedSchoolName}</p>
              <p className="text-sky-200/95 font-mono-tabular text-[11px] sm:text-xs">
                Portal Ibu Bapa &amp; Penjaga
                {resolvedSchoolCode ? ` · ${resolvedSchoolCode}` : ''}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight font-display"
              style={{ textWrap: 'balance' }}
            >
              {portalTab === 'register'
                ? 'Pendaftaran Unit Kokurikulum Anak'
                : 'Semakan Unit Kokurikulum Anak'}
            </h1>
            <p className="text-xs sm:text-sm text-sky-50/95 leading-relaxed max-w-xl">
              {portalTab === 'register'
                ? 'Masukkan No. IC atau MyKid anak untuk memilih unit yang dibuka mengikut baki kuota lelaki dan perempuan secara terus.'
                : 'Semak penempatan empat unit kokurikulum, jawatan, dan rekod kehadiran anak anda dengan cepat dari telefon, tablet atau komputer.'}
            </p>
          </div>
        </div>
      </section>

      {/* Responsive Segmented Mode Switcher (Touch-Friendly >= 48px) */}
      <div
        role="tablist"
        aria-label="Mod Portal Ibu Bapa"
        className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 bg-white border border-slate-200/90 rounded-2xl shadow-xs no-print"
      >
        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'check'}
          onClick={() => setPortalTab('check')}
          className={`min-h-[48px] px-4 py-2.5 rounded-xl flex items-center justify-center gap-2.5 text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
            portalTab === 'check'
              ? 'bg-[#0F3D5E] text-white shadow-xs'
              : 'text-slate-600 hover:bg-sky-50 hover:text-[#0F3D5E]'
          }`}
        >
          <UserSearch className="w-4 h-4 shrink-0" />
          <span>Semakan Rekod</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'register'}
          onClick={() => setPortalTab('register')}
          className={`min-h-[48px] px-4 py-2.5 rounded-xl flex items-center justify-center gap-2.5 text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
            portalTab === 'register'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
          }`}
        >
          <ClipboardCheck className="w-4 h-4 shrink-0" />
          <span>Daftar Unit Kokurikulum</span>
          <span
            className={`text-[11px] font-medium ${
              portalTab === 'register'
                ? 'text-emerald-100'
                : registrationSettings?.isOpen
                  ? 'text-emerald-700'
                  : 'text-slate-400'
            }`}
          >
            ({registrationSettings?.isOpen ? 'Dibuka' : 'Ditutup'})
          </span>
        </button>
      </div>

      {/* Share Link Box for Teachers / Admins */}
      {!isParentPortal && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2.5 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                {portalTab === 'register'
                  ? 'Pautan Khas Pendaftaran Ibu Bapa (WhatsApp / Telegram Sekolah)'
                  : 'Pautan Khas Semakan Ibu Bapa (WhatsApp / Telegram Sekolah)'}
              </p>
              <p className="text-xs text-slate-500 truncate font-mono-tabular mt-0.5">
                {parentShareUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-[#0F3D5E] bg-sky-50 border border-sky-200 rounded-xl hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Pautan Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>
                    {portalTab === 'register'
                      ? 'Salin Pautan Pendaftaran'
                      : 'Salin Pautan Ibu Bapa'}
                  </span>
                </>
              )}
            </button>
          </div>
          {backendMode !== 'gas' ? (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 leading-relaxed">
              Peringatan: Aplikasi kini menggunakan pangkalan data pelayan tempatan. Untuk memastikan ibu bapa yang membuka pautan di telefon, tablet atau komputer lain menerima nama sekolah, logo dan data murid sebenar secara automatik, aktifkan sambungan Google Apps Script (GAS) di menu <strong>Tetapan &amp; GAS</strong> dan klik <strong>Simpan Profil Sekolah</strong>.
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Pautan ini menggunakan URL aplikasi terbitan bersama sambungan Google Sheets sekolah supaya nama sekolah, logo dan rekod anak dipaparkan tepat pada semua peranti.
            </p>
          )}
        </div>
      )}

      {portalTab === 'register' ? (
        <ParentRegistrationForm
          ahli={ahli}
          units={effectiveUnits}
          schoolProfile={schoolProfile}
          registrationSettings={registrationSettings}
          onRefresh={onRefresh}
        />
      ) : (
        <>
          {/* Search Form (No. IC Murid Sahaja) */}
          <form
            onSubmit={handleSearch}
            className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 no-print"
          >
            <div className="space-y-1">
              <label
                htmlFor="parent-ic-search"
                className="block text-sm font-bold text-slate-900"
              >
                Masukkan No. Kad Pengenalan (No. IC / MyKid) Murid
              </label>
              <p className="text-xs text-slate-500">
                Taip 12 digit No. IC / MyKid anak (dengan atau tanpa tanda sempang &lsquo;-&rsquo;).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-sky-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="parent-ic-search"
                  type="text"
                  inputMode="numeric"
                  value={icInput}
                  onChange={(e) => setIcInput(e.target.value)}
                  placeholder="cth: 160214105121 atau 160214-10-5121"
                  autoComplete="off"
                  className="w-full min-h-[48px] pl-10 pr-4 py-2.5 text-base sm:text-sm font-mono-tabular bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/25 focus:border-sky-600 transition-colors"
                />
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {submittedIc && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Set Semula</span>
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-xl hover:bg-[#0B2E47] active:scale-[0.99] whitespace-nowrap cursor-pointer transition-all"
                >
                  <UserSearch className="w-4 h-4" />
                  <span>Semak Unit Anak</span>
                </button>
              </div>
            </div>

            {validationMsg && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                {validationMsg}
              </p>
            )}
          </form>

          {/* Results Area */}
          {submittedIc && (
            <div className="space-y-4">
              {!matchedStudent ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-3 no-print">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                    <UserSearch className="w-6 h-6" />
                  </div>
                  <p className="text-base font-bold text-slate-900">
                    Tiada rekod murid ditemui bagi No. IC &ldquo;{submittedIc}&rdquo;
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                    Sila semak semula nombor yang dimasukkan atau hubungi guru penyelaras kokurikulum sekolah jika anak anda murid baharu.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
                    <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 font-mono-tabular">
                      Rekod ditemui bagi No. IC: {matchedStudent.noIc || matchedStudent.studentId}
                    </p>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-sky-200 rounded-xl hover:bg-sky-50 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Cetak Slip Kokurikulum</span>
                    </button>
                  </div>

                  <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-7 shadow-xs space-y-6 print-only-sheet">
                    {/* Printable Letterhead (visible on print) */}
                    <PrintReportHeader
                      schoolProfile={{
                        schoolName: resolvedSchoolName,
                        schoolCode: resolvedSchoolCode,
                        schoolLogo: schoolProfile?.schoolLogo || '',
                        ts25Logo: schoolProfile?.ts25Logo || '',
                      }}
                      title="SLIP PENEMPATAN UNIT KOKURIKULUM MURID"
                      className="mb-0"
                    />

                    {/* Friendly Student Identity Header */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 border border-sky-100 flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#0F3D5E] text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                        {getInitials(matchedStudent.name)}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-semibold text-sky-700">
                          Maklumat Murid
                        </p>
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display leading-snug break-words">
                          {matchedStudent.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                          <span className="font-mono-tabular font-semibold text-slate-800">
                            No. IC: {matchedStudent.noIc || matchedStudent.studentId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{matchedStudent.tahun}</span>
                          <span aria-hidden="true">·</span>
                          <span>{matchedStudent.kelas}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {matchedStudent.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Color-Coded Co-Curricular Unit Cards (2x2 on tablet/desktop, stacked on mobile) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {UNIT_CATEGORIES.map(
                        ({ key, icon: Icon, cardBg, iconWrap, barFill, barTrack }) => {
                          const info = matchedStudent.units[key];
                          const pct =
                            info && info.totalSessions > 0
                              ? Math.round((info.attended / info.totalSessions) * 100)
                              : null;
                          return (
                            <div
                              key={key}
                              className={`p-4 sm:p-5 rounded-2xl border ${cardBg} space-y-3.5 flex flex-col justify-between`}
                            >
                              <div className="flex items-start gap-3">
                                <div
                                  className={`w-10 h-10 rounded-xl ${iconWrap} flex items-center justify-center shrink-0`}
                                >
                                  <Icon className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium text-slate-600">
                                    {key}
                                  </p>
                                  <p
                                    className={`text-base font-bold leading-snug mt-0.5 ${
                                      info ? 'text-slate-900' : 'text-slate-400 font-medium'
                                    }`}
                                  >
                                    {info ? info.unit : 'Belum didaftarkan'}
                                  </p>
                                </div>
                              </div>

                              {info ? (
                                <div className="pt-3 border-t border-slate-900/10 space-y-2 text-xs">
                                  <div className="flex items-center justify-between gap-2 text-slate-700">
                                    <span>
                                      Jawatan:{' '}
                                      <strong className="text-slate-900">
                                        {info.jawatan}
                                      </strong>
                                    </span>
                                    <span className="font-mono-tabular font-semibold text-slate-900">
                                      Hadir {info.attended}/{info.totalSessions}
                                      {pct !== null ? ` (${pct}%)` : ''}
                                    </span>
                                  </div>
                                  {pct !== null && (
                                    <div className={`w-full h-2 rounded-full overflow-hidden ${barTrack}`}>
                                      <div
                                        className={`h-full rounded-full ${barFill} transition-all duration-300`}
                                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                      />
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="pt-3 border-t border-slate-900/10 text-xs text-slate-500">
                                  Tiada rekod unit lagi bagi kategori ini.
                                </p>
                              )}
                            </div>
                          );
                        }
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 text-center">
                      Jika ada maklumat unit atau jawatan yang perlu dikemas kini, sila hubungi guru penasihat atau SU Kokurikulum sekolah.
                    </p>
                  </section>
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Calm footer note */}
      <footer className="text-center text-[11px] text-slate-500 pb-4 no-print">
        {resolvedSchoolName}
        {resolvedSchoolCode ? ` · ${resolvedSchoolCode}` : ''} · Sistem e-Koku Pro 2026
      </footer>
    </div>
  );
};
