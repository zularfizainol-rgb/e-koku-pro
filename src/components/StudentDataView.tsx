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
  UNIT_CATALOG,
} from '../types/ekoku';
import {
  DEFAULT_SCHOOL_PROFILE,
  postEkokuAction,
  saveMembersBatch,
} from '../services/ekokuApi';
import { SchoolCrestLogo, Ts25BadgeLogo } from './SchoolLogos';

interface StudentDataViewProps {
  ahli: AhliJawatan[];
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

const UNITS_BERUNIFORM = UNIT_CATALOG.filter((u) => u.type === 'Unit Beruniform');
const UNITS_KELAB = UNIT_CATALOG.filter((u) => u.type === 'Kelab & Persatuan');
const UNITS_SUKAN = UNIT_CATALOG.filter((u) => u.type === 'Sukan & Permainan');
const UNITS_RUMAH = UNIT_CATALOG.filter((u) => u.type === 'Rumah Sukan');

const ALIRAN_TAHUN = ['Tahun 4', 'Tahun 5', 'Tahun 6'];

const FORMAT_COLUMNS = [
  {
    header: 'ID Murid',
    wajib: 'Wajib',
    contoh: 'M2621',
    nota: 'Kod unik murid atau No. APDM.',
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
    wajib: 'Wajib',
    contoh: 'L atau P',
    nota: 'Masukkan L (Lelaki) atau P (Perempuan).',
  },
  {
    header: 'Tahun',
    wajib: 'Wajib',
    contoh: 'Tahun 4 / Tahun 5 / Tahun 6',
    nota: 'Aliran Tahun 4, Tahun 5 atau Tahun 6.',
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
    contoh: 'Pengakap',
    nota: 'Nama unit beruniform murid (sekurang-kurangnya 1 unit diisi).',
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
    contoh: 'Kelab STEM & Robotik',
    nota: 'Nama kelab atau persatuan murid.',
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
    contoh: 'Bola Sepak',
    nota: 'Nama sukan atau permainan murid.',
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
    contoh: 'Rumah Merah',
    nota: 'Rumah sukan murid (Rumah Merah, Rumah Biru, Rumah Hijau, Rumah Kuning).',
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

function matchUnitByType(rawUnit: string, expectedType?: KategoriUnit): string | null {
  const cleaned = rawUnit.trim().toLowerCase();
  if (!cleaned) return null;
  const pool = expectedType
    ? UNIT_CATALOG.filter((u) => u.type === expectedType)
    : UNIT_CATALOG;
  const exact = pool.find((u) => u.name.toLowerCase() === cleaned);
  if (exact) return exact.name;
  const partial = pool.find(
    (u) => u.name.toLowerCase().includes(cleaned) || cleaned.includes(u.name.toLowerCase())
  );
  return partial ? partial.name : null;
}

function matchJawatan(rawJawatan: string): { label: string; skor: number } {
  const cleaned = rawJawatan.trim().toLowerCase();
  if (!cleaned) return { label: 'Ahli Biasa', skor: 2 };
  const exact = JAWATAN_PAJSK.find((j) => j.label.toLowerCase() === cleaned);
  if (exact) return exact;
  const partial = JAWATAN_PAJSK.find((j) => j.label.toLowerCase().includes(cleaned));
  return partial || { label: 'Ahli Biasa', skor: 2 };
}

export const StudentDataView: React.FC<StudentDataViewProps> = ({
  ahli,
  schoolProfile,
  onRefresh,
}) => {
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

  const [unitBeruniform, setUnitBeruniform] = useState(UNITS_BERUNIFORM[0]?.name || '');
  const [jawatanBeruniform, setJawatanBeruniform] = useState('Ahli Aktif');

  const [unitKelab, setUnitKelab] = useState(UNITS_KELAB[0]?.name || '');
  const [jawatanKelab, setJawatanKelab] = useState('Ahli Biasa');

  const [unitSukan, setUnitSukan] = useState(UNITS_SUKAN[0]?.name || '');
  const [jawatanSukan, setJawatanSukan] = useState('Ahli Biasa');

  const [unitRumah, setUnitRumah] = useState(UNITS_RUMAH[0]?.name || '');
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
      const unitMeta = UNIT_CATALOG.find((u) => u.name === row.unit);
      const entry = { unit: row.unit, jawatan: row.jawatan, skor: row.skorJawatan };

      if (unitMeta?.type === 'Unit Beruniform') existing.beruniform = entry;
      else if (unitMeta?.type === 'Kelab & Persatuan') existing.kelab = entry;
      else if (unitMeta?.type === 'Sukan & Permainan') existing.sukan = entry;
      else if (unitMeta?.type === 'Rumah Sukan') existing.rumah = entry;

      map.set(row.studentId, existing);
    }
    return Array.from(map.values());
  }, [ahli]);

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
    const templateRows = [
      {
        'ID Murid': 'M2621',
        'No. IC': '140214105121',
        'Nama Murid': 'Ahmad Zharif bin Lokman',
        Jantina: 'L',
        Tahun: 'Tahun 6',
        Kelas: '6 Bestari',
        'Unit Beruniform': 'Pengakap',
        'Jawatan Beruniform': 'Pengerusi',
        'Kelab & Persatuan': 'Kelab STEM & Robotik',
        'Jawatan Kelab': 'Setiausaha',
        'Sukan & Permainan': 'Bola Sepak',
        'Jawatan Sukan': 'Ahli Aktif',
        'Rumah Sukan': 'Rumah Merah',
        'Jawatan Rumah Sukan': 'Pengerusi',
      },
      {
        'ID Murid': 'M2622',
        'No. IC': '150719105322',
        'Nama Murid': 'Siti Khadijah binti Roslan',
        Jantina: 'P',
        Tahun: 'Tahun 5',
        Kelas: '5 Cerdas',
        'Unit Beruniform': 'Puteri Islam',
        'Jawatan Beruniform': 'AJK',
        'Kelab & Persatuan': 'Persatuan Bahasa Melayu',
        'Jawatan Kelab': 'Naib Pengerusi',
        'Sukan & Permainan': 'Bola Jaring',
        'Jawatan Sukan': 'Bendahari',
        'Rumah Sukan': 'Rumah Biru',
        'Jawatan Rumah Sukan': 'Setiausaha',
      },
      {
        'ID Murid': 'M2623',
        'No. IC': '160108105143',
        'Nama Murid': 'Darren Lim Wei Jie',
        Jantina: 'L',
        Tahun: 'Tahun 4',
        Kelas: '4 Amanah',
        'Unit Beruniform': 'Bulan Sabit Merah Malaysia',
        'Jawatan Beruniform': 'Ahli Biasa',
        'Kelab & Persatuan': 'Kelab Alam Sekitar',
        'Jawatan Kelab': 'Ahli Aktif',
        'Sukan & Permainan': 'Badminton',
        'Jawatan Sukan': 'Ahli Biasa',
        'Rumah Sukan': 'Rumah Hijau',
        'Jawatan Rumah Sukan': 'Ahli Aktif',
      },
    ];

    const guideRows = [
      {
        'Nama Lajur': 'ID Murid & Nama Murid & Jantina & Tahun & Kelas',
        Penerangan: 'Maklumat asas murid bagi aliran Tahun 4, Tahun 5 dan Tahun 6.',
        'Nilai Sah': 'Jantina: L / P · Aliran: Tahun 4, Tahun 5, Tahun 6',
      },
      {
        'Nama Lajur': 'Unit Beruniform',
        Penerangan: 'Unit beruniform murid (isi nama penuh unit)',
        'Nilai Sah': UNITS_BERUNIFORM.map((u) => u.name).join(', '),
      },
      {
        'Nama Lajur': 'Kelab & Persatuan',
        Penerangan: 'Kelab atau persatuan murid',
        'Nilai Sah': UNITS_KELAB.map((u) => u.name).join(', '),
      },
      {
        'Nama Lajur': 'Sukan & Permainan',
        Penerangan: 'Sukan atau permainan murid',
        'Nilai Sah': UNITS_SUKAN.map((u) => u.name).join(', '),
      },
      {
        'Nama Lajur': 'Rumah Sukan',
        Penerangan: 'Rumah sukan murid',
        'Nilai Sah': UNITS_RUMAH.map((u) => u.name).join(', '),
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
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });

      if (rawObjects.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Fail Excel kosong. Sila pastikan data murid diisi pada helaian pertama.',
        });
        setParsedRows([]);
        return;
      }

      const mapped: ParsedStudentImportRow[] = rawObjects.map((row, index) => {
        const n: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          n[normalizeHeaderKey(k)] = String(v ?? '').trim();
        });

        const sNoIc = n.noic || n.ic || n.nokp || n.nokadpengenalan || n.mykid || '';
        const sId = n.idmurid || n.studentid || n.noapdm || n.apdm || n.id || sNoIc || '';
        const sName = n.namamurid || n.namapenuh || n.nama || n.name || '';
        const sJantina = resolveJantina(sName, n.jantina || n.gender || n.lp);
        const sTahun = n.tahun || n.tingkatan || n.darjah || 'Tahun 4';
        const sKelas = n.kelas || n.class || '';

        const errors: string[] = [];
        if (!sId) errors.push('ID Murid kosong');
        if (!sName) errors.push('Nama Murid kosong');
        if (!sKelas) errors.push('Kelas kosong');

        const entries: ParsedStudentImportRow['entries'] = [];

        // Support 3-unit columns
        const rawU1 = n.unitberuniform || n.beruniform || '';
        const rawJ1 = n.jawatanberuniform || '';
        if (rawU1) {
          const matched = matchUnitByType(rawU1, 'Unit Beruniform');
          if (matched) {
            const j = matchJawatan(rawJ1);
            entries.push({
              kategori: 'Unit Beruniform',
              unit: matched,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
          } else {
            errors.push(`Unit Beruniform "${rawU1}" tidak sah`);
          }
        }

        const rawU2 = n.kelabpersatuan || n.kelab || n.persatuan || '';
        const rawJ2 = n.jawatankelab || n.jawatanpersatuan || '';
        if (rawU2) {
          const matched = matchUnitByType(rawU2, 'Kelab & Persatuan');
          if (matched) {
            const j = matchJawatan(rawJ2);
            entries.push({
              kategori: 'Kelab & Persatuan',
              unit: matched,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
          } else {
            errors.push(`Kelab/Persatuan "${rawU2}" tidak sah`);
          }
        }

        const rawU3 = n.sukanpermainan || n.sukan || n.permainan || '';
        const rawJ3 = n.jawatansukan || '';
        if (rawU3) {
          const matched = matchUnitByType(rawU3, 'Sukan & Permainan');
          if (matched) {
            const j = matchJawatan(rawJ3);
            entries.push({
              kategori: 'Sukan & Permainan',
              unit: matched,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
          } else {
            errors.push(`Sukan/Permainan "${rawU3}" tidak sah`);
          }
        }

        const rawU4 = n.rumahsukan || n.rumah || '';
        const rawJ4 = n.jawatanrumahsukan || n.jawatanrumah || '';
        if (rawU4) {
          const matched = matchUnitByType(rawU4, 'Rumah Sukan');
          if (matched) {
            const j = matchJawatan(rawJ4);
            entries.push({
              kategori: 'Rumah Sukan',
              unit: matched,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
          } else {
            errors.push(`Rumah Sukan "${rawU4}" tidak sah`);
          }
        }

        // Backward compatibility for single-column 'Unit Kokurikulum'
        if (entries.length === 0 && (n.unitkokurikulum || n.unit)) {
          const rawSingle = n.unitkokurikulum || n.unit;
          const matched = matchUnitByType(rawSingle);
          if (matched) {
            const cat =
              UNIT_CATALOG.find((u) => u.name === matched)?.type || 'Unit Beruniform';
            const j = matchJawatan(n.jawatan || '');
            entries.push({
              kategori: cat,
              unit: matched,
              jawatan: j.label,
              skorJawatan: j.skor,
            });
          } else {
            errors.push(`Unit "${rawSingle}" tidak sah`);
          }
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
          kelas: sKelas,
          jantina: sJantina,
          entries,
          errors,
        };
      });

      setParsedRows(mapped);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca fail Excel.',
      });
      setParsedRows([]);
    }
  }

  const validParsedRows = parsedRows.filter((r) => r.errors.length === 0);
  const invalidParsedRows = parsedRows.filter((r) => r.errors.length > 0);

  async function handleConfirmBatchImport() {
    if (validParsedRows.length === 0) return;
    setImporting(true);
    setFeedback(null);
    try {
      const flattenedMembers = validParsedRows.flatMap((row) =>
        row.entries.map((e) => ({
          studentId: row.studentId,
          noIc: row.noIc,
          name: row.name,
          tahun: row.tahun,
          kelas: row.kelas,
          jantina: row.jantina,
          unit: e.unit,
          jawatan: e.jawatan,
          skorJawatan: e.skorJawatan,
        }))
      );

      await saveMembersBatch(flattenedMembers, (curr, total) =>
        setImportProgress(`Menyimpan ${curr} / ${total} penyertaan unit...`)
      );
      await onRefresh();
      setParsedRows([]);
      setImportFileName('');
      setImportProgress('');
      setFeedback({
        type: 'success',
        text: `Berjaya mengimport ${validParsedRows.length} murid (${flattenedMembers.length} penyertaan unit kokurikulum).`,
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
      setUnitBeruniform(UNITS_BERUNIFORM[0]?.name || '');
      setJawatanBeruniform('Ahli Biasa');
      setUnitKelab(UNITS_KELAB[0]?.name || '');
      setJawatanKelab('Ahli Biasa');
      setUnitSukan(UNITS_SUKAN[0]?.name || '');
      setJawatanSukan('Ahli Biasa');
      setUnitRumah(UNITS_RUMAH[0]?.name || '');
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
      jawatan: string;
      skorJawatan: number;
    }> = [];

    const cleanedIc = noIc.trim() || undefined;

    if (unitBeruniform) {
      const j = matchJawatan(jawatanBeruniform);
      records.push({
        studentId: studentId.trim(),
        noIc: cleanedIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitBeruniform,
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitKelab) {
      const j = matchJawatan(jawatanKelab);
      records.push({
        studentId: studentId.trim(),
        noIc: cleanedIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitKelab,
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitSukan) {
      const j = matchJawatan(jawatanSukan);
      records.push({
        studentId: studentId.trim(),
        noIc: cleanedIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitSukan,
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }
    if (unitRumah) {
      const j = matchJawatan(jawatanRumah);
      records.push({
        studentId: studentId.trim(),
        noIc: cleanedIc,
        name: studentName.trim(),
        tahun,
        kelas: kelas.trim(),
        jantina,
        unit: unitRumah,
        jawatan: j.label,
        skorJawatan: j.skor,
      });
    }

    if (records.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Sila pilih sekurang-kurangnya satu unit kokurikulum bagi murid ini.',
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
                Unit Beruniform Sah:
              </span>
              <span>{UNITS_BERUNIFORM.map((u) => u.name).join(' · ')}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Kelab & Persatuan Sah:
              </span>
              <span>{UNITS_KELAB.map((u) => u.name).join(' · ')}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Sukan & Permainan Sah:
              </span>
              <span>{UNITS_SUKAN.map((u) => u.name).join(' · ')}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block mb-0.5">
                Rumah Sukan Sah:
              </span>
              <span>{UNITS_RUMAH.map((u) => u.name).join(' · ')}</span>
            </div>
          </div>
        </section>
      )}

      {/* Excel Upload Box */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Muat Naik Fail Excel Data Murid
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menyokong `.xlsx`, `.xls`, dan `.csv`. Sistem menyemak semua 4 unit kokurikulum murid sebelum disimpan.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors">
            <Upload className="w-4 h-4" />
            <span>Pilih Fail Excel (.xlsx / .csv)</span>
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
                  {validParsedRows.length} sah · {invalidParsedRows.length} ralat format
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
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
              {UNIT_CATALOG.map((u) => (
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

              {/* Semua 3 Unit Kokurikulum */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <p className="text-xs font-semibold text-slate-700">
                  Penempatan Unit Kokurikulum Murid (PAJSK)
                </p>

                {/* 1. Unit Beruniform */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      1. Unit Beruniform
                    </label>
                    <select
                      value={unitBeruniform}
                      onChange={(e) => setUnitBeruniform(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Tidak Berkenaan --</option>
                      {UNITS_BERUNIFORM.map((u) => (
                        <option key={u.name} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </select>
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
                    <select
                      value={unitKelab}
                      onChange={(e) => setUnitKelab(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Tidak Berkenaan --</option>
                      {UNITS_KELAB.map((u) => (
                        <option key={u.name} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </select>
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
                    <select
                      value={unitSukan}
                      onChange={(e) => setUnitSukan(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Tidak Berkenaan --</option>
                      {UNITS_SUKAN.map((u) => (
                        <option key={u.name} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </select>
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
                    <select
                      value={unitRumah}
                      onChange={(e) => setUnitRumah(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Tidak Berkenaan --</option>
                      {UNITS_RUMAH.map((u) => (
                        <option key={u.name} value={u.name}>
                          {u.name}
                        </option>
                      ))}
                    </select>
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
