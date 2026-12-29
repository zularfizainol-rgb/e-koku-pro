import { BorangItem } from '../types/ekoku';

export const DEFAULT_BORANG_LIST: BorangItem[] = [
  {
    id: 'default-r01-mssm',
    code: 'R01',
    title: 'Borang Pendaftaran Individu MSSM (R01)',
    category: 'Kejohanan / MSSM',
    description:
      'Borang pendaftaran atlet individu sekolah bagi kejohanan Majlis Sukan Sekolah Malaysia (MSSM) lengkap dengan akuan ibu bapa, Guru Besar/GPK dan pengurus pasukan.',
    fileUrl: '/assets/aistudio/R01__1__2c4373ac.pdf',
    fileName: 'Borang_R01_Pendaftaran_Individu_MSSM.pdf',
    fileType: 'pdf',
    isDefault: true,
    updatedAt: 'Borang Rasmi',
  },
  {
    id: 'default-r02-mssm',
    code: 'R02',
    title: 'Borang Pendaftaran Pasukan MSSM (R02)',
    category: 'Kejohanan / MSSM',
    description:
      'Borang senarai pendaftaran pegawai dan pemain pasukan sekolah (sehingga 25 pemain) bagi kejohanan MSSM.',
    fileUrl: '/assets/aistudio/R02_00f22983.pdf',
    fileName: 'Borang_R02_Pendaftaran_Pasukan_MSSM.pdf',
    fileType: 'pdf',
    isDefault: true,
    updatedAt: 'Borang Rasmi',
  },
  {
    id: 'default-kebenaran-ibubapa',
    code: 'KB-01',
    title: 'Surat Kebenaran Menyertai Aktiviti Luar Sekolah',
    category: 'Kebenaran & Kesihatan',
    description:
      'Borang kebenaran ibu bapa / penjaga bagi murid menyertai aktiviti kokurikulum, pertandingan, atau program luar sekolah termasuk pengakuan saksi.',
    fileUrl: '/assets/aistudio/BORANG_KEBENARAN_IBUBAPA_MENYERTAI_AKTIVITI_02d780d7.pdf',
    fileName: 'Borang_Kebenaran_Ibu_Bapa.pdf',
    fileType: 'pdf',
    isDefault: true,
    updatedAt: 'Borang Rasmi',
  },
  {
    id: 'default-perakuan-kesihatan',
    code: 'PK-01',
    title: 'Borang Perakuan Kesihatan Murid',
    category: 'Kebenaran & Kesihatan',
    description:
      'Borang perakuan kesihatan dan rekod perubatan murid (tetanus, alergi, sejarah penyakit, kumpulan darah & rhesus) sebelum menyertai aktiviti kokurikulum.',
    fileUrl: '/assets/aistudio/BORANG_PERAKUAN_KESIHATAN_MURID_3e0f50ea.pdf',
    fileName: 'Borang_Perakuan_Kesihatan_Murid.pdf',
    fileType: 'pdf',
    isDefault: true,
    updatedAt: 'Borang Rasmi',
  },
];

export const DEFAULT_BORANG_IDS = new Set(DEFAULT_BORANG_LIST.map((b) => b.id));

export function isSafeBorangUrl(rawUrl?: string | null): boolean {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (url.startsWith('/assets/') || url.startsWith('/uploads/')) {
    return !url.includes('..');
  }
  if (url.startsWith('data:application/pdf;base64,')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function detectBorangFileType(fileUrl?: string, fileName?: string, explicit?: string): 'pdf' | 'image' {
  if (explicit === 'image' || explicit === 'pdf') return explicit;
  const url = String(fileUrl || '').toLowerCase();
  const name = String(fileName || '').toLowerCase();
  if (url.startsWith('data:image/') || /\.(png|jpe?g|webp)(\?|$)/i.test(name) || /\.(png|jpe?g|webp)(\?|$)/i.test(url)) {
    return 'image';
  }
  return 'pdf';
}

export function toDrivePreviewUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  const match =
    trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i) ||
    trimmed.match(/drive\.google\.com\/uc\?(?:export=\w+&)?id=([a-zA-Z0-9_-]+)/i);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return trimmed;
}

export function isExternalDriveUrl(rawUrl: string): boolean {
  return /drive\.google\.com|docs\.google\.com/i.test(String(rawUrl || ''));
}

export function mergeBorangWithDefaults(customBorang?: BorangItem[] | null): BorangItem[] {
  const safeCustom = Array.isArray(customBorang)
    ? customBorang
        .filter((item) => item && item.id && item.title && isSafeBorangUrl(item.fileUrl))
        .map((item) => ({
          ...item,
          fileType: detectBorangFileType(item.fileUrl, item.fileName, item.fileType),
          isDefault: DEFAULT_BORANG_IDS.has(item.id) ? true : Boolean(item.isDefault),
        }))
    : [];

  const seen = new Set<string>();
  const out: BorangItem[] = [];
  for (const def of DEFAULT_BORANG_LIST) {
    seen.add(def.id);
    out.push(def);
  }
  for (const item of safeCustom) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}
