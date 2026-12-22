import { EkokuDataset, KategoriUnit, KATEGORI_UNIT_LIST, UnitCatalogItem } from '../types/ekoku';

export function normalizeKategoriUnit(raw?: string | null): KategoriUnit | null {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s&]/g, ' ')
    .replace(/\s+/g, ' ');
  if (!cleaned) return null;

  if (
    cleaned === 'unit beruniform' ||
    cleaned === 'beruniform' ||
    cleaned === 'badan beruniform' ||
    cleaned === 'pasukan badan beruniform' ||
    cleaned === 'pbb' ||
    cleaned === 'uniform' ||
    cleaned === 'ub' ||
    cleaned.includes('beruniform')
  ) {
    return 'Unit Beruniform';
  }

  if (
    cleaned === 'kelab & persatuan' ||
    cleaned === 'kelab dan persatuan' ||
    cleaned === 'kelab persatuan' ||
    cleaned === 'kelab' ||
    cleaned === 'persatuan' ||
    cleaned === 'kp' ||
    cleaned.includes('kelab') ||
    cleaned.includes('persatuan')
  ) {
    return 'Kelab & Persatuan';
  }

  if (
    cleaned === 'sukan & permainan' ||
    cleaned === 'sukan dan permainan' ||
    cleaned === 'sukan permainan' ||
    cleaned === 'sukan' ||
    cleaned === 'permainan' ||
    cleaned === '1m1s' ||
    cleaned === 'sp' ||
    cleaned.includes('sukan') && !cleaned.includes('rumah') ||
    cleaned.includes('permainan')
  ) {
    return 'Sukan & Permainan';
  }

  if (
    cleaned === 'rumah sukan' ||
    cleaned === 'rumah' ||
    cleaned === 'rs' ||
    cleaned.includes('rumah')
  ) {
    return 'Rumah Sukan';
  }

  return null;
}

export function inferUnitKategori(unitName: string, explicitKategori?: string | null): KategoriUnit {
  const explicit = normalizeKategoriUnit(explicitKategori);
  if (explicit) return explicit;

  const lower = String(unitName || '').trim().toLowerCase();
  if (!lower) return 'Kelab & Persatuan';

  if (
    /\brumah\b/.test(lower) ||
    /^(merah|biru|hijau|kuning|ungu|jingga|oren|emas|perak|gangsa)$/.test(lower) ||
    /\b(house|bendahara|laksamana|temenggung|syahbandar|panglima)\b/.test(lower)
  ) {
    return 'Rumah Sukan';
  }

  if (
    /\b(pengakap|scout|krs|tkrs|kadet|bsmm|bulan sabit|st\.?\s*john|pandu puteri|puteri islam|ppim|tunas puteri|silat|taekwondo|taekwon|karate|wushu|kaspa|pertahanan awam|bomba|polis|rela|beruniform|uniform)\b/.test(
      lower
    )
  ) {
    return 'Unit Beruniform';
  }

  if (
    /\b(kelab|persatuan|rakan|briged|rekacipta|robotik|stem|ict|komputer|media|pusat sumber|koperasi|alam sekitar|pencinta alam|kebudayaan|bahasa|matematik|sains|agama islam|pendidikan islam|moral|sejarah|geografi|usahawan|kerjaya|spbt|doktor muda|kewangan|fotografi|seni|muzik|nasyid|kompang|rukun negara|pencegahan jenayah|pkjr|tunas niaga|pencinta)\b/.test(
      lower
    )
  ) {
    return 'Kelab & Persatuan';
  }

  if (
    /\b(bola|sepak|jaring|tampar|keranjang|baling|ragbi|hoki|badminton|ping\s*pong|tenis|skuasy|olahraga|balapan|padang|merentas desa|catur|chess|memanah|renang|petanque|boling|bowling|takraw|sofbol|kriket|gimnastik|senamrobik|futsal|woodball|dodgeball|memancing|sukan|permainan)\b/.test(
      lower
    )
  ) {
    return 'Sukan & Permainan';
  }

  return 'Kelab & Persatuan';
}

export function deriveEffectiveUnitCatalog(data?: Partial<EkokuDataset> | null): UnitCatalogItem[] {
  const byKey = new Map<string, UnitCatalogItem>();

  const register = (rawName?: string, rawType?: string | null, preferExistingType = true) => {
    const name = String(rawName || '').trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (
      name === 'Semua Unit (Perhimpunan Sekolah)' ||
      name.toLowerCase() === 'belum didaftar' ||
      name.toLowerCase().startsWith('peringkat ')
    ) {
      return;
    }

    const key = name.toLowerCase();
    const explicitType = normalizeKategoriUnit(rawType);
    const existing = byKey.get(key);

    if (existing) {
      if (!preferExistingType && explicitType) {
        existing.type = explicitType;
      }
      return;
    }

    byKey.set(key, {
      name,
      type: explicitType || inferUnitKategori(name),
    });
  };

  // 1. Explicitly registered school units take highest precedence
  for (const u of data?.units || []) {
    register(u.name, u.type, false);
  }

  // 2. Discover units from Ahli_Jawatan (using explicit kategori if present)
  for (const a of data?.ahli || []) {
    register(a.unit, a.kategori, true);
  }

  // 3. Discover units from Laporan_OPR
  for (const r of data?.reports || []) {
    if (r.reportCategory === 'Laporan Pertandingan / Program') continue;
    register(r.unit, r.type, true);
  }

  // 4. Discover units from Silibus, Carta & Kehadiran
  for (const s of data?.silibus || []) {
    register(s.unit, null, true);
  }
  for (const c of data?.carta || []) {
    register(c.unit, null, true);
  }
  for (const k of data?.kehadiran || []) {
    register(k.unit, null, true);
  }

  const orderMap = new Map<KategoriUnit, number>(
    KATEGORI_UNIT_LIST.map((cat, idx) => [cat, idx])
  );

  return Array.from(byKey.values()).sort((a, b) => {
    const catDiff = (orderMap.get(a.type) ?? 99) - (orderMap.get(b.type) ?? 99);
    if (catDiff !== 0) return catDiff;
    return a.name.localeCompare(b.name, 'ms', { sensitivity: 'base' });
  });
}

export function normalizeUnitKey(unitName?: string | null): string {
  return String(unitName || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeKelasDisplay(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeKelasKey(raw?: string | null): string {
  return normalizeKelasDisplay(raw).toLowerCase();
}

export function normalizeTahunLabel(raw?: string | null, fallbackKelas = ''): string {
  const cleaned = String(raw || '').trim();
  if (cleaned) {
    if (/^[1-6]$/.test(cleaned)) return `Tahun ${cleaned}`;
    const match = cleaned.match(/^(?:d|t|tahun|darjah)?\s*([1-6])(?:\b|[a-z])/i);
    if (match) return `Tahun ${match[1]}`;
    return cleaned;
  }
  const classMatch = String(fallbackKelas || '')
    .trim()
    .match(/^(?:d|t|tahun|darjah)?\s*([1-6])(?:\b|[a-z])/i);
  if (classMatch) return `Tahun ${classMatch[1]}`;
  return 'Tahun 4';
}

export function normalizeStudentIc(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(Math.round(raw)) : '';
  }
  return String(raw)
    .replace(/[-\s]/g, '')
    .trim();
}

export function findUnitKategori(
  unitName: string,
  units: UnitCatalogItem[],
  explicitKategori?: string | null
): KategoriUnit {
  const explicit = normalizeKategoriUnit(explicitKategori);
  if (explicit) return explicit;
  const cleaned = normalizeUnitKey(unitName);
  if (cleaned) {
    const found = units.find((u) => normalizeUnitKey(u.name) === cleaned);
    if (found) return found.type;
  }
  return inferUnitKategori(unitName);
}

export function isLegacyDefaultJawatan(raw?: string | null): boolean {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  return !cleaned || cleaned === '-' || cleaned === 'ahli biasa';
}

export const PENDING_UNIT_LABEL = 'Belum Didaftar';

export function isPendingUnit(raw?: string | null): boolean {
  return String(raw ?? '').trim().toLowerCase() === 'belum didaftar';
}

