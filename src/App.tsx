import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Cloud,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lock,
  Menu,
  RefreshCw,
  ShieldCheck,
  UserSearch,
  Users,
  X,
} from 'lucide-react';
import { AdminAuthStatus, EkokuDataset, LaporanOPR, PerananPengguna } from './types/ekoku';
import {
  fetchAdminAuthStatus,
  fetchEkokuData,
  getAdminSessionToken,
  getBackendMode,
  isStaticFallbackMode,
  logoutAdminPin,
  saveGasUrl,
  setBackendMode,
  subscribeAdminAuthExpired,
  subscribeDatasetMutation,
} from './services/ekokuApi';
import { applyDatasetMutation } from './utils/datasetPatch';
import { deriveEffectiveUnitCatalog } from './utils/unitCatalog';
import { DashboardView } from './components/DashboardView';
import { ReportsView } from './components/ReportsView';
import { AttendancePajskView } from './components/AttendancePajskView';
import { StudentDataView } from './components/StudentDataView';
import { TakwimView } from './components/TakwimView';
import { SilibusCartaView } from './components/SilibusCartaView';
import { BorangView } from './components/BorangView';
import { SettingsGasView } from './components/SettingsGasView';
import { ParentCheckView } from './components/ParentCheckView';
import { AdminPinModal } from './components/AdminPinModal';
import { SchoolCrestLogo, Ts25BadgeLogo } from './components/SchoolLogos';

type TabKey =
  | 'dashboard'
  | 'reports'
  | 'students'
  | 'attendance'
  | 'parent-check'
  | 'takwim'
  | 'silibus'
  | 'borang'
  | 'settings';

const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'students', label: 'Data Murid (Excel)', icon: FileSpreadsheet },
  { key: 'attendance', label: 'Kehadiran Kokurikulum', icon: Users },
  { key: 'reports', label: 'Laporan OPR', icon: FileText },
  { key: 'takwim', label: 'Takwim Koku', icon: Calendar },
  { key: 'silibus', label: 'Dokumen Unit', icon: BookOpen },
  { key: 'borang', label: 'Borang Rasmi', icon: FolderOpen },
  { key: 'settings', label: 'Tetapan & GAS', icon: Cloud },
  { key: 'parent-check', label: 'Semakan Ibu Bapa', icon: UserSearch },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [role, setRole] = useState<PerananPengguna>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('role') === 'guru') return 'Guru Penasihat';
    }
    return 'GPK / SU Koku';
  });
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus>({
    configured: false,
    source: 'none',
  });
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<'setup' | 'login'>('login');
  const [data, setData] = useState<EkokuDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Shared modal triggers for ReportsView
  const [selectedReport, setSelectedReport] = useState<LaporanOPR | null>(null);
  const [showNewReportModal, setShowNewReportModal] = useState(false);
  const bgSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      if (isInitial && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const gasParam = (params.get('gas') || '').trim();
        if (gasParam && gasParam.startsWith('https://script.google.com/')) {
          saveGasUrl(gasParam);
          setBackendMode('gas');
        }
      }
      const result = await fetchEkokuData();
      setData(result);
      const existingAuthStatus = result.adminAuthStatus;
      const nextAuthStatus: AdminAuthStatus =
        existingAuthStatus &&
        existingAuthStatus.source !== 'none' &&
        existingAuthStatus.source !== 'gas'
          ? existingAuthStatus
          : (await fetchAdminAuthStatus()) ||
            existingAuthStatus || {
              configured: false,
              source: 'none',
            };
      setAdminAuthStatus(nextAuthStatus);
      if (nextAuthStatus.configured && !getAdminSessionToken()) {
        setRole('Guru Penasihat');
        setActiveTab((prev) => (prev === 'settings' ? 'dashboard' : prev));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat turun data e-Koku.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const scheduleBackgroundRefresh = useCallback(async () => {
    if (bgSyncTimerRef.current) {
      clearTimeout(bgSyncTimerRef.current);
    }
    bgSyncTimerRef.current = setTimeout(() => {
      bgSyncTimerRef.current = null;
      fetchEkokuData()
        .then((result) => {
          setData(result);
          if (result.adminAuthStatus) {
            setAdminAuthStatus(result.adminAuthStatus);
            if (result.adminAuthStatus.configured && !getAdminSessionToken()) {
              setRole('Guru Penasihat');
              setActiveTab((prev) => (prev === 'settings' ? 'dashboard' : prev));
            }
          }
        })
        .catch(() => {
          // Abaikan ralat segerak latar senyap; paparan semasa sudah dikemas kini
        });
    }, 900);
  }, []);

  useEffect(() => {
    loadData(true);
    const unsubscribe = subscribeDatasetMutation((action, payload, response) => {
      setData((prev) => (prev ? applyDatasetMutation(prev, action, payload, response) : prev));
    });
    const unsubscribeAuth = subscribeAdminAuthExpired(() => {
      setRole('Guru Penasihat');
      setActiveTab((prev) => (prev === 'settings' ? 'dashboard' : prev));
    });
    return () => {
      unsubscribe();
      unsubscribeAuth();
      if (bgSyncTimerRef.current) {
        clearTimeout(bgSyncTimerRef.current);
      }
    };
  }, [loadData]);

  const isGuruMode = role === 'Guru Penasihat';
  const visibleNavItems = useMemo(
    () => (isGuruMode ? NAV_ITEMS.filter((item) => item.key !== 'settings') : NAV_ITEMS),
    [isGuruMode]
  );

  useEffect(() => {
    if (isGuruMode && activeTab === 'settings') {
      setActiveTab('dashboard');
    }
  }, [isGuruMode, activeTab]);

  function handleNavigate(tab: TabKey) {
    if (isGuruMode && tab === 'settings') {
      setActiveTab('dashboard');
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  function handleOpenPinModal(targetMode: 'setup' | 'login') {
    setMobileMenuOpen(false);
    setPinModalMode(targetMode);
    setPinModalOpen(true);
  }

  async function handleLockToGuru() {
    await logoutAdminPin();
    setRole('Guru Penasihat');
    setActiveTab((prev) => (prev === 'settings' ? 'dashboard' : prev));
    setMobileMenuOpen(false);
  }

  function handlePinSuccess(nextStatus: AdminAuthStatus) {
    setAdminAuthStatus(nextStatus);
    setRole('GPK / SU Koku');
    setPinModalOpen(false);
  }

  function handleOpenReport(rep: LaporanOPR) {
    setSelectedReport(rep);
    setActiveTab('reports');
  }

  function handleOpenReportById(id: number) {
    const found = data?.reports.find((r) => r.id === id) || null;
    if (found) {
      setSelectedReport(found);
      setActiveTab('reports');
    }
  }

  const currentNavLabel = visibleNavItems.find((n) => n.key === activeTab)?.label || 'Dashboard';
  const backendMode = getBackendMode();
  const schoolProfile = data?.schoolProfile;
  const effectiveUnits = useMemo(
    () => (data ? deriveEffectiveUnitCatalog(data) : []),
    [data]
  );
  const isParentPortal =
    typeof window !== 'undefined' &&
    ['ibubapa', 'parent'].includes(
      new URLSearchParams(window.location.search).get('role') || ''
    );

  if (isParentPortal) {
    return (
      <div className="min-h-screen flex flex-col bg-gradient-to-b from-sky-50/80 via-slate-50 to-emerald-50/40 text-slate-900">
        <header className="h-14 sm:h-16 bg-white/95 backdrop-blur-sm border-b border-sky-100 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <SchoolCrestLogo
                src={schoolProfile?.schoolLogo}
                alt="Logo Sekolah"
                className="w-8 h-8 sm:w-9 sm:h-9"
              />
              <Ts25BadgeLogo
                src={schoolProfile?.ts25Logo}
                alt="Logo TS25"
                className="w-8 h-8 sm:w-9 sm:h-9"
              />
            </div>
            <span className="text-sm sm:text-base font-bold text-[#0F3D5E] font-display truncate">
              {schoolProfile?.schoolName || 'Portal Kokurikulum Sekolah'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => loadData(false)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-sky-50/80 border border-sky-200/80 rounded-xl hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Segerak Data</span>
            <span className="sm:hidden">Segerak</span>
          </button>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-8 sm:py-8 max-w-5xl w-full mx-auto">
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <p className="text-sm font-medium text-red-800">{error}</p>
              <button
                type="button"
                onClick={() => loadData(false)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-red-800 bg-white border border-red-200 rounded-xl hover:bg-red-100/50 self-start sm:self-auto cursor-pointer whitespace-nowrap"
              >
                Cuba Semula
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-5 animate-pulse max-w-5xl mx-auto">
              <div className="h-44 bg-sky-100/70 rounded-2xl" />
              <div className="h-14 bg-white rounded-2xl border border-slate-200" />
              <div className="h-48 bg-white rounded-2xl border border-slate-200" />
            </div>
          ) : data ? (
            <ParentCheckView
              ahli={data.ahli}
              kehadiran={data.kehadiran}
              units={effectiveUnits}
              schoolProfile={data.schoolProfile}
              registrationSettings={data.registrationSettings}
              isParentPortal
              onRefresh={() => loadData(false)}
            />
          ) : null}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0B1528] text-slate-100 border-r border-slate-800 no-print">
        <div className="px-4 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 shrink-0">
              <SchoolCrestLogo
                src={schoolProfile?.schoolLogo}
                alt="Logo Sekolah"
                className="w-9 h-9"
              />
              <Ts25BadgeLogo
                src={schoolProfile?.ts25Logo}
                alt="Logo TS25"
                className="w-9 h-9"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold leading-snug tracking-tight text-white font-display line-clamp-2 block">
                {schoolProfile?.schoolName || 'Sistem e-Koku Pro'}
              </span>
              <span className="text-[11px] font-medium text-sky-300/90 font-mono-tabular block mt-0.5 truncate">
                {schoolProfile?.schoolCode ? `${schoolProfile.schoolCode} · ` : ''}
                e-Koku Pro 2026
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navigasi Utama">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Role & Source Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Mod Aktif</span>
              <span
                className={`font-semibold ${
                  isGuruMode ? 'text-sky-300' : 'text-emerald-300'
                }`}
              >
                {isGuruMode ? 'Guru Penasihat' : 'GPK / SU Koku'}
              </span>
            </div>

            {isGuruMode ? (
              <button
                type="button"
                onClick={() =>
                  handleOpenPinModal(adminAuthStatus.configured ? 'login' : 'setup')
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-sky-600/20 hover:bg-sky-600/30 border border-sky-400/30 rounded-lg transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-sky-300" />
                <span>
                  {adminAuthStatus.configured
                    ? 'Buka Mod GPK (PIN)'
                    : 'Tetapkan PIN GPK'}
                </span>
              </button>
            ) : (
              <div className="space-y-1.5">
                {!adminAuthStatus.configured && (
                  <button
                    type="button"
                    onClick={() => handleOpenPinModal('setup')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 rounded-lg transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Tetapkan PIN &amp; Kunci</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLockToGuru}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {adminAuthStatus.configured
                      ? 'Kunci ke Mod Guru'
                      : 'Tukar ke Mod Guru'}
                  </span>
                </button>
              </div>
            )}
          </div>
          <div className="text-xs text-slate-400 flex items-center justify-between">
            <span>Sumber Data</span>
            <span className="font-semibold text-slate-200">
              {backendMode === 'gas' ? 'Awan GAS' : 'Pelayan Tempatan'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 bg-[#0B1528] text-slate-100 border-r border-slate-800 flex flex-col z-10">
            <div className="px-4 py-4 flex items-center justify-between gap-2 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <SchoolCrestLogo
                    src={schoolProfile?.schoolLogo}
                    alt="Logo Sekolah"
                    className="w-8 h-8"
                  />
                  <Ts25BadgeLogo
                    src={schoolProfile?.ts25Logo}
                    alt="Logo TS25"
                    className="w-8 h-8"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-bold leading-snug text-white font-display line-clamp-2 block">
                    {schoolProfile?.schoolName || 'Sistem e-Koku Pro'}
                  </span>
                  <span className="text-[11px] text-sky-300/90 font-mono-tabular block mt-0.5 truncate">
                    {schoolProfile?.schoolCode || 'e-Koku Pro 2026'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavigate(item.key)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Mod Aktif</span>
                <span
                  className={`font-semibold ${
                    isGuruMode ? 'text-sky-300' : 'text-emerald-300'
                  }`}
                >
                  {isGuruMode ? 'Guru Penasihat' : 'GPK / SU Koku'}
                </span>
              </div>
              {isGuruMode ? (
                <button
                  type="button"
                  onClick={() =>
                    handleOpenPinModal(adminAuthStatus.configured ? 'login' : 'setup')
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-sky-600/20 hover:bg-sky-600/30 border border-sky-400/30 rounded-lg cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-sky-300" />
                  <span>
                    {adminAuthStatus.configured
                      ? 'Buka Mod GPK (PIN)'
                      : 'Tetapkan PIN GPK'}
                  </span>
                </button>
              ) : (
                <div className="space-y-1.5">
                  {!adminAuthStatus.configured && (
                    <button
                      type="button"
                      onClick={() => handleOpenPinModal('setup')}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 rounded-lg cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Tetapkan PIN &amp; Kunci</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLockToGuru}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {adminAuthStatus.configured
                        ? 'Kunci ke Mod Guru'
                        : 'Tukar ke Mod Guru'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 print:pl-0 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, max 2 clean actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 hidden sm:inline">e-Koku Pro 2026</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadData(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segerak Data</span>
            </button>
          </div>
        </header>

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-8 print:p-0 print:max-w-none max-w-7xl w-full mx-auto">
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <p className="text-sm font-medium text-red-800">{error}</p>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {!isGuruMode && (
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Buka Tetapan &amp; GAS
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => loadData(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-red-800 bg-white border border-red-200 rounded-lg hover:bg-red-100/50 cursor-pointer whitespace-nowrap"
                >
                  Cuba Semula
                </button>
              </div>
            </div>
          )}

          {!error && isStaticFallbackMode() && activeTab !== 'settings' && !isGuruMode && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <p className="text-xs sm:text-sm font-medium text-amber-900">
                Aplikasi berjalan dalam mod pelayar statik. Untuk perkongsian data ramai guru serentak, sambungkan Google Sheets &amp; Apps Script di menu <strong>Tetapan &amp; GAS</strong>.
              </p>
              <button
                type="button"
                onClick={() => handleNavigate('settings')}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-amber-300 rounded-lg hover:bg-amber-100/50 self-start sm:self-auto cursor-pointer whitespace-nowrap shrink-0"
              >
                Sambung Google Sheets
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-16 bg-slate-200/70 rounded-xl w-2/3" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-xl" />
            </div>
          ) : data ? (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  data={data}
                  onNavigate={handleNavigate}
                  onSelectReport={handleOpenReport}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  reports={data.reports}
                  ahli={data.ahli}
                  kehadiran={data.kehadiran}
                  units={effectiveUnits}
                  schoolProfile={data.schoolProfile}
                  role={role}
                  selectedReport={selectedReport}
                  onSelectReport={setSelectedReport}
                  showNewModal={showNewReportModal}
                  onSetShowNewModal={setShowNewReportModal}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'students' && (
                <StudentDataView
                  ahli={data.ahli}
                  units={effectiveUnits}
                  schoolProfile={data.schoolProfile}
                  registrationSettings={data.registrationSettings}
                  role={role}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'attendance' && (
                <AttendancePajskView
                  ahli={data.ahli}
                  kehadiran={data.kehadiran}
                  units={effectiveUnits}
                  schoolProfile={data.schoolProfile}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'parent-check' && (
                <ParentCheckView
                  ahli={data.ahli}
                  kehadiran={data.kehadiran}
                  units={effectiveUnits}
                  schoolProfile={data.schoolProfile}
                  registrationSettings={data.registrationSettings}
                  isParentPortal={false}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'takwim' && (
                <TakwimView
                  takwim={data.takwim}
                  takwimSukan={data.takwimSukan}
                  schoolProfile={data.schoolProfile}
                  reports={data.reports}
                  onRefresh={scheduleBackgroundRefresh}
                  onOpenReportById={handleOpenReportById}
                />
              )}

              {activeTab === 'silibus' && (
                <SilibusCartaView
                  silibus={data.silibus}
                  carta={data.carta}
                  unitDocuments={data.unitDocuments}
                  units={effectiveUnits}
                  ahli={data.ahli}
                  schoolProfile={data.schoolProfile}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'borang' && (
                <BorangView
                  borang={data.borang}
                  role={role}
                  onRefresh={scheduleBackgroundRefresh}
                />
              )}

              {activeTab === 'settings' && !isGuruMode && (
                <SettingsGasView
                  schoolProfile={data.schoolProfile}
                  units={effectiveUnits}
                  adminAuthStatus={adminAuthStatus}
                  onAdminAuthChanged={setAdminAuthStatus}
                  onConfigUpdated={() => loadData(false)}
                />
              )}
            </>
          ) : activeTab === 'settings' && !isGuruMode ? (
            <SettingsGasView
              schoolProfile={undefined}
              units={[]}
              adminAuthStatus={adminAuthStatus}
              onAdminAuthChanged={setAdminAuthStatus}
              onConfigUpdated={() => loadData(false)}
            />
          ) : null}
        </main>
      </div>

      <AdminPinModal
        open={pinModalOpen}
        mode={pinModalMode}
        onClose={() => setPinModalOpen(false)}
        onSuccess={handlePinSuccess}
      />
    </div>
  );
}
