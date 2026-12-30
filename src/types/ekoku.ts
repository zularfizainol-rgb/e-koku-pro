export type KategoriUnit =
  | 'Unit Beruniform'
  | 'Kelab & Persatuan'
  | 'Sukan & Permainan'
  | 'Rumah Sukan';

export type StatusLaporan = 'Menunggu Pengesahan' | 'Disahkan';

export type PerananPengguna = 'Guru Penasihat' | 'GPK / SU Koku';

export type JenisLaporanOPR =
  | 'Laporan Perjumpaan Mingguan'
  | 'Laporan Perhimpunan Bulanan Kokurikulum'
  | 'Laporan Pertandingan / Program';

export interface SchoolProfile {
  schoolName: string;
  schoolCode: string;
  headmasterName?: string;
  schoolLogo: string;
  ts25Logo: string;
}

export interface LaporanOPR {
  id: number;
  reportCategory?: JenisLaporanOPR | string;
  type: KategoriUnit | string;
  unit: string;
  week: string;
  date: string;
  attendance: string;
  location?: string;
  administrator?: string;
  objective?: string;
  constraints?: string;
  participantCount?: string;
  achievement?: string;
  pikebm: string;
  kbat: string;
  title: string;
  summary: string;
  impact: string;
  teacher: string;
  status: StatusLaporan | string;
  verifiedBy: string;
  verifiedDate: string;
  photoTheme?: string;
  customImages: string[];
}

export interface TakwimItem {
  id?: number;
  date: string;
  title: string;
  cat: string;
  status: string;
  linkedId?: number | null;
}

export interface SilibusRow {
  unit: string;
  week: string;
  topic: string;
  skill: string;
  done: boolean | string;
  pdfUrl?: string;
}

export interface CartaRow {
  unit: string;
  fileUrl: string;
  fileName: string;
  updatedAt: string;
}

export interface AhliJawatan {
  studentId: string;
  noIc?: string;
  name: string;
  tahun: string;
  kelas: string;
  kategori?: KategoriUnit | string;
  unit: string;
  jawatan: string;
  skorJawatan: number;
  jantina?: 'L' | 'P' | string;
}

export function resolveJantina(name: string, explicit?: string): 'L' | 'P' {
  const val = String(explicit || '').trim().toUpperCase();
  if (val === 'L' || val === 'LELAKI' || val === 'M') return 'L';
  if (val === 'P' || val === 'PEREMPUAN' || val === 'F') return 'P';
  const lower = name.toLowerCase();
  if (
    lower.includes(' binti ') ||
    lower.includes(' bt ') ||
    lower.includes(' a/p ') ||
    lower.startsWith('nur') ||
    lower.startsWith('putri') ||
    lower.startsWith('siti') ||
    lower.startsWith('syafiqah') ||
    lower.startsWith('kavitha')
  ) {
    return 'P';
  }
  return 'L';
}

export interface RekodKehadiran {
  unit: string;
  week: string;
  date: string;
  totalAhli: number;
  totalHadir: number;
  absentIds: string[];
  absentNames: string;
}

export interface UnitCatalogItem {
  name: string;
  type: KategoriUnit;
}

export const KATEGORI_UNIT_LIST: KategoriUnit[] = [
  'Unit Beruniform',
  'Kelab & Persatuan',
  'Sukan & Permainan',
  'Rumah Sukan',
];

export interface UnitRegistrationRule {
  enabled: boolean;
  quota: number; // 0 = tiada had kuota keseluruhan
  quotaL?: number; // 0 / undefined = tiada had kuota lelaki
  quotaP?: number; // 0 / undefined = tiada had kuota perempuan
}

export interface RegistrationSettings {
  isOpen: boolean;
  allowedStreams: string[]; // cth: ['Tahun 4'] atau ['Tahun 4', 'Tahun 5', 'Tahun 6']
  lockAfterSubmit: boolean;
  allowRumahSukanEdit: boolean;
  note?: string;
  unitRules: Record<string, UnitRegistrationRule>; // keyed by normalized lowercase unit name
}

export const DEFAULT_REGISTRATION_SETTINGS: RegistrationSettings = {
  isOpen: false,
  allowedStreams: ['Tahun 4'],
  lockAfterSubmit: true,
  allowRumahSukanEdit: true,
  note: '',
  unitRules: {},
};

export interface AdminAuthStatus {
  configured: boolean;
  source: 'env' | 'db' | 'gas' | 'none';
}

export const BORANG_KATEGORI_LIST = [
  'Kejohanan / MSSM',
  'Kebenaran & Kesihatan',
  'Pendaftaran & Keahlian',
  'Aktiviti & Program',
  'Lain-lain',
] as const;

export type KategoriBorang = (typeof BORANG_KATEGORI_LIST)[number];

export interface BorangItem {
  id: string;
  title: string;
  code?: string;
  category: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileType?: 'pdf' | 'image';
  isDefault?: boolean;
  updatedAt: string;
}

export interface TakwimSukanItem {
  id: string;
  year: number;
  title: string;
  referenceNo?: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileType?: 'pdf' | 'image';
  isDefault?: boolean;
  updatedAt: string;
}

export type UnitDocumentCategory =
  | 'perlembagaan'
  | 'ajk'
  | 'surat'
  | 'rancangan'
  | 'carta'
  | 'minit';

export interface UnitDocumentItem {
  id: string;
  unit: string;
  category: UnitDocumentCategory;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileType?: 'pdf' | 'image';
  updatedAt: string;
}

export interface EkokuDataset {
  status: 'success' | 'error';
  message?: string;
  schoolProfile?: SchoolProfile;
  gasConfig?: {
    mode: 'local' | 'gas';
    gasUrl?: string;
  };
  adminAuthStatus?: AdminAuthStatus;
  units?: UnitCatalogItem[];
  reports: LaporanOPR[];
  takwim: TakwimItem[];
  takwimSukan?: TakwimSukanItem[];
  silibus: SilibusRow[];
  carta: CartaRow[];
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
  borang?: BorangItem[];
  unitDocuments?: UnitDocumentItem[];
  registrationSettings?: RegistrationSettings;
}

export const UNIT_CATALOG: UnitCatalogItem[] = [];

export const MINGGU_OPTIONS = Array.from({ length: 12 }, (_, i) => `Minggu ${i + 1}`);

export const PIKEBM_OPTIONS = [
  'Bisik-Bisik',
  'Akhbar Pembuka Minda',
  'Sketsa Spontan',
  'Teka Kata',
  'Bicara Berirama',
  'Diorama Bahasa',
  'Sahibba Kokurikulum',
];

export const KBAT_OPTIONS = [
  'Mengaplikasi',
  'Menganalisis',
  'Menilai',
  'Mencipta',
];

export const JAWATAN_PAJSK: { label: string; skor: number }[] = [
  { label: 'Pengerusi', skor: 10 },
  { label: 'Naib Pengerusi', skor: 8 },
  { label: 'Setiausaha', skor: 8 },
  { label: 'Bendahari', skor: 8 },
  { label: 'Penolong Setiausaha', skor: 6 },
  { label: 'Penolong Bendahari', skor: 6 },
  { label: 'AJK', skor: 6 },
  { label: 'Ahli Aktif', skor: 4 },
  { label: 'Ahli Biasa', skor: 2 },
];

export const TAKWIM_CATEGORIES = [
  'Perjumpaan Mingguan',
  'Perhimpunan Bulanan',
  'Pertandingan / Karnival',
  'Perkhemahan / Kursus',
  'Mesyuarat Agung / Penyelarasan',
];

export const TAKWIM_STATUS_OPTIONS = ['Dirancang', 'Selesai', 'Ditangguh'] as const;

export const REPORT_CATEGORY_OPTIONS: JenisLaporanOPR[] = [
  'Laporan Perjumpaan Mingguan',
  'Laporan Perhimpunan Bulanan Kokurikulum',
  'Laporan Pertandingan / Program',
];

export const BULAN_OPTIONS = [
  'Bulan Januari',
  'Bulan Februari',
  'Bulan Mac',
  'Bulan April',
  'Bulan Mei',
  'Bulan Jun',
  'Bulan Julai',
  'Bulan Ogos',
  'Bulan September',
  'Bulan Oktober',
  'Bulan November',
  'Bulan Disember',
];

export const PERINGKAT_PROGRAM_OPTIONS = [
  'Sekolah',
  'Daerah',
  'Negeri',
  'Kebangsaan',
];

export const PENCAPAIAN_OPTIONS = [
  'Johan',
  'Naib Johan',
  'Ketiga',
  'Keempat',
  'Kelima',
  'Penyertaan',
];

