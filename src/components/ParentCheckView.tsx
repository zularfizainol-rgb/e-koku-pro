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
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'Unit Beruniform', icon: Shield },
  { key: 'Kelab & Persatuan', icon: Target },
  { key: 'Sukan & Permainan', icon: Trophy },
  { key: 'Rumah Sukan', icon: Flag },
];

function normalizeIc(raw: string): string {
  return raw.replace(/[-\s]/g, '').trim().toLowerCase();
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
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <SchoolCrestLogo
              src={schoolProfile?.schoolLogo}
              alt="Logo Sekolah"
              className="w-12 h-12"
            />
            <Ts25BadgeLogo
              src={schoolProfile?.ts25Logo}
              alt="Logo TS25"
              className="w-12 h-12"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F3D5E] font-mono-tabular">
              {resolvedSchoolName}
              {resolvedSchoolCode ? ` · ${resolvedSchoolCode}` : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              {portalTab === 'register'
                ? 'Pendaftaran Unit Kokurikulum Anak'
                : 'Semakan Unit Kokurikulum Anak'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {portalTab === 'register'
                ? 'Masukkan No. Kad Pengenalan (No. IC / MyKid) anak untuk memilih unit kokurikulum yang dibuka mengikut kuota sekolah.'
                : 'Masukkan No. Kad Pengenalan (No. IC / MyKid) anak untuk menyemak penempatan unit kokurikulum rasmi sekolah.'}
            </p>
          </div>
        </div>
      </div>

      {/* Portal Mode Tabs */}
      <div className="bg-slate-100 p-1 rounded-xl flex flex-wrap gap-1 border border-slate-200/80 no-print">
        <button
          type="button"
          onClick={() => setPortalTab('check')}
          className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            portalTab === 'check'
              ? 'bg-white text-[#0F3D5E] shadow-xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserSearch className="w-4 h-4 shrink-0" />
          <span>Semakan Rekod</span>
        </button>
        <button
          type="button"
          onClick={() => setPortalTab('register')}
          className={`flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            portalTab === 'register'
              ? 'bg-white text-[#0F3D5E] shadow-xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-4 h-4 shrink-0" />
          <span>Daftar Unit Kokurikulum</span>
          {registrationSettings?.isOpen && (
            <span
              className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
              title="Pendaftaran Dibuka"
            />
          )}
        </button>
      </div>

      {/* Share Link Box for Teachers / Admins */}
      {!isParentPortal && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Pautan Disalin</span>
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
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
              Peringatan: Aplikasi kini menggunakan pangkalan data pelayan tempatan. Untuk memastikan ibu bapa yang membuka pautan di telefon, tablet atau komputer lain menerima nama sekolah, logo sekolah dan data murid sebenar secara automatik, aktifkan sambungan Google Apps Script (GAS) di menu <strong>Tetapan &amp; GAS</strong> dan klik <strong>Simpan Profil Sekolah</strong>.
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Pautan ini menggunakan URL aplikasi terbitan bersama sambungan Google Sheets sekolah supaya nama sekolah, logo dan rekod anak dipaparkan tepat pada telefon, tablet dan komputer lain.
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
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print"
      >
        <div>
          <label
            htmlFor="parent-ic-search"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            No. Kad Pengenalan (No. IC / MyKid) Murid
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="parent-ic-search"
                type="text"
                value={icInput}
                onChange={(e) => setIcInput(e.target.value)}
                placeholder="cth: 140214105121 atau 140214-10-5121"
                autoComplete="off"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
              />
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {submittedIc && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Set Semula</span>
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
              >
                <UserSearch className="w-4 h-4" />
                <span>Semak Unit Anak</span>
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Masukkan 12 digit No. IC / MyKid anak (dengan atau tanpa tanda sempang &lsquo;-&rsquo;).
          </p>
        </div>

        {validationMsg && (
          <p className="text-xs font-medium text-red-700">{validationMsg}</p>
        )}
      </form>

      {/* Results Area */}
      {submittedIc && (
        <div className="space-y-5">
          {!matchedStudent ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
              <p className="text-base font-semibold text-slate-900">
                Tiada rekod murid ditemui bagi No. IC &ldquo;{submittedIc}&rdquo;
              </p>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                Sila pastikan No. Kad Pengenalan (No. IC / MyKid) anak dimasukkan dengan tepat atau hubungi pihak guru penyelaras kokurikulum sekolah.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 no-print">
                <p className="text-xs font-medium text-slate-600 font-mono-tabular">
                  Rekod dijumpai bagi No. IC: {matchedStudent.noIc || matchedStudent.studentId}
                </p>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Slip Kokurikulum</span>
                </button>
              </div>

              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 print-only-sheet">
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

                {/* Student Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {matchedStudent.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        No. IC / ID: {matchedStudent.noIc || matchedStudent.studentId}
                      </span>
                      {matchedStudent.noIc &&
                        matchedStudent.studentId &&
                        normalizeIc(matchedStudent.noIc) !== normalizeIc(matchedStudent.studentId) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              ID: {matchedStudent.studentId}
                            </span>
                          </>
                        )}
                      <span aria-hidden="true">·</span>
                      <span>{matchedStudent.tahun}</span>
                      <span aria-hidden="true">·</span>
                      <span>{matchedStudent.kelas}</span>
                      <span aria-hidden="true">·</span>
                      <span>{matchedStudent.jantina === 'L' ? 'Lelaki' : 'Perempuan'}</span>
                    </div>
                  </div>
                </div>

                {/* 4 Co-curricular Units */}
                <div className="divide-y divide-slate-100">
                  {UNIT_CATEGORIES.map(({ key, icon: Icon }) => {
                    const info = matchedStudent.units[key];
                    return (
                      <div
                        key={key}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 text-[#0F3D5E] shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-slate-500">{key}</p>
                            <p className="text-sm font-semibold text-slate-900">
                              {info ? info.unit : 'Belum didaftarkan'}
                            </p>
                          </div>
                        </div>

                        {info ? (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-right pl-7 sm:pl-0">
                            <span>
                              Jawatan:{' '}
                              <span className="font-semibold text-slate-900">
                                {info.jawatan}
                              </span>
                            </span>
                            <span className="font-mono-tabular">
                              Kehadiran:{' '}
                              <span className="font-semibold text-slate-900">
                                {info.attended} / {info.totalSessions}
                              </span>
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 pl-7 sm:pl-0">
                            Tiada rekod unit
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}
      </>
      )}
    </div>
  );
};
