import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Database,
  Cloud,
  RefreshCw,
  Building2,
  Upload,
  Trash2,
  Copy,
  Check,
  Users,
  Save,
  FileCode2,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  ShieldCheck,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import {
  BackendMode,
  changeAdminPin,
  DEFAULT_SCHOOL_PROFILE,
  fetchAdminAuthStatus,
  getBackendMode,
  getLocalSchoolProfile,
  getSavedGasUrl,
  getShareBaseUrl,
  isCustomizedSchoolProfile,
  mergeSchoolProfiles,
  postEkokuAction,
  saveGasUrl,
  saveSchoolProfile,
  saveServerGasConfig,
  setBackendMode,
  setupAdminPin,
  testGasConnection,
} from '../services/ekokuApi';
import {
  AdminAuthStatus,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import { compressLogoToPortableBase64 } from '../utils/imageCompress';
import { GAS_SCRIPT_TEMPLATE } from '../utils/gasTemplate';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface SettingsGasViewProps {
  schoolProfile?: SchoolProfile;
  units: UnitCatalogItem[];
  adminAuthStatus?: AdminAuthStatus;
  onAdminAuthChanged?: (status: AdminAuthStatus) => void;
  onConfigUpdated: () => Promise<void>;
}

const SHEET_SCHEMA = [
  {
    sheet: 'Unit_Kokurikulum',
    columns: 'name, type',
    desc: 'Senarai rasmi unit sekolah mengikut 4 kategori (Unit Beruniform, Kelab & Persatuan, Sukan & Permainan, Rumah Sukan).',
  },
  {
    sheet: 'Laporan_OPR',
    columns:
      'id, reportCategory, type, unit, week, date, attendance, participantCount, achievement, pikebm, kbat, title, summary, impact, teacher, status, verifiedBy, verifiedDate, img1..img6',
    desc: 'Rekod laporan OPR serta pautan sehingga 4 gambar di Google Drive.',
  },
  {
    sheet: 'Takwim_Koku',
    columns: 'id, date, title, cat, status, linkedId',
    desc: 'Jadual aktiviti tahunan, perhimpunan bulanan dan pautan silang OPR.',
  },
  {
    sheet: 'Silibus_Unit',
    columns: 'unit, week, topic, skill, done, pdfUrl',
    desc: 'Rancangan tahunan 12 minggu dan dokumen silibus PDF.',
  },
  {
    sheet: 'Carta_Unit',
    columns: 'unit, fileUrl, fileName, updatedAt',
    desc: 'Carta organisasi unit beruniform, kelab, sukan dan rumah sukan.',
  },
  {
    sheet: 'Ahli_Jawatan',
    columns:
      'studentId, noIc, name, tahun, kelas, unit, jawatan, skorJawatan, jantina, kategori',
    desc: 'Daftar ahli murid, No. IC (semakan ibu bapa), kategori unit dan jawatan PAJSK.',
  },
  {
    sheet: 'Rekod_Kehadiran',
    columns: 'unit, week, date, totalAhli, totalHadir, absentIds, absentNames',
    desc: 'Kaedah Exception Logging (1 baris bagi setiap perjumpaan).',
  },
  {
    sheet: 'Profil_Sekolah',
    columns: 'schoolName, schoolCode, headmasterName, schoolLogo, ts25Logo',
    desc: 'Identiti sekolah, kod sekolah, nama Guru Besar, logo sekolah & logo TS25.',
  },
];

export const SettingsGasView: React.FC<SettingsGasViewProps> = ({
  schoolProfile,
  units,
  adminAuthStatus,
  onAdminAuthChanged,
  onConfigUpdated,
}) => {
  // GPK PIN security state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showPinFields, setShowPinFields] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinFeedback, setPinFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // School profile state
  const [schoolName, setSchoolName] = useState(
    schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName
  );
  const [schoolCode, setSchoolCode] = useState(
    schoolProfile?.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode
  );
  const [headmasterName, setHeadmasterName] = useState(
    schoolProfile?.headmasterName || ''
  );
  const [schoolLogo, setSchoolLogo] = useState(schoolProfile?.schoolLogo || '');
  const [ts25Logo, setTs25Logo] = useState(schoolProfile?.ts25Logo || '');
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolFeedback, setSchoolFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!schoolProfile) return;
    setSchoolName(schoolProfile.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName);
    setSchoolCode(schoolProfile.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode);
    setHeadmasterName(schoolProfile.headmasterName || '');
    setSchoolLogo(schoolProfile.schoolLogo || '');
    setTs25Logo(schoolProfile.ts25Logo || '');
  }, [schoolProfile]);

  // School unit management state
  const [newUnitKategori, setNewUnitKategori] =
    useState<KategoriUnit>('Unit Beruniform');
  const [newUnitNames, setNewUnitNames] = useState('');
  const [savingUnits, setSavingUnits] = useState(false);
  const [editingUnitOriginalName, setEditingUnitOriginalName] = useState<string | null>(null);
  const [editUnitName, setEditUnitName] = useState('');
  const [editUnitKategori, setEditUnitKategori] = useState<KategoriUnit>('Unit Beruniform');
  const [confirmClearAllUnits, setConfirmClearAllUnits] = useState(false);
  const [unitFeedback, setUnitFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const groupedUnits = useMemo(() => {
    return KATEGORI_UNIT_LIST.map((cat) => ({
      cat,
      items: units.filter((u) => u.type === cat),
    }));
  }, [units]);

  // GAS & mode state
  const [mode, setMode] = useState<BackendMode>(getBackendMode());
  const [gasUrl, setGasUrl] = useState<string>(getSavedGasUrl());
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState<'app' | 'gas' | null>(null);
  const [copiedGasCode, setCopiedGasCode] = useState(false);
  const [showGasCode, setShowGasCode] = useState(false);
  const [syncingClean, setSyncingClean] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [keepSchoolProfileOnReset, setKeepSchoolProfileOnReset] = useState(true);
  const [clearingAllData, setClearingAllData] = useState(false);

  const baseAppUrl = getShareBaseUrl();
  const teacherDirectUrl = `${baseAppUrl}/?role=guru`;
  const teacherGasUrl = gasUrl.trim()
    ? `${baseAppUrl}/?role=guru&gas=${encodeURIComponent(gasUrl.trim())}`
    : '';

  async function handleLogoUpload(
    target: 'school' | 'ts25',
    file?: File | null
  ) {
    if (!file) return;
    setSchoolFeedback(null);
    try {
      const compressed = await compressLogoToPortableBase64(file);
      if (target === 'school') setSchoolLogo(compressed);
      else setTs25Logo(compressed);
    } catch (err) {
      setSchoolFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses fail logo.',
      });
    }
  }

  async function handleSaveSchoolProfile(e: React.FormEvent) {
    e.preventDefault();
    setSchoolFeedback(null);
    setSavingSchool(true);
    try {
      await saveSchoolProfile({
        schoolName: schoolName.trim(),
        schoolCode: schoolCode.trim().toUpperCase(),
        headmasterName: headmasterName.trim(),
        schoolLogo,
        ts25Logo,
      });
      await onConfigUpdated();
      setSchoolFeedback({
        type: 'success',
        text:
          mode === 'gas'
            ? 'Maklumat sekolah, kod sekolah dan logo berjaya disimpan ke Google Sheets & pelayan untuk paparan semua peranti.'
            : 'Maklumat sekolah, kod sekolah dan logo berjaya disimpan.',
      });
    } catch (err) {
      setSchoolFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah.',
      });
    } finally {
      setSavingSchool(false);
    }
  }

  async function handleAddUnits(e: React.FormEvent) {
    e.preventDefault();
    setUnitFeedback(null);
    const parsedNames = Array.from(
      new Set(
        newUnitNames
          .split(/[,\n]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
    if (parsedNames.length === 0) {
      setUnitFeedback({
        type: 'error',
        text: 'Sila masukkan sekurang-kurangnya satu nama unit kokurikulum sekolah.',
      });
      return;
    }

    setSavingUnits(true);
    try {
      await postEkokuAction(
        'SAVE_UNITS',
        parsedNames.map((name) => ({ name, type: newUnitKategori }))
      );
      setNewUnitNames('');
      await onConfigUpdated();
      setUnitFeedback({
        type: 'success',
        text: `${parsedNames.length} unit berjaya disimpan di bawah kategori ${newUnitKategori}.`,
      });
    } catch (err) {
      setUnitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan senarai unit.',
      });
    } finally {
      setSavingUnits(false);
    }
  }

  function handleStartEditUnit(u: UnitCatalogItem) {
    setUnitFeedback(null);
    setEditingUnitOriginalName(u.name);
    setEditUnitName(u.name);
    setEditUnitKategori(u.type);
  }

  function handleCancelEditUnit() {
    setEditingUnitOriginalName(null);
    setEditUnitName('');
  }

  async function handleSaveEditUnit(oldName: string) {
    setUnitFeedback(null);
    const cleanedName = editUnitName.trim().replace(/\s+/g, ' ');
    if (!cleanedName) {
      setUnitFeedback({
        type: 'error',
        text: 'Nama unit tidak boleh dikosongkan.',
      });
      return;
    }
    if (
      cleanedName === 'Semua Unit (Perhimpunan Sekolah)' ||
      cleanedName.toLowerCase().startsWith('peringkat ')
    ) {
      setUnitFeedback({
        type: 'error',
        text: 'Nama unit ini dikhaskan oleh sistem. Sila guna nama unit kokurikulum sekolah.',
      });
      return;
    }

    setSavingUnits(true);
    try {
      await postEkokuAction('UPDATE_UNIT', {
        oldName,
        name: cleanedName,
        type: editUnitKategori,
      });
      setEditingUnitOriginalName(null);
      setEditUnitName('');
      await onConfigUpdated();
      setUnitFeedback({
        type: 'success',
        text:
          oldName === cleanedName
            ? `Kategori unit "${cleanedName}" berjaya dikemas kini kepada ${editUnitKategori}.`
            : `Unit "${oldName}" berjaya dikemas kini kepada "${cleanedName}" (${editUnitKategori}) dan disegerakkan ke semua rekod berkaitan.`,
      });
    } catch (err) {
      setUnitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengemas kini unit.',
      });
    } finally {
      setSavingUnits(false);
    }
  }

  async function handleDeleteUnit(name: string) {
    setUnitFeedback(null);
    setSavingUnits(true);
    try {
      await postEkokuAction('DELETE_UNIT', { name });
      if (editingUnitOriginalName === name) {
        setEditingUnitOriginalName(null);
        setEditUnitName('');
      }
      await onConfigUpdated();
      setUnitFeedback({
        type: 'success',
        text: `Unit "${name}" telah dipadam daripada senarai sekolah.`,
      });
    } catch (err) {
      setUnitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam unit.',
      });
    } finally {
      setSavingUnits(false);
    }
  }

  async function handleClearAllUnits() {
    setUnitFeedback(null);
    setSavingUnits(true);
    try {
      await postEkokuAction('CLEAR_UNITS', {});
      setConfirmClearAllUnits(false);
      await onConfigUpdated();
      setUnitFeedback({
        type: 'success',
        text: 'Semua senarai unit berdaftar telah dikosongkan.',
      });
    } catch (err) {
      setUnitFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengosongkan senarai unit.',
      });
    } finally {
      setSavingUnits(false);
    }
  }

  async function handleTestAndSave(activateGas: boolean) {
    setFeedback(null);
    if (activateGas) {
      if (!gasUrl.trim()) {
        setFeedback({
          type: 'error',
          text: 'Sila masukkan URL Web App Google Apps Script terlebih dahulu.',
        });
        return;
      }
      setTesting(true);
      try {
        const res = await testGasConnection(gasUrl);
        saveGasUrl(gasUrl);
        setBackendMode('gas');
        setMode('gas');
        await saveServerGasConfig('gas', gasUrl);

        const localCandidate: Partial<SchoolProfile> = {
          schoolName: schoolName.trim(),
          schoolCode: schoolCode.trim().toUpperCase(),
          headmasterName: headmasterName.trim(),
          schoolLogo,
          ts25Logo,
        };
        const mergedProfile = mergeSchoolProfiles(
          res.schoolProfile,
          localCandidate,
          schoolProfile,
          getLocalSchoolProfile()
        );
        const gasNeedsProfileSync =
          isCustomizedSchoolProfile(mergedProfile) &&
          (!res.schoolProfile ||
            res.schoolProfile.schoolName !== mergedProfile.schoolName ||
            res.schoolProfile.schoolCode !== mergedProfile.schoolCode ||
            String(res.schoolProfile.headmasterName || '') !==
              String(mergedProfile.headmasterName || '') ||
            (!res.schoolProfile.schoolLogo && Boolean(mergedProfile.schoolLogo)) ||
            (!res.schoolProfile.ts25Logo && Boolean(mergedProfile.ts25Logo)) ||
            String(res.schoolProfile.schoolLogo || '').startsWith('/uploads/') ||
            String(res.schoolProfile.ts25Logo || '').startsWith('/uploads/'));

        let profileSyncedNote = '';
        if (gasNeedsProfileSync) {
          try {
            await saveSchoolProfile(mergedProfile);
            profileSyncedNote = ' Profil & logo sekolah turut disegerakkan ke Google Sheets.';
          } catch {
            // Keep GAS connection active even if optional profile push fails
          }
        }

        setFeedback({
          type: 'success',
          text: `Sambungan GAS berjaya! (${res.reports.length} laporan OPR, ${res.ahli.length} ahli PAJSK disegerakkan.)${profileSyncedNote}`,
        });
        await onConfigUpdated();
      } catch (err) {
        setFeedback({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Gagal menyambung ke Google Apps Script.',
        });
      } finally {
        setTesting(false);
      }
    } else {
      saveGasUrl(gasUrl);
      setBackendMode('local');
      setMode('local');
      await saveServerGasConfig('local', gasUrl);
      setFeedback({
        type: 'success',
        text: 'Bertukar kepada Pangkalan Data Pelayan Aplikasi terbina dalam.',
      });
      await onConfigUpdated();
    }
  }

  async function handleCopy(url: string, kind: 'app' | 'gas') {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(kind);
      setTimeout(() => setCopiedLink(null), 2500);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  }

  async function handleSyncAndCleanDb() {
    setSyncFeedback(null);
    setSyncingClean(true);
    try {
      const res = await postEkokuAction<{
        removedDuplicates?: number;
        totalAhli?: number;
        totalUnits?: number;
        message?: string;
      }>('SYNC_AND_CLEAN_DB', {});

      const mergedProfile = mergeSchoolProfiles(
        schoolProfile,
        {
          schoolName: schoolName.trim(),
          schoolCode: schoolCode.trim().toUpperCase(),
          headmasterName: headmasterName.trim(),
          schoolLogo,
          ts25Logo,
        },
        getLocalSchoolProfile()
      );
      if (isCustomizedSchoolProfile(mergedProfile)) {
        try {
          await saveSchoolProfile(mergedProfile);
        } catch {
          // Abaikan jika simpan profil sekolah gagal sementara
        }
      }

      await onConfigUpdated();
      setSyncFeedback({
        type: 'success',
        text:
          res.message ||
          `Segerak & pembersihan selesai (${res.removedDuplicates ?? 0} rekod duplikasi dibersihkan, ${res.totalAhli ?? 0} penyertaan murid diselaraskan).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyegerak & membersihkan pangkalan data.';
      const needsGasUpdate = msg.toLowerCase().includes('tidak dikenali');
      setSyncFeedback({
        type: 'error',
        text: needsGasUpdate
          ? 'Skrip Google Apps Script anda masih versi lama. Sila salin Kod Apps Script terkini di bahagian bawah, tampal ke Code.gs dan buat Deploy > Manage deployments > New version.'
          : msg,
      });
    } finally {
      setSyncingClean(false);
    }
  }

  async function handleClearAllData() {
    setSyncFeedback(null);
    setClearingAllData(true);
    try {
      const res = await postEkokuAction<{ message?: string }>('CLEAR_ALL_DATA', {
        keepSchoolProfile: keepSchoolProfileOnReset,
      });
      await onConfigUpdated();
      setConfirmDeleteAll(false);
      setSyncFeedback({
        type: 'success',
        text:
          res.message ||
          (keepSchoolProfileOnReset
            ? 'Semua data murid, unit, kehadiran, laporan OPR, takwim dan silibus telah dipadam. Profil sekolah dikekalkan.'
            : 'Semua data pangkalan data dan profil sekolah telah dipadam sepenuhnya.'),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memadam data keseluruhan.';
      const needsGasUpdate = msg.toLowerCase().includes('tidak dikenali');
      setSyncFeedback({
        type: 'error',
        text: needsGasUpdate
          ? 'Skrip Google Apps Script anda masih versi lama. Sila salin Kod Apps Script terkini di bahagian bawah, tampal ke Code.gs dan buat Deploy > New version.'
          : msg,
      });
    } finally {
      setClearingAllData(false);
    }
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    setPinFeedback(null);
    const trimmedNew = newPin.trim();
    if (trimmedNew.length < 4 || trimmedNew.length > 128) {
      setPinFeedback({
        type: 'error',
        text: 'PIN / kata laluan baharu mestilah antara 4 hingga 128 aksara.',
      });
      return;
    }
    if (trimmedNew !== confirmNewPin.trim()) {
      setPinFeedback({
        type: 'error',
        text: 'Pengesahan PIN / kata laluan baharu tidak sepadan.',
      });
      return;
    }

    setSavingPin(true);
    try {
      const isFirstSetup = !adminAuthStatus?.configured;
      if (isFirstSetup) {
        const res = await setupAdminPin(trimmedNew);
        onAdminAuthChanged?.(res.adminAuthStatus);
        setPinFeedback({
          type: 'success',
          text: 'PIN GPK / SU Koku berjaya diaktifkan. Pengguna baharu kini akan bermula dalam Mod Guru Penasihat.',
        });
      } else {
        if (!currentPin.trim()) {
          setPinFeedback({
            type: 'error',
            text: 'Sila masukkan PIN / kata laluan semasa.',
          });
          setSavingPin(false);
          return;
        }
        const res = await changeAdminPin(currentPin.trim(), trimmedNew);
        onAdminAuthChanged?.(res.adminAuthStatus);
        setPinFeedback({
          type: 'success',
          text: 'PIN GPK / SU Koku berjaya dikemas kini.',
        });
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengemas kini PIN GPK / SU Koku.';
      setPinFeedback({
        type: 'error',
        text: msg,
      });
      if (/telah pun ditetapkan/i.test(msg)) {
        const latest = await fetchAdminAuthStatus();
        if (latest) onAdminAuthChanged?.(latest);
      }
    } finally {
      setSavingPin(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Tetapan Sekolah, Perkongsian Guru & Integrasi GAS
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Kemas kini identiti sekolah (untuk kepala surat OPR & bar sisi), pautan perkongsian guru serentak, serta pangkalan data Google Apps Script.
        </p>
      </div>

      {/* SECTION 0: Keselamatan & PIN Mod GPK / SU Koku */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F3D5E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Keselamatan &amp; PIN Mod GPK / SU Koku
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Melindungi menu Tetapan &amp; GAS serta fungsi tambah, edit, import dan padam Data Murid daripada akses guru biasa. Takwim dan Laporan OPR kekal dibuka seperti biasa.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              adminAuthStatus?.configured ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {adminAuthStatus?.configured ? 'PIN Aktif' : 'Belum Ditetapkan'}
          </span>
        </div>

        {pinFeedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
              pinFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {pinFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{pinFeedback.text}</span>
          </div>
        )}

        {adminAuthStatus?.source === 'env' ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
            <Lock className="w-4 h-4 text-[#0F3D5E] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              PIN GPK / SU Koku sedang dikawal melalui tetapan rahsia pelayan (<strong>GPK_ADMIN_PIN</strong>). Untuk menukar PIN ini, kemas kini nilai tersebut di tetapan rahsia aplikasi.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSavePin} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            {adminAuthStatus?.configured && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  PIN / Kata Laluan Semasa
                </label>
                <input
                  type={showPinFields ? 'text' : 'password'}
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Masukkan PIN semasa"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                PIN / Kata Laluan Baharu
              </label>
              <input
                type={showPinFields ? 'text' : 'password'}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                autoComplete="new-password"
                placeholder="Minimum 4 aksara"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sahkan PIN Baharu
              </label>
              <input
                type={showPinFields ? 'text' : 'password'}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(e.target.value)}
                autoComplete="new-password"
                placeholder="Taip semula PIN baharu"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
              />
            </div>
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPinFields((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showPinFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPinFields ? 'Sembunyikan PIN' : 'Tunjukkan PIN'}</span>
              </button>
              <button
                type="submit"
                disabled={savingPin}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {savingPin
                    ? 'Menyimpan...'
                    : adminAuthStatus?.configured
                      ? 'Tukar PIN GPK'
                      : 'Aktifkan PIN GPK'}
                </span>
              </button>
            </div>
          </form>
        )}

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Nota: Di Mod Pelayan Aplikasi, sekatan PIN dikuatkuasakan di pelayan. Di Mod Google Sheets (GAS), pastikan anda menggunakan <strong>Kod Apps Script (Code.gs) terkini</strong> di bawah (Deploy &gt; Manage deployments &gt; New version) supaya PIN disimpan secara kekal di Google Apps Script dan kekal aktif selepas deploy.
        </p>
      </div>

      {/* SECTION 1: Profil Sekolah, Kod Sekolah, Logo Sekolah & Logo TS25 */}
      <form
        onSubmit={handleSaveSchoolProfile}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F3D5E]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Profil Sekolah & Identiti TS25
              </h2>
              <p className="text-xs text-slate-500">
                Dipaparkan pada bar sisi aplikasi, Semakan Ibu Bapa (telefon, tablet &amp; komputer lain) dan kepala surat cetakan Laporan OPR (A4).
              </p>
            </div>
          </div>
        </div>

        {schoolFeedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
              schoolFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {schoolFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{schoolFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Sekolah
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="cth: Sekolah Kebangsaan Taman Seri Ilmu"
              required
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Kod Sekolah
            </label>
            <input
              type="text"
              value={schoolCode}
              onChange={(e) => setSchoolCode(e.target.value)}
              placeholder="cth: BBA8201"
              className="w-full px-3.5 py-2 text-sm font-mono-tabular uppercase border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Guru Besar (Untuk Tandatangan Sijil Jawatan)
            </label>
            <input
              type="text"
              value={headmasterName}
              onChange={(e) => setHeadmasterName(e.target.value)}
              placeholder="cth: EN. AHMAD BIN ALI / PN. SITI BINTI RAHMAN"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Digunakan secara automatik pada ruangan tandatangan Guru Besar semasa mencetak sijil pelantikan atau penghargaan murid berjawatan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Logo Sekolah */}
          <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Logo Sekolah (Lencana)
              </span>
              {schoolLogo && (
                <button
                  type="button"
                  onClick={() => setSchoolLogo('')}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Padam</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {schoolLogo ? (
                  <SchoolCrestLogo
                    src={schoolLogo}
                    alt="Pratonton Logo Sekolah"
                    className="w-16 h-16"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400 text-center px-1">
                    Tiada Logo
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Muat Naik Logo Sekolah</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    handleLogoUpload('school', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Logo TS25 */}
          <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Logo TS25 (Sekolah Transformasi)
              </span>
              {ts25Logo && (
                <button
                  type="button"
                  onClick={() => setTs25Logo('')}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Padam</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {ts25Logo ? (
                  <Ts25BadgeLogo
                    src={ts25Logo}
                    alt="Pratonton Logo TS25"
                    className="w-16 h-16"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400 text-center px-1">
                    Tiada Logo
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Muat Naik Logo TS25</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    handleLogoUpload('ts25', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={savingSchool}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingSchool ? 'Menyimpan...' : 'Simpan Profil Sekolah'}</span>
          </button>
        </div>
      </form>

      {/* SECTION 2: Pengurusan Senarai Unit Kokurikulum Sekolah */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Layers className="w-5 h-5 text-[#0F3D5E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Senarai Unit Kokurikulum Sekolah
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Masukkan unit kokurikulum rasmi sekolah anda mengikut 4 kategori. Unit yang diisi di dalam Excel / Google Sheet murid juga akan dikenal pasti dan didaftarkan secara automatik.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-slate-600 shrink-0">
            {units.length} Unit Berdaftar
          </span>
        </div>

        {unitFeedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
              unitFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {unitFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{unitFeedback.text}</span>
          </div>
        )}

        <form onSubmit={handleAddUnits} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Kategori Unit Utama
            </label>
            <select
              value={newUnitKategori}
              onChange={(e) => setNewUnitKategori(e.target.value as KategoriUnit)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {KATEGORI_UNIT_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Unit Sekolah (asingkan dengan koma untuk banyak unit)
            </label>
            <input
              type="text"
              value={newUnitNames}
              onChange={(e) => setNewUnitNames(e.target.value)}
              placeholder="cth: Pengakap, TKRS, Puteri Islam"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingUnits}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah</span>
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedUnits.map((group) => (
            <div
              key={group.cat}
              className="border border-slate-200 rounded-xl bg-slate-50/60 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                <h3 className="text-xs font-bold text-slate-800">{group.cat}</h3>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  {group.items.length} unit
                </span>
              </div>

              {group.items.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  Belum ada unit didaftarkan dalam kategori ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200/70">
                  {group.items.map((u) => {
                    const isEditing = editingUnitOriginalName === u.name;
                    return (
                      <li
                        key={u.name}
                        className="py-1.5 text-xs"
                      >
                        {isEditing ? (
                          <div className="flex flex-col gap-2 py-1">
                            <input
                              type="text"
                              value={editUnitName}
                              onChange={(e) => setEditUnitName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveEditUnit(u.name);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  handleCancelEditUnit();
                                }
                              }}
                              autoFocus
                              placeholder="Nama unit baharu..."
                              className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-white border border-[#0F3D5E] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20"
                            />
                            <div className="flex items-center gap-1.5">
                              <select
                                value={editUnitKategori}
                                onChange={(e) =>
                                  setEditUnitKategori(e.target.value as KategoriUnit)
                                }
                                aria-label="Kategori unit"
                                className="flex-1 min-w-0 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                              >
                                {KATEGORI_UNIT_LIST.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={savingUnits}
                                onClick={() => handleSaveEditUnit(u.name)}
                                title="Simpan perubahan unit"
                                aria-label="Simpan perubahan unit"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3 h-3" />
                                <span>Simpan</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingUnits}
                                onClick={handleCancelEditUnit}
                                title="Batal suntingan"
                                aria-label="Batal suntingan"
                                className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-800">{u.name}</span>
                            <div className="inline-flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={savingUnits}
                                onClick={() => handleStartEditUnit(u)}
                                title={`Edit ${u.name}`}
                                aria-label={`Edit ${u.name}`}
                                className="p-1 text-[#0F3D5E] hover:bg-sky-100/70 rounded cursor-pointer disabled:opacity-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={savingUnits}
                                onClick={() => handleDeleteUnit(u.name)}
                                title={`Padam ${u.name}`}
                                aria-label={`Padam ${u.name}`}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>

        {units.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Padam semua unit untuk mula semula dengan senarai unit baharu.
            </p>
            {confirmClearAllUnits ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingUnits}
                  onClick={() => setConfirmClearAllUnits(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingUnits}
                  onClick={handleClearAllUnits}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {savingUnits ? 'Mengosongkan...' : 'Sahkan Kosongkan Semua'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={savingUnits}
                onClick={() => setConfirmClearAllUnits(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Kosongkan Semua Unit</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: Panduan & Pautan Perkongsian Ramai Guru Serentak */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#0F3D5E]" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Perkongsian Kepada Guru (Akses & Pengisian Serentak)
            </h2>
            <p className="text-xs text-slate-500">
              Semua guru penasihat boleh membuka pautan di bawah secara serentak dari telefon atau komputer untuk menghantar Laporan OPR dan kehadiran.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <p className="font-semibold text-slate-900">
              Pilihan 1: Pautan Terus Pelayan Aplikasi (Disyorkan)
            </p>
            <p className="text-slate-600 leading-relaxed">
              Kongsi pautan aplikasi yang diterbitkan (Shared App URL) kepada kumpulan Telegram/WhatsApp guru. Data disimpan secara berpusat di pelayan tanpa perlu tetapan peranti individu.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={teacherDirectUrl}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-md text-slate-700"
              />
              <button
                type="button"
                onClick={() => handleCopy(teacherDirectUrl, 'app')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] rounded-md hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
              >
                {copiedLink === 'app' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <p className="font-semibold text-slate-900">
              Pilihan 2: Pautan Auto-GAS (Google Sheets Sekolah)
            </p>
            <p className="text-slate-600 leading-relaxed">
              Jika menggunakan Google Sheets & Drive sekolah, aktifkan URL GAS di bawah dan kongsi pautan Auto-GAS ini supaya pelayar guru terus bersambung secara automatik.
            </p>
            {teacherGasUrl ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={teacherGasUrl}
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-md text-slate-700"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(teacherGasUrl, 'gas')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                >
                  {copiedLink === 'gas' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-amber-700 font-medium">
                Masukkan URL Web App GAS di bawah terlebih dahulu untuk menjana pautan Auto-GAS guru.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => handleTestAndSave(false)}
          className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
            mode === 'local'
              ? 'bg-white border-[#0F3D5E] ring-1 ring-[#0F3D5E]'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="w-4 h-4 text-[#0F3D5E]" />
              <span>Mod Pelayan Aplikasi (Terbina Dalam)</span>
            </div>
            {mode === 'local' && (
              <span className="text-xs font-semibold text-[#0F3D5E]">Aktif</span>
            )}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Menyimpan semua rekod OPR, gambar, profil sekolah, takwim, silibus, ahli PAJSK dan kehadiran secara berpusat pada pelayan aplikasi ini untuk kegunaan ramai guru serentak.
          </p>
        </button>

        <div
          className={`text-left p-5 rounded-xl border transition-colors ${
            mode === 'gas'
              ? 'bg-white border-[#0F3D5E] ring-1 ring-[#0F3D5E]'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Cloud className="w-4 h-4 text-emerald-700" />
              <span>Mod Awan Google Apps Script (Live GAS)</span>
            </div>
            {mode === 'gas' && (
              <span className="text-xs font-semibold text-emerald-700">Aktif</span>
            )}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Menghantar dan menarik data secara langsung ke Google Sheets (`PANGKALAN_DATA_EKOKU_PRO_2026`) serta Google Drive (`ARKIB_FAIL_EKOKU_PRO_2026`) melalui Web App GAS anda.
          </p>
        </div>
      </div>

      {/* GAS URL Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Konfigurasi URL Web App Google Apps Script
        </h2>

        {feedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            URL Deployment Web App (`doGet` & `doPost`)
          </label>
          <input
            type="url"
            value={gasUrl}
            onChange={(e) => setGasUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="w-full px-3.5 py-2.5 text-sm font-mono-tabular border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E]"
          />
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Deploy sebagai <span className="font-medium text-slate-700">Web App</span> (<em>Execute as: Me</em>, <em>Who has access: <strong>Anyone</strong></em> — jangan pilih <em>Anyone with Google account</em>). URL mesti berakhir dengan <code className="font-mono-tabular">/exec</code>. Jika akaun DELIMa (<code className="font-mono-tabular">@moe-dl.edu.my</code>) menyekat pilihan <em>Anyone</em>, gunakan akaun <code className="font-mono-tabular">@gmail.com</code> biasa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={testing}
            onClick={() => handleTestAndSave(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
            <span>
              {testing ? 'Menguji Sambungan...' : 'Uji & Aktifkan Sambungan GAS'}
            </span>
          </button>

          {gasUrl.trim().startsWith('https://script.google.com/') && (
            <a
              href={gasUrl.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Semak URL di Tab Baharu</span>
            </a>
          )}

          {mode === 'gas' && (
            <button
              type="button"
              onClick={() => handleTestAndSave(false)}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Kembali ke Mod Pelayan Aplikasi
            </button>
          )}
        </div>
      </div>

      {/* Penyelenggaraan, Segerak Google Sheet & Reset Data Keseluruhan */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Penyelenggaraan Pangkalan Data, Segerak Google Sheet &amp; Padam Keseluruhan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bersihkan rekod murid duplikasi dan segerakkan data antara Google Sheets, Data Murid dan Kehadiran Kokurikulum, atau kosongkan data keseluruhan untuk mula semula.
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-slate-600 shrink-0">
            Mod Aktif: {mode === 'gas' ? 'Google Sheets (GAS)' : 'Pelayan Aplikasi'}
          </span>
        </div>

        {syncFeedback && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-lg border text-xs font-medium ${
              syncFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {syncFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{syncFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Segerak & Bersih Duplikasi Google Sheet */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Segerak &amp; Bersihkan Duplikasi Google Sheet
              </p>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Mengesan dan membuang baris murid duplikasi (No. IC &amp; unit yang sama), memulihkan sifar di hadapan No. IC, menyelaraskan katalog unit, serta menarik semula data terkini ke semua modul.
              </p>
            </div>
            <div>
              <button
                type="button"
                disabled={syncingClean || clearingAllData}
                onClick={handleSyncAndCleanDb}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingClean ? 'animate-spin' : ''}`} />
                <span>
                  {syncingClean ? 'Menyegerak & Membersih...' : 'Segerak Google Sheet & Bersih Duplikasi'}
                </span>
              </button>
            </div>
          </div>

          {/* Padam Data Keseluruhan */}
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 flex flex-col justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-rose-900">
                Padam Data Keseluruhan (Reset Sistem)
              </p>
              <p className="text-xs text-rose-800/90 mt-1 leading-relaxed">
                Mengosongkan semua data murid, kehadiran, senarai unit, laporan OPR, takwim dan silibus di {mode === 'gas' ? 'Google Sheets dan pelayan' : 'pangkalan data pelayan'} untuk sesi baharu atau muat naik semula Excel.
              </p>
            </div>

            {!confirmDeleteAll ? (
              <div>
                <button
                  type="button"
                  disabled={syncingClean || clearingAllData}
                  onClick={() => {
                    setSyncFeedback(null);
                    setConfirmDeleteAll(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-300 rounded-lg hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Padam Data Keseluruhan</span>
                </button>
              </div>
            ) : (
              <div className="p-3 bg-white border border-rose-200 rounded-lg space-y-2.5">
                <p className="text-xs font-semibold text-rose-900">
                  Sahkan pemadaman data keseluruhan? Tindakan ini tidak boleh diundur.
                </p>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSchoolProfileOnReset}
                    onChange={(e) => setKeepSchoolProfileOnReset(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F3D5E]"
                  />
                  <span>Kekalkan Nama Sekolah, Kod &amp; Logo (Profil Sekolah)</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={clearingAllData}
                    onClick={() => setConfirmDeleteAll(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={clearingAllData}
                    onClick={handleClearAllData}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{clearingAllData ? 'Memadam Data...' : 'Ya, Padam Semua Data'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Schema Reference */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Pemetaan Struktur Jadual Pangkalan Data
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Diselaraskan sepenuhnya dengan enjin Google Apps Script `DB_CONFIG.SHEETS`.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {SHEET_SCHEMA.map((item) => (
            <div
              key={item.sheet}
              className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 font-mono-tabular">
                  {item.sheet}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
              </div>
              <p className="text-xs font-mono-tabular text-slate-600 sm:text-right max-w-md">
                {item.columns}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Kod Lengkap Google Apps Script (Code.gs) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <FileCode2 className="w-5 h-5 text-[#0F3D5E] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Kod Google Apps Script (`Code.gs`) Siap Guna
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Salin kod ini dan tampal ke dalam Google Sheets &rarr; <strong>Extensions &rarr; Apps Script</strong> untuk membina semua helaian secara automatik.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGasCode((prev) => !prev)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {showGasCode ? 'Sembunyi Kod' : 'Lihat Kod'}
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(GAS_SCRIPT_TEMPLATE);
                  setCopiedGasCode(true);
                  setTimeout(() => setCopiedGasCode(false), 2500);
                } catch {
                  // Clipboard fallback ignored
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
            >
              {copiedGasCode ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Kod Disalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Kod Apps Script</span>
                </>
              )}
            </button>
          </div>
        </div>

        <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-4">
          <li>Buka Google Sheets baharu, klik <strong>Extensions &rarr; Apps Script</strong>, padam kod sedia ada dan tampal kod ini.</li>
          <li>Tekan ikon <strong>Save</strong>, kemudian pilih fungsi <code className="font-mono-tabular">setupDatabase</code> di bar atas dan tekan <strong>Run</strong> (benarkan kebenaran akses Google Sheets &amp; Drive).</li>
          <li>Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>. Pilih <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.</li>
          <li>Salin URL Web App (<code className="font-mono-tabular">https://script.google.com/macros/s/.../exec</code>), tampal di ruangan URL GAS di atas dan klik <strong>Uji &amp; Aktifkan Sambungan GAS</strong>.</li>
        </ol>

        {showGasCode && (
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono-tabular overflow-x-auto max-h-96">
            <code>{GAS_SCRIPT_TEMPLATE}</code>
          </pre>
        )}
      </div>
    </div>
  );
};
