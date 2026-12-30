import {
  AhliJawatan,
  BorangItem,
  CartaRow,
  EkokuDataset,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  LaporanOPR,
  RekodKehadiran,
  resolveJantina,
  SchoolProfile,
  SilibusRow,
  TakwimItem,
  TakwimSukanItem,
  UnitCatalogItem,
  UnitDocumentCategory,
  UnitDocumentItem,
} from '../types/ekoku';
import { DEFAULT_BORANG_IDS, detectBorangFileType, isSafeBorangUrl } from './defaultBorang';
import { DEFAULT_TAKWIM_SUKAN_IDS } from './defaultTakwimSukan';

const STORAGE_STATIC_DB_KEY = 'ekoku_pro_static_db_v2';
const LEGACY_STATIC_DB_KEY = 'ekoku_pro_static_db_v1';

interface LocalDbState {
  schoolProfile: SchoolProfile;
  units: UnitCatalogItem[];
  reports: LaporanOPR[];
  takwim: TakwimItem[];
  silibus: SilibusRow[];
  carta: CartaRow[];
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
  borang?: BorangItem[];
  takwimSukan?: TakwimSukanItem[];
  unitDocuments?: UnitDocumentItem[];
  registrationSettings?: {
    isOpen: boolean;
    allowedStreams: string[];
    lockAfterSubmit: boolean;
    allowRumahSukanEdit: boolean;
    note?: string;
    unitRules: Record<string, { enabled: boolean; quota: number; quotaL?: number; quotaP?: number }>;
  };
}

const VALID_KATEGORI_SET = new Set<KategoriUnit>(KATEGORI_UNIT_LIST);

import { normalizeStudentIc, normalizeTahunLabel, normalizeUnitKey } from './unitCatalog';

function upsertStaticUnit(db: LocalDbState, rawName?: string, rawType?: string) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  const type = String(rawType || '').trim() as KategoriUnit;
  if (!name || !VALID_KATEGORI_SET.has(type)) return;
  if (
    name === 'Semua Unit (Perhimpunan Sekolah)' ||
    name.toLowerCase() === 'belum didaftar' ||
    name.toLowerCase().startsWith('peringkat ')
  ) return;
  if (!Array.isArray(db.units)) db.units = [];
  const targetKey = normalizeUnitKey(name);
  const idx = db.units.findIndex((u) => normalizeUnitKey(u.name) === targetKey);
  if (idx !== -1) {
    db.units[idx] = { name, type };
  } else {
    db.units.push({ name, type });
  }
}

function buildInitialStaticDb(): LocalDbState {
  let savedSchoolProfile: SchoolProfile = {
    schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
    schoolCode: 'BBA8201',
    headmasterName: '',
    schoolLogo: '',
    ts25Logo: '',
  };

  try {
    const legacyRaw = localStorage.getItem(LEGACY_STATIC_DB_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<LocalDbState>;
      if (parsed.schoolProfile) {
        savedSchoolProfile = { ...savedSchoolProfile, ...parsed.schoolProfile };
      }
    }
  } catch {
    // Ignore invalid legacy JSON
  }

  return {
    schoolProfile: savedSchoolProfile,
    units: [],
    reports: [],
    takwim: [
      {
        id: 1,
        date: '2026-01-21',
        title: 'Mesyuarat Agung Pemilihan AJK Semua Unit Kokurikulum',
        cat: 'Mesyuarat Agung / Penyelarasan',
        status: 'Selesai',
        linkedId: null,
      },
      {
        id: 2,
        date: '2026-03-09',
        title: 'Perhimpunan Bulanan Kokurikulum Sekolah',
        cat: 'Perhimpunan Bulanan',
        status: 'Dirancang',
        linkedId: null,
      },
      {
        id: 3,
        date: '2026-04-17',
        title: 'Perkhemahan Perdana Unit Beruniform Peringkat Sekolah 2026',
        cat: 'Perkhemahan / Kursus',
        status: 'Dirancang',
        linkedId: null,
      },
    ],
    silibus: [],
    carta: [],
    ahli: [],
    kehadiran: [],
  };
}

function readStaticDb(): LocalDbState {
  try {
    const raw = localStorage.getItem(STORAGE_STATIC_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDbState;
      if (!Array.isArray(parsed.units)) parsed.units = [];
      if (!Array.isArray(parsed.borang)) parsed.borang = [];
      if (!Array.isArray(parsed.takwimSukan)) parsed.takwimSukan = [];
      if (!Array.isArray(parsed.unitDocuments)) parsed.unitDocuments = [];
      return parsed;
    }
  } catch {
    // Ignore corrupt JSON
  }
  const seed = buildInitialStaticDb();
  writeStaticDb(seed, true);
  return seed;
}

function writeStaticDb(db: LocalDbState, silent = false): void {
  try {
    localStorage.setItem(STORAGE_STATIC_DB_KEY, JSON.stringify(db));
  } catch (err) {
    if (!silent) {
      throw new Error(
        'Ruang simpanan pelayar penuh. Sila sambungkan Google Sheets di Tetapan & GAS untuk menyimpan data berskala penuh.'
      );
    }
    void err;
  }
}

function normalizeStaticStudentIds(db: LocalDbState): boolean {
  let changed = false;
  const aliasMap = new Map<string, string>();
  const dedupedAhli: AhliJawatan[] = [];
  const rowMap = new Map<string, number>();

  const zeroPrefixed12Map = new Map<string, string>();
  for (const a of db.ahli || []) {
    const rawIc = normalizeStudentIc(a.noIc) || normalizeStudentIc(a.studentId);
    if (/^0\d{11}$/.test(rawIc)) {
      zeroPrefixed12Map.set(rawIc.slice(1), rawIc);
    }
  }

  for (const a of db.ahli || []) {
    let cleanIc = normalizeStudentIc(a.noIc);
    let cleanSid = normalizeStudentIc(a.studentId);
    if (/^\d{11}$/.test(cleanIc) && zeroPrefixed12Map.has(cleanIc)) {
      cleanIc = zeroPrefixed12Map.get(cleanIc)!;
    }
    if (/^\d{11}$/.test(cleanSid) && zeroPrefixed12Map.has(cleanSid)) {
      cleanSid = zeroPrefixed12Map.get(cleanSid)!;
    }
    const resolvedId = cleanIc || cleanSid;
    if (!resolvedId) continue;
    const resolvedNoIc = resolvedId;
    if (cleanSid && cleanSid.toLowerCase() !== resolvedId.toLowerCase()) {
      aliasMap.set(cleanSid.toLowerCase(), resolvedId);
    }
    if (a.studentId !== resolvedId || (a.noIc || '') !== resolvedNoIc) {
      changed = true;
    }
    const unitClean = String(a.unit || '').trim().replace(/\s+/g, ' ');
    const key = `${resolvedId.toLowerCase()}||${normalizeUnitKey(unitClean)}`;
    const nextRow: AhliJawatan = {
      ...a,
      studentId: resolvedId,
      noIc: resolvedNoIc,
      unit: unitClean,
      tahun: normalizeTahunLabel(a.tahun, a.kelas),
    };
    const existingIdx = rowMap.get(key);
    if (existingIdx !== undefined) {
      dedupedAhli[existingIdx] = nextRow;
      changed = true;
    } else {
      rowMap.set(key, dedupedAhli.length);
      dedupedAhli.push(nextRow);
    }
  }

  if (changed || dedupedAhli.length !== (db.ahli || []).length) {
    db.ahli = dedupedAhli;
    changed = true;
  }

  if (Array.isArray(db.kehadiran)) {
    const attMap = new Map<string, RekodKehadiran>();
    for (const k of db.kehadiran) {
      const cleanUnit = String(k.unit || '').trim().replace(/\s+/g, ' ');
      const cleanWeek = String(k.week || '').trim();
      const nextAbsent = Array.isArray(k.absentIds)
        ? Array.from(
            new Set(
              k.absentIds
                .map((rawId) => {
                  let norm = normalizeStudentIc(rawId);
                  if (/^\d{11}$/.test(norm) && zeroPrefixed12Map.has(norm)) {
                    norm = zeroPrefixed12Map.get(norm)!;
                  }
                  const mapped = aliasMap.get(norm.toLowerCase());
                  const finalId = mapped || norm || String(rawId || '').trim();
                  if (finalId !== rawId) changed = true;
                  return finalId;
                })
                .filter(Boolean)
            )
          )
        : [];
      const key = `${normalizeUnitKey(cleanUnit)}||${cleanWeek.toLowerCase()}`;
      attMap.set(key, { ...k, unit: cleanUnit, week: cleanWeek, absentIds: nextAbsent });
    }
    const nextKehadiran = Array.from(attMap.values());
    if (nextKehadiran.length !== db.kehadiran.length) {
      changed = true;
    }
    db.kehadiran = nextKehadiran;
  }

  return changed;
}

export function getStaticDataset(): EkokuDataset {
  const db = readStaticDb();
  if (normalizeStaticStudentIds(db)) {
    writeStaticDb(db, true);
  }
  return {
    status: 'success',
    schoolProfile: db.schoolProfile,
    units: db.units || [],
    reports: [...db.reports].sort((a, b) => b.id - a.id),
    takwim: db.takwim,
    silibus: db.silibus,
    carta: db.carta,
    ahli: db.ahli,
    kehadiran: db.kehadiran,
    borang: db.borang || [],
    takwimSukan: db.takwimSukan || [],
    unitDocuments: db.unitDocuments || [],
    registrationSettings: db.registrationSettings || {
      isOpen: false,
      allowedStreams: ['Tahun 4'],
      lockAfterSubmit: true,
      allowRumahSukanEdit: true,
      note: '',
      unitRules: {},
    },
  };
}

export function applyStaticAction<T = Record<string, unknown>>(
  action: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any
): { status: string; message?: string } & T {
  const db = readStaticDb();

  if (action === 'SAVE_UNIT') {
    upsertStaticUnit(db, data?.name, data?.type);
    writeStaticDb(db);
    return { status: 'success', units: db.units, message: 'Unit kokurikulum disimpan.' } as unknown as {
      status: string;
      message?: string;
    } & T;
  }

  if (action === 'SAVE_UNITS') {
    const incoming = Array.isArray(data) ? data : [];
    for (const item of incoming) {
      upsertStaticUnit(db, item?.name, item?.type);
    }
    writeStaticDb(db);
    return { status: 'success', units: db.units, message: 'Senarai unit kokurikulum dikemas kini.' } as unknown as {
      status: string;
      message?: string;
    } & T;
  }

  if (action === 'UPDATE_UNIT') {
    const oldName = String(data?.oldName || '').trim().replace(/\s+/g, ' ');
    const newName = String(data?.name || '').trim().replace(/\s+/g, ' ');
    const newType = String(data?.type || '').trim() as KategoriUnit;
    if (!oldName || !newName || !VALID_KATEGORI_SET.has(newType)) {
      throw new Error('Maklumat suntingan unit tidak lengkap atau kategori tidak sah.');
    }
    if (newName === 'Semua Unit (Perhimpunan Sekolah)' || newName.toLowerCase().startsWith('peringkat ')) {
      throw new Error('Nama unit ini dikhaskan oleh sistem.');
    }
    const oldKey = normalizeUnitKey(oldName);
    const newKey = normalizeUnitKey(newName);
    if (!Array.isArray(db.units)) db.units = [];

    const nextUnits: UnitCatalogItem[] = [];
    let inserted = false;
    for (const u of db.units) {
      const k = normalizeUnitKey(u.name);
      if (k === oldKey || k === newKey) {
        if (!inserted) {
          nextUnits.push({ name: newName, type: newType });
          inserted = true;
        }
      } else {
        nextUnits.push(u);
      }
    }
    if (!inserted) nextUnits.push({ name: newName, type: newType });
    db.units = nextUnits;

    for (const a of db.ahli || []) {
      if (normalizeUnitKey(a.unit) === oldKey) {
        a.unit = newName;
        a.kategori = newType;
      }
    }
    const ahliMap = new Map<string, AhliJawatan>();
    for (const a of db.ahli || []) {
      ahliMap.set(
        `${normalizeStudentIc(a.studentId).toLowerCase()}||${normalizeUnitKey(a.unit)}`,
        a
      );
    }
    db.ahli = Array.from(ahliMap.values());

    for (const k of db.kehadiran || []) {
      if (normalizeUnitKey(k.unit) === oldKey) k.unit = newName;
    }
    for (const r of db.reports || []) {
      if (
        r.reportCategory !== 'Laporan Pertandingan / Program' &&
        normalizeUnitKey(r.unit) === oldKey
      ) {
        r.unit = newName;
        r.type = newType;
      }
    }
    for (const s of db.silibus || []) {
      if (normalizeUnitKey(s.unit) === oldKey) s.unit = newName;
    }
    for (const c of db.carta || []) {
      if (normalizeUnitKey(c.unit) === oldKey) c.unit = newName;
    }

    writeStaticDb(db);
    return { status: 'success', units: db.units, message: 'Unit kokurikulum dikemas kini.' } as unknown as {
      status: string;
      message?: string;
    } & T;
  }

  if (action === 'DELETE_UNIT') {
    const target = String(data?.name || '').trim().toLowerCase();
    db.units = (db.units || []).filter((u) => u.name.trim().toLowerCase() !== target);
    writeStaticDb(db);
    return { status: 'success', units: db.units, message: 'Unit dipadam.' } as unknown as {
      status: string;
      message?: string;
    } & T;
  }

  if (action === 'CLEAR_UNITS') {
    db.units = [];
    writeStaticDb(db);
    return { status: 'success', units: [], message: 'Senarai unit dikosongkan.' } as unknown as {
      status: string;
      message?: string;
    } & T;
  }

  if (action === 'SUBMIT_REPORT') {
    const rep = data || {};
    const rawImgs = Array.isArray(rep.customImages) ? rep.customImages : [];
    const newReport: LaporanOPR = {
      id: Number(rep.id) || Date.now(),
      reportCategory: String(rep.reportCategory || 'Laporan Perjumpaan Mingguan'),
      type: String(rep.type || ''),
      unit: String(rep.unit || ''),
      week: String(rep.week || ''),
      date: String(rep.date || ''),
      attendance: String(rep.attendance || ''),
      location: rep.location ? String(rep.location).trim() : undefined,
      administrator: rep.administrator ? String(rep.administrator).trim() : undefined,
      objective: rep.objective ? String(rep.objective).trim() : undefined,
      constraints: rep.constraints ? String(rep.constraints).trim() : undefined,
      participantCount: rep.participantCount ? String(rep.participantCount) : undefined,
      achievement: rep.achievement ? String(rep.achievement) : undefined,
      pikebm: String(rep.pikebm || ''),
      kbat: String(rep.kbat || ''),
      title: String(rep.title || ''),
      summary: String(rep.summary || ''),
      impact: String(rep.impact || ''),
      teacher: String(rep.teacher || ''),
      status: String(rep.status || 'Menunggu Pengesahan'),
      verifiedBy: '',
      verifiedDate: '',
      customImages: Array.from({ length: 4 }, (_, i) => String(rawImgs[i] || '')),
    };
    if (newReport.reportCategory !== 'Laporan Pertandingan / Program') {
      upsertStaticUnit(db, newReport.unit, newReport.type);
    }
    db.reports.unshift(newReport);
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Laporan disimpan (mod pelayar).',
      imageUrls: newReport.customImages,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'UPDATE_REPORT') {
    const rep = data || {};
    const idx = db.reports.findIndex((r) => String(r.id) === String(rep.id));
    if (idx === -1) {
      throw new Error('Laporan yang hendak dikemas kini tidak ditemui.');
    }
    const existing = db.reports[idx];
    const rawImgs = Array.isArray(rep.customImages) ? rep.customImages : existing.customImages || [];
    const nextImgs = Array.from({ length: 4 }, (_, i) => String(rawImgs[i] || ''));
    const nextCat = String(rep.reportCategory || existing.reportCategory || 'Laporan Perjumpaan Mingguan');
    const updated: LaporanOPR = {
      ...existing,
      reportCategory: nextCat,
      type: String(rep.type ?? existing.type),
      unit: String(rep.unit ?? existing.unit),
      week: String(rep.week ?? existing.week),
      date: String(rep.date ?? existing.date),
      attendance: String(rep.attendance ?? existing.attendance),
      location:
        rep.location !== undefined
          ? String(rep.location).trim() || undefined
          : existing.location,
      administrator:
        rep.administrator !== undefined
          ? String(rep.administrator).trim() || undefined
          : existing.administrator,
      objective:
        rep.objective !== undefined
          ? String(rep.objective).trim() || undefined
          : existing.objective,
      constraints:
        rep.constraints !== undefined
          ? String(rep.constraints).trim() || undefined
          : existing.constraints,
      participantCount: rep.participantCount ? String(rep.participantCount) : undefined,
      achievement: rep.achievement ? String(rep.achievement) : undefined,
      pikebm: String(rep.pikebm ?? existing.pikebm),
      kbat: String(rep.kbat ?? existing.kbat),
      title: String(rep.title ?? existing.title),
      summary: String(rep.summary ?? existing.summary),
      impact: String(rep.impact ?? existing.impact),
      teacher: String(rep.teacher ?? existing.teacher),
      customImages: nextImgs,
    };
    db.reports[idx] = updated;
    if (nextCat !== 'Laporan Pertandingan / Program') {
      upsertStaticUnit(db, updated.unit, updated.type);
    }
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Laporan berjaya dikemas kini (mod pelayar).',
      imageUrls: nextImgs,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_REPORT') {
    const targetId = String(data?.id);
    db.reports = db.reports.filter((r) => String(r.id) !== targetId);
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Laporan berjaya dipadam.',
    } as { status: string; message?: string } & T;
  }

  if (action === 'VERIFY_REPORT') {
    const idx = db.reports.findIndex((r) => String(r.id) === String(data?.id));
    if (idx !== -1) {
      db.reports[idx].status = 'Disahkan';
      db.reports[idx].verifiedBy = String(data?.verifiedBy || 'GPK Kokurikulum');
      db.reports[idx].verifiedDate = String(data?.verifiedDate || new Date().toISOString().slice(0, 10));
      writeStaticDb(db);
    }
    return { status: 'success', message: 'Pengesahan digital direkodkan!' } as { status: string; message?: string } & T;
  }

  if (action === 'ADD_TAKWIM') {
    db.takwim.push({
      id: Date.now(),
      date: String(data?.date || ''),
      title: String(data?.title || ''),
      cat: String(data?.cat || ''),
      status: String(data?.status || 'Dirancang'),
      linkedId: data?.linkedId ? Number(data.linkedId) : null,
    });
    db.takwim.sort((a, b) => a.date.localeCompare(b.date));
    writeStaticDb(db);
    return { status: 'success', message: 'Takwim dikemas kini!' } as { status: string; message?: string } & T;
  }

  if (action === 'UPDATE_TAKWIM_STATUS') {
    const idx = db.takwim.findIndex((t) =>
      data?.id != null && t.id != null
        ? String(t.id) === String(data.id)
        : t.date === String(data?.date || '') && t.title === String(data?.title || '')
    );
    if (idx !== -1) {
      db.takwim[idx].status = String(data?.status || 'Dirancang');
      writeStaticDb(db);
    }
    return { status: 'success', message: 'Status takwim dikemas kini.' } as { status: string; message?: string } & T;
  }

  if (action === 'UPDATE_TAKWIM') {
    const origDate = String(data?.origDate || data?.date || '');
    const origTitle = String(data?.origTitle || data?.title || '');
    const idx = db.takwim.findIndex((t) =>
      data?.id != null && t.id != null
        ? String(t.id) === String(data.id)
        : t.date === origDate && t.title === origTitle
    );
    if (idx !== -1) {
      db.takwim[idx] = {
        ...db.takwim[idx],
        id: db.takwim[idx].id ?? Date.now(),
        date: String(data?.date || ''),
        title: String(data?.title || ''),
        cat: String(data?.cat || db.takwim[idx].cat),
        status: String(data?.status || 'Dirancang'),
        linkedId: data?.linkedId ? Number(data.linkedId) : null,
      };
      db.takwim.sort((a, b) => a.date.localeCompare(b.date));
      writeStaticDb(db);
    }
    return { status: 'success', message: 'Aktiviti takwim dikemas kini.' } as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_TAKWIM') {
    const idx = db.takwim.findIndex((t) =>
      data?.id != null && t.id != null
        ? String(t.id) === String(data.id)
        : t.date === String(data?.date || '') && t.title === String(data?.title || '')
    );
    if (idx !== -1) {
      db.takwim.splice(idx, 1);
      writeStaticDb(db);
    }
    return { status: 'success', message: 'Aktiviti takwim dipadam.' } as { status: string; message?: string } & T;
  }

  if (action === 'UPLOAD_CARTA') {
    const cleanUnit = String(data?.unit || '');
    const unitKey = normalizeUnitKey(cleanUnit);
    const updatedAt = new Date().toLocaleDateString('ms-MY');
    const idx = db.carta.findIndex((c) => normalizeUnitKey(c.unit) === unitKey);
    const existingUrl = idx !== -1 ? db.carta[idx].fileUrl : '';
    const rawFileData = String(data?.fileData || '');
    const row: CartaRow = {
      unit: cleanUnit,
      fileUrl: rawFileData || existingUrl,
      fileName: String(data?.fileName || (idx !== -1 ? db.carta[idx].fileName : 'Carta')),
      updatedAt,
    };
    if (idx !== -1) db.carta[idx] = row;
    else db.carta.push(row);
    writeStaticDb(db);
    return { status: 'success', fileUrl: row.fileUrl, updatedAt } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_CARTA') {
    const unitKey = normalizeUnitKey(String(data?.unit || ''));
    db.carta = db.carta.filter((c) => normalizeUnitKey(c.unit) !== unitKey);
    writeStaticDb(db);
    return { status: 'success', message: 'Carta organisasi telah dipadam.' } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_SILIBUS') {
    const cleanUnit = String(data?.unit || '');
    const unitKey = normalizeUnitKey(cleanUnit);
    const existingPdf =
      db.silibus.find((s) => normalizeUnitKey(s.unit) === unitKey && s.pdfUrl)?.pdfUrl || '';
    const pdfUrl = data?.pdfData
      ? String(data.pdfData)
      : data?.removePdf
        ? ''
        : existingPdf;
    db.silibus = db.silibus.filter((s) => normalizeUnitKey(s.unit) !== unitKey);
    for (const t of data?.topics || []) {
      db.silibus.push({
        unit: cleanUnit,
        week: String(t.week || ''),
        topic: String(t.topic || ''),
        skill: String(t.skill || ''),
        done: Boolean(t.done),
        pdfUrl,
      });
    }
    writeStaticDb(db);
    return { status: 'success', pdfUrl } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_SILIBUS') {
    const unitKey = normalizeUnitKey(String(data?.unit || ''));
    const mode = String(data?.mode || 'all');
    if (mode === 'pdf') {
      db.silibus = db.silibus.map((s) =>
        normalizeUnitKey(s.unit) === unitKey ? { ...s, pdfUrl: '' } : s
      );
      writeStaticDb(db);
      return { status: 'success', message: 'Dokumen PDF silibus telah dipadam.' } as { status: string; message?: string } & T;
    }
    db.silibus = db.silibus.filter((s) => normalizeUnitKey(s.unit) !== unitKey);
    writeStaticDb(db);
    return { status: 'success', message: 'Silibus unit telah dipadam.' } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_MEMBER' || action === 'SAVE_MEMBERS_BATCH') {
    const list = action === 'SAVE_MEMBERS_BATCH' ? (Array.isArray(data) ? data : []) : [data];
    normalizeStaticStudentIds(db);
    const memberIndex = new Map<string, number>();
    db.ahli.forEach((a, i) => {
      memberIndex.set(
        `${normalizeStudentIc(a.studentId).toLowerCase()}||${normalizeUnitKey(a.unit)}`,
        i
      );
    });
    for (const m of list) {
      if (!m?.name || !m?.unit) continue;
      const cleanNoIc = normalizeStudentIc(m.noIc);
      const cleanSid = normalizeStudentIc(m.studentId);
      const targetId = cleanNoIc || cleanSid;
      if (!targetId) continue;
      const targetUnit = String(m.unit).trim().replace(/\s+/g, ' ');
      const unitKey = normalizeUnitKey(targetUnit);
      const key = `${targetId.toLowerCase()}||${unitKey}`;
      let idx = memberIndex.get(key) ?? -1;
      if (idx === -1 && cleanSid && cleanSid.toLowerCase() !== targetId.toLowerCase()) {
        const legacyKey = `${cleanSid.toLowerCase()}||${unitKey}`;
        idx = memberIndex.get(legacyKey) ?? -1;
        if (idx !== -1) {
          memberIndex.delete(legacyKey);
          memberIndex.set(key, idx);
        }
      }
      const kategoriVal = m.kategori ? String(m.kategori).trim() : idx !== -1 ? db.ahli[idx].kategori : undefined;
      const kelasVal = String(m.kelas || '').trim();
      const record: AhliJawatan = {
        studentId: targetId,
        noIc: targetId,
        name: String(m.name).trim(),
        tahun: normalizeTahunLabel(m.tahun, kelasVal),
        kelas: kelasVal,
        kategori: kategoriVal,
        unit: targetUnit,
        jawatan: String(m.jawatan || 'Ahli Aktif').trim(),
        skorJawatan: Number(m.skorJawatan || 4),
        jantina: m.jantina ? String(m.jantina).trim() : undefined,
      };
      if (idx !== -1) db.ahli[idx] = record;
      else {
        memberIndex.set(key, db.ahli.length);
        db.ahli.push(record);
      }
      upsertStaticUnit(db, record.unit, record.kategori);
    }
    writeStaticDb(db);
    return { status: 'success', message: 'Data ahli disimpan.' } as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
    const targetId = normalizeStudentIc(data?.studentId).toLowerCase();
    const targetUnit = action === 'DELETE_MEMBER' ? normalizeUnitKey(data?.unit) : '';
    db.ahli = db.ahli.filter((a) => {
      const matchStudent =
        normalizeStudentIc(a.studentId).toLowerCase() === targetId ||
        normalizeStudentIc(a.noIc).toLowerCase() === targetId;
      return targetUnit
        ? !(matchStudent && normalizeUnitKey(a.unit) === targetUnit)
        : !matchStudent;
    });
    writeStaticDb(db);
    return { status: 'success', message: 'Rekod ahli dipadam.' } as { status: string; message?: string } & T;
  }

  if (action === 'SET_DEFAULT_JAWATAN_AKTIF') {
    const mode = data?.mode === 'all' ? 'all' : 'legacy';
    const targetUnit =
      data?.unit && String(data.unit).trim() && String(data.unit).trim() !== 'Semua'
        ? normalizeUnitKey(String(data.unit))
        : '';
    let updatedCount = 0;
    db.ahli = db.ahli.map((a) => {
      if (targetUnit && normalizeUnitKey(a.unit) !== targetUnit) return a;
      const cleaned = String(a.jawatan || '').trim().toLowerCase();
      const shouldUpdate =
        mode === 'all' || !cleaned || cleaned === '-' || cleaned === 'ahli biasa';
      if (!shouldUpdate) return a;
      if (a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4) return a;
      updatedCount++;
      return { ...a, jawatan: 'Ahli Aktif', skorJawatan: 4 };
    });
    writeStaticDb(db);
    return {
      status: 'success',
      updatedCount,
      message: `${updatedCount} rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).`,
    } as { status: string; message?: string; updatedCount?: number } & T;
  }

  if (action === 'SAVE_REGISTRATION_SETTINGS') {
    const rawRules = data?.unitRules && typeof data.unitRules === 'object' ? data.unitRules : {};
    const cleanRules: Record<string, { enabled: boolean; quota: number; quotaL: number; quotaP: number }> = {};
    for (const [k, v] of Object.entries(rawRules)) {
      const normKey = normalizeUnitKey(k);
      if (!normKey || !v || typeof v !== 'object') continue;
      const ruleObj = v as { enabled?: unknown; quota?: unknown; quotaL?: unknown; quotaP?: unknown };
      const q = Number(ruleObj.quota || 0);
      const qL = Number(ruleObj.quotaL || 0);
      const qP = Number(ruleObj.quotaP || 0);
      cleanRules[normKey] = {
        enabled: Boolean(ruleObj.enabled),
        quota: Number.isFinite(q) && q > 0 ? Math.floor(q) : 0,
        quotaL: Number.isFinite(qL) && qL > 0 ? Math.floor(qL) : 0,
        quotaP: Number.isFinite(qP) && qP > 0 ? Math.floor(qP) : 0,
      };
    }
    const allowed = Array.isArray(data?.allowedStreams)
      ? data.allowedStreams.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      : ['Tahun 4'];
    db.registrationSettings = {
      isOpen: Boolean(data?.isOpen),
      allowedStreams: allowed.length > 0 ? allowed : ['Tahun 4'],
      lockAfterSubmit: data?.lockAfterSubmit !== false,
      allowRumahSukanEdit: Boolean(data?.allowRumahSukanEdit),
      note: String(data?.note || '').trim(),
      unitRules: cleanRules,
    };
    writeStaticDb(db);
    return {
      status: 'success',
      registrationSettings: db.registrationSettings,
      message: 'Tetapan pendaftaran kokurikulum disimpan.',
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'PARENT_REGISTER_UNITS') {
    const settings = db.registrationSettings || {
      isOpen: false,
      allowedStreams: ['Tahun 4'],
      lockAfterSubmit: true,
      allowRumahSukanEdit: true,
      note: '',
      unitRules: {},
    };
    if (!settings.isOpen) {
      return {
        status: 'error',
        message: 'Pendaftaran unit kokurikulum sedang ditutup oleh SU Kokurikulum.',
      } as { status: string; message?: string } & T;
    }
    const rawId = normalizeStudentIc(data?.studentId).toLowerCase();
    const studentRows = db.ahli.filter((a) => {
      const aid = normalizeStudentIc(a.studentId).toLowerCase();
      const aic = normalizeStudentIc(a.noIc).toLowerCase();
      if (aid === rawId || (aic && aic === rawId)) return true;
      if (rawId.length === 12 && rawId.startsWith('0') && (aid === rawId.slice(1) || aic === rawId.slice(1))) return true;
      if (rawId.length === 11 && (aid === `0${rawId}` || aic === `0${rawId}`)) return true;
      return false;
    });
    if (studentRows.length === 0) {
      return {
        status: 'error',
        message: 'No. IC murid tidak ditemui dalam sistem sekolah. Sila hubungi guru.',
      } as { status: string; message?: string } & T;
    }
    const baseStudent = studentRows[0];
    const canonicalId = normalizeStudentIc(baseStudent.noIc) || normalizeStudentIc(baseStudent.studentId);
    const canonicalKey = canonicalId.toLowerCase();
    const studentTahun = normalizeTahunLabel(baseStudent.tahun, baseStudent.kelas);
    const allowedSet = new Set(settings.allowedStreams.map((s) => s.trim().toLowerCase()));
    if (allowedSet.size > 0 && !allowedSet.has(studentTahun.trim().toLowerCase())) {
      return {
        status: 'error',
        message: `Pendaftaran dalam talian hanya dibuka untuk aliran: ${settings.allowedStreams.join(', ')}.`,
      } as { status: string; message?: string } & T;
    }
    const existingCats = new Set<string>();
    const existingByUnitKey = new Map<string, AhliJawatan>();
    for (const r of studentRows) {
      const uk = normalizeUnitKey(r.unit);
      if (!uk || uk === 'belum didaftar') continue;
      existingByUnitKey.set(uk, r);
      if (r.kategori) existingCats.add(r.kategori);
    }
    const hasRequiredRumah =
      !settings.allowRumahSukanEdit || existingCats.has('Rumah Sukan');
    if (
      settings.lockAfterSubmit &&
      existingCats.has('Unit Beruniform') &&
      existingCats.has('Kelab & Persatuan') &&
      existingCats.has('Sukan & Permainan') &&
      hasRequiredRumah
    ) {
      return {
        status: 'error',
        message: 'Pendaftaran anak anda telah dikunci selepas dihantar. Sila hubungi guru jika perlu perubahan.',
      } as { status: string; message?: string } & T;
    }
    const selObj = data?.units && typeof data.units === 'object' ? data.units : {};
    const catEntries: Array<[KategoriUnit, unknown]> = [
      ['Unit Beruniform', selObj.beruniform],
      ['Kelab & Persatuan', selObj.kelab],
      ['Sukan & Permainan', selObj.sukan],
    ];
    if (settings.allowRumahSukanEdit) {
      catEntries.push(['Rumah Sukan', selObj.rumah]);
    }
    const desired: Array<{ kategori: KategoriUnit; unitName: string; unitKey: string }> = [];
    for (const [kategori, rawUnit] of catEntries) {
      const unitName = String(rawUnit || '').trim().replace(/\s+/g, ' ');
      if (!unitName) continue;
      const unitKey = normalizeUnitKey(unitName);
      if (unitKey === 'belum didaftar') continue;
      const rule = settings.unitRules?.[unitKey];
      if (!rule?.enabled) {
        return {
          status: 'error',
          message: `Unit "${unitName}" tidak dibuka untuk pendaftaran.`,
        } as { status: string; message?: string } & T;
      }
      const streamLabel = settings.allowedStreams.length > 0 ? settings.allowedStreams.join(', ') : 'Tahun 4';
      const studentGender = resolveJantina(baseStudent.name, baseStudent.jantina);
      const enrolledIds = new Set<string>();
      const enrolledL = new Set<string>();
      const enrolledP = new Set<string>();
      for (const a of db.ahli) {
        if (normalizeUnitKey(a.unit) !== unitKey) continue;
        const aTahun = normalizeTahunLabel(a.tahun, a.kelas).trim().toLowerCase();
        if (allowedSet.size > 0 && !allowedSet.has(aTahun)) continue;
        const aid = (normalizeStudentIc(a.noIc) || normalizeStudentIc(a.studentId)).toLowerCase();
        if (!aid || aid === canonicalKey) continue;
        enrolledIds.add(aid);
        const ag = resolveJantina(a.name, a.jantina);
        if (ag === 'P') enrolledP.add(aid);
        else enrolledL.add(aid);
      }
      if (rule.quota > 0 && enrolledIds.size >= rule.quota) {
        return {
          status: 'error',
          message: `Maaf, kuota ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledIds.size}/${rule.quota}). Sila pilih unit lain.`,
        } as unknown as { status: string; message?: string } & T;
      }
      const qL = Number(rule.quotaL || 0);
      const qP = Number(rule.quotaP || 0);
      if (studentGender === 'L' && qL > 0 && enrolledL.size >= qL) {
        return {
          status: 'error',
          message: `Maaf, kuota Lelaki ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledL.size}/${qL}). Sila pilih unit lain.`,
        } as unknown as { status: string; message?: string } & T;
      }
      if (studentGender === 'P' && qP > 0 && enrolledP.size >= qP) {
        return {
          status: 'error',
          message: `Maaf, kuota Perempuan ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledP.size}/${qP}). Sila pilih unit lain.`,
        } as unknown as { status: string; message?: string } & T;
      }
      desired.push({ kategori, unitName, unitKey });
    }
    if (desired.length === 0) {
      return {
        status: 'error',
        message: 'Sila pilih sekurang-kurangnya satu unit kokurikulum.',
      } as { status: string; message?: string } & T;
    }
    const updatedCats = new Set(desired.map((d) => d.kategori));
    db.ahli = db.ahli.filter((a) => {
      const aid = normalizeStudentIc(a.studentId).toLowerCase();
      const aic = normalizeStudentIc(a.noIc).toLowerCase();
      const sameS = aid === canonicalKey || (aic && aic === canonicalKey);
      if (!sameS) return true;
      const uk = normalizeUnitKey(a.unit);
      if (uk === 'belum didaftar') return false;
      if (a.kategori && updatedCats.has(a.kategori as KategoriUnit)) return false;
      return true;
    });
    for (const sel of desired) {
      const prevSame = existingByUnitKey.get(sel.unitKey);
      db.ahli.push({
        studentId: canonicalId,
        noIc: canonicalId,
        name: baseStudent.name,
        tahun: studentTahun,
        kelas: baseStudent.kelas,
        kategori: sel.kategori,
        unit: sel.unitName,
        jawatan: prevSame?.jawatan || 'Ahli Aktif',
        skorJawatan: prevSame?.skorJawatan || 4,
        jantina: baseStudent.jantina,
      });
    }
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Pendaftaran unit kokurikulum berjaya disimpan sebagai Ahli Aktif (4 markah).',
    } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_ATTENDANCE') {
    const cleanUnit = String(data?.unit || '').trim().replace(/\s+/g, ' ');
    const cleanWeek = String(data?.week || '').trim();
    const targetUnitKey = normalizeUnitKey(cleanUnit);
    const idx = db.kehadiran.findIndex(
      (k) =>
        normalizeUnitKey(k.unit) === targetUnitKey &&
        String(k.week || '').trim().toLowerCase() === cleanWeek.toLowerCase()
    );
    const record: RekodKehadiran = {
      unit: cleanUnit,
      week: cleanWeek,
      date: String(data?.date || ''),
      totalAhli: Number(data?.totalAhli || 0),
      totalHadir: Number(data?.totalHadir || 0),
      absentIds: Array.isArray(data?.absentIds)
        ? data.absentIds.map((id: unknown) => normalizeStudentIc(String(id ?? ''))).filter(Boolean)
        : [],
      absentNames: Array.isArray(data?.absentNames)
        ? data.absentNames.join(', ')
        : String(data?.absentNames || ''),
    };
    if (idx !== -1) db.kehadiran[idx] = record;
    else db.kehadiran.push(record);
    writeStaticDb(db);
    return { status: 'success', message: 'Rekod kehadiran disimpan.' } as { status: string; message?: string } & T;
  }

  if (action === 'RESET_ATTENDANCE') {
    const mode = String(data?.mode || 'single');
    if (mode === 'all') {
      const removedCount = db.kehadiran.length;
      db.kehadiran = [];
      writeStaticDb(db);
      return {
        status: 'success',
        removedCount,
        message: `Semua ${removedCount} rekod kehadiran telah direset.`,
      } as unknown as { status: string; message?: string } & T;
    }
    const targetUnitKey = normalizeUnitKey(String(data?.unit || ''));
    const targetWeekKey = String(data?.week || '').trim().toLowerCase();
    const beforeCount = db.kehadiran.length;
    db.kehadiran = db.kehadiran.filter(
      (k) =>
        !(
          normalizeUnitKey(k.unit) === targetUnitKey &&
          String(k.week || '').trim().toLowerCase() === targetWeekKey
        )
    );
    const removedCount = Math.max(0, beforeCount - db.kehadiran.length);
    writeStaticDb(db);
    return {
      status: 'success',
      removedCount,
      message: `Rekod kehadiran ${String(data?.unit || '')} (${String(data?.week || '')}) telah direset.`,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'SYNC_AND_CLEAN_DB') {
    const beforeCount = (db.ahli || []).length;
    normalizeStaticStudentIds(db);
    for (const a of db.ahli || []) {
      upsertStaticUnit(db, a.unit, a.kategori);
    }
    writeStaticDb(db);
    const afterCount = (db.ahli || []).length;
    const removedDuplicates = Math.max(0, beforeCount - afterCount);
    return {
      status: 'success',
      removedDuplicates,
      totalAhli: afterCount,
      totalUnits: (db.units || []).length,
      message:
        removedDuplicates > 0
          ? `Penyegerakan selesai: ${removedDuplicates} rekod duplikasi dibersihkan (${afterCount} rekod aktif).`
          : `Pangkalan data disegerakkan (${afterCount} rekod aktif, tiada duplikasi).`,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'CLEAR_ALL_DATA') {
    const keepSchool = data?.keepSchoolProfile !== false;
    if (!keepSchool) {
      db.schoolProfile = {
        schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
        schoolCode: 'BBA8201',
        headmasterName: '',
        schoolLogo: '',
        ts25Logo: '',
      };
    }
    db.units = [];
    db.reports = [];
    db.takwim = [];
    db.silibus = [];
    db.carta = [];
    db.ahli = [];
    db.kehadiran = [];
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Semua data kokurikulum telah dipadamkan.',
    } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_SCHOOL_PROFILE') {
    db.schoolProfile = {
      schoolName: String(data?.schoolName || ''),
      schoolCode: String(data?.schoolCode || ''),
      headmasterName: String(data?.headmasterName || '').trim(),
      schoolLogo: String(data?.schoolLogo || ''),
      ts25Logo: String(data?.ts25Logo || ''),
    };
    writeStaticDb(db);
    return {
      status: 'success',
      schoolProfile: db.schoolProfile,
      message: 'Profil sekolah disimpan.',
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'ADD_BORANG') {
    const title = String(data?.title || '').trim();
    const rawUrl = String(data?.fileData || data?.fileUrl || '').trim();
    if (!title) {
      throw new Error('Tajuk borang wajib diisi.');
    }
    if (!isSafeBorangUrl(rawUrl)) {
      throw new Error('Fail atau pautan borang tidak sah. Sila gunakan PDF, imej (PNG/JPG/WebP), atau pautan HTTPS yang sah.');
    }
    const id = String(data?.id || `borang-${Date.now()}`);
    const fileName = String(data?.fileName || `${title.replace(/\s+/g, '_')}.pdf`).trim();
    const fileType = detectBorangFileType(rawUrl, fileName, data?.fileType);
    const updatedAt = new Date().toLocaleDateString('ms-MY');
    const item: BorangItem = {
      id,
      title,
      code: String(data?.code || '').trim() || undefined,
      category: String(data?.category || 'Lain-lain').trim(),
      description: String(data?.description || '').trim() || undefined,
      fileUrl: rawUrl,
      fileName,
      fileType,
      updatedAt,
    };
    if (!Array.isArray(db.borang)) db.borang = [];
    db.borang = [item, ...db.borang.filter((b) => b.id !== item.id)];
    writeStaticDb(db);
    return {
      status: 'success',
      borangItem: item,
      message: 'Borang baharu berjaya ditambah (mod pelayar).',
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_BORANG') {
    const targetId = String(data?.id || '').trim();
    if (!targetId || DEFAULT_BORANG_IDS.has(targetId)) {
      throw new Error('Borang rasmi terbina dalam tidak boleh dipadam.');
    }
    db.borang = (db.borang || []).filter((b) => b.id !== targetId);
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Borang berjaya dipadam.',
    } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_TAKWIM_SUKAN') {
    const yearNum = Math.floor(Number(data?.year));
    const title = String(data?.title || '').trim();
    const rawUrl = String(data?.fileData || data?.fileUrl || '').trim();
    if (!Number.isFinite(yearNum) || yearNum < 2020 || yearNum > 2100) {
      throw new Error('Tahun tidak sah. Sila masukkan tahun antara 2020 hingga 2100.');
    }
    if (!title) {
      throw new Error('Tajuk takwim majlis sukan wajib diisi.');
    }
    if (!isSafeBorangUrl(rawUrl)) {
      throw new Error('Fail atau pautan tidak sah. Sila gunakan imej (PNG/JPG/WebP), PDF, atau pautan HTTPS yang sah.');
    }
    const id = String(data?.id || `takwim-sukan-${yearNum}-${Date.now()}`);
    const fileType = detectBorangFileType(rawUrl, String(data?.fileName || ''), data?.fileType);
    const defaultExt = fileType === 'pdf' ? 'pdf' : 'png';
    const fileName = String(data?.fileName || `Takwim_Majlis_Sukan_${yearNum}.${defaultExt}`).trim();
    const updatedAt = new Date().toLocaleDateString('ms-MY');
    const item: TakwimSukanItem = {
      id,
      year: yearNum,
      title,
      referenceNo: String(data?.referenceNo || '').trim() || undefined,
      description: String(data?.description || '').trim() || undefined,
      fileUrl: rawUrl,
      fileName,
      fileType,
      updatedAt,
    };
    if (!Array.isArray(db.takwimSukan)) db.takwimSukan = [];
    db.takwimSukan = [item, ...db.takwimSukan.filter((t) => t.id !== item.id && t.year !== item.year)].sort(
      (a, b) => b.year - a.year
    );
    writeStaticDb(db);
    return {
      status: 'success',
      takwimSukanItem: item,
      message: `Takwim Kejohanan Majlis Sukan Tahun ${yearNum} berjaya disimpan (mod pelayar).`,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_TAKWIM_SUKAN') {
    const targetId = String(data?.id || '').trim();
    if (!targetId || DEFAULT_TAKWIM_SUKAN_IDS.has(targetId)) {
      throw new Error('Takwim rasmi terbina dalam tidak boleh dipadam.');
    }
    db.takwimSukan = (db.takwimSukan || []).filter((t) => t.id !== targetId);
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Takwim majlis sukan berjaya dipadam.',
    } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_UNIT_DOCUMENT') {
    const unit = String(data?.unit || '').trim();
    const category = String(data?.category || '').trim().toLowerCase() as UnitDocumentCategory;
    const title = String(data?.title || '').trim();
    const fileUrl = String(data?.fileData || data?.fileUrl || '').trim();
    if (!unit || !title || !fileUrl) {
      throw new Error('Unit, tajuk, dan fail/pautan dokumen diperlukan.');
    }
    if (!fileUrl.startsWith('data:') && !isSafeBorangUrl(fileUrl)) {
      throw new Error('Pautan dokumen tidak sah.');
    }
    const id = String(data?.id || `doc-${category}-${Date.now()}`);
    const item: UnitDocumentItem = {
      id,
      unit,
      category,
      title,
      description: String(data?.description || '').trim() || undefined,
      fileUrl,
      fileName: String(data?.fileName || title).trim(),
      fileType:
        data?.fileType === 'image' || detectBorangFileType(data?.fileName || fileUrl) === 'image'
          ? 'image'
          : 'pdf',
      updatedAt: new Date().toLocaleDateString('ms-MY'),
    };
    if (!Array.isArray(db.unitDocuments)) db.unitDocuments = [];
    db.unitDocuments = [item, ...db.unitDocuments.filter((d) => d.id !== id)];
    writeStaticDb(db);
    return {
      status: 'success',
      unitDocumentItem: item,
      message: `Dokumen "${title}" berjaya disimpan (mod pelayar).`,
    } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_UNIT_DOCUMENT') {
    const targetId = String(data?.id || '').trim();
    db.unitDocuments = (db.unitDocuments || []).filter((d) => d.id !== targetId);
    writeStaticDb(db);
    return {
      status: 'success',
      message: 'Dokumen unit berjaya dipadam.',
    } as { status: string; message?: string } & T;
  }

  return { status: 'success' } as { status: string; message?: string } & T;
}
