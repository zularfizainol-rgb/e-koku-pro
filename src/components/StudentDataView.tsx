import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Pencil,
  Printer,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  AhliJawatan,
  JAWATAN_PAJSK,
  KategoriUnit,
  PerananPengguna,
  RegistrationSettings,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import {
  postEkokuAction,
  saveMembersBatch,
  setDefaultJawatanAktif,
} from '../services/ekokuApi';
import {
  findUnitKategori,
  isLegacyDefaultJawatan,
  isPendingUnit,
  normalizeKategoriUnit,
  normalizeKelasDisplay,
  normalizeKelasKey,
  normalizeStudentIc,
  normalizeTahunLabel,
  normalizeUnitKey,
  PENDING_UNIT_LABEL,
} from '../utils/unitCatalog';
import { PrintReportHeader } from './PrintReportHeader';
import { RegistrationSettingsPanel } from './RegistrationSettingsPanel';
import { AddNewStudentsModal } from './AddNewStudentsModal';

interface StudentDataViewProps {
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
  registrationSettings?: RegistrationSettings;
  role?: PerananPengguna;
  onRefresh: () => Promise<void>;
}

interface StudentProfileRow {
  studentId: string;
  noIc?: string;
  name: string;
  tahun: string;
  kelas: string;
  jantina: 'L' | 'P';
  beruniform?: { unit: string; jawatan: string; skor: number };
  kelab?: { unit: string; jawatan: string; skor: number };
  sukan?: { unit: string; jawatan: string; skor: number };
  rumah?: { unit: string; jawatan: string; skor: number };
}

interface ParsedStudentImportRow {
  rowNum: number;
  studentId: string;
  noIc?: string;
  name: string;
  tahun: string;
  kelas: string;
  jantina: 'L' | 'P';
  entries: Array<{
    kategori: KategoriUnit;
    unit: string;
    jawatan: string;
    skorJawatan: number;
  }>;
  errors: string[];
}

const ALIRAN_TAHUN = ['Tahun 4', 'Tahun 5', 'Tahun 6'];

const FORMAT_COLUMNS = [
  {
    header: 'ID Murid',
    wajib: 'Auto No. IC',
    contoh: '140214105121',
    nota: 'Sama dengan No. IC murid secara automatik dalam semua modul.',
  },
  {
    header: 'No. IC',
    wajib: 'Wajib / Utama',
    contoh: '140214105121',
    nota: 'No. Kad Pengenalan / MyKid murid — dijadikan ID utama untuk carian & semakan.',
  },
  {
    header: 'Nama Murid',
    wajib: 'Wajib',
    contoh: 'Ahmad Zharif bin Lokman',
    nota: 'Nama penuh murid mengikut daftar rasmi sekolah.',
  },
  {
    header: 'Jantina',
    wajib: 'Pilihan / Auto',
    contoh: 'L atau P',
    nota: 'L (Lelaki) atau P (Perempuan); sistem boleh kesan automatik jika kosong.',
  },
  {
    header: 'Tahun',
    wajib: 'Wajib',
    contoh: 'Tahun 4 / Tahun 5 / Tahun 6',
    nota: 'Aliran murid (juga menyokong angka ringkas seperti 4, 5, 6).',
  },
  {
    header: 'Kelas',
    wajib: 'Wajib',
    contoh: '6 Bestari',
    nota: 'Nama kelas semasa murid.',
  },
  {
    header: 'Unit Beruniform',
    wajib: 'Pilihan / 4 Unit',
    contoh: 'Nama Unit Sekolah',
    nota: 'Isi nama unit beruniform sekolah anda; didaftarkan secara automatik.',
  },
  {
    header: 'Jawatan Beruniform',
    wajib: 'Pilihan',
    contoh: 'Pengerusi',
    nota: 'Lalai: Ahli Aktif (4 markah) jika dikosongkan.',
  },
  {
    header: 'Kelab & Persatuan',
    wajib: 'Pilihan / 4 Unit',
    contoh: 'Nama Kelab Sekolah',
    nota: 'Isi nama kelab/persatuan sekolah anda; didaftarkan secara automatik.',
  },
  {
    header: 'Jawatan Kelab',
    wajib: 'Pilihan',
    contoh: 'Setiausaha',
    nota: 'Lalai: Ahli Aktif (4 markah) jika dikosongkan.',
  },
  {
    header: 'Sukan & Permainan',
    wajib: 'Pilihan / 4 Unit',
    contoh: 'Nama Sukan Sekolah',
    nota: 'Isi nama sukan/permainan sekolah anda; didaftarkan secara automatik.',
  },
  {
    header: 'Jawatan Sukan',
    wajib: 'Pilihan',
    contoh: 'Ahli Aktif',
    nota: 'Lalai: Ahli Aktif (4 markah) jika dikosongkan.',
  },
  {
    header: 'Rumah Sukan',
    wajib: 'Pilihan / 4 Unit',
    contoh: 'Nama Rumah Sukan',
    nota: 'Isi nama rumah sukan sekolah anda; didaftarkan secara automatik.',
  },
  {
    header: 'Jawatan Rumah Sukan',
    wajib: 'Pilihan',
    contoh: 'Ahli Aktif',
    nota: 'Lalai: Ahli Aktif (4 markah) jika dikosongkan.',
  },
];

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function cleanCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    return Number.isInteger(val) ? String(val) : String(val);
  }
  return String(val).trim();
}

function pickColValue(n: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (n[key]) return n[key];
  }
  return '';
}

function makeDeterministicStudentId(name: string, tahun: string, kelas: string): string {
  const basis = `${name.trim().toLowerCase().replace(/\s+/g, ' ')}|${tahun.trim().toLowerCase()}|${kelas.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  let hash = 2166136261;
  for (let i = 0; i < basis.length; i++) {
    hash ^= basis.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return `M${unsigned.toString(36).toUpperCase().padStart(7, '0')}`;
}

interface ExtractedSheetResult {
  sheetName: string;
  objects: Record<string, unknown>[];
  hasNameHeader: boolean;
  hasUnitHeader: boolean;
}

function extractSheetObjects(sheet: XLSX.WorkSheet, sheetName: string): ExtractedSheetResult {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });
  if (matrix.length === 0) {
    return { sheetName, objects: [], hasNameHeader: false, hasUnitHeader: false };
  }

  // Find first row that looks like a header row (supports school title banners in top rows)
  let headerRowIdx = 0;
  const headerHints = [
    'namamurid',
    'namapenuh',
    'namapelajar',
    'nama',
    'idmurid',
    'noapdm',
    'noic',
    'nokp',
    'mykid',
    'nomykid',
    'nokadpengenalan',
    'unitberuniform',
    'beruniform',
    'badanberuniform',
    'kelabpersatuan',
    'kelab',
    'persatuan',
    'sukanpermainan',
    'sukan',
    'permainan',
    'rumahsukan',
    'unitkokurikulum',
    'namaunit',
    'unit',
    'kategori',
    'kelas',
    'tahun',
    'aliran',
    'darjah',
    'tingkatan',
    'jantina',
    'jawatan',
    'bil',
  ];

  const scanLimit = Math.min(matrix.length, 20);
  let bestScore = -1;
  for (let r = 0; r < scanLimit; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const normalizedCells = row.map((cell) => normalizeHeaderKey(cleanCellValue(cell)));
    const hitCount = normalizedCells.filter(
      (c) => c && headerHints.some((hint) => c === hint || (c.length >= 4 && c.includes(hint)))
    ).length;
    if (hitCount >= 2 && hitCount > bestScore) {
      bestScore = hitCount;
      headerRowIdx = r;
      if (hitCount >= 4) break;
    }
  }

  // Propagate vertical merged cell values on data rows (e.g. merged Tahun / Kelas / Unit columns)
  const merges = Array.isArray(sheet['!merges']) ? sheet['!merges'] : [];
  for (const m of merges) {
    if (m.s.r > headerRowIdx && m.s.c === m.e.c) {
      const topVal = matrix[m.s.r]?.[m.s.c];
      if (cleanCellValue(topVal) !== '') {
        for (let r = m.s.r + 1; r <= m.e.r && r < matrix.length; r++) {
          if (Array.isArray(matrix[r]) && cleanCellValue(matrix[r][m.s.c]) === '') {
            matrix[r][m.s.c] = topVal;
          }
        }
      }
    }
  }

  const seenHeaders = new Map<string, number>();
  const headerRow = (Array.isArray(matrix[headerRowIdx]) ? matrix[headerRowIdx] : []).map(
    (cell, colIdx) => {
      const base = cleanCellValue(cell) || `Col_${colIdx + 1}`;
      const count = seenHeaders.get(base) || 0;
      seenHeaders.set(base, count + 1);
      return count === 0 ? base : `${base}_${count + 1}`;
    }
  );

  const normalizedHeaders = headerRow.map((h) => normalizeHeaderKey(h));
  const hasNameHeader = normalizedHeaders.some((h) =>
    ['namamurid', 'namapenuh', 'namapelajar', 'nama', 'name', 'pelajar', 'murid'].includes(h)
  );
  const hasUnitHeader = normalizedHeaders.some((h) =>
    [
      'unitberuniform',
      'beruniform',
      'badanberuniform',
      'kelabpersatuan',
      'kelabdanpersatuan',
      'kelab',
      'persatuan',
      'sukanpermainan',
      'sukandanpermainan',
      'sukan',
      'permainan',
      'rumahsukan',
      'unitkokurikulum',
      'namaunit',
      'subunit',
      'unit',
    ].includes(h)
  );

  const objects: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasAnyValue = row.some((cell) => cleanCellValue(cell) !== '');
    if (!hasAnyValue) continue;
    const obj: Record<string, unknown> = {};
    headerRow.forEach((header, idx) => {
      obj[header] = row[idx] ?? '';
    });
    objects.push(obj);
  }
  return { sheetName, objects, hasNameHeader, hasUnitHeader };
}

function resolveUploadedUnitName(
  rawUnit: string,
  expectedType: KategoriUnit,
  catalog: UnitCatalogItem[],
  discoveredMap?: Map<string, UnitCatalogItem>
): string {
  const cleaned = rawUnit.trim().replace(/\s+/g, ' ');
  const key = normalizeUnitKey(cleaned);
  const existing = catalog.find(
    (u) => u.type === expectedType && normalizeUnitKey(u.name) === key
  );
  if (existing) return existing.name;
  const anyExisting = catalog.find((u) => normalizeUnitKey(u.name) === key);
  if (anyExisting) return anyExisting.name;
  const fromBatch = discoveredMap?.get(key);
  return fromBatch ? fromBatch.name : cleaned;
}

function matchJawatan(rawJawatan: string): { label: string; skor: number } {
  const cleaned = rawJawatan.trim().toLowerCase();
  if (!cleaned || cleaned === '-' || cleaned === 'ahli biasa') {
    return { label: 'Ahli Aktif', skor: 4 };
  }
  const exact = JAWATAN_PAJSK.find((j) => j.label.toLowerCase() === cleaned);
  if (exact) return exact;
  const partial = JAWATAN_PAJSK.find(
    (j) => cleaned.includes(j.label.toLowerCase()) || j.label.toLowerCase().includes(cleaned)
  );
  return partial || { label: rawJawatan.trim(), skor: 4 };
}

export const StudentDataView: React.FC<StudentDataViewProps> = ({
  ahli,
  units,
  schoolProfile,
  registrationSettings,
  role = 'GPK / SU Koku',
  onRefresh,
}) => {
  const isGuruMode = role === 'Guru Penasihat';
  const [viewTab, setViewTab] = useState<'students' | 'registration'>('students');
  const activeViewTab = isGuruMode ? 'students' : viewTab;
  const [showAddNewModal, setShowAddNewModal] = useState(false);
  const unitsBeruniform = useMemo(
    () => units.filter((u) => u.type === 'Unit Beruniform'),
    [units]
  );
  const unitsKelab = useMemo(
    () => units.filter((u) => u.type === 'Kelab & Persatuan'),
    [units]
  );
  const unitsSukan = useMemo(
    () => units.filter((u) => u.type === 'Sukan & Permainan'),
    [units]
  );
  const unitsRumah = useMemo(
    () => units.filter((u) => u.type === 'Rumah Sukan'),
    [units]
  );

  const [search, setSearch] = useState('');
  const [tahunFilter, setTahunFilter] = useState('Semua');
  const [kelasFilter, setKelasFilter] = useState('Semua');
  const [unitFilter, setUnitFilter] = useState('Semua');
  const [showFormatGuide, setShowFormatGuide] = useState(true);
  const [confirmDeleteStudent, setConfirmDeleteStudent] =
    useState<StudentProfileRow | null>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);

  // Excel Import Preview state
  const [parsedRows, setParsedRows] = useState<ParsedStudentImportRow[]>([]);
  const [discoveredCatalogUnits, setDiscoveredCatalogUnits] = useState<UnitCatalogItem[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importSheetSummary, setImportSheetSummary] = useState('');
  const [isPureUnitImport, setIsPureUnitImport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Multi-unit Student Modal (All 4 co-curricular units in one form)
  const [showModal, setShowModal] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [editingOriginalUnits, setEditingOriginalUnits] = useState<string[]>([]);
  const [noIc, setNoIc] = useState('');
  const [studentName, setStudentName] = useState('');
  const [tahun, setTahun] = useState('Tahun 6');
  const [kelas, setKelas] = useState('6 Bestari');
  const [jantina, setJantina] = useState<'L' | 'P'>('L');

  const [unitBeruniform, setUnitBeruniform] = useState('');
  const [jawatanBeruniform, setJawatanBeruniform] = useState('Ahli Aktif');

  const [unitKelab, setUnitKelab] = useState('');
  const [jawatanKelab, setJawatanKelab] = useState('Ahli Aktif');

  const [unitSukan, setUnitSukan] = useState('');
  const [jawatanSukan, setJawatanSukan] = useState('Ahli Aktif');

  const [unitRumah, setUnitRumah] = useState('');
  const [jawatanRumah, setJawatanRumah] = useState('Ahli Aktif');

  const [savingStudent, setSavingStudent] = useState(false);

  // Bulk default jawatan update modal (Ahli Biasa / kosong -> Ahli Aktif)
  const [showBulkJawatanModal, setShowBulkJawatanModal] = useState(false);
  const [bulkJawatanMode, setBulkJawatanMode] = useState<'legacy' | 'all'>('legacy');
  const [bulkJawatanScope, setBulkJawatanScope] = useState<'all_units' | 'filtered_unit'>('all_units');
  const [bulkUpdatingJawatan, setBulkUpdatingJawatan] = useState(false);
  const [bulkJawatanProgress, setBulkJawatanProgress] = useState('');

  useEffect(() => {
    if (isGuruMode) {
      setShowModal(false);
      setShowAddNewModal(false);
      setConfirmDeleteStudent(null);
      setShowBulkJawatanModal(false);
      setViewTab('students');
    }
  }, [isGuruMode]);

  const jawatanBulkStats = useMemo(() => {
    const filterKey = unitFilter !== 'Semua' ? normalizeUnitKey(unitFilter) : '';
    let legacyAll = 0;
    let legacyUnit = 0;
    let nonAktifAll = 0;
    let nonAktifUnit = 0;
    for (const a of ahli) {
      const inFilteredUnit = Boolean(filterKey) && normalizeUnitKey(a.unit) === filterKey;
      const isLegacy = isLegacyDefaultJawatan(a.jawatan);
      const isNotAktif = !(a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4);
      if (isLegacy) {
        legacyAll++;
        if (inFilteredUnit) legacyUnit++;
      }
      if (isNotAktif) {
        nonAktifAll++;
        if (inFilteredUnit) nonAktifUnit++;
      }
    }
    return { legacyAll, legacyUnit, nonAktifAll, nonAktifUnit };
  }, [ahli, unitFilter]);

  const bulkTargetCount = useMemo(() => {
    const useUnit = bulkJawatanScope === 'filtered_unit' && unitFilter !== 'Semua';
    if (bulkJawatanMode === 'all') {
      return useUnit ? jawatanBulkStats.nonAktifUnit : jawatanBulkStats.nonAktifAll;
    }
    return useUnit ? jawatanBulkStats.legacyUnit : jawatanBulkStats.legacyAll;
  }, [bulkJawatanMode, bulkJawatanScope, jawatanBulkStats, unitFilter]);

  async function handleConfirmBulkJawatan() {
    setBulkUpdatingJawatan(true);
    setBulkJawatanProgress('Mengemas kini...');
    setFeedback(null);
    try {
      const targetUnit =
        bulkJawatanScope === 'filtered_unit' && unitFilter !== 'Semua' ? unitFilter : 'Semua';
      const res = await setDefaultJawatanAktif(
        ahli,
        { mode: bulkJawatanMode, unit: targetUnit },
        (done, total) => setBulkJawatanProgress(`${done}/${total} rekod...`)
      );
      await onRefresh();
      setShowBulkJawatanModal(false);
      setFeedback({
        type: 'success',
        text:
          res.message ||
          `${res.updatedCount} rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mengemas kini jawatan murid kepada Ahli Aktif.',
      });
    } finally {
      setBulkUpdatingJawatan(false);
      setBulkJawatanProgress('');
    }
  }

  // Group Ahli_Jawatan rows by unified ID (No. IC) so each student displays all 4 units cleanly
  const studentProfiles = useMemo<StudentProfileRow[]>(() => {
    const zeroPrefixedTwelve = new Set<string>();
    for (const row of ahli) {
      const cand = normalizeStudentIc(row.noIc || row.studentId);
      if (/^0\d{11}$/.test(cand)) zeroPrefixedTwelve.add(cand);
    }

    const map = new Map<string, StudentProfileRow>();
    for (const row of ahli) {
      const cleanNoIc = normalizeStudentIc(row.noIc);
      const cleanSid = normalizeStudentIc(row.studentId);
      let sid = cleanNoIc || cleanSid;
      if (/^\d{11}$/.test(sid) && zeroPrefixedTwelve.has(`0${sid}`)) {
        sid = `0${sid}`;
      }
      if (!sid && row.name) {
        sid = `nonic_${row.name.trim().toLowerCase()}_${normalizeTahunLabel(row.tahun, row.kelas).toLowerCase()}_${(row.kelas || '').trim().toLowerCase()}`;
      }
      if (!sid) continue;
      const mapKey = sid.toLowerCase();
      const existing = map.get(mapKey) || {
        studentId: sid,
        noIc: cleanNoIc || cleanSid ? sid : undefined,
        name: row.name,
        tahun: normalizeTahunLabel(row.tahun, row.kelas),
        kelas: row.kelas,
        jantina: resolveJantina(row.name, row.jantina),
      };
      if (!existing.noIc && (cleanNoIc || cleanSid)) {
        existing.noIc = sid;
      }
      if (isPendingUnit(row.unit)) {
        map.set(mapKey, existing);
        continue;
      }
      const resolvedCat = findUnitKategori(row.unit, units, row.kategori);
      const rawJ = String(row.jawatan || '').trim();
      const entry = {
        unit: row.unit,
        jawatan: !rawJ || rawJ === '-' ? 'Ahli Aktif' : rawJ,
        skor: !rawJ || rawJ === '-' ? 4 : Number(row.skorJawatan || 4),
      };

      if (resolvedCat === 'Unit Beruniform') existing.beruniform = entry;
      else if (resolvedCat === 'Kelab & Persatuan') existing.kelab = entry;
      else if (resolvedCat === 'Sukan & Permainan') existing.sukan = entry;
      else if (resolvedCat === 'Rumah Sukan') existing.rumah = entry;

      map.set(mapKey, existing);
    }
    return Array.from(map.values());
  }, [ahli, units]);

  const availableAliran = useMemo(() => {
    const set = new Set<string>(ALIRAN_TAHUN);
    for (const p of studentProfiles) {
      if (p.tahun.trim()) set.add(p.tahun.trim());
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, 'ms', { numeric: true, sensitivity: 'base' })
    );
  }, [studentProfiles]);

  const availableClasses = useMemo(() => {
    const classMap = new Map<string, string>();
    for (const p of studentProfiles) {
      if (tahunFilter !== 'Semua' && p.tahun !== tahunFilter) continue;
      const display = normalizeKelasDisplay(p.kelas);
      const key = normalizeKelasKey(display);
      if (key && !classMap.has(key)) {
        classMap.set(key, display);
      }
    }
    return Array.from(classMap.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [studentProfiles, tahunFilter]);

  useEffect(() => {
    if (
      kelasFilter !== 'Semua' &&
      !availableClasses.some((k) => normalizeKelasKey(k) === normalizeKelasKey(kelasFilter))
    ) {
      setKelasFilter('Semua');
    }
  }, [availableClasses, kelasFilter]);

  useEffect(() => {
    if (
      unitFilter !== 'Semua' &&
      !units.some((u) => normalizeUnitKey(u.name) === normalizeUnitKey(unitFilter))
    ) {
      setUnitFilter('Semua');
    }
  }, [units, unitFilter]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qCompact = q.replace(/[-\s]/g, '');
    const targetKelasKey = normalizeKelasKey(kelasFilter);
    const targetUnitKey = normalizeUnitKey(unitFilter);
    return studentProfiles.filter((p) => {
      const matchTahun = tahunFilter === 'Semua' || p.tahun === tahunFilter;
      const matchKelas =
        kelasFilter === 'Semua' || normalizeKelasKey(p.kelas) === targetKelasKey;
      const matchUnit =
        unitFilter === 'Semua' ||
        normalizeUnitKey(p.beruniform?.unit) === targetUnitKey ||
        normalizeUnitKey(p.kelab?.unit) === targetUnitKey ||
        normalizeUnitKey(p.sukan?.unit) === targetUnitKey ||
        normalizeUnitKey(p.rumah?.unit) === targetUnitKey;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.studentId.toLowerCase().includes(q) ||
        (p.noIc || '').toLowerCase().includes(q) ||
        (Boolean(qCompact) &&
          (normalizeStudentIc(p.studentId).toLowerCase().includes(qCompact) ||
            normalizeStudentIc(p.noIc).toLowerCase().includes(qCompact))) ||
        p.kelas.toLowerCase().includes(q) ||
        p.tahun.toLowerCase().includes(q) ||
        (p.beruniform?.unit || '').toLowerCase().includes(q) ||
        (p.kelab?.unit || '').toLowerCase().includes(q) ||
        (p.sukan?.unit || '').toLowerCase().includes(q) ||
        (p.rumah?.unit || '').toLowerCase().includes(q);
      return matchTahun && matchKelas && matchUnit && matchQ;
    });
  }, [studentProfiles, search, tahunFilter, kelasFilter, unitFilter]);

  const filteredGenderStats = useMemo(() => {
    let lelaki = 0;
    let perempuan = 0;
    for (const p of filteredProfiles) {
      if (p.jantina === 'P') perempuan++;
      else lelaki++;
    }
    return { lelaki, perempuan };
  }, [filteredProfiles]);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    tahunFilter !== 'Semua' ||
    kelasFilter !== 'Semua' ||
    unitFilter !== 'Semua';

  function handleResetFilters() {
    setSearch('');
    setTahunFilter('Semua');
    setKelasFilter('Semua');
    setUnitFilter('Semua');
  }

  async function handleConfirmDeleteStudent() {
    if (!confirmDeleteStudent) return;
    setDeletingStudent(true);
    try {
      await postEkokuAction('DELETE_STUDENT', {
        studentId: confirmDeleteStudent.studentId,
      });
      await onRefresh();
      setFeedback({
        type: 'success',
        text: `Rekod murid ${confirmDeleteStudent.name} telah dipadam.`,
      });
      setConfirmDeleteStudent(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memadam rekod murid.',
      });
    } finally {
      setDeletingStudent(false);
    }
  }

  function handleDownloadTemplate() {
    const exU1 = unitsBeruniform[0]?.name || 'Nama Unit Beruniform Sekolah';
    const exU2 = unitsKelab[0]?.name || 'Nama Kelab Sekolah';
    const exU3 = unitsSukan[0]?.name || 'Nama Sukan Sekolah';
    const exU4 = unitsRumah[0]?.name || 'Nama Rumah Sukan';

    const templateRows = [
      {
        'ID Murid': '140214105121',
        'No. IC': '140214105121',
        'Nama Murid': 'Ahmad Zharif bin Lokman',
        Jantina: 'L',
        Tahun: 'Tahun 6',
        Kelas: '6 Bestari',
        'Unit Beruniform': exU1,
        'Jawatan Beruniform': 'Pengerusi',
        'Kelab & Persatuan': exU2,
        'Jawatan Kelab': 'Setiausaha',
        'Sukan & Permainan': exU3,
        'Jawatan Sukan': 'Ahli Aktif',
        'Rumah Sukan': exU4,
        'Jawatan Rumah Sukan': 'Pengerusi',
      },
    ];

    const guideRows = [
      {
        'Nama Lajur': 'ID Murid & No. IC & Nama Murid & Jantina & Tahun & Kelas',
        Penerangan: 'Maklumat asas murid bagi aliran Tahun 4, Tahun 5 dan Tahun 6.',
        'Nilai Sah': 'Jantina: L / P · Aliran: Tahun 4, Tahun 5, Tahun 6',
      },
      {
        'Nama Lajur': 'Unit Beruniform',
        Penerangan: 'Unit beruniform murid (isi mana-mana nama unit rasmi sekolah anda)',
        'Nilai Sah':
          unitsBeruniform.length > 0
            ? unitsBeruniform.map((u) => u.name).join(', ')
            : 'Bebas mengikut unit sekolah (didaftarkan automatik semasa upload)',
      },
      {
        'Nama Lajur': 'Kelab & Persatuan',
        Penerangan: 'Kelab atau persatuan murid',
        'Nilai Sah':
          unitsKelab.length > 0
            ? unitsKelab.map((u) => u.name).join(', ')
            : 'Bebas mengikut kelab sekolah (didaftarkan automatik semasa upload)',
      },
      {
        'Nama Lajur': 'Sukan & Permainan',
        Penerangan: 'Sukan atau permainan murid',
        'Nilai Sah':
          unitsSukan.length > 0
            ? unitsSukan.map((u) => u.name).join(', ')
            : 'Bebas mengikut sukan sekolah (didaftarkan automatik semasa upload)',
      },
      {
        'Nama Lajur': 'Rumah Sukan',
        Penerangan: 'Rumah sukan murid',
        'Nilai Sah':
          unitsRumah.length > 0
            ? unitsRumah.map((u) => u.name).join(', ')
            : 'Bebas mengikut rumah sukan sekolah (didaftarkan automatik semasa upload)',
      },
      {
        'Nama Lajur': 'Jawatan Beruniform / Kelab / Sukan / Rumah Sukan',
        Penerangan: 'Jawatan PAJSK murid bagi setiap unit (kosongkan untuk Ahli Aktif)',
        'Nilai Sah': JAWATAN_PAJSK.map((j) => `${j.label} (${j.skor}m)`).join(', '),
      },
    ];

    const wb = XLSX.utils.book_new();
    const wsData = XLSX.utils.json_to_sheet(templateRows);
    wsData['!cols'] = [
      { wch: 12 },
      { wch: 16 },
      { wch: 28 },
      { wch: 10 },
      { wch: 12 },
      { wch: 12 },
      { wch: 28 },
      { wch: 18 },
      { wch: 28 },
      { wch: 18 },
      { wch: 24 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 36 }, { wch: 48 }, { wch: 68 }];

    XLSX.utils.book_append_sheet(wb, wsData, 'Data_Murid_4_Unit');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Format');
    XLSX.writeFile(wb, 'Templat_Data_Murid_4_Unit_eKoku_2026.xlsx');
  }

  function handleExportCurrentExcel() {
    const exportRows = filteredProfiles.map((p) => {
      const unifiedId = p.noIc || p.studentId;
      return {
        'ID Murid': unifiedId,
        'No. IC': unifiedId,
        'Nama Murid': p.name,
        Jantina: p.jantina,
        Tahun: p.tahun,
        Kelas: p.kelas,
        'Unit Beruniform': p.beruniform?.unit || '',
        'Jawatan Beruniform': p.beruniform?.jawatan || '',
        'Kelab & Persatuan': p.kelab?.unit || '',
        'Jawatan Kelab': p.kelab?.jawatan || '',
        'Sukan & Permainan': p.sukan?.unit || '',
        'Jawatan Sukan': p.sukan?.jawatan || '',
        'Rumah Sukan': p.rumah?.unit || '',
        'Jawatan Rumah Sukan': p.rumah?.jawatan || '',
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 16 },
      { wch: 28 },
      { wch: 10 },
      { wch: 12 },
      { wch: 12 },
      { wch: 26 },
      { wch: 18 },
      { wch: 26 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Data_Murid');
    XLSX.writeFile(wb, 'Eksport_Data_Murid_eKoku_2026.xlsx');
  }

  async function handleExcelUpload(file?: File | null) {
    if (!file) return;
    setFeedback(null);
    setImportFileName(file.name);
    setImportSheetSummary('');
    setIsPureUnitImport(false);
    setDiscoveredCatalogUnits([]);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const extractedSheets = wb.SheetNames.map((name) =>
        extractSheetObjects(wb.Sheets[name], name)
      ).filter((s) => s.objects.length > 0);

      // Prefer worksheets with student name columns (e.g. Tahun 4, Tahun 5, Tahun 6 tabs),
      // excluding documentation/guide sheets like Panduan_Format
      const studentSheets = extractedSheets.filter((s) => s.hasNameHeader);
      const unitOnlySheets =
        studentSheets.length === 0 ? extractedSheets.filter((s) => s.hasUnitHeader) : [];
      const activeSheets =
        studentSheets.length > 0
          ? studentSheets
          : unitOnlySheets.length > 0
            ? unitOnlySheets
            : extractedSheets.slice(0, 1);

      const rawObjectsWithSheet = activeSheets.flatMap((s) =>
        s.objects.map((row, rowOffset) => ({ sheetName: s.sheetName, row, rowOffset }))
      );

      if (rawObjectsWithSheet.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Fail Excel / CSV kosong atau format lajur tidak dapat dibaca. Pastikan baris pengepala lajur dan data hadir.',
        });
        setParsedRows([]);
        return;
      }

      setImportSheetSummary(activeSheets.map((s) => s.sheetName).join(', '));

      const discoveredMap = new Map<string, UnitCatalogItem>();
      const registerDiscovered = (name: string, type: KategoriUnit) => {
        const cleaned = name.trim().replace(/\s+/g, ' ');
        if (!cleaned) return;
        const k = normalizeUnitKey(cleaned);
        if (!discoveredMap.has(k)) {
          discoveredMap.set(k, { name: cleaned, type });
        }
      };

      // Handle pure Unit Catalog Excel sheets (e.g. Nama Unit + Kategori, without student names)
      if (studentSheets.length === 0 && unitOnlySheets.length > 0) {
        for (const { row } of rawObjectsWithSheet) {
          const n: Record<string, string> = {};
          Object.entries(row).forEach(([k, v]) => {
            n[normalizeHeaderKey(k)] = cleanCellValue(v);
          });
          const explicitKat = normalizeKategoriUnit(
            pickColValue(n, ['kategori', 'kategoriunit', 'unitutama', 'jenisunit', 'type', 'category'])
          );
          const pairs: Array<{ cols: string[]; cat: KategoriUnit | null }> = [
            { cols: ['unitberuniform', 'beruniform', 'badanberuniform', 'pbb', 'ub'], cat: 'Unit Beruniform' },
            { cols: ['kelabpersatuan', 'kelabdanpersatuan', 'kelab', 'persatuan', 'kp'], cat: 'Kelab & Persatuan' },
            { cols: ['sukanpermainan', 'sukandanpermainan', 'sukan', 'permainan', '1m1s', 'sp'], cat: 'Sukan & Permainan' },
            { cols: ['rumahsukan', 'rumah', 'rs'], cat: 'Rumah Sukan' },
            { cols: ['unitkokurikulum', 'namaunit', 'subunit', 'unit'], cat: explicitKat },
          ];
          for (const p of pairs) {
            const val = pickColValue(n, p.cols);
            if (val) {
              const cat = p.cat || findUnitKategori(val, units);
              registerDiscovered(val, cat);
            }
          }
        }
        const unitList = Array.from(discoveredMap.values());
        setDiscoveredCatalogUnits(unitList);
        setIsPureUnitImport(true);
        setParsedRows([]);
        if (unitList.length === 0) {
          setFeedback({
            type: 'error',
            text: 'Tiada nama murid atau nama unit kokurikulum yang sah ditemui dalam fail ini.',
          });
        }
        return;
      }

      const mapped: ParsedStudentImportRow[] = rawObjectsWithSheet
        .filter(({ row }) => {
          const vals = Object.values(row).map((v) => cleanCellValue(v).toLowerCase());
          const firstNonEmpty = vals.find((v) => v !== '') || '';
          return firstNonEmpty !== 'jumlah' && firstNonEmpty !== 'total';
        })
        .map(({ row, rowOffset }) => {
          const n: Record<string, string> = {};
          Object.entries(row).forEach(([k, v]) => {
            n[normalizeHeaderKey(k)] = cleanCellValue(v);
          });

          const sNoIcRaw = pickColValue(n, [
            'noic',
            'ic',
            'nokp',
            'nokadpengenalan',
            'kadpengenalan',
            'mykid',
            'nomykid',
            'nomboric',
            'nric',
            'nokpengenalan',
          ]);
          const sName = pickColValue(n, [
            'namamurid',
            'namapenuh',
            'namapelajar',
            'nama',
            'name',
            'pelajar',
            'murid',
          ]);
          const sKelas = pickColValue(n, ['kelas', 'class', 'namakelas', 'kelasmurid']);
          const sTahun = normalizeTahunLabel(
            pickColValue(n, ['tahun', 'aliran', 'darjah', 'tingkatan', 'year', 'level']),
            sKelas
          );
          const explicitIdRaw = pickColValue(n, [
            'idmurid',
            'studentid',
            'noapdm',
            'apdm',
            'kodmurid',
            'nomurid',
            'id',
          ]);
          const cleanNoIc = normalizeStudentIc(sNoIcRaw);
          const cleanExplicitId = normalizeStudentIc(explicitIdRaw);
          const resolvedIc = cleanNoIc || cleanExplicitId;
          const sId =
            resolvedIc ||
            (sName ? makeDeterministicStudentId(sName, sTahun, sKelas) : '');
          const sNoIc = resolvedIc;
          const sJantina = resolveJantina(
            sName,
            pickColValue(n, ['jantina', 'gender', 'lp', 'sex'])
          );

          const errors: string[] = [];
          if (!sName) errors.push('Nama Murid kosong');

          const entries: ParsedStudentImportRow['entries'] = [];

          // 1. Unit Beruniform
          const rawU1 = pickColValue(n, [
            'unitberuniform',
            'beruniform',
            'badanberuniform',
            'pasukanbadanberuniform',
            'pbb',
            'unituniform',
            'uniform',
            'ub',
          ]);
          const rawJ1 = pickColValue(n, [
            'jawatanberuniform',
            'jawatanbadanberuniform',
            'jawatanpbb',
            'jawatanuniform',
            'jawatanub',
          ]);
          if (rawU1 && rawU1 !== '-') {
            const unitName = resolveUploadedUnitName(
              rawU1,
              'Unit Beruniform',
              units,
              discoveredMap
            );
            const j = matchJawatan(rawJ1);
            entries.push({
              kategori: 'Unit Beruniform',
              unit: unitName,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
            registerDiscovered(unitName, 'Unit Beruniform');
          }

          // 2. Kelab & Persatuan
          const rawU2 = pickColValue(n, [
            'kelabpersatuan',
            'kelabdanpersatuan',
            'kelab',
            'persatuan',
            'kp',
          ]);
          const rawJ2 = pickColValue(n, [
            'jawatankelab',
            'jawatanpersatuan',
            'jawatankelabpersatuan',
            'jawatankp',
          ]);
          if (rawU2 && rawU2 !== '-') {
            const unitName = resolveUploadedUnitName(
              rawU2,
              'Kelab & Persatuan',
              units,
              discoveredMap
            );
            const j = matchJawatan(rawJ2);
            entries.push({
              kategori: 'Kelab & Persatuan',
              unit: unitName,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
            registerDiscovered(unitName, 'Kelab & Persatuan');
          }

          // 3. Sukan & Permainan
          const rawU3 = pickColValue(n, [
            'sukanpermainan',
            'sukandanpermainan',
            'sukan',
            'permainan',
            '1m1s',
            'satumuridsatusukan',
            'sp',
          ]);
          const rawJ3 = pickColValue(n, [
            'jawatansukan',
            'jawatanpermainan',
            'jawatansukanpermainan',
            'jawatansp',
            'jawatan1m1s',
          ]);
          if (rawU3 && rawU3 !== '-') {
            const unitName = resolveUploadedUnitName(
              rawU3,
              'Sukan & Permainan',
              units,
              discoveredMap
            );
            const j = matchJawatan(rawJ3);
            entries.push({
              kategori: 'Sukan & Permainan',
              unit: unitName,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
            registerDiscovered(unitName, 'Sukan & Permainan');
          }

          // 4. Rumah Sukan
          const rawU4 = pickColValue(n, ['rumahsukan', 'rumah', 'rs']);
          const rawJ4 = pickColValue(n, ['jawatanrumahsukan', 'jawatanrumah', 'jawatanrs']);
          if (rawU4 && rawU4 !== '-') {
            const unitName = resolveUploadedUnitName(
              rawU4,
              'Rumah Sukan',
              units,
              discoveredMap
            );
            const j = matchJawatan(rawJ4);
            entries.push({
              kategori: 'Rumah Sukan',
              unit: unitName,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
            registerDiscovered(unitName, 'Rumah Sukan');
          }

          // Single-unit-per-row fallback (Unit Kokurikulum / Nama Unit + optional Kategori)
          const rawSingle = pickColValue(n, [
            'unitkokurikulum',
            'namaunit',
            'subunit',
            'unit',
            'kokurikulum',
          ]);
          if (entries.length === 0 && rawSingle && rawSingle !== '-') {
            const explicitKat = normalizeKategoriUnit(
              pickColValue(n, ['kategori', 'kategoriunit', 'unitutama', 'jenisunit', 'type', 'category'])
            );
            const resolvedCat = explicitKat || findUnitKategori(rawSingle, units);
            const unitName = resolveUploadedUnitName(
              rawSingle,
              resolvedCat,
              units,
              discoveredMap
            );
            const j = matchJawatan(pickColValue(n, ['jawatan', 'peranan', 'role', 'position']));
            entries.push({
              kategori: resolvedCat,
              unit: unitName,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
            registerDiscovered(unitName, resolvedCat);
          }

          if (entries.length === 0 && errors.length === 0) {
            errors.push('Sekurang-kurangnya satu unit kokurikulum diperlukan');
          }

          return {
            rowNum: rowOffset + 2,
            studentId: sId,
            noIc: sNoIc || undefined,
            name: sName,
            tahun: sTahun,
            kelas: sKelas || '-',
            jantina: sJantina,
            entries,
            errors,
          };
        });

      setDiscoveredCatalogUnits(Array.from(discoveredMap.values()));
      setParsedRows(mapped);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca fail Excel / CSV.',
      });
      setParsedRows([]);
    }
  }

  const validParsedRows = parsedRows.filter((r) => r.errors.length === 0);
  const invalidParsedRows = parsedRows.filter((r) => r.errors.length > 0);
  const newUnitsToRegister = useMemo(() => {
    const existingLower = new Set(units.map((u) => normalizeUnitKey(u.name)));
    return discoveredCatalogUnits.filter(
      (u) => !existingLower.has(normalizeUnitKey(u.name))
    );
  }, [discoveredCatalogUnits, units]);

  async function handleConfirmPureUnitImport() {
    if (discoveredCatalogUnits.length === 0) return;
    setImporting(true);
    setFeedback(null);
    try {
      setImportProgress(`Mendaftarkan ${discoveredCatalogUnits.length} unit kokurikulum...`);
      await postEkokuAction('SAVE_UNITS', discoveredCatalogUnits);
      await onRefresh();
      const totalSaved = discoveredCatalogUnits.length;
      setDiscoveredCatalogUnits([]);
      setIsPureUnitImport(false);
      setImportFileName('');
      setImportSheetSummary('');
      setImportProgress('');
      setFeedback({
        type: 'success',
        text: `Berjaya mendaftarkan ${totalSaved} unit kokurikulum sekolah ke dalam sistem dan menyegerakkannya ke semua modul.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mendaftarkan senarai unit.',
      });
    } finally {
      setImporting(false);
    }
  }

  async function handleConfirmBatchImport() {
    if (validParsedRows.length === 0) return;
    setImporting(true);
    setFeedback(null);
    try {
      const uniqueUnitsMap = new Map<string, UnitCatalogItem>();
      validParsedRows.forEach((row) => {
        row.entries.forEach((e) => {
          const key = normalizeUnitKey(e.unit);
          if (key && !uniqueUnitsMap.has(key)) {
            uniqueUnitsMap.set(key, { name: e.unit.trim().replace(/\s+/g, ' '), type: e.kategori });
          }
        });
      });

      const discoveredUnitsList = Array.from(uniqueUnitsMap.values());

      const dedupedMemberMap = new Map<string, {
        studentId: string;
        noIc?: string;
        name: string;
        tahun: string;
        kelas: string;
        jantina: 'L' | 'P';
        unit: string;
        kategori: KategoriUnit;
        jawatan: string;
        skorJawatan: number;
      }>();
      for (const row of validParsedRows) {
        for (const e of row.entries) {
          const cleanUnitName = e.unit.trim().replace(/\s+/g, ' ');
          const dedupeKey = `${row.studentId.toLowerCase()}||${normalizeUnitKey(cleanUnitName)}`;
          dedupedMemberMap.set(dedupeKey, {
            studentId: row.studentId,
            noIc: row.noIc,
            name: row.name,
            tahun: row.tahun,
            kelas: row.kelas,
            jantina: row.jantina,
            unit: cleanUnitName,
            kategori: e.kategori,
            jawatan: e.jawatan,
            skorJawatan: e.skorJawatan,
          });
        }
      }
      const flattenedMembers = Array.from(dedupedMemberMap.values());

      await saveMembersBatch(flattenedMembers, (curr, total) =>
        setImportProgress(`Menyimpan ${curr} / ${total} penyertaan unit...`)
      );
      await onRefresh();
      const uniqueImportedStudents = new Set(validParsedRows.map((r) => r.studentId)).size;
      setParsedRows([]);
      setDiscoveredCatalogUnits([]);
      setImportFileName('');
      setImportSheetSummary('');
      setImportProgress('');
      setFeedback({
        type: 'success',
        text: `Berjaya mengimport ${uniqueImportedStudents} murid (${flattenedMembers.length} penyertaan unit) dan mengesahkan ${discoveredUnitsList.length} unit kokurikulum ke semua modul sistem.`,
      });
    } catch (err) {
      await onRefresh().catch(() => undefined);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimport data murid.',
      });
    } finally {
      setImporting(false);
    }
  }

  function openStudentModal(profile?: StudentProfileRow) {
    if (profile) {
      setEditingOriginalId(profile.studentId);
      setEditingOriginalUnits(
        [
          profile.beruniform?.unit,
          profile.kelab?.unit,
          profile.sukan?.unit,
          profile.rumah?.unit,
        ].filter((u): u is string => Boolean(u && u.trim()))
      );
      setNoIc(profile.noIc || profile.studentId);
      setStudentName(profile.name);
      setTahun(profile.tahun);
      setKelas(profile.kelas);
      setJantina(profile.jantina);
      setUnitBeruniform(profile.beruniform?.unit || '');
      setJawatanBeruniform(profile.beruniform?.jawatan || 'Ahli Aktif');
      setUnitKelab(profile.kelab?.unit || '');
      setJawatanKelab(profile.kelab?.jawatan || 'Ahli Aktif');
      setUnitSukan(profile.sukan?.unit || '');
      setJawatanSukan(profile.sukan?.jawatan || 'Ahli Aktif');
      setUnitRumah(profile.rumah?.unit || '');
      setJawatanRumah(profile.rumah?.jawatan || 'Ahli Aktif');
    } else {
      setEditingOriginalId(null);
      setEditingOriginalUnits([]);
      setNoIc('');
      setStudentName('');
      setTahun('Tahun 4');
      setKelas('4 Bestari');
      setJantina('L');
      setUnitBeruniform(unitsBeruniform[0]?.name || '');
      setJawatanBeruniform('Ahli Aktif');
      setUnitKelab(unitsKelab[0]?.name || '');
      setJawatanKelab('Ahli Aktif');
      setUnitSukan(unitsSukan[0]?.name || '');
      setJawatanSukan('Ahli Aktif');
      setUnitRumah(unitsRumah[0]?.name || '');
      setJawatanRumah('Ahli Aktif');
    }
    setShowModal(true);
  }

  async function handleSaveStudentProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanIc = normalizeStudentIc(noIc);
    if (!cleanIc || !studentName.trim()) {
      setFeedback({
        type: 'error',
        text: 'Sila masukkan No. Kad Pengenalan (ID Murid) dan Nama Penuh Murid.',
      });
      return;
    }
    const records: Array<{
      studentId: string;
      noIc?: string;
      name: string;
      tahun: string;
      kelas: string;
      jantina: string;
      unit: string;
      kategori: KategoriUnit;
      jawatan: string;
      skorJawatan: number;
    }> = [];

    if (unitBeruniform.trim()) {
      const j = matchJawatan(jawatanBeruniform);
      records.push({
        studentId: cleanIc,
        noIc: cleanIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitBeruniform.trim(),
        kategori: 'Unit Beruniform',
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitKelab.trim()) {
      const j = matchJawatan(jawatanKelab);
      records.push({
        studentId: cleanIc,
        noIc: cleanIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitKelab.trim(),
        kategori: 'Kelab & Persatuan',
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitSukan.trim()) {
      const j = matchJawatan(jawatanSukan);
      records.push({
        studentId: cleanIc,
        noIc: cleanIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitSukan.trim(),
        kategori: 'Sukan & Permainan',
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitRumah.trim()) {
      const j = matchJawatan(jawatanRumah);
      records.push({
        studentId: cleanIc,
        noIc: cleanIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitRumah.trim(),
        kategori: 'Rumah Sukan',
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }

    if (records.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Sila isi sekurang-kurangnya satu unit kokurikulum bagi murid ini.',
      });
      return;
    }

    setSavingStudent(true);
    try {
      const idChanged =
        Boolean(editingOriginalId) &&
        normalizeStudentIc(editingOriginalId).toLowerCase() !== cleanIc.toLowerCase();
      if (idChanged && editingOriginalId) {
        await postEkokuAction('DELETE_STUDENT', { studentId: editingOriginalId });
      } else if (editingOriginalId && editingOriginalUnits.length > 0) {
        const nextUnitKeys = new Set(records.map((r) => normalizeUnitKey(r.unit)));
        for (const origUnit of editingOriginalUnits) {
          if (!nextUnitKeys.has(normalizeUnitKey(origUnit))) {
            await postEkokuAction('DELETE_MEMBER', {
              studentId: cleanIc,
              unit: origUnit,
            });
          }
        }
      }
      // Clean up any pending placeholder row when student receives real unit(s)
      const hasPendingRow = ahli.some(
        (a) =>
          (normalizeStudentIc(a.studentId).toLowerCase() === cleanIc.toLowerCase() ||
            normalizeStudentIc(a.noIc).toLowerCase() === cleanIc.toLowerCase()) &&
          isPendingUnit(a.unit)
      );
      if (hasPendingRow) {
        await postEkokuAction('DELETE_MEMBER', {
          studentId: cleanIc,
          unit: PENDING_UNIT_LABEL,
        });
      }
      await saveMembersBatch(records);
      await onRefresh();
      setShowModal(false);
      setEditingOriginalId(null);
      setEditingOriginalUnits([]);
      setFeedback({
        type: 'success',
        text: `Maklumat lengkap murid ${studentName.trim()} (${records.length} unit) berjaya disimpan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data murid.',
      });
    } finally {
      setSavingStudent(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isGuruMode
              ? 'Senarai Data Murid (4 Unit Kokurikulum)'
              : 'Data Murid Lengkap (4 Unit Kokurikulum) & Import Excel'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isGuruMode
              ? 'Paparan baca sahaja untuk carian, tapisan, cetakan dan eksport Excel data murid.'
              : 'Isi kesemua maklumat unit murid (Unit Beruniform, Kelab & Persatuan, Sukan & Permainan, Rumah Sukan) secara Excel atau borang individu bagi aliran Tahun 4, 5 dan 6.'}
          </p>
        </div>

        {!isGuruMode && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowFormatGuide((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-slate-500" />
              <span>{showFormatGuide ? 'Sembunyi Panduan Format' : 'Lihat Panduan Format'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Muat Turun Templat Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddNewModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Murid Baharu (Tahun 4)</span>
            </button>

            <button
              type="button"
              onClick={() => openStudentModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Daftar Murid (4 Unit)</span>
            </button>
          </div>
        )}
      </div>

      {isGuruMode && (
        <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200/80 text-xs font-medium text-[#0F3D5E] no-print">
          Mod Guru Penasihat: Paparan baca sahaja. Fungsi tambah, edit, padam dan import data murid hanya dibuka kepada GPK / SU Koku.
        </div>
      )}

      {/* Sub-Tab Switcher */}
      {!isGuruMode && (
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-xl no-print">
          <button
            type="button"
            onClick={() => setViewTab('students')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeViewTab === 'students'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Senarai &amp; Import Murid
          </button>
          <button
            type="button"
            onClick={() => setViewTab('registration')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeViewTab === 'registration'
                ? 'bg-white text-[#0F3D5E] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Pendaftaran Ibu Bapa &amp; Kuota</span>
            {registrationSettings?.isOpen && (
              <span className="ml-1 inline-block w-2 h-2 rounded-full bg-emerald-500" />
            )}
          </button>
        </div>
      )}

      {activeViewTab === 'registration' ? (
        <RegistrationSettingsPanel
          ahli={ahli}
          units={units}
          registrationSettings={registrationSettings}
          schoolProfile={schoolProfile}
          onRefresh={onRefresh}
        />
      ) : (
        <>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 no-print ${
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

      {/* Panduan Format Kemasukan Data Murid (Excel) */}
      {!isGuruMode && showFormatGuide && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Panduan Format Kemasukan Data Murid (4 Unit Dalam 1 Baris Excel)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Setiap baris mewakili seorang murid lengkap dengan Unit Beruniform, Kelab & Persatuan, Sukan & Permainan serta Rumah Sukan. Muat turun templat `.xlsx` untuk contoh siap.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3D5E] hover:underline whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Muat Turun Templat (.xlsx)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="py-2.5 px-5 whitespace-nowrap">Nama Lajur Excel</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Keperluan</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Contoh Pengisian</th>
                  <th className="py-2.5 px-5">Penerangan Format</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FORMAT_COLUMNS.map((col) => (
                  <tr key={col.header} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-5 font-semibold text-slate-900 whitespace-nowrap">
                      {col.header}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={
                          col.wajib === 'Wajib'
                            ? 'font-semibold text-[#0F3D5E]'
                            : 'text-slate-600'
                        }
                      >
                        {col.wajib}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-800 whitespace-nowrap">
                      {col.contoh}
                    </td>
                    <td className="py-2.5 px-5 text-slate-600">{col.nota}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3.5 bg-slate-50/60 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-600">
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Unit Beruniform Sekolah ({unitsBeruniform.length}):
              </span>
              <span>
                {unitsBeruniform.length > 0
                  ? unitsBeruniform.map((u) => u.name).join(' · ')
                  : 'Belum ada unit — isi dalam Excel untuk auto-daftar'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Kelab & Persatuan Sekolah ({unitsKelab.length}):
              </span>
              <span>
                {unitsKelab.length > 0
                  ? unitsKelab.map((u) => u.name).join(' · ')
                  : 'Belum ada unit — isi dalam Excel untuk auto-daftar'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Sukan & Permainan Sekolah ({unitsSukan.length}):
              </span>
              <span>
                {unitsSukan.length > 0
                  ? unitsSukan.map((u) => u.name).join(' · ')
                  : 'Belum ada unit — isi dalam Excel untuk auto-daftar'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Rumah Sukan Sekolah ({unitsRumah.length}):
              </span>
              <span>
                {unitsRumah.length > 0
                  ? unitsRumah.map((u) => u.name).join(' · ')
                  : 'Belum ada unit — isi dalam Excel untuk auto-daftar'}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Excel Upload Box */}
      {!isGuruMode && (
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Muat Naik Fail Excel / Google Sheet Data Murid
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menyokong `.xlsx`, `.xls`, dan `.csv` (eksport Google Sheet). Sistem mengenal pasti kesemua 4 kategori unit dan mendaftarkan nama unit sekolah secara automatik.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors">
            <Upload className="w-4 h-4" />
            <span>Pilih Fail Excel / CSV</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                handleExcelUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>

        {/* Pure Unit List Preview */}
        {isPureUnitImport && discoveredCatalogUnits.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs">
                <span className="font-semibold text-slate-900">
                  Pratonton Senarai Unit: {importFileName}
                </span>
                {importSheetSummary && (
                  <span className="text-slate-500 ml-2">
                    ({importSheetSummary})
                  </span>
                )}
                <span className="text-slate-500 ml-2 font-mono-tabular">
                  · {discoveredCatalogUnits.length} unit dikesan
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDiscoveredCatalogUnits([]);
                    setIsPureUnitImport(false);
                    setImportFileName('');
                    setImportSheetSummary('');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleConfirmPureUnitImport}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {importing
                    ? importProgress || 'Menyimpan...'
                    : `Sahkan & Simpan ${discoveredCatalogUnits.length} Unit`}
                </button>
              </div>
            </div>
            <div className="p-4 flex flex-wrap gap-2 text-xs">
              {discoveredCatalogUnits.map((u) => (
                <div
                  key={`${u.type}-${u.name}`}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800"
                >
                  <span className="font-semibold">{u.name}</span>{' '}
                  <span className="text-slate-500">({u.type})</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Parsed Excel Preview Table */}
        {parsedRows.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs">
                <span className="font-semibold text-slate-900">
                  Pratonton Fail: {importFileName}
                </span>
                {importSheetSummary && (
                  <span className="text-slate-500 ml-2">
                    ({importSheetSummary})
                  </span>
                )}
                <span className="text-slate-500 ml-2 font-mono-tabular">
                  {validParsedRows.length} sah · {invalidParsedRows.length} ralat format · {discoveredCatalogUnits.length} unit dikesan
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
                    setDiscoveredCatalogUnits([]);
                    setImportFileName('');
                    setImportSheetSummary('');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importing || validParsedRows.length === 0}
                  onClick={handleConfirmBatchImport}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {importing
                    ? importProgress || 'Mengimport...'
                    : `Sahkan & Simpan ${validParsedRows.length} Baris`}
                </button>
              </div>
            </div>

            {invalidParsedRows.length > 0 && (
              <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
                <span className="font-semibold">
                  Perhatian: {invalidParsedRows.length} baris mempunyai ralat dan tidak akan diimport sehingga diperbetulkan (semak lajur bertanda merah di bawah).
                </span>
              </div>
            )}

            {newUnitsToRegister.length > 0 && (
              <div className="px-5 py-2.5 bg-sky-50/70 border-b border-slate-200 text-xs text-slate-700">
                <span className="font-semibold text-[#0F3D5E]">
                  Unit baharu dikenal pasti (auto-daftar semasa simpan):{' '}
                </span>
                <span>
                  {newUnitsToRegister.map((u) => `${u.name} (${u.type})`).join(', ')}
                </span>
              </div>
            )}

            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-white font-semibold text-slate-600 sticky top-0">
                    <th className="py-2.5 px-4">Baris</th>
                    <th className="py-2.5 px-4">ID & Nama Murid</th>
                    <th className="py-2.5 px-4">Aliran / Kelas</th>
                    <th className="py-2.5 px-4">Unit Kokurikulum Dikesan</th>
                    <th className="py-2.5 px-4">Semakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.map((row, idx) => {
                    const hasError = row.errors.length > 0;
                    return (
                      <tr
                        key={`${row.rowNum}-${row.studentId}-${idx}`}
                        className={hasError ? 'bg-red-50/70' : 'bg-white'}
                      >
                        <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                          {row.rowNum}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900">
                            {row.name || '—'}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">
                            {row.studentId || '—'}
                            {row.noIc && row.noIc !== row.studentId ? ` · IC: ${row.noIc}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {row.tahun} · {row.kelas || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 space-y-0.5">
                          {row.entries.map((e, i) => (
                            <div key={i}>
                              <span className="font-medium text-slate-900">{e.unit}</span>
                              <span className="text-slate-500">
                                {' '}
                                ({e.jawatan} · {e.skorJawatan}m)
                              </span>
                            </div>
                          ))}
                        </td>
                        <td className="py-2.5 px-4">
                          {hasError ? (
                            <span className="text-red-700 font-medium">
                              {row.errors.join(', ')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Sah</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Master Student Directory Table (Grouped per student showing all 4 units) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-only-sheet">
        {/* Printable Letterhead (Hidden on screen, visible on print) */}
        <PrintReportHeader
          schoolProfile={schoolProfile}
          title={`SENARAI DATA MURID KOKURIKULUM (${filteredProfiles.length} MURID)`}
          meta={`Aliran: ${tahunFilter} · Kelas: ${kelasFilter} · Unit: ${unitFilter} · L: ${filteredGenderStats.lelaki} · P: ${filteredGenderStats.perempuan}`}
        />

        <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, No. IC, kelas atau unit..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {['Semua', ...availableAliran].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTahunFilter(t);
                    setKelasFilter('Semua');
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tahunFilter === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              aria-label="Tapis mengikut kelas"
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              <option value="Semua">Semua Kelas</option>
              {availableClasses.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              aria-label="Tapis mengikut unit"
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              <option value="Semua">Semua Unit</option>
              {units.map((u) => (
                <option key={u.name} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F3D5E] bg-white border border-[#0F3D5E]/30 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Data Murid</span>
            </button>

            <button
              type="button"
              onClick={handleExportCurrentExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/70 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Eksport ke Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Counter Bilangan Murid Dipaparkan */}
        <div className="px-6 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-semibold text-slate-900 font-mono-tabular">
              Bilangan Murid: {filteredProfiles.length} / {studentProfiles.length} Murid
            </span>
            <span className="text-slate-500 font-mono-tabular">
              Lelaki: <strong className="text-slate-800">{filteredGenderStats.lelaki}</strong> · Perempuan:{' '}
              <strong className="text-slate-800">{filteredGenderStats.perempuan}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isGuruMode && ahli.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setBulkJawatanMode('legacy');
                  setBulkJawatanScope(unitFilter !== 'Semua' ? 'filtered_unit' : 'all_units');
                  setShowBulkJawatanModal(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap cursor-pointer transition-colors ${
                  jawatanBulkStats.legacyAll > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  Tukar Lalai → Ahli Aktif
                  {jawatanBulkStats.legacyAll > 0 ? ` (${jawatanBulkStats.legacyAll})` : ''}
                </span>
              </button>
            )}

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
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left border-collapse text-sm print:table-fixed print:text-[10px] print:leading-tight print:border print:border-slate-400">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 print:bg-slate-100 print:text-slate-900 print:text-[10px]">
                <th className="py-3 px-4 w-12 whitespace-nowrap print:w-[5%] print:px-1.5 print:py-1.5 print:text-center print:border print:border-slate-300">
                  Bil.
                </th>
                <th className="py-3 px-5 whitespace-nowrap print:w-[14%] print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                  ID Murid (No. IC)
                </th>
                <th className="py-3 px-4 print:w-[21%] print:px-1.5 print:py-1.5 print:border print:border-slate-300">
                  Nama Murid &amp; Aliran
                </th>
                <th className="py-3 px-4 whitespace-nowrap print:w-[15%] print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                  Unit Beruniform
                </th>
                <th className="py-3 px-4 whitespace-nowrap print:w-[15%] print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                  Kelab &amp; Persatuan
                </th>
                <th className="py-3 px-4 whitespace-nowrap print:w-[15%] print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                  Sukan &amp; Permainan
                </th>
                <th className="py-3 px-4 whitespace-nowrap print:w-[15%] print:px-1.5 print:py-1.5 print:whitespace-normal print:border print:border-slate-300">
                  Rumah Sukan
                </th>
                {!isGuruMode && (
                  <th className="py-3 px-5 text-right whitespace-nowrap no-print">Tindakan</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 print:divide-slate-300">
              {filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={isGuruMode ? 7 : 8} className="py-10 text-center text-xs text-slate-500">
                    Tiada rekod murid ditemui.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p, idx) => (
                  <tr key={p.studentId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-500 align-top print:px-1.5 print:py-1.5 print:text-[10px] print:text-center print:text-slate-800 print:border print:border-slate-300">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-5 font-mono-tabular text-xs font-medium text-slate-600 whitespace-nowrap align-top print:px-1.5 print:py-1.5 print:text-[9.5px] print:whitespace-normal print:break-all print:text-slate-800 print:border print:border-slate-300">
                      <div>{p.noIc || p.studentId}</div>
                      {p.noIc &&
                        p.studentId &&
                        normalizeStudentIc(p.noIc) !== normalizeStudentIc(p.studentId) && (
                          <div className="text-[11px] text-slate-400 mt-0.5 print:text-[9px]">
                            {p.studentId}
                          </div>
                        )}
                    </td>
                    <td className="py-3.5 px-4 align-top print:px-1.5 print:py-1.5 print:break-words print:border print:border-slate-300">
                      <div className="font-semibold text-slate-900 print:text-[10px]">{p.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5 print:text-[9px] print:text-slate-700">
                        {p.tahun} · {p.kelas} ·{' '}
                        <span
                          className={
                            p.jantina === 'L'
                              ? 'font-semibold text-blue-700 print:text-slate-800'
                              : 'font-semibold text-pink-700 print:text-slate-800'
                          }
                        >
                          {p.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top print:px-1.5 print:py-1.5 print:text-[9.5px] print:break-words print:border print:border-slate-300">
                      {p.beruniform ? (
                        <div>
                          <div className="font-medium text-slate-900">
                            {p.beruniform.unit}
                          </div>
                          <div className="text-slate-500 font-mono-tabular print:text-[9px] print:text-slate-700">
                            {p.beruniform.jawatan} ({p.beruniform.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 print:text-slate-500">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top print:px-1.5 print:py-1.5 print:text-[9.5px] print:break-words print:border print:border-slate-300">
                      {p.kelab ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.kelab.unit}</div>
                          <div className="text-slate-500 font-mono-tabular print:text-[9px] print:text-slate-700">
                            {p.kelab.jawatan} ({p.kelab.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 print:text-slate-500">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top print:px-1.5 print:py-1.5 print:text-[9.5px] print:break-words print:border print:border-slate-300">
                      {p.sukan ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.sukan.unit}</div>
                          <div className="text-slate-500 font-mono-tabular print:text-[9px] print:text-slate-700">
                            {p.sukan.jawatan} ({p.sukan.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 print:text-slate-500">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top print:px-1.5 print:py-1.5 print:text-[9.5px] print:break-words print:border print:border-slate-300">
                      {p.rumah ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.rumah.unit}</div>
                          <div className="text-slate-500 font-mono-tabular print:text-[9px] print:text-slate-700">
                            {p.rumah.jawatan} ({p.rumah.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 print:text-slate-500">Belum diisi</span>
                      )}
                    </td>
                    {!isGuruMode && (
                      <td className="py-3.5 px-5 text-right whitespace-nowrap align-top no-print">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openStudentModal(p)}
                            title="Edit Murid"
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 text-[#0F3D5E] hover:bg-sky-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudent(p)}
                            title="Padam Murid"
                            aria-label={`Padam ${p.name}`}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Printable Footer Signature Block for GPK / SU Kokurikulum */}
        <div className="hidden print:grid grid-cols-2 gap-12 pt-8 mt-4 text-xs text-slate-800 break-inside-avoid">
          <div>
            <p className="font-medium">Disediakan oleh,</p>
            <div className="h-12 border-b border-slate-500 w-64 mt-2" />
            <p className="font-semibold mt-1.5">Setiausaha Kokurikulum / Penyelaras Data</p>
            <p className="text-[11px] text-slate-600 font-mono-tabular">
              Tarikh Cetakan: {new Date().toISOString().slice(0, 10)}
            </p>
          </div>
          <div>
            <p className="font-medium">Disemak &amp; Disahkan oleh,</p>
            <div className="h-12 border-b border-slate-500 w-64 mt-2" />
            <p className="font-semibold mt-1.5">Guru Penolong Kanan Kokurikulum / Pemantau</p>
            <p className="text-[11px] text-slate-600">Tarikh: ..........................................</p>
          </div>
        </div>
      </section>

      {/* Modal Daftar / Sunting Murid Lengkap Semua 3 Unit */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl my-6 overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kemasukan Data Murid & Semua Unit Kokurikulum
                </h2>
                <p className="text-xs text-slate-500">
                  Isi maklumat asas murid serta keahlian Unit Beruniform, Kelab & Persatuan, Sukan & Permainan dan Rumah Sukan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudentProfile} className="p-6 space-y-5">
              {/* Maklumat Asas Murid */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Murid / No. Kad Pengenalan (No. IC)
                  </label>
                  <input
                    type="text"
                    value={noIc}
                    onChange={(e) => setNoIc(e.target.value)}
                    placeholder="cth: 140214105121"
                    required
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-7">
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
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jantina
                  </label>
                  <select
                    value={jantina}
                    onChange={(e) => setJantina(e.target.value as 'L' | 'P')}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="L">Lelaki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Aliran
                  </label>
                  <select
                    value={tahun}
                    onChange={(e) => setTahun(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {ALIRAN_TAHUN.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="6 Bestari"
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Semua 4 Unit Kokurikulum */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <p className="text-xs font-semibold text-slate-700">
                  Penempatan Unit Kokurikulum Murid (Pilih unit berdaftar atau taip nama unit baharu)
                </p>

                {/* 1. Unit Beruniform */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      1. Unit Beruniform
                    </label>
                    <input
                      type="text"
                      list="list-unit-beruniform"
                      value={unitBeruniform}
                      onChange={(e) => setUnitBeruniform(e.target.value)}
                      placeholder="Pilih atau taip unit beruniform..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                    <datalist id="list-unit-beruniform">
                      {unitsBeruniform.map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jawatan Beruniform
                    </label>
                    <select
                      value={jawatanBeruniform}
                      onChange={(e) => setJawatanBeruniform(e.target.value)}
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

                {/* 2. Kelab & Persatuan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      2. Kelab & Persatuan
                    </label>
                    <input
                      type="text"
                      list="list-unit-kelab"
                      value={unitKelab}
                      onChange={(e) => setUnitKelab(e.target.value)}
                      placeholder="Pilih atau taip kelab/persatuan..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                    <datalist id="list-unit-kelab">
                      {unitsKelab.map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jawatan Kelab & Persatuan
                    </label>
                    <select
                      value={jawatanKelab}
                      onChange={(e) => setJawatanKelab(e.target.value)}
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

                {/* 3. Sukan & Permainan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      3. Sukan & Permainan
                    </label>
                    <input
                      type="text"
                      list="list-unit-sukan"
                      value={unitSukan}
                      onChange={(e) => setUnitSukan(e.target.value)}
                      placeholder="Pilih atau taip sukan/permainan..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                    <datalist id="list-unit-sukan">
                      {unitsSukan.map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jawatan Sukan & Permainan
                    </label>
                    <select
                      value={jawatanSukan}
                      onChange={(e) => setJawatanSukan(e.target.value)}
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

                {/* 4. Rumah Sukan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      4. Rumah Sukan
                    </label>
                    <input
                      type="text"
                      list="list-unit-rumah"
                      value={unitRumah}
                      onChange={(e) => setUnitRumah(e.target.value)}
                      placeholder="Pilih atau taip rumah sukan..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                    <datalist id="list-unit-rumah">
                      {unitsRumah.map((u) => (
                        <option key={u.name} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Jawatan Rumah Sukan
                    </label>
                    <select
                      value={jawatanRumah}
                      onChange={(e) => setJawatanRumah(e.target.value)}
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
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
                >
                  {savingStudent ? 'Menyimpan...' : 'Simpan Data Murid'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Pengesahan Padam Murid */}
      {confirmDeleteStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Padam Rekod Murid?
            </h3>
            <p className="text-sm text-slate-600">
              Adakah anda pasti ingin memadam semua rekod unit kokurikulum bagi{' '}
              <span className="font-semibold text-slate-900">
                {confirmDeleteStudent.name}
              </span>{' '}
              ({confirmDeleteStudent.studentId})?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(null)}
                disabled={deletingStudent}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteStudent}
                disabled={deletingStudent}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deletingStudent ? 'Memadam...' : 'Padam'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tukar Jawatan Lalai → Ahli Aktif */}
      {showBulkJawatanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tukar Jawatan Lalai kepada Ahli Aktif
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Kemas kini rekod jawatan murid secara pukal kepada <strong>Ahli Aktif (4 markah)</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !bulkUpdatingJawatan && setShowBulkJawatanModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-2">
                <p className="font-semibold text-slate-700">Pilihan Rekod untuk Dikemas Kini:</p>
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkJawatanMode"
                    checked={bulkJawatanMode === 'legacy'}
                    onChange={() => setBulkJawatanMode('legacy')}
                    className="mt-0.5 accent-[#0F3D5E]"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">
                      Jawatan lalai sahaja (Ahli Biasa / kosong) → Ahli Aktif
                    </span>
                    <span className="text-slate-500">
                      Pengerusi, Naib Pengerusi, Setiausaha, Bendahari, dan AJK dikekalkan.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkJawatanMode"
                    checked={bulkJawatanMode === 'all'}
                    onChange={() => setBulkJawatanMode('all')}
                    className="mt-0.5 accent-[#0F3D5E]"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">
                      Semua murid dalam unit → Ahli Aktif (set semula penuh)
                    </span>
                    <span className="text-slate-500">
                      Menukar semua jawatan termasuk AJK/Pengerusi kepada Ahli Aktif (4 markah).
                    </span>
                  </div>
                </label>
              </div>

              {unitFilter !== 'Semua' && (
                <div className="space-y-2 pt-1">
                  <p className="font-semibold text-slate-700">Skop Unit:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkJawatanScope('all_units')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                        bulkJawatanScope === 'all_units'
                          ? 'bg-[#0F3D5E]/10 border-[#0F3D5E] text-[#0F3D5E] font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Semua Unit ({bulkJawatanMode === 'all' ? jawatanBulkStats.nonAktifAll : jawatanBulkStats.legacyAll} rekod)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkJawatanScope('filtered_unit')}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                        bulkJawatanScope === 'filtered_unit'
                          ? 'bg-[#0F3D5E]/10 border-[#0F3D5E] text-[#0F3D5E] font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {unitFilter} sahaja ({bulkJawatanMode === 'all' ? jawatanBulkStats.nonAktifUnit : jawatanBulkStats.legacyUnit} rekod)
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-mono-tabular">
                Jumlah rekod yang akan dikemas kini: <strong>{bulkTargetCount}</strong> rekod keahlian unit.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBulkJawatanModal(false)}
                disabled={bulkUpdatingJawatan}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkJawatan}
                disabled={bulkUpdatingJawatan || bulkTargetCount === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] disabled:opacity-50 cursor-pointer"
              >
                {bulkUpdatingJawatan
                  ? bulkJawatanProgress || 'Mengemas kini...'
                  : `Sahkan & Tukar (${bulkTargetCount})`}
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      <AddNewStudentsModal
        isOpen={showAddNewModal}
        onClose={() => setShowAddNewModal(false)}
        existingAhli={ahli}
        units={units}
        onRefresh={onRefresh}
        onSuccess={(msg) => setFeedback({ type: 'success', text: msg })}
      />
    </div>
  );
};
