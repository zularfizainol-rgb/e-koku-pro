import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  Save,
  Settings2,
  Unlock,
} from 'lucide-react';
import {
  AhliJawatan,
  DEFAULT_REGISTRATION_SETTINGS,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  RegistrationSettings,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
  UnitRegistrationRule,
} from '../types/ekoku';
import {
  getBackendMode,
  getSavedGasUrl,
  getShareBaseUrl,
  isDefaultSchoolCode,
  isDefaultSchoolName,
  postEkokuAction,
} from '../services/ekokuApi';
import {
  isPendingUnit,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';

interface RegistrationSettingsPanelProps {
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  registrationSettings?: RegistrationSettings;
  schoolProfile?: SchoolProfile;
  onRefresh: () => Promise<void>;
}

const STREAM_OPTIONS = ['Tahun 4', 'Tahun 5', 'Tahun 6'] as const;

export const RegistrationSettingsPanel: React.FC<RegistrationSettingsPanelProps> = ({
  ahli,
  units,
  registrationSettings,
  schoolProfile,
  onRefresh,
}) => {
  const [isOpen, setIsOpen] = useState(
    registrationSettings?.isOpen ?? DEFAULT_REGISTRATION_SETTINGS.isOpen
  );
  const [allowedStreams, setAllowedStreams] = useState<string[]>(
    registrationSettings?.allowedStreams?.length
      ? registrationSettings.allowedStreams
      : DEFAULT_REGISTRATION_SETTINGS.allowedStreams
  );
  const [lockAfterSubmit, setLockAfterSubmit] = useState(
    registrationSettings?.lockAfterSubmit ?? DEFAULT_REGISTRATION_SETTINGS.lockAfterSubmit
  );
  const [allowRumahSukanEdit, setAllowRumahSukanEdit] = useState(
    registrationSettings?.allowRumahSukanEdit ??
      DEFAULT_REGISTRATION_SETTINGS.allowRumahSukanEdit
  );
  const [note, setNote] = useState(registrationSettings?.note || '');
  const [unitRules, setUnitRules] = useState<Record<string, UnitRegistrationRule>>(
    registrationSettings?.unitRules || {}
  );
  const [bulkQuotaLInput, setBulkQuotaLInput] = useState('18');
  const [bulkQuotaPInput, setBulkQuotaPInput] = useState('18');
  const [bulkQuotaInput, setBulkQuotaInput] = useState('36');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!registrationSettings) return;
    setIsOpen(Boolean(registrationSettings.isOpen));
    setAllowedStreams(
      registrationSettings.allowedStreams?.length
        ? registrationSettings.allowedStreams
        : ['Tahun 4']
    );
    setLockAfterSubmit(registrationSettings.lockAfterSubmit !== false);
    setAllowRumahSukanEdit(Boolean(registrationSettings.allowRumahSukanEdit));
    setNote(registrationSettings.note || '');
    setUnitRules(registrationSettings.unitRules || {});
  }, [registrationSettings]);

  const targetStreamLabel = allowedStreams.length > 0 ? allowedStreams.join(', ') : 'Tahun 4';
  const targetStreamShort =
    allowedStreams.length === 1
      ? allowedStreams[0]
      : allowedStreams.length > 1
        ? `${allowedStreams.length} Aliran`
        : 'Tahun 4';

  // Count unique enrolled students per unit:
  // - all: ALL years (reference/guide only)
  // - target: ONLY allowedStreams (default Tahun 4), used for quota enforcement & remaining seats
  const { enrolledAllByUnit, enrolledTargetByUnit } = useMemo(() => {
    const allowedSet = new Set(allowedStreams.map((s) => s.trim().toLowerCase()));
    const allSets = new Map<string, { all: Set<string>; L: Set<string>; P: Set<string> }>();
    const targetSets = new Map<string, { all: Set<string>; L: Set<string>; P: Set<string> }>();

    for (const a of ahli) {
      if (isPendingUnit(a.unit)) continue;
      const uKey = normalizeUnitKey(a.unit);
      if (!uKey) continue;
      const sid = (normalizeStudentIc(a.noIc) || normalizeStudentIc(a.studentId)).toLowerCase();
      if (!sid) continue;
      const g = resolveJantina(a.name, a.jantina);

      let allBucket = allSets.get(uKey);
      if (!allBucket) {
        allBucket = { all: new Set<string>(), L: new Set<string>(), P: new Set<string>() };
        allSets.set(uKey, allBucket);
      }
      allBucket.all.add(sid);
      if (g === 'P') allBucket.P.add(sid);
      else allBucket.L.add(sid);

      const aTahun = normalizeTahunLabel(a.tahun, a.kelas).trim().toLowerCase();
      if (allowedSet.size === 0 || allowedSet.has(aTahun)) {
        let tBucket = targetSets.get(uKey);
        if (!tBucket) {
          tBucket = { all: new Set<string>(), L: new Set<string>(), P: new Set<string>() };
          targetSets.set(uKey, tBucket);
        }
        tBucket.all.add(sid);
        if (g === 'P') tBucket.P.add(sid);
        else tBucket.L.add(sid);
      }
    }

    const toCounts = (src: Map<string, { all: Set<string>; L: Set<string>; P: Set<string> }>) => {
      const counts = new Map<string, { total: number; L: number; P: number }>();
      src.forEach((b, k) => counts.set(k, { total: b.all.size, L: b.L.size, P: b.P.size }));
      return counts;
    };

    return {
      enrolledAllByUnit: toCounts(allSets),
      enrolledTargetByUnit: toCounts(targetSets),
    };
  }, [ahli, allowedStreams]);

  const pendingStudentCount = useMemo(() => {
    const ids = new Set<string>();
    for (const a of ahli) {
      if (!isPendingUnit(a.unit)) continue;
      const sid = (normalizeStudentIc(a.noIc) || normalizeStudentIc(a.studentId)).toLowerCase();
      if (sid) ids.add(sid);
    }
    return ids.size;
  }, [ahli]);

  const groupedUnits = useMemo(() => {
    const groups: Record<KategoriUnit, UnitCatalogItem[]> = {
      'Unit Beruniform': [],
      'Kelab & Persatuan': [],
      'Sukan & Permainan': [],
      'Rumah Sukan': [],
    };
    for (const u of units) {
      if (isPendingUnit(u.name)) continue;
      if (groups[u.type]) groups[u.type].push(u);
    }
    return groups;
  }, [units]);

  function getRule(unitName: string): UnitRegistrationRule {
    const k = normalizeUnitKey(unitName);
    const raw = unitRules[k];
    return {
      enabled: Boolean(raw?.enabled),
      quota: Math.max(0, Math.floor(Number(raw?.quota) || 0)),
      quotaL: Math.max(0, Math.floor(Number(raw?.quotaL) || 0)),
      quotaP: Math.max(0, Math.floor(Number(raw?.quotaP) || 0)),
    };
  }

  function updateRule(unitName: string, patch: Partial<UnitRegistrationRule>) {
    const k = normalizeUnitKey(unitName);
    setUnitRules((prev) => {
      const cur = prev[k] || { enabled: false, quota: 0, quotaL: 0, quotaP: 0 };
      return {
        ...prev,
        [k]: {
          enabled: patch.enabled !== undefined ? patch.enabled : cur.enabled,
          quota:
            patch.quota !== undefined
              ? Math.max(0, Math.floor(Number(patch.quota) || 0))
              : Math.max(0, Math.floor(Number(cur.quota) || 0)),
          quotaL:
            patch.quotaL !== undefined
              ? Math.max(0, Math.floor(Number(patch.quotaL) || 0))
              : Math.max(0, Math.floor(Number(cur.quotaL) || 0)),
          quotaP:
            patch.quotaP !== undefined
              ? Math.max(0, Math.floor(Number(patch.quotaP) || 0))
              : Math.max(0, Math.floor(Number(cur.quotaP) || 0)),
        },
      };
    });
  }

  function toggleStream(stream: string) {
    setAllowedStreams((prev) => {
      if (prev.includes(stream)) {
        const next = prev.filter((s) => s !== stream);
        return next.length > 0 ? next : prev;
      }
      return [...prev, stream].sort();
    });
  }

  function setAllUnitsEnabled(enabled: boolean, includeRumah = false) {
    setUnitRules((prev) => {
      const next = { ...prev };
      for (const u of units) {
        if (isPendingUnit(u.name)) continue;
        if (!includeRumah && u.type === 'Rumah Sukan') continue;
        const k = normalizeUnitKey(u.name);
        const cur = next[k] || { enabled: false, quota: 0 };
        next[k] = { ...cur, enabled };
      }
      return next;
    });
  }

  function applyUniformQuota() {
    const qL = Math.max(0, Math.floor(Number(bulkQuotaLInput) || 0));
    const qP = Math.max(0, Math.floor(Number(bulkQuotaPInput) || 0));
    const q = Math.max(0, Math.floor(Number(bulkQuotaInput) || 0));
    setUnitRules((prev) => {
      const next = { ...prev };
      for (const u of units) {
        if (isPendingUnit(u.name)) continue;
        if (!allowRumahSukanEdit && u.type === 'Rumah Sukan') continue;
        const k = normalizeUnitKey(u.name);
        const cur = next[k] || { enabled: false, quota: 0, quotaL: 0, quotaP: 0 };
        next[k] = { ...cur, quota: q, quotaL: qL, quotaP: qP };
      }
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      const payload: RegistrationSettings = {
        isOpen,
        allowedStreams: allowedStreams.length > 0 ? allowedStreams : ['Tahun 4'],
        lockAfterSubmit,
        allowRumahSukanEdit,
        note: note.trim(),
        unitRules,
      };
      const res = await postEkokuAction('SAVE_REGISTRATION_SETTINGS', payload);
      await onRefresh();
      setFeedback({
        type: 'success',
        text: res.message || 'Tetapan pendaftaran kokurikulum berjaya disimpan.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan tetapan pendaftaran kokurikulum.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyRegistrationLink() {
    try {
      const base = getShareBaseUrl();
      const params = new URLSearchParams();
      params.set('role', 'ibubapa');
      params.set('tab', 'daftar');
      const gasUrl = getBackendMode() === 'gas' ? getSavedGasUrl() : '';
      if (gasUrl) {
        params.set('gas', gasUrl);
      }
      if (schoolProfile?.schoolName && !isDefaultSchoolName(schoolProfile.schoolName)) {
        params.set('sn', schoolProfile.schoolName.trim());
      }
      if (schoolProfile?.schoolCode && !isDefaultSchoolCode(schoolProfile.schoolCode)) {
        params.set('sc', schoolProfile.schoolCode.trim().toUpperCase());
      }
      const shareUrl = `${base}/?${params.toString()}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Tidak dapat menyalin pautan secara automatik. Sila salin dari Portal Ibu Bapa.',
      });
    }
  }

  const visibleCategories: KategoriUnit[] = allowRumahSukanEdit
    ? KATEGORI_UNIT_LIST
    : ['Unit Beruniform', 'Kelab & Persatuan', 'Sukan & Permainan'];

  const totalOpenUnits = visibleCategories.reduce(
    (sum, cat) =>
      sum + groupedUnits[cat].filter((u) => getRule(u.name).enabled).length,
    0
  );

  return (
    <div className="space-y-5 no-print">
      {/* Top Control Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0F3D5E]/10 text-[#0F3D5E] flex items-center justify-center shrink-0">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Kawalan Pendaftaran Unit Kokurikulum (SU Kokurikulum)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tentukan aliran yang dibenarkan mendaftar, unit yang dibuka/ditutup, serta had kuota ahli bagi setiap unit. Guru sentiasa boleh edit data murid di kemudian hari.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyRegistrationLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Pautan Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Pautan Pendaftaran</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Tetapan'}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Main Toggle & Options */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100">
          {/* Open/Close Switch */}
          <div className="lg:col-span-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Status Pendaftaran Ibu Bapa
              </p>
              <p
                className={`text-[11px] font-semibold mt-0.5 ${
                  isOpen ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {isOpen
                  ? `DIBUKA (${totalOpenUnits} unit dibuka)`
                  : 'DITUTUP (Semakan sahaja)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                isOpen
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {isOpen ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Dibuka</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Ditutup</span>
                </>
              )}
            </button>
          </div>

          {/* Allowed Streams */}
          <div className="lg:col-span-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <p className="text-xs font-bold text-slate-900">
              Aliran Dibenarkan Mendaftar
            </p>
            <div className="flex flex-wrap gap-2">
              {STREAM_OPTIONS.map((st) => {
                const active = allowedStreams.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleStream(st)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Contoh: Pilih <strong>Tahun 4</strong> sahaja jika Tahun 5 &amp; 6 sudah lengkap.
            </p>
          </div>

          {/* Summary Stat */}
          <div className="lg:col-span-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
            <p className="text-xs font-bold text-slate-900">
              Ringkasan Murid Menunggu Unit
            </p>
            <p className="text-2xl font-bold font-mono-tabular text-[#0F3D5E]">
              {pendingStudentCount}{' '}
              <span className="text-xs font-normal text-slate-500">murid</span>
            </p>
            <p className="text-[11px] text-slate-500">
              Murid baharu yang belum memilih unit (sedia didaftar melalui No. IC).
            </p>
          </div>
        </div>

        {/* Extra controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={lockAfterSubmit}
              onChange={(e) => setLockAfterSubmit(e.target.checked)}
              className="mt-0.5 accent-[#0F3D5E]"
            />
            <div>
              <span className="font-semibold text-slate-900 block">
                Kunci pilihan selepas ibu bapa hantar
              </span>
              <span className="text-slate-500">
                Ibu bapa tidak boleh ubah semula selepas pendaftaran lengkap. Guru masih boleh edit bila-bila masa.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={allowRumahSukanEdit}
              onChange={(e) => setAllowRumahSukanEdit(e.target.checked)}
              className="mt-0.5 accent-[#0F3D5E]"
            />
            <div>
              <span className="font-semibold text-slate-900 block">
                Benarkan ibu bapa pilih Rumah Sukan
              </span>
              <span className="text-slate-500">
                Lalai dibuka bersama 3 kategori lain. Nyahtanda jika Rumah Sukan mahu ditetapkan oleh pihak sekolah sahaja.
              </span>
            </div>
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Arahan / Nota untuk Ibu Bapa (Pilihan)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Pendaftaran dibuka sehingga Jumaat 5:00 petang. Sila hubungi PK Kokurikulum jika ada pertanyaan."
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>
      </section>

      {/* Per-unit Quota & Enable/Disable Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Senarai Unit &amp; Had Kuota Agihan ({targetStreamLabel})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kuota <strong>L / P / Jumlah</strong> hanya dikira untuk murid <strong>{targetStreamLabel}</strong> sahaja (letak <strong>0</strong> jika tiada had). Lajur <strong>Semasa (Rujukan)</strong> memaparkan jumlah semua tahun sebagai panduan agihan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAllUnitsEnabled(true, allowRumahSukanEdit)}
              className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
            >
              Buka Semua
            </button>
            <button
              type="button"
              onClick={() => setAllUnitsEnabled(false, true)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Tutup Semua
            </button>
            <div className="flex flex-wrap items-center gap-1.5 pl-2 border-l border-slate-200">
              <span className="text-xs text-slate-600 whitespace-nowrap">Seragam:</span>
              <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <span>L</span>
                <input
                  type="number"
                  min={0}
                  value={bulkQuotaLInput}
                  onChange={(e) => setBulkQuotaLInput(e.target.value)}
                  aria-label="Kuota seragam lelaki"
                  className="w-14 px-1.5 py-1 text-xs font-mono-tabular border border-slate-200 rounded-md bg-white text-center"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <span>P</span>
                <input
                  type="number"
                  min={0}
                  value={bulkQuotaPInput}
                  onChange={(e) => setBulkQuotaPInput(e.target.value)}
                  aria-label="Kuota seragam perempuan"
                  className="w-14 px-1.5 py-1 text-xs font-mono-tabular border border-slate-200 rounded-md bg-white text-center"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <span>Jml</span>
                <input
                  type="number"
                  min={0}
                  value={bulkQuotaInput}
                  onChange={(e) => setBulkQuotaInput(e.target.value)}
                  aria-label="Kuota seragam jumlah"
                  className="w-14 px-1.5 py-1 text-xs font-mono-tabular border border-slate-200 rounded-md bg-white text-center"
                />
              </label>
              <button
                type="button"
                onClick={applyUniformQuota}
                className="px-2.5 py-1 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Guna Semua
              </button>
            </div>
          </div>
        </div>

        {units.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tiada unit kokurikulum berdaftar lagi. Sila daftar unit dahulu atau muat naik data murid.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {visibleCategories.map((cat) => {
              const catUnits = groupedUnits[cat];
              if (catUnits.length === 0) return null;
              return (
                <div key={cat}>
                  <div className="px-6 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{cat}</span>
                    <span className="font-mono-tabular text-slate-500">
                      {catUnits.filter((u) => getRule(u.name).enabled).length} / {catUnits.length}{' '}
                      dibuka
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/40 text-slate-500 font-semibold">
                          <th className="py-2.5 px-6 w-[22%]">Nama Unit</th>
                          <th className="py-2.5 px-2 text-center w-[9%]">Buka?</th>
                          <th className="py-2.5 px-2 text-center w-[12%]">
                            <span className="block">Semasa</span>
                            <span className="text-[10px] font-normal text-slate-400">
                              Rujukan semua
                            </span>
                          </th>
                          <th className="py-2.5 px-2 text-center w-[12%] text-[#0F3D5E]">
                            <span className="block">Agihan</span>
                            <span className="text-[10px] font-normal text-sky-700">
                              {targetStreamShort}
                            </span>
                          </th>
                          <th className="py-2.5 px-2 text-center w-[8%]">Kuota L</th>
                          <th className="py-2.5 px-2 text-center w-[8%]">Kuota P</th>
                          <th className="py-2.5 px-2 text-center w-[8%]">Jumlah</th>
                          <th className="py-2.5 px-6 text-right w-[21%]">
                            Baki {targetStreamShort}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {catUnits.map((u) => {
                          const rule = getRule(u.name);
                          const uKey = normalizeUnitKey(u.name);
                          const allStats = enrolledAllByUnit.get(uKey) || {
                            total: 0,
                            L: 0,
                            P: 0,
                          };
                          const targetStats = enrolledTargetByUnit.get(uKey) || {
                            total: 0,
                            L: 0,
                            P: 0,
                          };
                          const qL = Number(rule.quotaL || 0);
                          const qP = Number(rule.quotaP || 0);
                          const isFullTotal = rule.quota > 0 && targetStats.total >= rule.quota;
                          const isFullL = qL > 0 && targetStats.L >= qL;
                          const isFullP = qP > 0 && targetStats.P >= qP;
                          const remTotal =
                            rule.quota > 0 ? Math.max(0, rule.quota - targetStats.total) : null;
                          const remL = qL > 0 ? Math.max(0, qL - targetStats.L) : null;
                          const remP = qP > 0 ? Math.max(0, qP - targetStats.P) : null;
                          return (
                            <tr
                              key={u.name}
                              className={
                                rule.enabled
                                  ? 'hover:bg-slate-50/60'
                                  : 'bg-slate-50/40 text-slate-500'
                              }
                            >
                              <td className="py-2.5 px-6 font-semibold text-slate-900">
                                {u.name}
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={rule.enabled}
                                    onChange={(e) =>
                                      updateRule(u.name, { enabled: e.target.checked })
                                    }
                                    className="w-4 h-4 accent-[#0F3D5E]"
                                  />
                                  <span
                                    className={`font-semibold ${
                                      rule.enabled ? 'text-emerald-700' : 'text-slate-400'
                                    }`}
                                  >
                                    {rule.enabled ? 'Buka' : 'Tutup'}
                                  </span>
                                </label>
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono-tabular bg-slate-50/50">
                                <span className="font-semibold text-slate-600 block">
                                  {allStats.total}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  L:{allStats.L} · P:{allStats.P}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-center font-mono-tabular">
                                <span className="font-bold text-[#0F3D5E] block">
                                  {targetStats.total}
                                </span>
                                <span className="text-[11px] text-slate-600">
                                  L:{targetStats.L} · P:{targetStats.P}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={qL}
                                  onChange={(e) =>
                                    updateRule(u.name, { quotaL: Number(e.target.value) })
                                  }
                                  aria-label={`Kuota lelaki ${targetStreamShort} ${u.name}`}
                                  className="w-14 px-1.5 py-1 text-center font-mono-tabular border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#0F3D5E]"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={qP}
                                  onChange={(e) =>
                                    updateRule(u.name, { quotaP: Number(e.target.value) })
                                  }
                                  aria-label={`Kuota perempuan ${targetStreamShort} ${u.name}`}
                                  className="w-14 px-1.5 py-1 text-center font-mono-tabular border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#0F3D5E]"
                                />
                              </td>
                              <td className="py-2.5 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={rule.quota}
                                  onChange={(e) =>
                                    updateRule(u.name, { quota: Number(e.target.value) })
                                  }
                                  aria-label={`Kuota jumlah ${targetStreamShort} ${u.name}`}
                                  className="w-14 px-1.5 py-1 text-center font-mono-tabular border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#0F3D5E]"
                                />
                              </td>
                              <td className="py-2.5 px-6 text-right font-mono-tabular">
                                {!rule.enabled ? (
                                  <span className="font-semibold text-slate-400">
                                    Tidak Dibuka
                                  </span>
                                ) : (
                                  <div className="space-y-0.5">
                                    <div className="font-semibold">
                                      {rule.quota === 0 ? (
                                        <span className="text-sky-700">
                                          {qL > 0 || qP > 0 ? 'Had L/P Sahaja' : 'Tanpa Had'}
                                        </span>
                                      ) : isFullTotal ? (
                                        <span className="text-rose-700">
                                          Penuh ({targetStats.total}/{rule.quota})
                                        </span>
                                      ) : (
                                        <span className="text-emerald-700">
                                          Baki {remTotal} ({targetStats.total}/{rule.quota})
                                        </span>
                                      )}
                                    </div>
                                    {(qL > 0 || qP > 0) && (
                                      <div className="text-[11px] flex items-center justify-end gap-2">
                                        {qL > 0 && (
                                          <span
                                            className={
                                              isFullL ? 'text-rose-600 font-semibold' : 'text-slate-600'
                                            }
                                          >
                                            L: {isFullL ? `Penuh (${targetStats.L}/${qL})` : `Baki ${remL}`}
                                          </span>
                                        )}
                                        {qP > 0 && (
                                          <span
                                            className={
                                              isFullP ? 'text-rose-600 font-semibold' : 'text-slate-600'
                                            }
                                          >
                                            P: {isFullP ? `Penuh (${targetStats.P}/${qP})` : `Baki ${remP}`}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            Jangan lupa tekan <strong>Simpan Tetapan</strong> selepas membuat sebarang perubahan kuota atau status unit.
          </p>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Tetapan'}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
