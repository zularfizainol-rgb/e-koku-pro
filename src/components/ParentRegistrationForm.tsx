import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Shield,
  Target,
  Trophy,
} from 'lucide-react';
import {
  AhliJawatan,
  DEFAULT_REGISTRATION_SETTINGS,
  KategoriUnit,
  RegistrationSettings,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import {
  findUnitKategori,
  isPendingUnit,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { PrintReportHeader } from './PrintReportHeader';

interface ParentRegistrationFormProps {
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  registrationSettings?: RegistrationSettings;
  onRefresh?: () => Promise<void>;
}

interface MatchedStudentRecord {
  studentId: string;
  noIc: string;
  name: string;
  tahun: string;
  kelas: string;
  jantina: 'L' | 'P';
  currentUnits: Partial<Record<KategoriUnit, string>>;
}

interface CategoryOption {
  name: string;
  enabled: boolean;
  quota: number;
  current: number;
  genderQuota: number;
  genderCurrent: number;
  genderFull: boolean;
  totalFull: boolean;
  isFull: boolean;
}

const CATEGORY_THEMES: Record<
  KategoriUnit,
  {
    cardBg: string;
    iconWrap: string;
    focusRing: string;
    barFill: string;
    barTrack: string;
  }
> = {
  'Unit Beruniform': {
    cardBg: 'bg-sky-50/75 border-sky-200/80',
    iconWrap: 'bg-sky-600 text-white',
    focusRing: 'focus:border-sky-600 focus:ring-sky-500/20',
    barFill: 'bg-sky-600',
    barTrack: 'bg-sky-200/70',
  },
  'Kelab & Persatuan': {
    cardBg: 'bg-amber-50/75 border-amber-200/80',
    iconWrap: 'bg-amber-500 text-white',
    focusRing: 'focus:border-amber-500 focus:ring-amber-500/20',
    barFill: 'bg-amber-500',
    barTrack: 'bg-amber-200/70',
  },
  'Sukan & Permainan': {
    cardBg: 'bg-emerald-50/75 border-emerald-200/80',
    iconWrap: 'bg-emerald-600 text-white',
    focusRing: 'focus:border-emerald-600 focus:ring-emerald-500/20',
    barFill: 'bg-emerald-600',
    barTrack: 'bg-emerald-200/70',
  },
  'Rumah Sukan': {
    cardBg: 'bg-rose-50/75 border-rose-200/80',
    iconWrap: 'bg-rose-500 text-white',
    focusRing: 'focus:border-rose-500 focus:ring-rose-500/20',
    barFill: 'bg-rose-500',
    barTrack: 'bg-rose-200/70',
  },
};

function normalizeIcCmp(raw?: string | number | null): string {
  return normalizeStudentIc(raw).toLowerCase();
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

export const ParentRegistrationForm: React.FC<ParentRegistrationFormProps> = ({
  ahli,
  units,
  schoolProfile,
  registrationSettings,
  onRefresh,
}) => {
  const settings = registrationSettings || DEFAULT_REGISTRATION_SETTINGS;
  const [icInput, setIcInput] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [student, setStudent] = useState<MatchedStudentRecord | null>(null);

  const [selBeruniform, setSelBeruniform] = useState('');
  const [selKelab, setSelKelab] = useState('');
  const [selSukan, setSelSukan] = useState('');
  const [selRumah, setSelRumah] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedSlip, setSubmittedSlip] = useState<{
    student: MatchedStudentRecord;
    units: Partial<Record<KategoriUnit, string>>;
    submittedAt: string;
  } | null>(null);

  // Build deduplicated student index (including pending 'Belum Didaftar' students)
  const studentIndex = useMemo(() => {
    const map = new Map<string, MatchedStudentRecord>();
    const zeroPrefixed12 = new Set<string>();
    for (const row of ahli) {
      const cand = normalizeStudentIc(row.noIc) || normalizeStudentIc(row.studentId);
      if (/^0\d{11}$/.test(cand)) zeroPrefixed12.add(cand);
    }

    const resolveCanon = (raw?: string | number | null) => {
      const cleaned = normalizeStudentIc(raw);
      if (/^\d{11}$/.test(cleaned) && zeroPrefixed12.has(`0${cleaned}`)) return `0${cleaned}`;
      return cleaned;
    };

    for (const row of ahli) {
      const canon = resolveCanon(row.noIc) || resolveCanon(row.studentId);
      if (!canon) continue;
      const key = canon.toLowerCase();
      const existing: MatchedStudentRecord = map.get(key) || {
        studentId: canon,
        noIc: canon,
        name: row.name,
        tahun: normalizeTahunLabel(row.tahun, row.kelas),
        kelas: row.kelas,
        jantina: resolveJantina(row.name, row.jantina),
        currentUnits: {},
      };
      if (!isPendingUnit(row.unit) && row.unit.trim()) {
        const cat = findUnitKategori(row.unit, units, row.kategori);
        existing.currentUnits[cat] = row.unit;
      }
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [ahli, units]);

  const targetStreamLabel =
    settings.allowedStreams.length > 0 ? settings.allowedStreams.join(', ') : 'Tahun 4';

  // Live enrolled count per unit (total, L, P) strictly for target registration stream(s) (default Tahun 4)
  const enrolledCountByUnit = useMemo(() => {
    const allowedSet = new Set(settings.allowedStreams.map((s) => s.trim().toLowerCase()));
    const sets = new Map<string, { all: Set<string>; L: Set<string>; P: Set<string> }>();
    const currentKey = student ? normalizeIcCmp(student.noIc || student.studentId) : '';
    for (const a of ahli) {
      if (isPendingUnit(a.unit)) continue;
      const aTahun = normalizeTahunLabel(a.tahun, a.kelas).trim().toLowerCase();
      if (allowedSet.size > 0 && !allowedSet.has(aTahun)) continue;
      const uk = normalizeUnitKey(a.unit);
      if (!uk) continue;
      const aid = normalizeIcCmp(a.noIc || a.studentId);
      if (!aid || (currentKey && aid === currentKey)) continue;
      let bucket = sets.get(uk);
      if (!bucket) {
        bucket = { all: new Set<string>(), L: new Set<string>(), P: new Set<string>() };
        sets.set(uk, bucket);
      }
      bucket.all.add(aid);
      const ag = resolveJantina(a.name, a.jantina);
      if (ag === 'P') bucket.P.add(aid);
      else bucket.L.add(aid);
    }
    const counts = new Map<string, { total: number; L: number; P: number }>();
    sets.forEach((b, k) => counts.set(k, { total: b.all.size, L: b.L.size, P: b.P.size }));
    return counts;
  }, [ahli, student, settings.allowedStreams]);

  const studentGender: 'L' | 'P' = student?.jantina === 'P' ? 'P' : 'L';

  // Available enabled units per category
  const getCategoryOptions = (cat: KategoriUnit): CategoryOption[] => {
    return units
      .filter((u) => u.type === cat && !isPendingUnit(u.name))
      .map((u) => {
        const key = normalizeUnitKey(u.name);
        const rule = settings.unitRules?.[key];
        const enabled = Boolean(rule?.enabled);
        const quota = Number(rule?.quota || 0);
        const quotaL = Number(rule?.quotaL || 0);
        const quotaP = Number(rule?.quotaP || 0);
        const stats = enrolledCountByUnit.get(key) || { total: 0, L: 0, P: 0 };
        const genderQuota = studentGender === 'P' ? quotaP : quotaL;
        const genderCurrent = studentGender === 'P' ? stats.P : stats.L;
        const totalFull = quota > 0 && stats.total >= quota;
        const genderFull = genderQuota > 0 && genderCurrent >= genderQuota;
        const isFull = totalFull || genderFull;
        return {
          name: u.name,
          enabled,
          quota,
          current: stats.total,
          genderQuota,
          genderCurrent,
          genderFull,
          totalFull,
          isFull,
        };
      })
      .filter((opt) => opt.enabled);
  };

  const beruniformOpts = useMemo(
    () => getCategoryOptions('Unit Beruniform'),
    [units, settings.unitRules, enrolledCountByUnit, studentGender]
  );
  const kelabOpts = useMemo(
    () => getCategoryOptions('Kelab & Persatuan'),
    [units, settings.unitRules, enrolledCountByUnit, studentGender]
  );
  const sukanOpts = useMemo(
    () => getCategoryOptions('Sukan & Permainan'),
    [units, settings.unitRules, enrolledCountByUnit, studentGender]
  );
  const rumahOpts = useMemo(
    () => getCategoryOptions('Rumah Sukan'),
    [units, settings.unitRules, enrolledCountByUnit, studentGender]
  );

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError('');
    setSubmitError('');
    setSubmittedSlip(null);
    const q = normalizeIcCmp(icInput);
    if (!q || q.length < 5) {
      setLookupError('Sila masukkan No. Kad Pengenalan / MyKid murid yang sah (tanpa sengkang).');
      return;
    }
    const match = studentIndex.find((s) => {
      const sid = normalizeIcCmp(s.studentId);
      const sic = normalizeIcCmp(s.noIc);
      if (sid === q || sic === q) return true;
      if (q.length === 12 && q.startsWith('0') && (sid === q.slice(1) || sic === q.slice(1))) {
        return true;
      }
      if (q.length === 11 && (sid === `0${q}` || sic === `0${q}`)) {
        return true;
      }
      return false;
    });
    if (!match) {
      setStudent(null);
      setLookupError(
        'No. IC murid tidak ditemui dalam rekod sekolah. Jika anak anda murid baharu berpindah masuk, sila hubungi guru kokurikulum.'
      );
      return;
    }
    setStudent(match);
    setSelBeruniform(match.currentUnits['Unit Beruniform'] || '');
    setSelKelab(match.currentUnits['Kelab & Persatuan'] || '');
    setSelSukan(match.currentUnits['Sukan & Permainan'] || '');
    setSelRumah(match.currentUnits['Rumah Sukan'] || '');
  }

  function handleReset() {
    setStudent(null);
    setSubmittedSlip(null);
    setIcInput('');
    setLookupError('');
    setSubmitError('');
    setSelBeruniform('');
    setSelKelab('');
    setSelSukan('');
    setSelRumah('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!student) return;
    setSubmitError('');

    const payloadUnits: {
      beruniform?: string;
      kelab?: string;
      sukan?: string;
      rumah?: string;
    } = {};
    if (beruniformOpts.length > 0 && selBeruniform) payloadUnits.beruniform = selBeruniform;
    if (kelabOpts.length > 0 && selKelab) payloadUnits.kelab = selKelab;
    if (sukanOpts.length > 0 && selSukan) payloadUnits.sukan = selSukan;
    if (settings.allowRumahSukanEdit && rumahOpts.length > 0 && selRumah) {
      payloadUnits.rumah = selRumah;
    }

    if (Object.keys(payloadUnits).length === 0) {
      setSubmitError('Sila pilih sekurang-kurangnya satu unit kokurikulum.');
      return;
    }

    setSubmitting(true);
    try {
      await postEkokuAction('PARENT_REGISTER_UNITS', {
        studentId: student.noIc || student.studentId,
        units: payloadUnits,
      });
      await onRefresh?.();
      setSubmittedSlip({
        student,
        units: {
          ...student.currentUnits,
          ...(payloadUnits.beruniform ? { 'Unit Beruniform': payloadUnits.beruniform } : {}),
          ...(payloadUnits.kelab ? { 'Kelab & Persatuan': payloadUnits.kelab } : {}),
          ...(payloadUnits.sukan ? { 'Sukan & Permainan': payloadUnits.sukan } : {}),
          ...(payloadUnits.rumah ? { 'Rumah Sukan': payloadUnits.rumah } : {}),
        },
        submittedAt: new Date().toLocaleString('ms-MY'),
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal menghantar pendaftaran. Sila cuba semula sebentar lagi.'
      );
      await onRefresh?.();
    } finally {
      setSubmitting(false);
    }
  }

  const activeStep = submittedSlip ? 3 : student ? 2 : 1;

  const renderStepGuide = () => (
    <div
      aria-label="Langkah Pendaftaran"
      className="grid grid-cols-3 gap-2 sm:gap-3 bg-white border border-slate-200/90 rounded-2xl p-2 sm:p-3 no-print"
    >
      {[
        { num: 1, title: 'Cari No. IC' },
        { num: 2, title: 'Pilih Unit' },
        { num: 3, title: 'Cetak Slip' },
      ].map((step) => {
        const done = activeStep > step.num;
        const current = activeStep === step.num;
        return (
          <div
            key={step.num}
            className={`flex items-center justify-center gap-2 py-2 px-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              current
                ? 'bg-sky-50 text-[#0F3D5E]'
                : done
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'text-slate-400'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 font-mono-tabular ${
                current
                  ? 'bg-[#0F3D5E] text-white'
                  : done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              {done ? '✓' : step.num}
            </span>
            <span className="truncate">{step.title}</span>
          </div>
        );
      })}
    </div>
  );

  if (!settings.isOpen) {
    return (
      <section className="bg-white border border-slate-200/90 rounded-2xl p-8 sm:p-10 text-center space-y-3 shadow-xs no-print">
        <div className="w-14 h-14 rounded-2xl bg-sky-50 text-[#0F3D5E] flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 font-display">
          Pendaftaran Unit Kokurikulum Sedang Ditutup
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          {settings.note
            ? settings.note
            : 'Pendaftaran dalam talian belum dibuka oleh SU Kokurikulum. Ibu bapa masih boleh menggunakan tab Semakan Rekod untuk melihat unit dan kehadiran anak.'}
        </p>
      </section>
    );
  }

  if (submittedSlip) {
    const slip = submittedSlip;
    return (
      <div className="space-y-4">
        {renderStepGuide()}
        <section className="bg-white border border-emerald-200 rounded-2xl p-5 sm:p-7 shadow-xs space-y-6 print-only-sheet">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-100 no-print">
            <div className="flex items-center gap-2.5 text-emerald-800">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <p className="text-sm font-bold">Pendaftaran Berjaya Disimpan!</p>
                <p className="text-xs text-emerald-700">
                  Sila cetak atau simpan tangkap layar slip ini sebagai rujukan.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-xl hover:bg-[#0B2E47] cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Slip Pengesahan</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Daftar Anak Lain</span>
              </button>
            </div>
          </div>

          <PrintReportHeader
            visibleOnScreen
            schoolProfile={schoolProfile}
            title="SLIP PENGESAHAN PENDAFTARAN UNIT KOKURIKULUM"
            meta={`Tarikh Hantar: ${slip.submittedAt}`}
          />

          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 border border-sky-100 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <span className="text-slate-500 block">Nama Penuh Murid</span>
              <strong className="text-sm sm:text-base text-slate-900 font-display">
                {slip.student.name}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">No. Kad Pengenalan / MyKid</span>
              <strong className="text-sm sm:text-base font-mono-tabular text-slate-900">
                {slip.student.noIc}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Aliran, Kelas &amp; Jantina</span>
              <strong className="text-slate-900">
                {slip.student.tahun} · {slip.student.kelas} ·{' '}
                {slip.student.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Status Jawatan Lalai</span>
              <strong className="text-emerald-800">Ahli Aktif (4 markah PAJSK)</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {(
              [
                ['Unit Beruniform', Shield],
                ['Kelab & Persatuan', Target],
                ['Sukan & Permainan', Trophy],
                ['Rumah Sukan', Flag],
              ] as const
            ).map(([cat, Icon]) => {
              const theme = CATEGORY_THEMES[cat];
              return (
                <div
                  key={cat}
                  className={`p-4 rounded-2xl border ${theme.cardBg} flex items-center gap-3`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl ${theme.iconWrap} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 text-xs">
                    <span className="text-slate-600 block">{cat}</span>
                    <strong className="text-sm sm:text-base text-slate-900 leading-snug block truncate">
                      {slip.units[cat] || 'Belum Ditetapkan'}
                    </strong>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 text-center">
            Sebarang perubahan unit selepas pendaftaran boleh dibantu oleh guru kokurikulum sekolah.
          </p>
        </section>
      </div>
    );
  }

  const streamAllowed = student
    ? settings.allowedStreams.some(
        (st) => st.trim().toLowerCase() === student.tahun.trim().toLowerCase()
      )
    : true;

  const isLockedComplete =
    Boolean(student) &&
    settings.lockAfterSubmit &&
    Boolean(student?.currentUnits['Unit Beruniform']) &&
    Boolean(student?.currentUnits['Kelab & Persatuan']) &&
    Boolean(student?.currentUnits['Sukan & Permainan']) &&
    (!settings.allowRumahSukanEdit || Boolean(student?.currentUnits['Rumah Sukan']));

  const renderSelectField = (
    cat: KategoriUnit,
    Icon: React.ComponentType<{ className?: string }>,
    value: string,
    onChange: (val: string) => void,
    options: CategoryOption[],
    required: boolean
  ) => {
    const theme = CATEGORY_THEMES[cat];
    const gLabel = studentGender === 'P' ? 'Perempuan' : 'Lelaki';
    const gShort = studentGender === 'P' ? 'P' : 'L';
    const selectedOpt = options.find((o) => o.name === value);

    // Visual quota fill for the selected unit
    let progressPct: number | null = null;
    let progressCaption = '';
    if (selectedOpt) {
      if (selectedOpt.genderQuota > 0) {
        progressPct = Math.round((selectedOpt.genderCurrent / selectedOpt.genderQuota) * 100);
        const remG = Math.max(0, selectedOpt.genderQuota - selectedOpt.genderCurrent);
        progressCaption = `Kuota ${targetStreamLabel} (${gLabel}): ${selectedOpt.genderCurrent}/${selectedOpt.genderQuota} · Baki ${remG} tempat`;
      } else if (selectedOpt.quota > 0) {
        progressPct = Math.round((selectedOpt.current / selectedOpt.quota) * 100);
        const remT = Math.max(0, selectedOpt.quota - selectedOpt.current);
        progressCaption = `Kuota ${targetStreamLabel}: ${selectedOpt.current}/${selectedOpt.quota} · Baki ${remT} tempat`;
      }
    }

    return (
      <div className={`p-4 sm:p-5 rounded-2xl border ${theme.cardBg} space-y-3`}>
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl ${theme.iconWrap} flex items-center justify-center shrink-0`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">{cat}</p>
            <p className="text-[11px] text-slate-600">
              {options.length > 0
                ? `${options.length} unit dibuka untuk ${gLabel.toLowerCase()}`
                : 'Tiada unit dibuka buat masa ini'}
            </p>
          </div>
        </div>

        {options.length === 0 ? (
          <p className="text-xs text-slate-500 italic bg-white/70 border border-slate-200/70 rounded-xl px-3 py-2.5">
            Tiada unit dibuka oleh SU Kokurikulum bagi kategori ini.
          </p>
        ) : (
          <>
            <select
              value={value}
              onChange={(e) => onChange(e.target.value)}
              required={required}
              className={`w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 ${theme.focusRing} cursor-pointer`}
            >
              <option value="">-- Pilih {cat} --</option>
              {options.map((opt) => {
                const isSelectedBySelf = opt.name === value;
                const disabled = opt.isFull && !isSelectedBySelf;
                let quotaLabel = '';
                if (opt.genderFull) {
                  quotaLabel = ` (PENUH ${gLabel} ${opt.genderCurrent}/${opt.genderQuota})`;
                } else if (opt.totalFull) {
                  quotaLabel = ` (PENUH ${opt.current}/${opt.quota})`;
                } else if (opt.genderQuota > 0 && opt.quota > 0) {
                  const remG = Math.max(0, opt.genderQuota - opt.genderCurrent);
                  quotaLabel = ` (${opt.current}/${opt.quota} · Baki ${gShort}: ${remG})`;
                } else if (opt.genderQuota > 0) {
                  const remG = Math.max(0, opt.genderQuota - opt.genderCurrent);
                  quotaLabel = ` (${gShort}: ${opt.genderCurrent}/${opt.genderQuota} · Baki ${remG})`;
                } else if (opt.quota > 0) {
                  const remT = Math.max(0, opt.quota - opt.current);
                  quotaLabel = ` (${opt.current}/${opt.quota} · Baki ${remT})`;
                }
                return (
                  <option key={opt.name} value={opt.name} disabled={disabled}>
                    {opt.name}
                    {quotaLabel}
                  </option>
                );
              })}
            </select>

            {progressPct !== null && (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 font-mono-tabular">
                  <span>{progressCaption}</span>
                  <span>{Math.min(100, progressPct)}%</span>
                </div>
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme.barTrack}`}>
                  <div
                    className={`h-full rounded-full ${
                      progressPct >= 100 ? 'bg-rose-600' : theme.barFill
                    } transition-all duration-200`}
                    style={{ width: `${Math.min(100, Math.max(4, progressPct))}%` }}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 no-print">
      {renderStepGuide()}

      {/* Step 1: Lookup card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-display">
              Cari Rekod Anak Menggunakan No. IC
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              Aliran dibenarkan:{' '}
              <strong className="text-slate-800">
                {settings.allowedStreams.join(', ')}
              </strong>
              . Unit dan baki tempat dipaparkan secara automatik mengikut jantina anak anda.
            </p>
            {settings.note && (
              <p className="text-xs font-medium text-[#0F3D5E] bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 mt-2">
                {settings.note}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="numeric"
              value={icInput}
              onChange={(e) => setIcInput(e.target.value)}
              placeholder="cth: 160214105121"
              autoComplete="off"
              className="w-full min-h-[48px] pl-10 pr-4 py-2.5 text-base sm:text-sm font-mono-tabular bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-colors"
            />
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {student && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl whitespace-nowrap cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tukar Murid</span>
              </button>
            )}
            <button
              type="submit"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-xl whitespace-nowrap cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
              <span>Cari Rekod Anak</span>
            </button>
          </div>
        </form>

        {lookupError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lookupError}</span>
          </div>
        )}
      </section>

      {/* Step 2: Student info & unit selection */}
      {student && (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#0F3D5E] text-white font-display font-bold text-base flex items-center justify-center shrink-0">
                {getInitials(student.name)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-sky-700">
                  Rekod Murid Disahkan
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display leading-snug break-words">
                  {student.name}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                  IC: <strong>{student.noIc}</strong> · {student.tahun} · {student.kelas} ·{' '}
                  {student.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                </p>
              </div>
            </div>
            {!settings.allowRumahSukanEdit && student.currentUnits['Rumah Sukan'] && (
              <div className="px-4 py-2.5 rounded-xl bg-rose-50/80 border border-rose-200/80 text-xs shrink-0">
                <span className="text-rose-700 block text-[11px]">
                  Rumah Sukan (Ditetapkan Sekolah)
                </span>
                <strong className="text-sm text-slate-900">
                  {student.currentUnits['Rumah Sukan']}
                </strong>
              </div>
            )}
          </div>

          {!streamAllowed ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-bold">Aliran belum dibuka untuk pendaftaran dalam talian</p>
                <p className="mt-1 leading-relaxed">
                  Anak anda berada di <strong>{student.tahun}</strong>. Pendaftaran pada masa ini hanya dibuka untuk{' '}
                  <strong>{settings.allowedStreams.join(', ')}</strong>.
                </p>
              </div>
            </div>
          ) : isLockedComplete ? (
            <div className="space-y-4">
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
                  <div>
                    <p className="font-bold">
                      Pendaftaran anak anda sudah lengkap dan dikunci.
                    </p>
                    <p className="mt-1 leading-relaxed">
                      Jika perlu membuat perubahan atau pertukaran unit, sila hubungi guru kokurikulum sekolah.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedSlip({
                      student,
                      units: { ...student.currentUnits },
                      submittedAt: new Date().toLocaleString('ms-MY'),
                    });
                    window.setTimeout(() => window.print(), 120);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Slip Pengesahan</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(
                  [
                    ['Unit Beruniform', Shield],
                    ['Kelab & Persatuan', Target],
                    ['Sukan & Permainan', Trophy],
                    ['Rumah Sukan', Flag],
                  ] as const
                ).map(([cat, Icon]) => {
                  const theme = CATEGORY_THEMES[cat];
                  return (
                    <div
                      key={cat}
                      className={`p-4 rounded-2xl border ${theme.cardBg} flex items-center gap-3`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl ${theme.iconWrap} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 text-xs">
                        <span className="text-slate-600 block">{cat}</span>
                        <strong className="text-sm text-slate-900 truncate block">
                          {student.currentUnits[cat] || 'Belum Ditetapkan'}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderSelectField(
                  'Unit Beruniform',
                  Shield,
                  selBeruniform,
                  setSelBeruniform,
                  beruniformOpts,
                  beruniformOpts.length > 0
                )}
                {renderSelectField(
                  'Kelab & Persatuan',
                  Target,
                  selKelab,
                  setSelKelab,
                  kelabOpts,
                  kelabOpts.length > 0
                )}
                {renderSelectField(
                  'Sukan & Permainan',
                  Trophy,
                  selSukan,
                  setSelSukan,
                  sukanOpts,
                  sukanOpts.length > 0
                )}
                {settings.allowRumahSukanEdit &&
                  renderSelectField(
                    'Rumah Sukan',
                    Flag,
                    selRumah,
                    setSelRumah,
                    rumahOpts,
                    rumahOpts.length > 0
                  )}
              </div>

              {submitError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <p className="text-xs text-slate-500 leading-relaxed">
                  {settings.lockAfterSubmit
                    ? 'Sila semak pilihan dengan teliti — rekod akan dikunci selepas dihantar. Jawatan lalai ialah Ahli Aktif (4 markah).'
                    : 'Jawatan lalai murid akan direkodkan sebagai Ahli Aktif (4 markah PAJSK).'}
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50 transition-all shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {submitting ? 'Menghantar...' : 'Sahkan & Hantar Pendaftaran'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
};
