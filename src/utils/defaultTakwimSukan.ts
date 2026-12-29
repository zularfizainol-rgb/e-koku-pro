import { TakwimSukanItem } from '../types/ekoku';
import { detectBorangFileType, isSafeBorangUrl } from './defaultBorang';

export const DEFAULT_TAKWIM_SUKAN_LIST: TakwimSukanItem[] = [
  {
    id: 'default-takwim-sukan-2027',
    year: 2027,
    title:
      'Takwim Kejohanan Majlis Sukan Sekolah Peringkat Daerah dan Negeri serta Program Pembangunan Sukan JEJAKJUARAKL Tahun 2027',
    referenceNo: 'JPWPKL. 600-4/2/28 Jld. 9 (57)',
    description:
      'Jadual rasmi kejohanan MSSD (Bangsar, Pudu, Keramat, Sentul), MSSWPKL dan Program Pembangunan Sukan JEJAKJUARAKL bagi Fasa 1 dan Fasa 2 Tahun 2027.',
    fileUrl: '/assets/aistudio/Screenshot_2026-12-29_125757_c3038bcc.png',
    fileName: 'Takwim_Kejohanan_Majlis_Sukan_2027.png',
    fileType: 'image',
    isDefault: true,
    updatedAt: 'Takwim Rasmi',
  },
];

export const DEFAULT_TAKWIM_SUKAN_IDS = new Set(
  DEFAULT_TAKWIM_SUKAN_LIST.map((item) => item.id)
);

export function mergeTakwimSukanWithDefaults(
  customItems?: TakwimSukanItem[] | null
): TakwimSukanItem[] {
  const safeCustom = Array.isArray(customItems)
    ? customItems
        .filter(
          (item) =>
            item &&
            item.id &&
            item.title &&
            Number.isFinite(Number(item.year)) &&
            Number(item.year) >= 2020 &&
            Number(item.year) <= 2100 &&
            isSafeBorangUrl(item.fileUrl)
        )
        .map((item) => ({
          ...item,
          year: Math.floor(Number(item.year)),
          fileType: detectBorangFileType(item.fileUrl, item.fileName, item.fileType),
          isDefault: DEFAULT_TAKWIM_SUKAN_IDS.has(item.id)
            ? true
            : Boolean(item.isDefault),
        }))
    : [];

  const byYear = new Map<number, TakwimSukanItem>();
  // Populate defaults first so a custom upload for the same year cleanly overrides it
  for (const def of DEFAULT_TAKWIM_SUKAN_LIST) {
    byYear.set(def.year, def);
  }
  const byId = new Set<string>();
  const extraItems: TakwimSukanItem[] = [];
  for (const item of safeCustom) {
    if (byId.has(item.id)) continue;
    byId.add(item.id);
    const existingForYear = byYear.get(item.year);
    if (!existingForYear || existingForYear.isDefault) {
      byYear.set(item.year, item);
    } else {
      extraItems.push(item);
    }
  }

  return [...Array.from(byYear.values()), ...extraItems].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}

export function suggestNextTakwimYear(items: TakwimSukanItem[]): number {
  const currentYear = new Date().getFullYear();
  if (!items || items.length === 0) return currentYear + 1;
  const maxYear = Math.max(...items.map((i) => i.year));
  return Math.max(maxYear + 1, currentYear + 1);
}
