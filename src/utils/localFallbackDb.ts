import {
  AhliJawatan,
  CartaRow,
  EkokuDataset,
  KategoriUnit,
  KATEGORI_UNIT_LIST,
  LaporanOPR,
  RekodKehadiran,
  SchoolProfile,
  SilibusRow,
  TakwimItem,
  UnitCatalogItem,
} from '../types/ekoku';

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
}

const VALID_KATEGORI_SET = new Set<KategoriUnit>(KATEGORI_UNIT_LIST);

function upsertStaticUnit(db: LocalDbState, rawName?: string, rawType?: string) {
  const name = String(rawName || '').trim();
  const type = String(rawType || '').trim() as KategoriUnit;
  if (!name || !VALID_KATEGORI_SET.has(type)) return;
  if (name === 'Semua Unit (Perhimpunan Sekolah)' || name.toLowerCase().startsWith('peringkat ')) return;
  if (!Array.isArray(db.units)) db.units = [];
  const idx = db.units.findIndex((u) => u.name.trim().toLowerCase() === name.toLowerCase());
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
      return parsed;
    }
  } catch {
    // Ignore corrupt JSON
  }
  const seed = buildInitialStaticDb();
  writeStaticDb(seed);
  return seed;
}

function writeStaticDb(db: LocalDbState): void {
  try {
    localStorage.setItem(STORAGE_STATIC_DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota limits
  }
}

export function getStaticDataset(): EkokuDataset {
  const db = readStaticDb();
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
    const newReport: LaporanOPR = {
      id: Number(rep.id) || Date.now(),
      reportCategory: String(rep.reportCategory || 'Laporan Perjumpaan Mingguan'),
      type: String(rep.type || ''),
      unit: String(rep.unit || ''),
      week: String(rep.week || ''),
      date: String(rep.date || ''),
      attendance: String(rep.attendance || ''),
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
      customImages: Array.isArray(rep.customImages) ? rep.customImages.slice(0, 6) : [],
    };
    if (newReport.reportCategory !== 'Laporan Pertandingan / Program') {
      upsertStaticUnit(db, newReport.unit, newReport.type);
    }
    db.reports.unshift(newReport);
    writeStaticDb(db);
    return { status: 'success', message: 'Laporan disimpan (mod pelayar).' } as { status: string; message?: string } & T;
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

  if (action === 'UPLOAD_CARTA') {
    const updatedAt = new Date().toLocaleDateString('ms-MY');
    const idx = db.carta.findIndex((c) => c.unit === data?.unit);
    const row: CartaRow = {
      unit: String(data?.unit || ''),
      fileUrl: String(data?.fileData || ''),
      fileName: String(data?.fileName || 'Carta'),
      updatedAt,
    };
    if (idx !== -1) db.carta[idx] = row;
    else db.carta.push(row);
    writeStaticDb(db);
    return { status: 'success', fileUrl: row.fileUrl } as unknown as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_SILIBUS') {
    const existingPdf = db.silibus.find((s) => s.unit === data?.unit && s.pdfUrl)?.pdfUrl || '';
    const pdfUrl = data?.pdfData ? String(data.pdfData) : existingPdf;
    db.silibus = db.silibus.filter((s) => s.unit !== data?.unit);
    for (const t of data?.topics || []) {
      db.silibus.push({
        unit: String(data?.unit || ''),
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

  if (action === 'SAVE_MEMBER' || action === 'SAVE_MEMBERS_BATCH') {
    const list = action === 'SAVE_MEMBERS_BATCH' ? (Array.isArray(data) ? data : []) : [data];
    for (const m of list) {
      if (!m?.studentId || !m?.name || !m?.unit) continue;
      const idx = db.ahli.findIndex(
        (a) => String(a.studentId) === String(m.studentId) && a.unit === m.unit
      );
      const kategoriVal = m.kategori ? String(m.kategori).trim() : idx !== -1 ? db.ahli[idx].kategori : undefined;
      const record: AhliJawatan = {
        studentId: String(m.studentId).trim(),
        noIc: m.noIc ? String(m.noIc).trim() : idx !== -1 ? db.ahli[idx].noIc : undefined,
        name: String(m.name).trim(),
        tahun: String(m.tahun || 'Tahun 6').trim(),
        kelas: String(m.kelas || '').trim(),
        kategori: kategoriVal,
        unit: String(m.unit).trim(),
        jawatan: String(m.jawatan || 'Ahli Biasa').trim(),
        skorJawatan: Number(m.skorJawatan || 2),
        jantina: m.jantina ? String(m.jantina).trim() : undefined,
      };
      if (idx !== -1) db.ahli[idx] = record;
      else db.ahli.push(record);
      upsertStaticUnit(db, record.unit, record.kategori);
    }
    writeStaticDb(db);
    return { status: 'success', message: 'Data ahli disimpan.' } as { status: string; message?: string } & T;
  }

  if (action === 'DELETE_STUDENT' || action === 'DELETE_MEMBER') {
    const targetId = String(data?.studentId || '').trim();
    const targetUnit = action === 'DELETE_MEMBER' ? String(data?.unit || '').trim() : '';
    db.ahli = db.ahli.filter((a) =>
      targetUnit
        ? !(String(a.studentId) === targetId && a.unit === targetUnit)
        : String(a.studentId) !== targetId
    );
    writeStaticDb(db);
    return { status: 'success', message: 'Rekod ahli dipadam.' } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_ATTENDANCE') {
    const idx = db.kehadiran.findIndex(
      (k) => k.unit === data?.unit && k.week === data?.week
    );
    const record: RekodKehadiran = {
      unit: String(data?.unit || ''),
      week: String(data?.week || ''),
      date: String(data?.date || ''),
      totalAhli: Number(data?.totalAhli || 0),
      totalHadir: Number(data?.totalHadir || 0),
      absentIds: Array.isArray(data?.absentIds) ? data.absentIds.map(String) : [],
      absentNames: Array.isArray(data?.absentNames)
        ? data.absentNames.join(', ')
        : String(data?.absentNames || ''),
    };
    if (idx !== -1) db.kehadiran[idx] = record;
    else db.kehadiran.push(record);
    writeStaticDb(db);
    return { status: 'success', message: 'Rekod kehadiran disimpan.' } as { status: string; message?: string } & T;
  }

  if (action === 'SAVE_SCHOOL_PROFILE') {
    db.schoolProfile = {
      schoolName: String(data?.schoolName || ''),
      schoolCode: String(data?.schoolCode || ''),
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

  return { status: 'success' } as { status: string; message?: string } & T;
}
