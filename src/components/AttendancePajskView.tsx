import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  CheckCircle2,
  Download,
  FileText,
  Network,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Save,
  X,
} from 'lucide-react';
import {
  AhliJawatan,
  JAWATAN_PAJSK,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  MINGGU_OPTIONS,
  RekodKehadiran,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import { postEkokuAction } from '../services/ekokuApi';
import {
  findUnitKategori,
  isPendingUnit,
  normalizeKelasDisplay,
  normalizeKelasKey,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
} from '../utils/unitCatalog';
import { PrintReportHeader } from './PrintReportHeader';
import { UnitOrgChartModal } from './UnitOrgChartModal';
import { AjkCommitteePrintModal } from './AjkCommitteePrintModal';

interface AttendancePajskViewProps {
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  onRefresh: () => Promise<void>;
}

const ALIRAN_LIST = ['Tahun 4', 'Tahun 5', 'Tahun 6'] as const;

type AttendanceSortOption =
  | 'nama-asc'
  | 'nama-desc'
  | 'kelas-asc'
  | 'aliran-asc'
  | 'jawatan-desc'
  | 'status-hadir';

function parseWeekOrder(weekStr: string): number {
  const m = String(weekStr || '').match(/(\d+)/);
  return m ? Number(m[1]) : 999;
}

const AJK_TERTINGGI_ORDER = [
  'pengerusi',
  'naib pengerusi',
  'setiausaha',
  'bendahari',
  'penolong setiausaha',
  'penolong bendahari',
  'ajk',
] as const;

function getAjkRank(jawatanRaw?: string | null): number {
  const norm = String(jawatanRaw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!norm || norm === '-' || norm === 'ahli aktif' || norm === 'ahli biasa') return -1;
  const exactIdx = AJK_TERTINGGI_ORDER.indexOf(
    norm as (typeof AJK_TERTINGGI_ORDER)[number]
  );
  if (exactIdx !== -1) return exactIdx;
  if (norm.includes('naib pengerusi') || norm.includes('timbalan pengerusi')) return 1;
  if (norm.includes('pengerusi')) return 0;
  if (norm.includes('penolong setiausaha') || norm.includes('pen. setiausaha')) return 4;
  if (norm.includes('setiausaha')) return 2;
  if (norm.includes('penolong bendahari') || norm.includes('pen. bendahari')) return 5;
  if (norm.includes('bendahari')) return 3;
  if (norm.includes('ajk') || norm.includes('ahli jawatankuasa')) return 6;
  return -1;
}

function isAjkTertinggi(jawatanRaw?: string | null): boolean {
  return getAjkRank(jawatanRaw) !== -1;
}

export const AttendancePajskView: React.FC<AttendancePajskViewProps> = ({
  ahli,
  kehadiran,
  units,
  schoolProfile,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'attendance' | 'members'>('attendance');
  const [selectedMainUnit, setSelectedMainUnit] = useState<'Semua' | KategoriUnit>('Semua');
  const [selectedUnit, setSelectedUnit] = useState<string>('Semua');
  const [selectedWeek, setSelectedWeek] = useState('Minggu 1');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [aliranFilter, setAliranFilter] = useState<string>('Semua');
  const [kelasFilter, setKelasFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<AttendanceSortOption>('nama-asc');
  const [absentIds, setAbsentIds] = useState<string[]>([]);
  const [savingAtt, setSavingAtt] = useState(false);
  const [savingProgress, setSavingProgress] = useState('');
  const [attMessage, setAttMessage] = useState('');
  const [attError, setAttError] = useState('');
  const [confirmResetAtt, setConfirmResetAtt] = useState<
    | { kind: 'single'; unit: string; week: string; date?: string }
    | { kind: 'all' }
    | null
  >(null);
  const [resettingAtt, setResettingAtt] = useState(false);

  // Member modal & delete state
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [editingOriginalUnit, setEditingOriginalUnit] = useState<string | null>(null);
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [tahun, setTahun] = useState('Tahun 4');
  const [kelas, setKelas] = useState('4 Bestari');
  const [jantina, setJantina] = useState<'L' | 'P'>('L');
  const [memberKategori, setMemberKategori] = useState<KategoriUnit>('Unit Beruniform');
  const [memberUnit, setMemberUnit] = useState(units[0]?.name || '');
  const [jawatan, setJawatan] = useState('Ahli Aktif');
  const [savingMember, setSavingMember] = useState(false);
  const [memberError, setMemberError] = useState('');
  const [confirmDeleteMember, setConfirmDeleteMember] = useState<AhliJawatan | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [membersViewMode, setMembersViewMode] = useState<'all' | 'ajk'>('all');
  const [printMembersScope, setPrintMembersScope] = useState<'active' | 'ajk'>('active');
  const [showOrgChartModal, setShowOrgChartModal] = useState(false);
  const [showAjkFormModal, setShowAjkFormModal] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintMembersScope('active');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const filteredSubUnits = useMemo(() => {
    if (selectedMainUnit === 'Semua') return units;
    return units.filter((u) => u.type === selectedMainUnit);
  }, [units, selectedMainUnit]);

  function handleMainUnitChange(nextMain: 'Semua' | KategoriUnit) {
    setSelectedMainUnit(nextMain);
    if (nextMain !== 'Semua' && selectedUnit !== 'Semua') {
      const unitMeta = units.find(
        (u) => normalizeUnitKey(u.name) === normalizeUnitKey(selectedUnit)
      );
      if (unitMeta?.type !== nextMain) {
        setSelectedUnit('Semua');
      }
    }
    setKelasFilter('Semua');
  }

  function handleSubUnitChange(nextSub: string) {
    setSelectedUnit(nextSub);
    setKelasFilter('Semua');
  }

  useEffect(() => {
    if (
      selectedUnit !== 'Semua' &&
      !filteredSubUnits.some((u) => normalizeUnitKey(u.name) === normalizeUnitKey(selectedUnit))
    ) {
      setSelectedUnit('Semua');
    }
  }, [filteredSubUnits, selectedUnit]);

  const canMarkAttendance = selectedUnit !== 'Semua' || selectedMainUnit !== 'Semua';
  const isMainUnitMarkingMode = selectedUnit === 'Semua' && selectedMainUnit !== 'Semua';
  const isClassScopedSave = kelasFilter !== 'Semua' || aliranFilter !== 'Semua';

  const makePairKey = (unitName: string, rawId: string) =>
    `${normalizeUnitKey(unitName)}||${normalizeStudentIc(rawId).toLowerCase()}`;

  const allowedUnitNames = useMemo(() => {
    if (selectedUnit !== 'Semua') return new Set([normalizeUnitKey(selectedUnit)]);
    if (selectedMainUnit !== 'Semua') {
      return new Set(
        units
          .filter((u) => u.type === selectedMainUnit)
          .map((u) => normalizeUnitKey(u.name))
      );
    }
    return null;
  }, [units, selectedMainUnit, selectedUnit]);

  // Deduplicate ahli identically to Data Murid & recover stripped leading zeroes on 11-digit ICs
  const dedupedAhli = useMemo<AhliJawatan[]>(() => {
    const zeroPrefixedTwelve = new Set<string>();
    for (const row of ahli) {
      const cand = normalizeStudentIc(row.noIc || row.studentId);
      if (/^0\d{11}$/.test(cand)) zeroPrefixedTwelve.add(cand);
    }

    const map = new Map<string, AhliJawatan>();
    for (const row of ahli) {
      const cleanNoIc = normalizeStudentIc(row.noIc);
      const cleanSid = normalizeStudentIc(row.studentId);
      let sid = cleanNoIc || cleanSid;
      if (/^\d{11}$/.test(sid) && zeroPrefixedTwelve.has(`0${sid}`)) {
        sid = `0${sid}`;
      }
      const normTahun = normalizeTahunLabel(row.tahun, row.kelas);
      if (!sid && row.name) {
        sid = `nonic_${row.name.trim().toLowerCase()}_${normTahun.toLowerCase()}_${(row.kelas || '').trim().toLowerCase()}`;
      }
      const unitClean = String(row.unit || '').trim().replace(/\s+/g, ' ');
      if (!sid || !unitClean || isPendingUnit(unitClean)) continue;

      const key = `${sid.toLowerCase()}||${normalizeUnitKey(unitClean)}`;
      const rawJ = String(row.jawatan || '').trim();
      const normalizedRow: AhliJawatan = {
        ...row,
        studentId: sid,
        noIc: cleanNoIc || cleanSid ? sid : row.noIc,
        tahun: normTahun,
        unit: unitClean,
        jawatan: !rawJ || rawJ === '-' ? 'Ahli Aktif' : rawJ,
        skorJawatan: !rawJ || rawJ === '-' ? 4 : Number(row.skorJawatan || 4),
      };

      const prev = map.get(key);
      if (!prev) {
        map.set(key, normalizedRow);
      } else {
        const useNextJawatan =
          normalizedRow.skorJawatan > prev.skorJawatan ||
          (normalizedRow.skorJawatan === prev.skorJawatan &&
            Boolean(normalizedRow.jawatan) &&
            normalizedRow.jawatan !== 'Ahli Biasa' &&
            normalizedRow.jawatan !== 'Ahli Aktif');
        map.set(key, {
          ...prev,
          ...normalizedRow,
          jawatan: useNextJawatan ? normalizedRow.jawatan : prev.jawatan,
          skorJawatan: Math.max(normalizedRow.skorJawatan, prev.skorJawatan),
          jantina: normalizedRow.jantina || prev.jantina,
          kategori: normalizedRow.kategori || prev.kategori,
        });
      }
    }
    return Array.from(map.values());
  }, [ahli]);

  const unitMembers = useMemo(() => {
    if (selectedUnit !== 'Semua') {
      const targetKey = normalizeUnitKey(selectedUnit);
      return dedupedAhli.filter((a) => normalizeUnitKey(a.unit) === targetKey);
    }
    if (selectedMainUnit !== 'Semua') {
      return dedupedAhli.filter(
        (a) =>
          (allowedUnitNames && allowedUnitNames.has(normalizeUnitKey(a.unit))) ||
          findUnitKategori(a.unit, units, a.kategori) === selectedMainUnit
      );
    }
    return dedupedAhli;
  }, [dedupedAhli, units, selectedMainUnit, selectedUnit, allowedUnitNames]);

  const visibleLogs = useMemo(() => {
    const base =
      selectedUnit !== 'Semua'
        ? kehadiran.filter((k) => normalizeUnitKey(k.unit) === normalizeUnitKey(selectedUnit))
        : selectedMainUnit !== 'Semua'
          ? kehadiran.filter(
              (k) =>
                (allowedUnitNames && allowedUnitNames.has(normalizeUnitKey(k.unit))) ||
                findUnitKategori(k.unit, units) === selectedMainUnit
            )
          : kehadiran;

    return [...base].sort((a, b) => {
      const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      const weekDiff = parseWeekOrder(b.week) - parseWeekOrder(a.week);
      if (weekDiff !== 0) return weekDiff;
      return a.unit.localeCompare(b.unit, 'ms', { sensitivity: 'base' });
    });
  }, [kehadiran, units, selectedMainUnit, selectedUnit, allowedUnitNames]);

  const availableAliran = useMemo(() => {
    const set = new Set<string>(ALIRAN_LIST);
    for (const m of unitMembers) {
      const lbl = normalizeTahunLabel(m.tahun, m.kelas);
      if (lbl.trim()) set.add(lbl.trim());
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, 'ms', { numeric: true, sensitivity: 'base' })
    );
  }, [unitMembers]);

  const availableClasses = useMemo(() => {
    const classMap = new Map<string, string>();
    for (const m of unitMembers) {
      if (aliranFilter !== 'Semua' && normalizeTahunLabel(m.tahun, m.kelas) !== aliranFilter) {
        continue;
      }
      const display = normalizeKelasDisplay(m.kelas);
      const key = normalizeKelasKey(display);
      if (key && !classMap.has(key)) {
        classMap.set(key, display);
      }
    }
    return Array.from(classMap.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [unitMembers, aliranFilter]);

  useEffect(() => {
    if (
      kelasFilter !== 'Semua' &&
      !availableClasses.some((k) => normalizeKelasKey(k) === normalizeKelasKey(kelasFilter))
    ) {
      setKelasFilter('Semua');
    }
  }, [availableClasses, kelasFilter]);

  const absentKeySet = useMemo(
    () => new Set(absentIds.filter(Boolean)),
    [absentIds]
  );

  const isMemberAbsent = (m: AhliJawatan) =>
    canMarkAttendance && absentKeySet.has(makePairKey(m.unit, m.noIc || m.studentId));

  const visibleMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qCompact = q.replace(/[-\s]/g, '');
    const targetKelasKey = normalizeKelasKey(kelasFilter);
    const filtered = unitMembers.filter((m) => {
      const matchAliran =
        aliranFilter === 'Semua' || normalizeTahunLabel(m.tahun, m.kelas) === aliranFilter;
      const matchKelas =
        kelasFilter === 'Semua' || normalizeKelasKey(m.kelas) === targetKelasKey;
      const matchSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.studentId.toLowerCase().includes(q) ||
        (m.noIc || '').toLowerCase().includes(q) ||
        (Boolean(qCompact) &&
          (normalizeStudentIc(m.studentId).toLowerCase().includes(qCompact) ||
            normalizeStudentIc(m.noIc).toLowerCase().includes(qCompact))) ||
        m.kelas.toLowerCase().includes(q) ||
        m.tahun.toLowerCase().includes(q) ||
        m.unit.toLowerCase().includes(q) ||
        m.jawatan.toLowerCase().includes(q);
      return matchAliran && matchKelas && matchSearch;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'nama-desc') {
        return b.name.localeCompare(a.name, 'ms', { sensitivity: 'base' });
      }
      if (sortBy === 'kelas-asc') {
        const kelasCmp = normalizeKelasDisplay(a.kelas).localeCompare(
          normalizeKelasDisplay(b.kelas),
          'ms',
          { numeric: true, sensitivity: 'base' }
        );
        if (kelasCmp !== 0) return kelasCmp;
        return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
      }
      if (sortBy === 'aliran-asc') {
        const aliranCmp = normalizeTahunLabel(a.tahun, a.kelas).localeCompare(
          normalizeTahunLabel(b.tahun, b.kelas),
          'ms',
          { numeric: true, sensitivity: 'base' }
        );
        if (aliranCmp !== 0) return aliranCmp;
        const kelasCmp = normalizeKelasDisplay(a.kelas).localeCompare(
          normalizeKelasDisplay(b.kelas),
          'ms',
          { numeric: true, sensitivity: 'base' }
        );
        if (kelasCmp !== 0) return kelasCmp;
        return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
      }
      if (sortBy === 'jawatan-desc') {
        const skorDiff = (b.skorJawatan || 0) - (a.skorJawatan || 0);
        if (skorDiff !== 0) return skorDiff;
        return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
      }
      if (sortBy === 'status-hadir' && canMarkAttendance) {
        const aAbs = isMemberAbsent(a) ? 0 : 1;
        const bAbs = isMemberAbsent(b) ? 0 : 1;
        if (aAbs !== bAbs) return aAbs - bAbs;
      }
      const nameCmp = a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
      if (nameCmp !== 0) return nameCmp;
      return a.unit.localeCompare(b.unit, 'ms', { sensitivity: 'base' });
    });
  }, [unitMembers, aliranFilter, kelasFilter, searchQuery, sortBy, canMarkAttendance, absentKeySet]);

  const uniqueUnitStudentsCount = useMemo(() => {
    const ids = new Set<string>();
    for (const m of unitMembers) {
      const sid = normalizeStudentIc(m.noIc || m.studentId).toLowerCase();
      if (sid) ids.add(sid);
    }
    return ids.size;
  }, [unitMembers]);

  const ajkMembers = useMemo(() => {
    const categoryOrder = new Map<KategoriUnit, number>(
      KATEGORI_UNIT_LIST.map((cat, idx) => [cat, idx])
    );
    return visibleMembers
      .filter((m) => isAjkTertinggi(m.jawatan))
      .sort((a, b) => {
        const catA = categoryOrder.get(findUnitKategori(a.unit, units, a.kategori)) ?? 99;
        const catB = categoryOrder.get(findUnitKategori(b.unit, units, b.kategori)) ?? 99;
        if (catA !== catB) return catA - catB;
        const unitCmp = a.unit.localeCompare(b.unit, 'ms', { sensitivity: 'base' });
        if (unitCmp !== 0) return unitCmp;
        const rankDiff = getAjkRank(a.jawatan) - getAjkRank(b.jawatan);
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
      });
  }, [visibleMembers, units]);

  const displayedMembers = useMemo(() => {
    if (subTab === 'members' && (printMembersScope === 'ajk' || membersViewMode === 'ajk')) {
      return ajkMembers;
    }
    return visibleMembers;
  }, [subTab, printMembersScope, membersViewMode, ajkMembers, visibleMembers]);

  const isPrintingAjkList = printMembersScope === 'ajk' || membersViewMode === 'ajk';

  const uniqueVisibleStudentsCount = useMemo(() => {
    const ids = new Set<string>();
    for (const m of displayedMembers) {
      const sid = normalizeStudentIc(m.noIc || m.studentId).toLowerCase();
      if (sid) ids.add(sid);
    }
    return ids.size;
  }, [displayedMembers]);

  function handleExportAjkExcel() {
    if (ajkMembers.length === 0) return;

    const detailRows = ajkMembers.map((m, idx) => {
      const stats = getStudentAttendanceStats(m);
      const kategori = findUnitKategori(m.unit, units, m.kategori);
      return {
        'Bil.': idx + 1,
        'ID Murid (No. IC)': m.noIc || m.studentId,
        'Nama Penuh Murid': m.name,
        Jantina: resolveJantina(m.name, m.jantina),
        Aliran: m.tahun,
        Kelas: m.kelas,
        'Kategori Unit': kategori,
        'Unit Kokurikulum': m.unit,
        'Jawatan Unit': m.jawatan,
        'Skor PAJSK': `${m.skorJawatan} / 10`,
        Kehadiran: `${stats.attended} / ${stats.totalSessions}`,
      };
    });

    // Build unit summary sheet
    const summaryMap = new Map<
      string,
      {
        kategori: string;
        unit: string;
        pengerusi: number;
        naibPengerusi: number;
        setiausaha: number;
        bendahari: number;
        penSetiausaha: number;
        penBendahari: number;
        ajk: number;
        jumlah: number;
      }
    >();

    for (const m of ajkMembers) {
      const kategori = findUnitKategori(m.unit, units, m.kategori);
      const key = `${kategori}||${normalizeUnitKey(m.unit)}`;
      const entry = summaryMap.get(key) || {
        kategori,
        unit: m.unit,
        pengerusi: 0,
        naibPengerusi: 0,
        setiausaha: 0,
        bendahari: 0,
        penSetiausaha: 0,
        penBendahari: 0,
        ajk: 0,
        jumlah: 0,
      };
      const rank = getAjkRank(m.jawatan);
      if (rank === 0) entry.pengerusi++;
      else if (rank === 1) entry.naibPengerusi++;
      else if (rank === 2) entry.setiausaha++;
      else if (rank === 3) entry.bendahari++;
      else if (rank === 4) entry.penSetiausaha++;
      else if (rank === 5) entry.penBendahari++;
      else if (rank === 6) entry.ajk++;
      entry.jumlah++;
      summaryMap.set(key, entry);
    }

    const summaryRows = Array.from(summaryMap.values()).map((s, idx) => ({
      'Bil.': idx + 1,
      'Kategori Unit': s.kategori,
      'Unit Kokurikulum': s.unit,
      Pengerusi: s.pengerusi,
      'Naib Pengerusi': s.naibPengerusi,
      Setiausaha: s.setiausaha,
      Bendahari: s.bendahari,
      'Pen. Setiausaha': s.penSetiausaha,
      'Pen. Bendahari': s.penBendahari,
      AJK: s.ajk,
      'Jumlah AJK Tertinggi': s.jumlah,
    }));

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsDetail['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 32 },
      { wch: 8 },
      { wch: 10 },
      { wch: 14 },
      { wch: 20 },
      { wch: 26 },
      { wch: 22 },
      { wch: 12 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Senarai AJK Tertinggi');

    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [
      { wch: 6 },
      { wch: 20 },
      { wch: 28 },
      { wch: 11 },
      { wch: 15 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 8 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Unit');

    const dateStamp = new Date().toISOString().slice(0, 10);
    const scopeSlug =
      selectedUnit !== 'Semua'
        ? selectedUnit.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')
        : selectedMainUnit !== 'Semua'
          ? selectedMainUnit.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')
          : 'Semua_Unit';
    XLSX.writeFile(wb, `AJK_Tertinggi_${scopeSlug}_${dateStamp}.xlsx`);
  }

  function handlePrintAjkTertinggi() {
    setPrintMembersScope('ajk');
    window.setTimeout(() => {
      window.print();
    }, 60);
  }

  const filteredAbsentCount = useMemo(() => {
    if (!canMarkAttendance) return 0;
    return visibleMembers.filter((m) => isMemberAbsent(m)).length;
  }, [visibleMembers, absentKeySet, canMarkAttendance]);

  const filteredHadirCount = Math.max(0, visibleMembers.length - filteredAbsentCount);

  const hasActiveFilter =
    selectedMainUnit !== 'Semua' ||
    selectedUnit !== 'Semua' ||
    aliranFilter !== 'Semua' ||
    kelasFilter !== 'Semua' ||
    Boolean(searchQuery.trim());

  function handleResetFilters() {
    setSelectedMainUnit('Semua');
    setSelectedUnit('Semua');
    setAliranFilter('Semua');
    setKelasFilter('Semua');
    setSearchQuery('');
  }

  // Per-stream stats for Tahun 4, Tahun 5, Tahun 6
  const streamStats = useMemo(() => {
    return ALIRAN_LIST.map((stream) => {
      const list = unitMembers.filter(
        (m) => normalizeTahunLabel(m.tahun, m.kelas) === stream
      );
      const total = list.length;
      const absent = canMarkAttendance
        ? list.filter((m) => isMemberAbsent(m)).length
        : 0;
      const hadir = Math.max(0, total - absent);
      return { stream, total, hadir, members: list };
    });
  }, [unitMembers, absentKeySet, canMarkAttendance]);

  // Clear status banners only when user switches main/sub unit or week
  useEffect(() => {
    setAttMessage('');
    setAttError('');
  }, [selectedMainUnit, selectedUnit, selectedWeek]);

  // Sync existing attendance logs whenever main/sub unit, week, or saved logs update
  useEffect(() => {
    if (!canMarkAttendance) {
      setAbsentIds([]);
      return;
    }
    const targetWeekKey = selectedWeek.trim().toLowerCase();
    if (selectedUnit !== 'Semua') {
      const targetUnitKey = normalizeUnitKey(selectedUnit);
      const existing = kehadiran.find(
        (k) =>
          normalizeUnitKey(k.unit) === targetUnitKey &&
          String(k.week || '').trim().toLowerCase() === targetWeekKey
      );
      if (existing) {
        setAbsentIds(
          (existing.absentIds || [])
            .map((id) => makePairKey(selectedUnit, id))
            .filter((k) => !k.endsWith('||'))
        );
        if (existing.date) setMeetingDate(existing.date);
      } else {
        setAbsentIds([]);
      }
      return;
    }

    // Main unit mode: aggregate absent pairs across all Sub Units under selectedMainUnit
    const nextKeys: string[] = [];
    let latestDate = '';
    for (const k of kehadiran) {
      if (String(k.week || '').trim().toLowerCase() !== targetWeekKey) continue;
      const inMain =
        (allowedUnitNames && allowedUnitNames.has(normalizeUnitKey(k.unit))) ||
        findUnitKategori(k.unit, units) === selectedMainUnit;
      if (!inMain) continue;
      if (k.date && k.date > latestDate) latestDate = k.date;
      for (const id of k.absentIds || []) {
        const pair = makePairKey(k.unit, id);
        if (!pair.endsWith('||')) nextKeys.push(pair);
      }
    }
    setAbsentIds(Array.from(new Set(nextKeys)));
    if (latestDate) setMeetingDate(latestDate);
  }, [canMarkAttendance, selectedMainUnit, selectedUnit, selectedWeek, kehadiran, allowedUnitNames, units]);

  function toggleAbsent(member: AhliJawatan) {
    if (!canMarkAttendance) return;
    const rawId = member.noIc || member.studentId;
    const normIc = normalizeStudentIc(rawId).toLowerCase();
    if (!normIc) return;
    const pairKey = makePairKey(member.unit, rawId);
    setAbsentIds((prev) =>
      prev.includes(pairKey)
        ? prev.filter((item) => item !== pairKey)
        : [...prev, pairKey]
    );
  }

  const totalAhli = unitMembers.length;
  const totalAbsent = canMarkAttendance
    ? unitMembers.filter((m) => isMemberAbsent(m)).length
    : 0;
  const totalHadir = Math.max(0, totalAhli - totalAbsent);

  const scopeTargetLabel =
    selectedUnit !== 'Semua' ? selectedUnit : selectedMainUnit;

  const classScopeSuffix =
    kelasFilter !== 'Semua'
      ? `Kelas ${kelasFilter}`
      : aliranFilter !== 'Semua'
        ? aliranFilter
        : '';

  // Members in active save scope (ignores searchQuery so searching doesn't wipe unmarked students)
  const saveScopeMembers = useMemo(() => {
    const targetKelasKey = normalizeKelasKey(kelasFilter);
    return unitMembers.filter((m) => {
      const matchAliran =
        aliranFilter === 'Semua' || normalizeTahunLabel(m.tahun, m.kelas) === aliranFilter;
      const matchKelas =
        kelasFilter === 'Semua' || normalizeKelasKey(m.kelas) === targetKelasKey;
      return matchAliran && matchKelas;
    });
  }, [unitMembers, aliranFilter, kelasFilter]);

  async function handleSaveAttendance() {
    if (!canMarkAttendance || saveScopeMembers.length === 0) return;
    setSavingAtt(true);
    setSavingProgress('');
    setAttMessage('');
    setAttError('');
    try {
      const targetWeekKey = selectedWeek.trim().toLowerCase();
      // Group affected Sub Units from active save scope (supports both single Sub Unit & Main Unit + Class mode)
      const affectedUnitMap = new Map<string, { unitName: string; scopeMembers: AhliJawatan[] }>();
      for (const m of saveScopeMembers) {
        const uk = normalizeUnitKey(m.unit);
        const existingGroup = affectedUnitMap.get(uk);
        if (existingGroup) {
          existingGroup.scopeMembers.push(m);
        } else {
          affectedUnitMap.set(uk, { unitName: m.unit, scopeMembers: [m] });
        }
      }

      const groups = Array.from(affectedUnitMap.entries());
      let savedTotalAhli = 0;
      let savedTotalHadir = 0;

      for (let i = 0; i < groups.length; i++) {
        const [uk, group] = groups[i];
        if (groups.length > 1) {
          setSavingProgress(`Menyimpan ${i + 1}/${groups.length}...`);
        }

        const fullUnitMembers = dedupedAhli.filter((m) => normalizeUnitKey(m.unit) === uk);
        const existingLog = kehadiran.find(
          (k) =>
            normalizeUnitKey(k.unit) === uk &&
            String(k.week || '').trim().toLowerCase() === targetWeekKey
        );

        // Preserve absent status of students OUTSIDE the active class/stream filter
        const nextAbsentIcSet = new Set<string>();
        if (isClassScopedSave && existingLog) {
          for (const oldId of existingLog.absentIds || []) {
            const norm = normalizeStudentIc(oldId).toLowerCase();
            if (norm) nextAbsentIcSet.add(norm);
          }
        }

        for (const m of group.scopeMembers) {
          const icNorm = normalizeStudentIc(m.noIc || m.studentId).toLowerCase();
          if (!icNorm) continue;
          if (absentKeySet.has(makePairKey(m.unit, m.noIc || m.studentId))) {
            nextAbsentIcSet.add(icNorm);
          } else {
            nextAbsentIcSet.delete(icNorm);
          }
        }

        const absentMembers = fullUnitMembers.filter((m) =>
          nextAbsentIcSet.has(normalizeStudentIc(m.noIc || m.studentId).toLowerCase())
        );
        const uTotalAhli = fullUnitMembers.length;
        const uTotalHadir = Math.max(0, uTotalAhli - absentMembers.length);

        const scopeAbsentCount = group.scopeMembers.filter((m) =>
          nextAbsentIcSet.has(normalizeStudentIc(m.noIc || m.studentId).toLowerCase())
        ).length;
        savedTotalAhli += group.scopeMembers.length;
        savedTotalHadir += Math.max(0, group.scopeMembers.length - scopeAbsentCount);

        await postEkokuAction('SAVE_ATTENDANCE', {
          unit: group.unitName,
          week: selectedWeek,
          date: meetingDate,
          totalAhli: uTotalAhli,
          totalHadir: uTotalHadir,
          absentIds: absentMembers.map((m) => normalizeStudentIc(m.noIc || m.studentId)),
          absentNames: absentMembers.map((m) => m.name),
        });
      }

      await onRefresh();
      const scopeDesc = classScopeSuffix
        ? `${scopeTargetLabel} · ${classScopeSuffix}`
        : scopeTargetLabel;
      if (isMainUnitMarkingMode) {
        setAttMessage(
          `Rekod kehadiran ${scopeDesc} (${selectedWeek}) berjaya disimpan ke ${groups.length} sub unit: ${savedTotalHadir}/${savedTotalAhli} hadir${
            isClassScopedSave ? ' (rekod kelas lain dikekalkan).' : '.'
          }`
        );
      } else {
        setAttMessage(
          `Rekod kehadiran ${scopeDesc} (${selectedWeek}) berjaya disimpan: ${savedTotalHadir}/${savedTotalAhli} hadir${
            isClassScopedSave
              ? ' (rekod kelas lain dalam unit ini dikekalkan).'
              : ` (${streamStats.map((s) => `${s.stream}: ${s.hadir}/${s.total}`).join(', ')}).`
          }`
        );
      }
    } catch (err) {
      setAttError(err instanceof Error ? err.message : 'Gagal menyimpan kehadiran.');
    } finally {
      setSavingAtt(false);
      setSavingProgress('');
    }
  }

  const currentSavedAttendance = useMemo(() => {
    if (selectedUnit === 'Semua') return null;
    const targetUnitKey = normalizeUnitKey(selectedUnit);
    const targetWeekKey = selectedWeek.trim().toLowerCase();
    return (
      kehadiran.find(
        (k) =>
          normalizeUnitKey(k.unit) === targetUnitKey &&
          String(k.week || '').trim().toLowerCase() === targetWeekKey
      ) || null
    );
  }, [selectedUnit, selectedWeek, kehadiran]);

  function handleToolbarResetClick() {
    if (!canMarkAttendance) return;
    setAttMessage('');
    setAttError('');
    if (selectedUnit !== 'Semua' && currentSavedAttendance) {
      setConfirmResetAtt({
        kind: 'single',
        unit: currentSavedAttendance.unit,
        week: currentSavedAttendance.week,
        date: currentSavedAttendance.date,
      });
    } else if (absentIds.length > 0) {
      setAbsentIds([]);
      setAttMessage(
        `Tanda tidak hadir bagi ${scopeTargetLabel} (${selectedWeek}) telah dikosongkan pada paparan.`
      );
    }
  }

  async function handleConfirmResetAttendance() {
    if (!confirmResetAtt) return;
    setResettingAtt(true);
    setAttMessage('');
    setAttError('');
    try {
      if (confirmResetAtt.kind === 'all') {
        const res = await postEkokuAction<{ removedCount?: number }>(
          'RESET_ATTENDANCE',
          { mode: 'all' }
        );
        await onRefresh();
        setAbsentIds([]);
        setAttMessage(
          res.message || 'Semua rekod kehadiran berjaya direset.'
        );
      } else {
        await postEkokuAction('RESET_ATTENDANCE', {
          mode: 'single',
          unit: confirmResetAtt.unit,
          week: confirmResetAtt.week,
        });
        await onRefresh();
        if (
          normalizeUnitKey(selectedUnit) === normalizeUnitKey(confirmResetAtt.unit) &&
          selectedWeek.trim().toLowerCase() === confirmResetAtt.week.trim().toLowerCase()
        ) {
          setAbsentIds([]);
        }
        setAttMessage(
          `Rekod kehadiran ${confirmResetAtt.unit} (${confirmResetAtt.week}) telah direset. Guru boleh merekod semula pada minggu/tarikh yang betul.`
        );
      }
      setConfirmResetAtt(null);
    } catch (err) {
      setAttError(
        err instanceof Error ? err.message : 'Gagal mereset rekod kehadiran.'
      );
      setConfirmResetAtt(null);
    } finally {
      setResettingAtt(false);
    }
  }

  function openEditMember(m?: AhliJawatan) {
    setMemberError('');
    if (m) {
      setEditingOriginalId(m.studentId);
      setEditingOriginalUnit(m.unit);
      setStudentId(m.noIc || m.studentId);
      setStudentName(m.name);
      setTahun(m.tahun);
      setKelas(m.kelas);
      setJantina(resolveJantina(m.name, m.jantina));
      setMemberUnit(m.unit);
      setMemberKategori(findUnitKategori(m.unit, units, m.kategori));
      setJawatan(m.jawatan);
    } else {
      const defaultUnit =
        selectedUnit !== 'Semua'
          ? selectedUnit
          : filteredSubUnits[0]?.name || '';
      setEditingOriginalId(null);
      setEditingOriginalUnit(null);
      setStudentId('');
      setStudentName('');
      setTahun('Tahun 4');
      setKelas('4 Bestari');
      setJantina('L');
      setMemberUnit(defaultUnit);
      setMemberKategori(
        selectedMainUnit !== 'Semua'
          ? selectedMainUnit
          : findUnitKategori(defaultUnit, units)
      );
      setJawatan('Ahli Aktif');
    }
    setShowMemberModal(true);
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    const cleanIc = normalizeStudentIc(studentId);
    if (!cleanIc || !studentName.trim() || !memberUnit.trim()) {
      setMemberError('Sila masukkan No. IC (ID Murid), nama penuh dan nama unit kokurikulum.');
      return;
    }
    setSavingMember(true);
    setMemberError('');
    try {
      const skorObj = JAWATAN_PAJSK.find((j) => j.label === jawatan);
      if (
        editingOriginalId &&
        normalizeStudentIc(editingOriginalId).toLowerCase() !== cleanIc.toLowerCase()
      ) {
        await postEkokuAction('DELETE_MEMBER', {
          studentId: editingOriginalId,
          unit: editingOriginalUnit || memberUnit.trim(),
        });
      }
      await postEkokuAction('SAVE_MEMBER', {
        studentId: cleanIc,
        noIc: cleanIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: memberUnit.trim(),
        kategori: memberKategori,
        jawatan,
        skorJawatan: skorObj?.skor ?? 4,
      });
      await onRefresh();
      setShowMemberModal(false);
      setEditingOriginalId(null);
      setEditingOriginalUnit(null);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Gagal menyimpan maklumat ahli.');
    } finally {
      setSavingMember(false);
    }
  }

  function getStudentAttendanceStats(student: AhliJawatan) {
    const targetUnitKey = normalizeUnitKey(student.unit);
    const unitLogs = kehadiran.filter((k) => normalizeUnitKey(k.unit) === targetUnitKey);
    const totalSessions = unitLogs.length;
    const sid = normalizeStudentIc(student.noIc || student.studentId).toLowerCase();
    const attended = unitLogs.filter(
      (k) => !k.absentIds.some((id) => normalizeStudentIc(id).toLowerCase() === sid)
    ).length;
    return { attended, totalSessions };
  }

  async function handleConfirmDeleteMember() {
    if (!confirmDeleteMember) return;
    setDeletingMember(true);
    try {
      await postEkokuAction('DELETE_MEMBER', {
        studentId: confirmDeleteMember.studentId,
        unit: confirmDeleteMember.unit,
      });
      await onRefresh();
      setConfirmDeleteMember(null);
    } finally {
      setDeletingMember(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Kehadiran Kokurikulum
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tanda kehadiran murid mengikut aliran Tahun 4, Tahun 5 dan Tahun 6 serta carian mengikut kelas.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'attendance'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kehadiran Mingguan
          </button>
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'members'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ahli & Jawatan Unit
          </button>
        </div>
      </div>

      {subTab === 'attendance' ? (
        <div className="space-y-6">
          {/* Controls Bar: Unit Utama + Sub Unit + Minggu + Tarikh + Simpan */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end no-print">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unit Utama
              </label>
              <select
                value={selectedMainUnit}
                onChange={(e) =>
                  handleMainUnitChange(e.target.value as 'Semua' | KategoriUnit)
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Unit Utama</option>
                {KATEGORI_UNIT_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sub Unit
              </label>
              <select
                value={selectedUnit}
                onChange={(e) => handleSubUnitChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Semua">Semua Sub Unit</option>
                {filteredSubUnits.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Minggu Perjumpaan
              </label>
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {MINGGU_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tarikh Perjumpaan
              </label>
              <input
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingAtt || !canMarkAttendance || saveScopeMembers.length === 0}
                onClick={handleSaveAttendance}
                title={
                  !canMarkAttendance
                    ? 'Pilih Unit Utama atau Sub Unit untuk menyimpan rekod kehadiran'
                    : isClassScopedSave
                      ? `Simpan kehadiran ${scopeTargetLabel} (${classScopeSuffix})`
                      : 'Simpan Kehadiran'
                }
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{savingAtt ? savingProgress || 'Menyimpan...' : 'Simpan'}</span>
              </button>
              <button
                type="button"
                disabled={
                  resettingAtt ||
                  !canMarkAttendance ||
                  (!currentSavedAttendance && absentIds.length === 0)
                }
                onClick={handleToolbarResetClick}
                title={
                  currentSavedAttendance
                    ? `Reset rekod kehadiran ${selectedUnit} (${selectedWeek})`
                    : absentIds.length > 0
                      ? 'Kosongkan tanda tidak hadir semasa'
                      : 'Tiada rekod atau tanda untuk direset'
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* 3-Stream Summary Strip (Tahun 4, Tahun 5, Tahun 6) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
            {streamStats.map((st) => {
              const pct = st.total > 0 ? Math.round((st.hadir / st.total) * 100) : 0;
              return (
                <button
                  key={st.stream}
                  type="button"
                  onClick={() => {
                    setAliranFilter((prev) => (prev === st.stream ? 'Semua' : st.stream));
                    setKelasFilter('Semua');
                  }}
                  className={`text-left bg-white border rounded-xl p-4 transition-colors cursor-pointer ${
                    aliranFilter === st.stream
                      ? 'border-[#0F3D5E] ring-1 ring-[#0F3D5E]'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-semibold text-slate-800">{st.stream}</span>
                    <span className="font-mono-tabular">
                      {!canMarkAttendance ? `${st.total} rekod` : `${pct}%`}
                    </span>
                  </div>
                  <div className="text-xl font-bold text-slate-900 font-mono-tabular">
                    {!canMarkAttendance
                      ? `${st.total} Ahli`
                      : `${st.hadir} / ${st.total} Hadir`}
                  </div>
                </button>
              );
            })}
          </div>

          {!canMarkAttendance && unitMembers.length > 0 && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-center gap-2 no-print">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Untuk menanda murid tidak hadir dan menyimpan rekod kehadiran mingguan, sila pilih satu <strong>Unit Utama</strong> (tanpa perlu buka Sub Unit) atau satu <strong>Sub Unit</strong> di ruangan atas. Anda juga boleh menapis mengikut <strong>Kelas</strong> untuk mengisi kehadiran lebih cepat.
              </span>
            </div>
          )}

          {isMainUnitMarkingMode && unitMembers.length > 0 && (
            <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900 flex items-center gap-2 no-print">
              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                <strong>Mod Unit Utama ({selectedMainUnit}):</strong> Anda boleh terus menanda kehadiran tanpa membuka Sub Unit
                {classScopeSuffix ? ` — tapisan aktif: ${classScopeSuffix}` : ''}. Apabila menekan <strong>Simpan</strong>, rekod akan disimpan secara automatik ke <strong>Sub Unit</strong> sebenar setiap murid
                {isClassScopedSave ? ' tanpa menjejaskan rekod kelas lain.' : '.'}
              </span>
            </div>
          )}

          {attMessage && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2 no-print">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{attMessage}</span>
            </div>
          )}

          {attError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-center gap-2 no-print">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{attError}</span>
            </div>
          )}

          {/* Exception Logging Roster by Stream */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-only-sheet">
            {/* Printable Header & GPK/Pemantau Summary (Hidden on screen, visible on print) */}
            <PrintReportHeader
              schoolProfile={schoolProfile}
              title="REKOD KEHADIRAN PERJUMPAAN KOKURIKULUM"
              subtitle={
                selectedUnit === 'Semua'
                  ? selectedMainUnit === 'Semua'
                    ? 'Semua Unit Kokurikulum'
                    : selectedMainUnit
                  : `${selectedUnit} (${selectedMainUnit !== 'Semua' ? selectedMainUnit : findUnitKategori(selectedUnit, units)})`
              }
              meta={`${selectedWeek} · Tarikh: ${meetingDate} · Aliran: ${aliranFilter} · Kelas: ${kelasFilter}`}
            />

            <div className="hidden print:block mb-4 space-y-2.5">
              <div className="grid grid-cols-4 gap-2 text-[11px]">
                {streamStats.map((st) => {
                  const pct = st.total > 0 ? Math.round((st.hadir / st.total) * 100) : 0;
                  return (
                    <div
                      key={st.stream}
                      className="border border-slate-300 rounded px-2.5 py-1.5 bg-slate-50"
                    >
                      <div className="text-[10px] font-semibold text-slate-600 uppercase">
                        {st.stream}
                      </div>
                      <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                        {!canMarkAttendance
                          ? `${st.total} Ahli`
                          : `${st.hadir} / ${st.total} (${pct}%)`}
                      </div>
                    </div>
                  );
                })}
                <div className="border border-slate-400 rounded px-2.5 py-1.5 bg-slate-100">
                  <div className="text-[10px] font-semibold text-slate-700 uppercase">
                    Jumlah Keseluruhan
                  </div>
                  <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                    {!canMarkAttendance
                      ? `${visibleMembers.length} Rekod`
                      : `${totalHadir} / ${totalAhli} (${
                          totalAhli > 0 ? Math.round((totalHadir / totalAhli) * 100) : 0
                        }%)`}
                  </div>
                </div>
              </div>
              {hasActiveFilter && (
                <div className="text-[10.5px] text-slate-700 font-mono-tabular border border-slate-200 rounded px-2.5 py-1 bg-white">
                  Paparan Tapisan Semasa: <strong>{visibleMembers.length}</strong> rekod
                  {canMarkAttendance
                    ? ` · Hadir: ${filteredHadirCount} · Tidak Hadir: ${filteredAbsentCount}`
                    : ` (${uniqueVisibleStudentsCount} murid unik)`}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Senarai Ahli —{' '}
                  {selectedUnit === 'Semua'
                    ? selectedMainUnit === 'Semua'
                      ? 'Semua Unit'
                      : selectedMainUnit
                    : selectedUnit}
                  {classScopeSuffix ? ` · ${classScopeSuffix}` : ''}{' '}
                  ({selectedWeek})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {!canMarkAttendance
                    ? 'Pilih Unit Utama atau Sub Unit untuk mula menanda kehadiran (boleh tapis mengikut kelas).'
                    : 'Semua ahli ditetapkan Hadir secara lalai. Klik butang Hadir / Tidak Hadir untuk menanda kehadiran.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama / No. IC..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg w-40 sm:w-44 focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                  {(['Semua', ...availableAliran] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => {
                        setAliranFilter(al);
                        setKelasFilter('Semua');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        aliranFilter === al
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {al}
                    </button>
                  ))}
                </div>

                <select
                  value={kelasFilter}
                  onChange={(e) => setKelasFilter(e.target.value)}
                  aria-label="Tapis mengikut kelas"
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Semua">Semua Kelas</option>
                  {availableClasses.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as AttendanceSortOption)}
                    aria-label="Susun senarai murid"
                    className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="nama-asc">Susun: Nama (A - Z)</option>
                    <option value="nama-desc">Susun: Nama (Z - A)</option>
                    <option value="kelas-asc">Susun: Kelas (A - Z)</option>
                    <option value="aliran-asc">Susun: Aliran &amp; Kelas</option>
                    <option value="jawatan-desc">Susun: Jawatan (Tertinggi)</option>
                    {canMarkAttendance && (
                      <option value="status-hadir">Susun: Tidak Hadir Dahulu</option>
                    )}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kehadiran Murid</span>
                </button>
              </div>
            </div>

            {/* Counter Bilangan Murid Selepas Ditapis */}
            <div className="px-6 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="font-semibold text-slate-900 font-mono-tabular">
                  Bilangan Dipaparkan: {visibleMembers.length} / {unitMembers.length} Ahli
                </span>
                {!canMarkAttendance ? (
                  <span className="text-slate-500 font-mono-tabular">
                    ({uniqueVisibleStudentsCount} / {uniqueUnitStudentsCount} murid unik)
                  </span>
                ) : (
                  <span className="text-slate-600 font-mono-tabular">
                    Tapisan Semasa:{' '}
                    <strong className="text-emerald-700">{filteredHadirCount} Hadir</strong> ·{' '}
                    <strong className="text-red-700">{filteredAbsentCount} Tidak Hadir</strong>
                    <span className="text-slate-400 mx-2">|</span>
                    Keseluruhan {isMainUnitMarkingMode ? selectedMainUnit : 'Unit'}:{' '}
                    <strong className="text-slate-900">
                      {totalHadir} / {totalAhli} Hadir
                    </strong>
                  </span>
                )}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-[#0F3D5E] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Set Semula Tapisan
                </button>
              )}
            </div>

            {visibleMembers.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Tiada ahli ditemui bagi tapisan yang dipilih.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <span>Set Semula Tapisan</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditMember()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Daftar Ahli Baharu</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Interactive Screen List */}
                <div className="divide-y divide-slate-100 print:hidden">
                  {visibleMembers.map((m, idx) => {
                    const isAbsent = isMemberAbsent(m);
                    return (
                      <div
                        key={`${m.studentId}-${m.unit}`}
                        onClick={() => {
                          if (canMarkAttendance) {
                            toggleAbsent(m);
                          }
                        }}
                        className={`w-full text-left px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          !canMarkAttendance
                            ? 'cursor-default hover:bg-slate-50/70'
                            : isAbsent
                              ? 'bg-red-50/60 hover:bg-red-50 cursor-pointer'
                              : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="font-mono-tabular text-xs font-semibold text-slate-400 w-7 pt-0.5 shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono-tabular mb-0.5">
                              <span>{m.noIc || m.studentId}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans font-medium text-slate-700">
                                {m.tahun}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{m.kelas}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans font-semibold text-[#0F3D5E]">
                                {m.unit}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans">{m.jawatan}</span>
                            </div>
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {m.name}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 self-end sm:self-auto">
                          {!canMarkAttendance ? (
                            <span className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg text-xs font-medium text-slate-500 bg-slate-100 border border-slate-200 min-w-[132px]">
                              Pilih Unit Utama
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-pressed={!isAbsent}
                              aria-label={`${m.name}: ${isAbsent ? 'Tidak Hadir' : 'Hadir'}. Tekan untuk tukar status kehadiran.`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleAbsent(m);
                              }}
                              className={`inline-flex items-center justify-center gap-2 min-w-[136px] px-4 py-2 rounded-lg text-xs font-semibold shadow-sm border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-1 ${
                                isAbsent
                                  ? 'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white border-red-700 focus:ring-red-500'
                                  : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white border-emerald-700 focus:ring-emerald-500'
                              }`}
                            >
                              {isAbsent ? (
                                <>
                                  <UserMinus className="w-4 h-4 shrink-0" />
                                  <span>Tidak Hadir</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-4 h-4 shrink-0" />
                                  <span>Hadir</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Structured Printable Attendance Register for GPK & Pemantau */}
                <div className="hidden print:block space-y-4">
                  <table className="w-full text-left border-collapse table-fixed text-[10.5px] leading-tight border border-slate-400">
                    <thead>
                      <tr className="bg-slate-100 text-slate-900 font-semibold border-b border-slate-400">
                        <th className="w-[5%] px-1.5 py-1.5 text-center border border-slate-300">
                          Bil.
                        </th>
                        <th className="w-[15%] px-1.5 py-1.5 border border-slate-300">
                          ID Murid (No. IC)
                        </th>
                        <th className="w-[26%] px-1.5 py-1.5 border border-slate-300">
                          Nama Penuh Murid
                        </th>
                        <th className="w-[14%] px-1.5 py-1.5 border border-slate-300">
                          Aliran &amp; Kelas
                        </th>
                        <th className="w-[17%] px-1.5 py-1.5 border border-slate-300">
                          {selectedUnit === 'Semua' ? 'Unit & Jawatan' : 'Jawatan Unit'}
                        </th>
                        <th className="w-[13%] px-1.5 py-1.5 text-center border border-slate-300">
                          Status Kehadiran
                        </th>
                        <th className="w-[10%] px-1.5 py-1.5 border border-slate-300">
                          Catatan
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleMembers.map((m, idx) => {
                        const isAbsent = isMemberAbsent(m);
                        return (
                          <tr
                            key={`print-${m.studentId}-${m.unit}`}
                            className={isAbsent ? 'bg-red-50/70' : 'bg-white'}
                          >
                            <td className="px-1.5 py-1.5 text-center font-mono-tabular border border-slate-300 align-top">
                              {idx + 1}
                            </td>
                            <td className="px-1.5 py-1.5 font-mono-tabular text-[9.5px] break-all border border-slate-300 align-top">
                              {m.noIc || m.studentId}
                            </td>
                            <td className="px-1.5 py-1.5 font-medium text-slate-900 break-words border border-slate-300 align-top">
                              {m.name}
                            </td>
                            <td className="px-1.5 py-1.5 text-slate-700 break-words border border-slate-300 align-top">
                              {m.tahun} · {m.kelas}
                            </td>
                            <td className="px-1.5 py-1.5 text-slate-700 break-words border border-slate-300 align-top">
                              {selectedUnit === 'Semua' ? (
                                <>
                                  <span className="font-semibold text-slate-900">{m.unit}</span>
                                  <span className="block text-[9.5px] text-slate-600">
                                    {m.jawatan}
                                  </span>
                                </>
                              ) : (
                                m.jawatan
                              )}
                            </td>
                            <td className="px-1.5 py-1.5 text-center font-semibold border border-slate-300 align-top">
                              {!canMarkAttendance ? (
                                <span className="text-[9.5px] text-slate-600 font-normal">
                                  ☐ Hadir &nbsp; ☐ TH
                                </span>
                              ) : isAbsent ? (
                                <span className="text-red-700">TIDAK HADIR</span>
                              ) : (
                                <span className="text-emerald-800">HADIR</span>
                              )}
                            </td>
                            <td className="px-1.5 py-1.5 border border-slate-300 align-top" />
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {canMarkAttendance && (
                    <div className="border border-slate-300 rounded px-3 py-2 bg-slate-50 text-[10.5px] break-inside-avoid">
                      {(() => {
                        const absentList = visibleMembers.filter((m) => isMemberAbsent(m));
                        if (absentList.length === 0) {
                          return (
                            <p className="font-medium text-emerald-800">
                              Catatan Kehadiran: Semua murid hadir (100% kehadiran) bagi senarai ini.
                            </p>
                          );
                        }
                        return (
                          <div>
                            <p className="font-bold text-red-800 mb-1">
                              Senarai Murid Tidak Hadir ({absentList.length} Orang):
                            </p>
                            <p className="text-slate-800 leading-relaxed">
                              {absentList
                                .map((m, i) =>
                                  selectedUnit === 'Semua'
                                    ? `${i + 1}. ${m.name} (${m.kelas} · ${m.unit})`
                                    : `${i + 1}. ${m.name} (${m.kelas})`
                                )
                                .join(' · ')}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-12 pt-8 text-xs text-slate-800 break-inside-avoid">
                    <div>
                      <p className="font-medium">Disediakan oleh,</p>
                      <div className="h-12 border-b border-slate-500 w-64 mt-2" />
                      <p className="font-semibold mt-1.5">Guru Penasihat / Guru Bertugas</p>
                      <p className="text-[11px] text-slate-600 font-mono-tabular">
                        Tarikh: {meetingDate}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium">Disemak &amp; Disahkan oleh,</p>
                      <div className="h-12 border-b border-slate-500 w-64 mt-2" />
                      <p className="font-semibold mt-1.5">
                        Guru Penolong Kanan Kokurikulum / Pemantau
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Tarikh: ..........................................
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}

            {canMarkAttendance && visibleMembers.length > 0 && (
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
                <span className="text-xs text-slate-600 font-mono-tabular">
                  Rumusan {scopeTargetLabel}
                  {classScopeSuffix ? ` · ${classScopeSuffix}` : ''} ({selectedWeek}):{' '}
                  <strong className="text-slate-900">
                    {isClassScopedSave
                      ? `${filteredHadirCount} / ${visibleMembers.length} Hadir`
                      : `${totalHadir} / ${totalAhli} Hadir`}
                  </strong>
                  {(isClassScopedSave ? filteredAbsentCount : totalAbsent) > 0 && (
                    <span className="text-red-700 ml-2">
                      ({isClassScopedSave ? filteredAbsentCount : totalAbsent} Tidak Hadir)
                    </span>
                  )}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      resettingAtt ||
                      (!currentSavedAttendance && absentIds.length === 0)
                    }
                    onClick={handleToolbarResetClick}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {selectedUnit !== 'Semua' && currentSavedAttendance
                        ? 'Reset Kehadiran'
                        : 'Kosongkan Tanda'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={savingAtt || saveScopeMembers.length === 0}
                    onClick={handleSaveAttendance}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {savingAtt
                        ? savingProgress || 'Menyimpan...'
                        : isClassScopedSave
                          ? `Simpan (${classScopeSuffix})`
                          : 'Simpan Kehadiran'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Historical Attendance Log */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Log Rekod Kehadiran Tersimpan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jika tersilap masukkan kehadiran pada tarikh atau minggu yang salah, tekan butang Reset untuk memadam rekod tersebut.
                </p>
              </div>
              {kehadiran.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmResetAtt({ kind: 'all' })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Semua Kehadiran ({kehadiran.length})</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Unit</th>
                    <th className="py-3 px-5">Minggu</th>
                    <th className="py-3 px-5">Tarikh</th>
                    <th className="py-3 px-5 text-right">Hadir / Jumlah</th>
                    <th className="py-3 px-5">Murid Tidak Hadir</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                        Belum ada rekod kehadiran disimpan untuk tapisan ini.
                      </td>
                    </tr>
                  ) : (
                    visibleLogs.map((k, idx) => (
                      <tr key={`${k.unit}-${k.week}-${idx}`} className="hover:bg-slate-50/60">
                        <td className="py-3 px-5 font-medium text-slate-900">{k.unit}</td>
                        <td className="py-3 px-5 text-xs text-slate-600">{k.week}</td>
                        <td className="py-3 px-5 text-xs font-mono-tabular text-slate-600">
                          {k.date}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-tabular font-semibold text-slate-900">
                          {k.totalHadir} / {k.totalAhli}
                        </td>
                        <td className="py-3 px-5 text-xs text-slate-600">
                          {k.absentNames ? k.absentNames : 'Semua Hadir (100%)'}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmResetAtt({
                                kind: 'single',
                                unit: k.unit,
                                week: k.week,
                                date: k.date,
                              })
                            }
                            aria-label={`Reset kehadiran ${k.unit} ${k.week}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Sub-Tab: Members & Unit Positions (Rujukan Sijil) */
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Unit Utama
                </label>
                <select
                  value={selectedMainUnit}
                  onChange={(e) =>
                    handleMainUnitChange(e.target.value as 'Semua' | KategoriUnit)
                  }
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Semua">Semua Unit Utama</option>
                  {KATEGORI_UNIT_LIST.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sub Unit
                </label>
                <select
                  value={selectedUnit}
                  onChange={(e) => handleSubUnitChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Semua">Semua Sub Unit</option>
                  {filteredSubUnits.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kelas
                </label>
                <select
                  value={kelasFilter}
                  onChange={(e) => setKelasFilter(e.target.value)}
                  aria-label="Tapis mengikut kelas"
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="Semua">Semua Kelas</option>
                  {availableClasses.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Cari Murid / Jawatan
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama murid, No. IC, jawatan atau unit..."
                    className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto">
                {(['Semua', ...availableAliran] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => {
                      setAliranFilter(al);
                      setKelasFilter('Semua');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      aliranFilter === al
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {al}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as AttendanceSortOption)}
                    aria-label="Susun senarai ahli"
                    className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="nama-asc">Susun: Nama (A - Z)</option>
                    <option value="nama-desc">Susun: Nama (Z - A)</option>
                    <option value="kelas-asc">Susun: Kelas (A - Z)</option>
                    <option value="aliran-asc">Susun: Aliran &amp; Kelas</option>
                    <option value="jawatan-desc">Susun: Jawatan (Tertinggi)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleExportAjkExcel}
                  disabled={ajkMembers.length === 0}
                  title="Muat turun senarai Pengerusi hingga AJK dalam fail Excel (.xlsx)"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel AJK ({ajkMembers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOrgChartModal(true)}
                  disabled={ahli.length === 0}
                  title="Jana & cetak carta organisasi murid secara automatik"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D5E] hover:bg-[#0B2E47] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>Carta Organisasi</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintAjkTertinggi}
                  disabled={ajkMembers.length === 0}
                  title="Cetak senarai Pengerusi hingga AJK"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Cetak AJK Tertinggi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAjkFormModal(true)}
                  disabled={ahli.length === 0}
                  title="Cetak Senarai Ahli Jawatankuasa mengikut format rasmi lampiran (Subperaturan 5(1)(b))"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-[#0F3D5E]" />
                  <span>Cetak Borang AJK Rasmi</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPrintMembersScope('active');
                    window.setTimeout(() => window.print(), 40);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Ahli & Jawatan Unit</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditMember()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Tambah / Kemas Kini Ahli</span>
                </button>
              </div>
            </div>
          </div>

          <div
            className={`bg-white border border-slate-200 rounded-xl overflow-hidden print-only-sheet print:rounded-none print:border-0 ${
              showOrgChartModal || showAjkFormModal ? 'no-print' : ''
            }`}
          >
            <div className="px-6 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMembersViewMode('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      membersViewMode === 'all'
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua Ahli ({visibleMembers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMembersViewMode('ajk')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      membersViewMode === 'ajk'
                        ? 'bg-white text-amber-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    AJK Tertinggi ({ajkMembers.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="font-semibold text-slate-900 font-mono-tabular">
                    Dipaparkan: {displayedMembers.length} / {unitMembers.length} Rekod
                  </span>
                  <span className="text-slate-500 font-mono-tabular">
                    ({uniqueVisibleStudentsCount} Murid Unik)
                  </span>
                </div>
              </div>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-[#0F3D5E] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Set Semula Tapisan
                </button>
              )}
            </div>

            <div className="hidden print:block h-1.5 bg-[#0F3D5E]" />
            <PrintReportHeader
              schoolProfile={schoolProfile}
              title={
                isPrintingAjkList
                  ? 'SENARAI AJK TERTINGGI UNIT KOKURIKULUM (PENGERUSI HINGGA AJK)'
                  : 'SENARAI AHLI & JAWATAN UNIT KOKURIKULUM (RUJUKAN SIJIL)'
              }
              meta={`Unit Utama: ${selectedMainUnit} · Sub Unit: ${selectedUnit} · Aliran: ${aliranFilter} · Kelas: ${kelasFilter} · Jumlah: ${displayedMembers.length} Rekod`}
            />

            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse text-sm print:table-fixed print:text-[10px] print:leading-tight print:border print:border-slate-400">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 print:bg-[#0F3D5E] print:text-white print:text-[9.5px]">
                    <th className="py-3 px-4 w-12 print:w-[5%] print:px-1.5 print:py-2 print:text-center print:border print:border-slate-300">
                      Bil.
                    </th>
                    <th className="py-3 px-4 print:w-[14%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      ID Murid (No. IC)
                    </th>
                    <th className="py-3 px-4 print:w-[24%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Nama Penuh Murid
                    </th>
                    <th className="py-3 px-4 print:w-[14%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Aliran &amp; Kelas
                    </th>
                    <th className="py-3 px-4 print:w-[17%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Unit Kokurikulum
                    </th>
                    <th className="py-3 px-4 print:w-[12%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Jawatan Unit
                    </th>
                    <th className="py-3 px-4 text-right print:w-[6%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Skor
                    </th>
                    <th className="py-3 px-4 text-right print:w-[8%] print:px-1.5 print:py-2 print:border print:border-slate-300">
                      Kehadiran
                    </th>
                    <th className="py-3 px-4 text-right no-print">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 print:divide-slate-300">
                  {displayedMembers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        {membersViewMode === 'ajk'
                          ? 'Tiada rekod AJK Tertinggi (Pengerusi hingga AJK) bagi tapisan yang dipilih.'
                          : 'Tiada ahli berdaftar bagi tapisan yang dipilih.'}
                      </td>
                    </tr>
                  ) : (
                    displayedMembers.map((m, idx) => {
                      const stats = getStudentAttendanceStats(m);
                      const isAjk = isAjkTertinggi(m.jawatan);
                      return (
                        <tr
                          key={`${m.studentId}-${m.unit}`}
                          className={`hover:bg-slate-50/60 ${idx % 2 === 1 ? 'print:bg-slate-50' : ''}`}
                        >
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 print:px-1.5 print:py-1.5 print:text-center print:text-slate-800 print:border print:border-slate-300">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 print:px-1.5 print:py-1.5 print:text-[9.5px] print:break-all print:text-slate-800 print:border print:border-slate-300">
                            {m.noIc || m.studentId}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 print:px-1.5 print:py-1.5 print:break-words print:border print:border-slate-300">
                            {m.name}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap print:px-1.5 print:py-1.5 print:whitespace-normal print:break-words print:text-slate-800 print:border print:border-slate-300">
                            {m.tahun} · {m.kelas}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[#0F3D5E] whitespace-nowrap print:px-1.5 print:py-1.5 print:whitespace-normal print:break-words print:text-slate-900 print:border print:border-slate-300">
                            {m.unit}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap print:px-1.5 print:py-1.5 print:whitespace-normal print:break-words print:border print:border-slate-300">
                            <span
                              className={
                                isAjk
                                  ? 'text-amber-900 print:text-slate-900'
                                  : 'text-slate-800'
                              }
                            >
                              {m.jawatan}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                            {m.skorJawatan} / 10
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700 whitespace-nowrap print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                            {stats.attended} / {stats.totalSessions}
                          </td>
                          <td className="py-3 px-4 text-right no-print">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditMember(m)}
                                title="Edit Ahli"
                                aria-label={`Edit ${m.name}`}
                                className="p-1.5 text-[#0F3D5E] hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMember(m)}
                                title="Padam Ahli"
                                aria-label={`Padam ${m.name}`}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="hidden print:grid grid-cols-2 gap-12 pt-8 mt-4 text-xs text-slate-800 break-inside-avoid">
              <div>
                <p className="font-medium">Disediakan oleh,</p>
                <div className="h-12 border-b border-slate-500 w-64 mt-2" />
                <p className="font-semibold mt-1.5">Setiausaha Kokurikulum / Guru Penasihat</p>
                <p className="text-[11px] text-slate-600 font-mono-tabular">
                  Tarikh Cetakan: {new Date().toISOString().slice(0, 10)}
                </p>
              </div>
              <div>
                <p className="font-medium">Disemak &amp; Disahkan oleh,</p>
                <div className="h-12 border-b border-slate-500 w-64 mt-2" />
                <p className="font-semibold mt-1.5">Guru Penolong Kanan Kokurikulum / Pemantau</p>
                <p className="text-[11px] text-slate-600">
                  Tarikh: ..........................................
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Kemas Kini Ahli PAJSK */}
      {showMemberModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Maklumat Ahli & Jawatan PAJSK
              </h2>
              <button
                type="button"
                onClick={() => setShowMemberModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="p-6 space-y-4">
              {memberError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {memberError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Murid (No. IC)
                  </label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="cth: 140214105121"
                    required
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kategori Unit
                  </label>
                  <select
                    value={memberKategori}
                    onChange={(e) => setMemberKategori(e.target.value as KategoriUnit)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {KATEGORI_UNIT_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Kokurikulum
                  </label>
                  <input
                    type="text"
                    list="att-member-units"
                    value={memberUnit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMemberUnit(val);
                      const matched = units.find(
                        (u) => u.name.toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matched) setMemberKategori(matched.type);
                    }}
                    placeholder="Pilih atau taip nama unit..."
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                  <datalist id="att-member-units">
                    {units
                      .filter((u) => u.type === memberKategori)
                      .map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Penuh Murid
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="cth: Muhammad Arif bin Zulkifli"
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jantina
                  </label>
                  <select
                    value={jantina}
                    onChange={(e) => setJantina(e.target.value as 'L' | 'P')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="L">Lelaki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Aliran (Tahun 4/5/6)
                  </label>
                  <select
                    value={tahun}
                    onChange={(e) => setTahun(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ALIRAN_LIST.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Kelas
                  </label>
                  <input
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="cth: 6 Bestari"
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jawatan (Skor PAJSK)
                  </label>
                  <select
                    value={jawatan}
                    onChange={(e) => setJawatan(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {JAWATAN_PAJSK.map((j) => (
                      <option key={j.label} value={j.label}>
                        {j.label} ({j.skor} markah)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowMemberModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {savingMember ? 'Menyimpan...' : 'Simpan Ahli'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Pengesahan Padam Ahli */}
      {confirmDeleteMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Padam Ahli Unit?
            </h3>
            <p className="text-sm text-slate-600">
              Adakah anda pasti ingin memadam{' '}
              <span className="font-semibold text-slate-900">
                {confirmDeleteMember.name}
              </span>{' '}
              daripada unit{' '}
              <span className="font-semibold text-slate-900">
                {confirmDeleteMember.unit}
              </span>
              ?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMember(null)}
                disabled={deletingMember}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMember}
                disabled={deletingMember}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deletingMember ? 'Memadam...' : 'Padam'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Pengesahan Reset Kehadiran */}
      {confirmResetAtt && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {confirmResetAtt.kind === 'all'
                    ? 'Reset Semua Rekod Kehadiran?'
                    : 'Reset Rekod Kehadiran?'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmResetAtt.kind === 'all' ? (
                    <>
                      Semua <span className="font-semibold text-slate-900">{kehadiran.length}</span>{' '}
                      rekod kehadiran tersimpan akan dipadam. Data murid, senarai unit dan laporan OPR{' '}
                      <span className="font-semibold text-slate-900">tidak</span> akan terjejas.
                    </>
                  ) : (
                    <>
                      Rekod kehadiran bagi{' '}
                      <span className="font-semibold text-slate-900">
                        {confirmResetAtt.unit}
                      </span>{' '}
                      ({confirmResetAtt.week}
                      {confirmResetAtt.date ? ` · Tarikh: ${confirmResetAtt.date}` : ''})
                      akan dipadam supaya guru boleh mengisi semula pada tarikh atau minggu yang betul.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmResetAtt(null)}
                disabled={resettingAtt}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAttendance}
                disabled={resettingAtt}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {resettingAtt ? 'Mereset...' : 'Ya, Reset Kehadiran'}
              </button>
            </div>
          </div>
        </div>
      )}

      <UnitOrgChartModal
        isOpen={showOrgChartModal}
        onClose={() => setShowOrgChartModal(false)}
        ahli={ahli}
        units={units}
        schoolProfile={schoolProfile}
        initialMainUnit={selectedMainUnit}
        initialSubUnit={selectedUnit}
      />

      <AjkCommitteePrintModal
        isOpen={showAjkFormModal}
        onClose={() => setShowAjkFormModal(false)}
        ahli={ahli}
        units={units}
        schoolProfile={schoolProfile}
        initialMainUnit={selectedMainUnit}
        initialSubUnit={selectedUnit}
      />
    </div>
  );
};
