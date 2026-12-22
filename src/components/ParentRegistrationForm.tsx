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

function normalizeIcCmp(raw?: string | number | null): string {
  return normalizeStudentIc(raw).toLowerCase();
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

  // Live enrolled count per unit (total, L, P) excluding current matched student
  const enrolledCountByUnit = useMemo(() => {
    const sets = new Map<string, { all: Set<string>; L: Set<string>; P: Set<string> }>();
    const currentKey = student ? normalizeIcCmp(student.noIc || student.studentId) : '';
    for (const a of ahli) {
      if (isPendingUnit(a.unit)) continue;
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
  }, [ahli, student]);

  const studentGender: 'L' | 'P' = student?.jantina === 'P' ? 'P' : 'L';

  // Available enabled units per category
  const getCategoryOptions = (cat: KategoriUnit) => {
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

  if (!settings.isOpen) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3 no-print">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">
          Pendaftaran Unit Kokurikulum Sedang Ditutup
        </h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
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
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 print-only-sheet">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
            <CheckCircle2 className="w-5 h-5" />
            <span>Pendaftaran Berjaya Disimpan!</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Slip Pengesahan</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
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

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-500 block">Nama Penuh Murid</span>
            <strong className="text-sm text-slate-900">{slip.student.name}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">No. Kad Pengenalan / MyKid</span>
            <strong className="text-sm font-mono-tabular text-slate-900">
              {slip.student.noIc}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">Aliran &amp; Kelas</span>
            <strong className="text-slate-900">
              {slip.student.tahun} · {slip.student.kelas} ({slip.student.jantina})
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">Status Jawatan Lalai</span>
            <strong className="text-emerald-800">Ahli Aktif (4 markah PAJSK)</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ['Unit Beruniform', Shield],
              ['Kelab & Persatuan', Target],
              ['Sukan & Permainan', Trophy],
              ['Rumah Sukan', Flag],
            ] as const
          ).map(([cat, Icon]) => (
            <div
              key={cat}
              className="p-3.5 rounded-lg border border-slate-200 bg-white flex items-start gap-2.5"
            >
              <Icon className="w-4 h-4 text-[#0F3D5E] mt-0.5 shrink-0" />
              <div className="text-xs">
                <span className="text-slate-500 block">{cat}</span>
                <strong className="text-slate-900">
                  {slip.units[cat] || 'Belum Ditetapkan'}
                </strong>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-slate-500 text-center">
          Simpan atau cetak slip ini sebagai rujukan. Sebarang perubahan selepas pendaftaran boleh dibuat melalui guru kokurikulum.
        </p>
      </section>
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
    Boolean(student?.currentUnits['Sukan & Permainan']);

  const renderSelectField = (
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    value: string,
    onChange: (val: string) => void,
    options: Array<{
      name: string;
      quota: number;
      current: number;
      genderQuota: number;
      genderCurrent: number;
      genderFull: boolean;
      totalFull: boolean;
      isFull: boolean;
    }>,
    required: boolean
  ) => {
    const gLabel = studentGender === 'P' ? 'Perempuan' : 'Lelaki';
    const gShort = studentGender === 'P' ? 'P' : 'L';
    return (
      <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Icon className="w-4 h-4 text-[#0F3D5E]" />
          <span>{label}</span>
        </div>
        {options.length === 0 ? (
          <p className="text-xs text-slate-500 italic">
            Tiada unit dibuka oleh SU Kokurikulum bagi kategori ini.
          </p>
        ) : (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required={required}
            className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0F3D5E]"
          >
            <option value="">-- Pilih {label} --</option>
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
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 no-print">
      {/* Info banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Pendaftaran Unit Kokurikulum (Melalui No. IC Murid)
            </h2>
            <p className="text-xs text-slate-500">
              Aliran dibenarkan:{' '}
              <strong className="text-slate-800">
                {settings.allowedStreams.join(', ')}
              </strong>
              . Hanya unit yang dibuka oleh SU Kokurikulum akan dipaparkan mengikut kuota semasa.
            </p>
            {settings.note && (
              <p className="text-xs font-medium text-[#0F3D5E] bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 mt-2">
                {settings.note}
              </p>
            )}
          </div>
        </div>

        {/* Step 1: Lookup by IC */}
        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              inputMode="numeric"
              value={icInput}
              onChange={(e) => setIcInput(e.target.value)}
              placeholder="Masukkan No. IC / MyKid murid (contoh: 160214105121)"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer"
          >
            Cari Rekod Anak
          </button>
          {student && (
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              Tukar Murid
            </button>
          )}
        </form>

        {lookupError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{lookupError}</span>
          </div>
        )}
      </section>

      {/* Step 2: Show student info & unit selection */}
      {student && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Maklumat Murid Ditemui
              </p>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">
                {student.name}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                No. IC: <strong>{student.noIc}</strong> · {student.tahun} · {student.kelas} ·{' '}
                {student.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
              </p>
            </div>
            {!settings.allowRumahSukanEdit && student.currentUnits['Rumah Sukan'] && (
              <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs">
                <span className="text-slate-500 block text-[10px] uppercase">
                  Rumah Sukan (Ditetapkan Sekolah)
                </span>
                <strong className="text-slate-900">
                  {student.currentUnits['Rumah Sukan']}
                </strong>
              </div>
            )}
          </div>

          {!streamAllowed ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Aliran tidak dibuka untuk pendaftaran online</p>
                <p className="mt-0.5">
                  Anak anda berada di <strong>{student.tahun}</strong>. Pendaftaran dalam talian pada masa ini hanya dibuka untuk{' '}
                  <strong>{settings.allowedStreams.join(', ')}</strong>.
                </p>
              </div>
            </div>
          ) : isLockedComplete ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <div>
                  <p className="font-bold">
                    Pendaftaran anak anda sudah lengkap dan dikunci.
                  </p>
                  <p className="mt-0.5">
                    Jika terdapat kesilapan atau ingin membuat pertukaran unit, sila hubungi guru kokurikulum.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    'Unit Beruniform',
                    'Kelab & Persatuan',
                    'Sukan & Permainan',
                    'Rumah Sukan',
                  ] as const
                ).map((cat) => (
                  <div key={cat} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
                    <span className="text-slate-500 block">{cat}</span>
                    <strong className="text-slate-900">
                      {student.currentUnits[cat] || 'Belum Ditetapkan'}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <p className="text-[11px] text-slate-500">
                  {settings.lockAfterSubmit
                    ? 'Perhatian: Pilihan akan dikunci selepas dihantar. Sila semak dengan teliti sebelum menekan Hantar.'
                    : 'Jawatan lalai murid akan direkodkan sebagai Ahli Aktif (4 markah PAJSK).'}
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Menghantar...' : 'Sahkan & Hantar Pendaftaran'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
};
