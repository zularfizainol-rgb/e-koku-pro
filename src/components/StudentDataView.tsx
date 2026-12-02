import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Pencil,
  Printer,
  Search,
  Trash2,
  Upload,
  UserPlus,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  AhliJawatan,
  JAWATAN_PAJSK,
  KategoriUnit,
  resolveJantina,
  SchoolProfile,
  UnitCatalogItem,
} from '../types/ekoku';
import {
  DEFAULT_SCHOOL_PROFILE,
  postEkokuAction,
  saveMembersBatch,
} from '../services/ekokuApi';
import { findUnitKategori, normalizeKategoriUnit } from '../utils/unitCatalog';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface StudentDataViewProps {
  ahli: AhliJawatan[];
  units: UnitCatalogItem[];
  schoolProfile?: SchoolProfile;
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
    wajib: 'Wajib / Auto IC',
    contoh: 'M2621',
    nota: 'Kod unik murid / No. APDM (jika kosong, sistem guna No. IC).',
  },
  {
    header: 'No. IC',
    wajib: 'Digalakkan',
    contoh: '140214105121',
    nota: 'No. Kad Pengenalan / MyKid murid (untuk semakan ibu bapa).',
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
    nota: 'Lalai: Ahli Biasa (2 markah) jika dikosongkan.',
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
    nota: 'Lalai: Ahli Biasa (2 markah) jika dikosongkan.',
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
    nota: 'Lalai: Ahli Biasa (2 markah) jika dikosongkan.',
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
    contoh: 'Ahli Biasa',
    nota: 'Lalai: Ahli Biasa (2 markah) jika dikosongkan.',
  },
];

function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickColValue(n: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (n[key]) return n[key];
  }
  return '';
}

function normalizeTahunValue(raw: string, fallbackKelas = ''): string {
  const cleaned = raw.trim();
  if (cleaned) {
    if (/^[1-6]$/.test(cleaned)) return `Tahun ${cleaned}`;
    const dMatch = cleaned.match(/^(?:d|t|tahun|darjah)\s*([1-6])\b/i);
    if (dMatch) return `Tahun ${dMatch[1]}`;
    return cleaned;
  }
  const classMatch = fallbackKelas.trim().match(/^([1-6])\b/);
  if (classMatch) return `Tahun ${classMatch[1]}`;
  return 'Tahun 4';
}

function extractSheetObjects(sheet: XLSX.WorkSheet): Record<string, unknown>[] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  });
  if (matrix.length === 0) return [];

  // Find first row that looks like a header row (supports school title banners in top rows)
  let headerRowIdx = 0;
  const headerHints = [
    'namamurid',
    'nama',
    'idmurid',
    'noic',
    'nokp',
    'unitberuniform',
    'beruniform',
    'kelabpersatuan',
    'kelab',
    'sukanpermainan',
    'sukan',
    'rumahsukan',
    'unitkokurikulum',
    'namaunit',
    'kelas',
  ];

  const scanLimit = Math.min(matrix.length, 10);
  for (let r = 0; r < scanLimit; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const normalizedCells = row.map((cell) => normalizeHeaderKey(String(cell ?? '')));
    const hitCount = normalizedCells.filter((c) =>
      headerHints.some((hint) => c === hint || (c.length >= 4 && c.includes(hint)))
    ).length;
    if (hitCount >= 2) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = (Array.isArray(matrix[headerRowIdx]) ? matrix[headerRowIdx] : []).map(
    (cell, colIdx) => {
      const text = String(cell ?? '').trim();
      return text || `Col_${colIdx + 1}`;
    }
  );

  const objects: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasAnyValue = row.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;
    const obj: Record<string, unknown> = {};
    headerRow.forEach((header, idx) => {
      obj[header] = row[idx] ?? '';
    });
    objects.push(obj);
  }
  return objects;
}

function resolveUploadedUnitName(
  rawUnit: string,
  expectedType: KategoriUnit,
  catalog: UnitCatalogItem[]
): string {
  const cleaned = rawUnit.trim();
  const lower = cleaned.toLowerCase();
  const existing = catalog.find(
    (u) => u.type === expectedType && u.name.trim().toLowerCase() === lower
  );
  return existing ? existing.name : cleaned;
}

function matchJawatan(rawJawatan: string): { label: string; skor: number } {
  const cleaned = rawJawatan.trim().toLowerCase();
  if (!cleaned) return { label: 'Ahli Biasa', skor: 2 };
  const exact = JAWATAN_PAJSK.find((j) => j.label.toLowerCase() === cleaned);
  if (exact) return exact;
  const partial = JAWATAN_PAJSK.find(
    (j) => cleaned.includes(j.label.toLowerCase()) || j.label.toLowerCase().includes(cleaned)
  );
  return partial || { label: rawJawatan.trim(), skor: 2 };
}

export const StudentDataView: React.FC<StudentDataViewProps> = ({
  ahli,
  units,
  schoolProfile,
  onRefresh,
}) => {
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
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Multi-unit Student Modal (All 4 co-curricular units in one form)
  const [showModal, setShowModal] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [noIc, setNoIc] = useState('');
  const [studentName, setStudentName] = useState('');
  const [tahun, setTahun] = useState('Tahun 6');
  const [kelas, setKelas] = useState('6 Bestari');
  const [jantina, setJantina] = useState<'L' | 'P'>('L');

  const [unitBeruniform, setUnitBeruniform] = useState('');
  const [jawatanBeruniform, setJawatanBeruniform] = useState('Ahli Aktif');

  const [unitKelab, setUnitKelab] = useState('');
  const [jawatanKelab, setJawatanKelab] = useState('Ahli Biasa');

  const [unitSukan, setUnitSukan] = useState('');
  const [jawatanSukan, setJawatanSukan] = useState('Ahli Biasa');

  const [unitRumah, setUnitRumah] = useState('');
  const [jawatanRumah, setJawatanRumah] = useState('Ahli Biasa');

  const [savingStudent, setSavingStudent] = useState(false);

  // Group Ahli_Jawatan rows by studentId so each student displays all 4 units cleanly
  const studentProfiles = useMemo<StudentProfileRow[]>(() => {
    const map = new Map<string, StudentProfileRow>();
    for (const row of ahli) {
      const existing = map.get(row.studentId) || {
        studentId: row.studentId,
        noIc: row.noIc,
        name: row.name,
        tahun: row.tahun,
        kelas: row.kelas,
        jantina: resolveJantina(row.name, row.jantina),
      };
      if (!existing.noIc && row.noIc) existing.noIc = row.noIc;
      const resolvedCat = findUnitKategori(row.unit, units, row.kategori);
      const entry = { unit: row.unit, jawatan: row.jawatan, skor: row.skorJawatan };

      if (resolvedCat === 'Unit Beruniform') existing.beruniform = entry;
      else if (resolvedCat === 'Kelab & Persatuan') existing.kelab = entry;
      else if (resolvedCat === 'Sukan & Permainan') existing.sukan = entry;
      else if (resolvedCat === 'Rumah Sukan') existing.rumah = entry;

      map.set(row.studentId, existing);
    }
    return Array.from(map.values());
  }, [ahli, units]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    for (const p of studentProfiles) {
      if (tahunFilter !== 'Semua' && p.tahun !== tahunFilter) continue;
      if (p.kelas.trim()) set.add(p.kelas.trim());
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [studentProfiles, tahunFilter]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentProfiles.filter((p) => {
      const matchTahun = tahunFilter === 'Semua' || p.tahun === tahunFilter;
      const matchKelas = kelasFilter === 'Semua' || p.kelas.trim() === kelasFilter;
      const matchUnit =
        unitFilter === 'Semua' ||
        p.beruniform?.unit === unitFilter ||
        p.kelab?.unit === unitFilter ||
        p.sukan?.unit === unitFilter ||
        p.rumah?.unit === unitFilter;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.studentId.toLowerCase().includes(q) ||
        (p.noIc || '').toLowerCase().includes(q) ||
        p.kelas.toLowerCase().includes(q) ||
        (p.beruniform?.unit || '').toLowerCase().includes(q) ||
        (p.kelab?.unit || '').toLowerCase().includes(q) ||
        (p.sukan?.unit || '').toLowerCase().includes(q) ||
        (p.rumah?.unit || '').toLowerCase().includes(q);
      return matchTahun && matchKelas && matchUnit && matchQ;
    });
  }, [studentProfiles, search, tahunFilter, kelasFilter, unitFilter]);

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
        'ID Murid': 'M2621',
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
        Penerangan: 'Jawatan PAJSK murid bagi setiap unit (kosongkan untuk Ahli Biasa)',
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
    const exportRows = filteredProfiles.map((p) => ({
      'ID Murid': p.studentId,
      'No. IC': p.noIc || '',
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
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws['!cols'] = [
      { wch: 12 },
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
    setDiscoveredCatalogUnits([]);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const rawObjects =
        wb.SheetNames.map((name) => extractSheetObjects(wb.Sheets[name])).find(
          (rows) => rows.length > 0
        ) || [];

      if (rawObjects.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Fail Excel / CSV kosong. Sila pastikan helaian mengandungi baris pengepala lajur dan data.',
        });
        setParsedRows([]);
        return;
      }

      const discoveredMap = new Map<string, UnitCatalogItem>();
      const registerDiscovered = (name: string, type: KategoriUnit) => {
        const cleaned = name.trim();
        if (!cleaned) return;
        const k = cleaned.toLowerCase();
        if (!discoveredMap.has(k)) {
          discoveredMap.set(k, { name: cleaned, type });
        }
      };

      const mapped: ParsedStudentImportRow[] = rawObjects.map((row, index) => {
        const n: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          n[normalizeHeaderKey(k)] = String(v ?? '').trim();
        });

        const sNoIc = pickColValue(n, [
          'noic',
          'ic',
          'nokp',
          'kp',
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
        const explicitId = pickColValue(n, [
          'idmurid',
          'studentid',
          'noapdm',
          'apdm',
          'kodmurid',
          'nomurid',
          'id',
        ]);
        const sId =
          explicitId ||
          sNoIc ||
          (sName ? `M${String(index + 1).padStart(4, '0')}` : '');
        const sJantina = resolveJantina(
          sName,
          pickColValue(n, ['jantina', 'gender', 'lp', 'sex'])
        );
        const sKelas = pickColValue(n, ['kelas', 'class', 'namakelas', 'kelasmurid']);
        const sTahun = normalizeTahunValue(
          pickColValue(n, ['tahun', 'aliran', 'darjah', 'tingkatan', 'year', 'level']),
          sKelas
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
        if (rawU1) {
          const unitName = resolveUploadedUnitName(rawU1, 'Unit Beruniform', units);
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
        if (rawU2) {
          const unitName = resolveUploadedUnitName(rawU2, 'Kelab & Persatuan', units);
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
        if (rawU3) {
          const unitName = resolveUploadedUnitName(rawU3, 'Sukan & Permainan', units);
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
        if (rawU4) {
          const unitName = resolveUploadedUnitName(rawU4, 'Rumah Sukan', units);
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
        if (entries.length === 0 && rawSingle) {
          const explicitKat = normalizeKategoriUnit(
            pickColValue(n, ['kategori', 'kategoriunit', 'unitutama', 'jenisunit', 'type', 'category'])
          );
          const resolvedCat = explicitKat || findUnitKategori(rawSingle, units);
          const unitName = resolveUploadedUnitName(rawSingle, resolvedCat, units);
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
          rowNum: index + 2,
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
    const existingLower = new Set(units.map((u) => u.name.trim().toLowerCase()));
    return discoveredCatalogUnits.filter(
      (u) => !existingLower.has(u.name.trim().toLowerCase())
    );
  }, [discoveredCatalogUnits, units]);

  async function handleConfirmBatchImport() {
    if (validParsedRows.length === 0) return;
    setImporting(true);
    setFeedback(null);
    try {
      const uniqueUnitsMap = new Map<string, UnitCatalogItem>();
      validParsedRows.forEach((row) => {
        row.entries.forEach((e) => {
          const key = e.unit.trim().toLowerCase();
          if (key && !uniqueUnitsMap.has(key)) {
            uniqueUnitsMap.set(key, { name: e.unit.trim(), type: e.kategori });
          }
        });
      });

      const discoveredUnitsList = Array.from(uniqueUnitsMap.values());
      if (discoveredUnitsList.length > 0) {
        setImportProgress(`Mendaftarkan ${discoveredUnitsList.length} unit kokurikulum...`);
        await postEkokuAction('SAVE_UNITS', discoveredUnitsList);
      }

      const flattenedMembers = validParsedRows.flatMap((row) =>
        row.entries.map((e) => ({
          studentId: row.studentId,
          noIc: row.noIc,
          name: row.name,
          tahun: row.tahun,
          kelas: row.kelas,
          jantina: row.jantina,
          unit: e.unit,
          kategori: e.kategori,
          jawatan: e.jawatan,
          skorJawatan: e.skorJawatan,
        }))
      );

      await saveMembersBatch(flattenedMembers, (curr, total) =>
        setImportProgress(`Menyimpan ${curr} / ${total} penyertaan unit...`)
      );
      await onRefresh();
      setParsedRows([]);
      setDiscoveredCatalogUnits([]);
      setImportFileName('');
      setImportProgress('');
      setFeedback({
        type: 'success',
        text: `Berjaya mengimport ${validParsedRows.length} murid (${flattenedMembers.length} penyertaan unit) dan mengesahkan ${discoveredUnitsList.length} unit kokurikulum sekolah.`,
      });
    } catch (err) {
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
      setStudentId(profile.studentId);
      setNoIc(profile.noIc || '');
      setStudentName(profile.name);
      setTahun(profile.tahun);
      setKelas(profile.kelas);
      setJantina(profile.jantina);
      setUnitBeruniform(profile.beruniform?.unit || '');
      setJawatanBeruniform(profile.beruniform?.jawatan || 'Ahli Biasa');
      setUnitKelab(profile.kelab?.unit || '');
      setJawatanKelab(profile.kelab?.jawatan || 'Ahli Biasa');
      setUnitSukan(profile.sukan?.unit || '');
      setJawatanSukan(profile.sukan?.jawatan || 'Ahli Biasa');
      setUnitRumah(profile.rumah?.unit || '');
      setJawatanRumah(profile.rumah?.jawatan || 'Ahli Biasa');
    } else {
      setStudentId(`M${Math.floor(2620 + Math.random() * 900)}`);
      setNoIc('');
      setStudentName('');
      setTahun('Tahun 4');
      setKelas('4 Bestari');
      setJantina('L');
      setUnitBeruniform(unitsBeruniform[0]?.name || '');
      setJawatanBeruniform('Ahli Biasa');
      setUnitKelab(unitsKelab[0]?.name || '');
      setJawatanKelab('Ahli Biasa');
      setUnitSukan(unitsSukan[0]?.name || '');
      setJawatanSukan('Ahli Biasa');
      setUnitRumah(unitsRumah[0]?.name || '');
      setJawatanRumah('Ahli Biasa');
    }
    setShowModal(true);
  }

  async function handleSaveStudentProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId.trim() || !studentName.trim()) return;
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

    const cleanedIc = noIc.trim() || undefined;

    if (unitBeruniform.trim()) {
      const j = matchJawatan(jawatanBeruniform);
      records.push({
        studentId: studentId.trim(),
        noIc: cleanedIc,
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
        studentId: studentId.trim(),
        noIc: cleanedIc,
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
        studentId: studentId.trim(),
        noIc: cleanedIc,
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
        studentId: studentId.trim(),
        noIc: cleanedIc,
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
      await saveMembersBatch(records);
      await onRefresh();
      setShowModal(false);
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
            Data Murid Lengkap (4 Unit Kokurikulum) & Import Excel
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Isi kesemua maklumat unit murid (Unit Beruniform, Kelab & Persatuan, Sukan & Permainan, Rumah Sukan) secara Excel atau borang individu bagi aliran Tahun 4, 5 dan 6.
          </p>
        </div>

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
            onClick={() => openStudentModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D5E] rounded-lg hover:bg-[#0B2E47] whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Daftar Murid (4 Unit)</span>
          </button>
        </div>
      </div>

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
      {showFormatGuide && (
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

        {/* Parsed Excel Preview Table */}
        {parsedRows.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs">
                <span className="font-semibold text-slate-900">
                  Pratonton Fail: {importFileName}
                </span>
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
                    : `Sahkan & Simpan ${validParsedRows.length} Murid`}
                </button>
              </div>
            </div>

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
                  {parsedRows.map((row) => {
                    const hasError = row.errors.length > 0;
                    return (
                      <tr
                        key={row.rowNum}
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

      {/* Master Student Directory Table (Grouped per student showing all 4 units) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-only-sheet">
        {/* Printable Letterhead (Hidden on screen, visible on print) */}
        <div className="hidden print:flex items-center justify-between gap-4 pb-4 mb-4 border-b-2 border-slate-800">
          <div className="flex items-center gap-2">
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
          <div className="text-center flex-1">
            <p className="text-sm font-bold uppercase text-slate-900">
              {schoolProfile?.schoolName || DEFAULT_SCHOOL_PROFILE.schoolName}
            </p>
            <p className="text-xs font-semibold text-slate-600 font-mono-tabular">
              KOD SEKOLAH: {schoolProfile?.schoolCode || DEFAULT_SCHOOL_PROFILE.schoolCode}
            </p>
            <p className="text-xs font-bold text-slate-900 mt-1">
              SENARAI DATA MURID KOKURIKULUM ({filteredProfiles.length} Murid)
            </p>
            <p className="text-[11px] text-slate-600">
              Aliran: {tahunFilter} · Kelas: {kelasFilter} · Unit: {unitFilter}
            </p>
          </div>
          <div className="w-12" />
        </div>

        <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, ID, kelas atau unit..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {['Semua', ...ALIRAN_TAHUN].map((t) => (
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">ID Murid</th>
                <th className="py-3 px-4">Nama Murid & Aliran</th>
                <th className="py-3 px-4 whitespace-nowrap">Unit Beruniform</th>
                <th className="py-3 px-4 whitespace-nowrap">Kelab & Persatuan</th>
                <th className="py-3 px-4 whitespace-nowrap">Sukan & Permainan</th>
                <th className="py-3 px-4 whitespace-nowrap">Rumah Sukan</th>
                <th className="py-3 px-5 text-right whitespace-nowrap no-print">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProfiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Tiada rekod murid ditemui.
                  </td>
                </tr>
              ) : (
                filteredProfiles.map((p) => (
                  <tr key={p.studentId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono-tabular text-xs font-medium text-slate-600 whitespace-nowrap align-top">
                      <div>{p.studentId}</div>
                      {p.noIc && (
                        <div className="text-[11px] text-slate-400 mt-0.5">{p.noIc}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {p.tahun} · {p.kelas} ·{' '}
                        <span
                          className={
                            p.jantina === 'L'
                              ? 'font-semibold text-blue-700'
                              : 'font-semibold text-pink-700'
                          }
                        >
                          {p.jantina === 'L' ? 'Lelaki' : 'Perempuan'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top">
                      {p.beruniform ? (
                        <div>
                          <div className="font-medium text-slate-900">
                            {p.beruniform.unit}
                          </div>
                          <div className="text-slate-500 font-mono-tabular">
                            {p.beruniform.jawatan} ({p.beruniform.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top">
                      {p.kelab ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.kelab.unit}</div>
                          <div className="text-slate-500 font-mono-tabular">
                            {p.kelab.jawatan} ({p.kelab.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top">
                      {p.sukan ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.sukan.unit}</div>
                          <div className="text-slate-500 font-mono-tabular">
                            {p.sukan.jawatan} ({p.sukan.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top">
                      {p.rumah ? (
                        <div>
                          <div className="font-medium text-slate-900">{p.rumah.unit}</div>
                          <div className="text-slate-500 font-mono-tabular">
                            {p.rumah.jawatan} ({p.rumah.skor}m)
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ID Murid
                  </label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    No. Kad Pengenalan (No. IC)
                  </label>
                  <input
                    type="text"
                    value={noIc}
                    onChange={(e) => setNoIc(e.target.value)}
                    placeholder="cth: 140214105121"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-5">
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
    </div>
  );
};
