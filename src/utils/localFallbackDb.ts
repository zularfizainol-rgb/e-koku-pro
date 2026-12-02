import {
  AhliJawatan,
  CartaRow,
  EkokuDataset,
  LaporanOPR,
  RekodKehadiran,
  SchoolProfile,
  SilibusRow,
  TakwimItem,
} from '../types/ekoku';

const STORAGE_STATIC_DB_KEY = 'ekoku_pro_static_db_v1';

interface LocalDbState {
  schoolProfile: SchoolProfile;
  reports: LaporanOPR[];
  takwim: TakwimItem[];
  silibus: SilibusRow[];
  carta: CartaRow[];
  ahli: AhliJawatan[];
  kehadiran: RekodKehadiran[];
}

function buildInitialStaticDb(): LocalDbState {
  return {
    schoolProfile: {
      schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
      schoolCode: 'BBA8201',
      schoolLogo: '',
      ts25Logo: '',
    },
    reports: [
      {
        id: 20260301,
        reportCategory: 'Laporan Perjumpaan Mingguan',
        type: 'Unit Beruniform',
        unit: 'Pengakap',
        week: 'Minggu 3',
        date: '2026-02-18',
        attendance: '38 / 40 Murid',
        pikebm: 'Bisik-Bisik',
        kbat: 'Mengaplikasi',
        title: 'Bengkel Ikatan & Simpulan Asas serta Pemasangan Khemah Dome',
        summary:
          'Murid dibahagikan kepada 6 sekawan untuk mempraktikkan simpulan buku sila, tindih kasih dan bunga geti sebelum memasang khemah dome secara berkumpulan di padang sekolah.',
        impact:
          '95% ahli berjaya menyiapkan ikatan asas dengan kemas dan menegakkan khemah dalam masa 18 minit mengikut piawaian keselamatan.',
        teacher: 'Cikgu Ahmad Faizal bin Ramli',
        status: 'Disahkan',
        verifiedBy: 'Pn. Hajah Rosnah binti Ismail (GPK Kokurikulum)',
        verifiedDate: '2026-02-20',
        customImages: ['/src/assets/images/opr_pengakap_khemah_1796130903963.jpg', '', '', '', '', ''],
      },
      {
        id: 20260302,
        reportCategory: 'Laporan Perjumpaan Mingguan',
        type: 'Kelab & Persatuan',
        unit: 'Kelab STEM & Robotik',
        week: 'Minggu 4',
        date: '2026-02-25',
        attendance: '28 / 30 Murid',
        pikebm: 'Akhbar Pembuka Minda',
        kbat: 'Mencipta',
        title: 'Pengaturcaraan Sensor Ultrasonik Robot Pengesan Halangan',
        summary:
          'Ahli kelab menyambung modul mikropengawal serta sensor ultrasonik HC-SR04 dan menulis logik blok bagi mengelak halangan di laluan ujian makmal STEM.',
        impact:
          'Semua 7 kumpulan berjaya menguji prototaip robot dengan jarak pengesanan tepat pada julat 15 cm hingga 25 cm.',
        teacher: 'Cikgu Nurul Hidayah binti Aziz',
        status: 'Menunggu Pengesahan',
        verifiedBy: '',
        verifiedDate: '',
        customImages: ['/src/assets/images/opr_robotik_stem_1796130904324.jpg', '', '', '', '', ''],
      },
      {
        id: 20260303,
        reportCategory: 'Laporan Perjumpaan Mingguan',
        type: 'Sukan & Permainan',
        unit: 'Bola Sepak',
        week: 'Minggu 4',
        date: '2026-02-26',
        attendance: '32 / 34 Murid',
        pikebm: 'Sketsa Spontan',
        kbat: 'Menganalisis',
        title: 'Latihan Ketangkasan Gelecek Kon & Hantaran Jarak Dekat',
        summary:
          'Sesi pemanasan badan diikuti latihan kawalan bola melalui litar kon zig-zag dan permainan kecil 5 lawan 5 bagi mengukuhkan komunikasi pasukan.',
        impact:
          'Ketepatan hantaran satu sentuhan meningkat ketara dan 100% pemain mematuhi etika kesukanan sepanjang perlawanan latihan.',
        teacher: 'Cikgu Mohd Hafizuddin bin Salleh',
        status: 'Disahkan',
        verifiedBy: 'En. Zulkarnain bin Yusof (SU Kokurikulum)',
        verifiedDate: '2026-02-27',
        customImages: ['/src/assets/images/opr_bola_sepak_1796130904418.jpg', '', '', '', '', ''],
      },
      {
        id: 20260304,
        reportCategory: 'Laporan Perjumpaan Mingguan',
        type: 'Unit Beruniform',
        unit: 'Bulan Sabit Merah Malaysia',
        week: 'Minggu 5',
        date: '2026-03-04',
        attendance: '34 / 36 Murid',
        pikebm: 'Bicara Berirama',
        kbat: 'Menilai',
        title: 'Amali Balutan Anduh Tiga Segi & Rawatan Kecederaan Ringan',
        summary:
          'Simulasi kes kecemasan kecil di padang sekolah dengan fokus kepada teknik balutan anduh besar, anduh kecil dan pengurusan luka melecet.',
        impact:
          'Ahli Tahun 5 dan Tahun 6 dapat mendemonstrasikan balutan anduh lengan yang stabil dan kemas secara berpasangan.',
        teacher: 'Cikgu Siti Aisyah binti Mansor',
        status: 'Menunggu Pengesahan',
        verifiedBy: '',
        verifiedDate: '',
        customImages: ['/src/assets/images/opr_bsmm_pertolongan_1796130904730.jpg', '', '', '', '', ''],
      },
    ],
    takwim: [
      { id: 1, date: '2026-01-21', title: 'Mesyuarat Agung Pemilihan AJK Semua Unit Kokurikulum', cat: 'Mesyuarat Agung / Penyelarasan', status: 'Selesai', linkedId: null },
      { id: 2, date: '2026-02-18', title: 'Perjumpaan Mingguan 3 — Unit Beruniform (Ikatan & Khemah)', cat: 'Perjumpaan Mingguan', status: 'Selesai', linkedId: 20260301 },
      { id: 3, date: '2026-02-25', title: 'Perjumpaan Mingguan 4 — Kelab & Persatuan (Bengkel STEM)', cat: 'Perjumpaan Mingguan', status: 'Selesai', linkedId: 20260302 },
      { id: 6, date: '2026-03-09', title: 'Perhimpunan Bulanan Kokurikulum — Unit Beruniform Pengakap', cat: 'Perhimpunan Bulanan', status: 'Dirancang', linkedId: null },
      { id: 4, date: '2026-03-14', title: 'Kejohanan Bola Sepak & Bola Jaring MSSD Peringkat Zon', cat: 'Pertandingan / Karnival', status: 'Dirancang', linkedId: null },
      { id: 5, date: '2026-04-17', title: 'Perkhemahan Perdana Unit Beruniform Peringkat Sekolah 2026', cat: 'Perkhemahan / Kursus', status: 'Dirancang', linkedId: null },
    ],
    silibus: [
      { unit: 'Pengakap', week: 'Minggu 1', topic: 'Mesyuarat Agung & Pengenalan Persetiaan Pengakap', skill: 'Kepimpinan & Protokol', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 2', topic: 'Laung Agung, Hormat Pengakap & Sejarah Kepengakapan', skill: 'Disiplin & Kawad', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 3', topic: 'Ikatan Buku Sila, Tindih Kasih & Pemasangan Khemah', skill: 'Kemahiran Perkhemahan', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 4', topic: 'Asas Kompas & Pandu Arah (Orienteering)', skill: 'Navigasi Luar', done: false, pdfUrl: '' },
      { unit: 'Kelab STEM & Robotik', week: 'Minggu 1', topic: 'Pelantikan AJK & Keselamatan Makmal STEM', skill: 'Pengurusan Organisasi', done: true, pdfUrl: '' },
      { unit: 'Kelab STEM & Robotik', week: 'Minggu 2', topic: 'Asas Litar Elektrik, LED & Breadboard', skill: 'Elektronik Asas', done: true, pdfUrl: '' },
      { unit: 'Kelab STEM & Robotik', week: 'Minggu 3', topic: 'Pengenalan Mikropengawal & Pengaturcaraan Blok', skill: 'Pemikiran Komputasional', done: true, pdfUrl: '' },
      { unit: 'Kelab STEM & Robotik', week: 'Minggu 4', topic: 'Integrasi Sensor Ultrasonik Pengesan Halangan', skill: 'Robotik & Automasi', done: true, pdfUrl: '' },
    ],
    carta: [],
    ahli: [
      { studentId: 'M2601', noIc: '140214105121', name: 'Muhammad Danish Hakim bin Azlan', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Pengakap', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'L' },
      { studentId: 'M2602', noIc: '140522105432', name: 'Nurul Izzah binti Kamarulzaman', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Pengakap', jawatan: 'Setiausaha', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2603', noIc: '150311105211', name: 'Aiman Hakimi bin Rosli', tahun: 'Tahun 5', kelas: '5 Cerdas', unit: 'Pengakap', jawatan: 'Bendahari', skorJawatan: 8, jantina: 'L' },
      { studentId: 'M2604', noIc: '150719105322', name: 'Putri Balqis binti Razak', tahun: 'Tahun 5', kelas: '5 Bestari', unit: 'Pengakap', jawatan: 'AJK', skorJawatan: 6, jantina: 'P' },
      { studentId: 'M2605', noIc: '160108105143', name: 'Harith Iskandar bin Nordin', tahun: 'Tahun 4', kelas: '4 Amanah', unit: 'Pengakap', jawatan: 'Ahli Aktif', skorJawatan: 4, jantina: 'L' },
      { studentId: 'M2606', noIc: '140812105511', name: 'Tan Wei Ming', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Kelab STEM & Robotik', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'L' },
      { studentId: 'M2607', noIc: '141103105624', name: 'Kavitha a/p Subramaniam', tahun: 'Tahun 6', kelas: '6 Cerdas', unit: 'Kelab STEM & Robotik', jawatan: 'Naib Pengerusi', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2608', noIc: '150427105742', name: 'Syafiqah Damia binti Halim', tahun: 'Tahun 5', kelas: '5 Bestari', unit: 'Kelab STEM & Robotik', jawatan: 'Setiausaha', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2609', noIc: '140618105819', name: 'Irfan Zaki bin Zamri', tahun: 'Tahun 6', kelas: '6 Amanah', unit: 'Bola Sepak', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'L' },
      { studentId: 'M2610', noIc: '150902105913', name: 'Adam Mikhail bin Firdaus', tahun: 'Tahun 5', kelas: '5 Cerdas', unit: 'Bola Sepak', jawatan: 'AJK', skorJawatan: 6, jantina: 'L' },
      { studentId: 'M2611', noIc: '141225105248', name: 'Nur Sofia binti Mazlan', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Bulan Sabit Merah Malaysia', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'P' },
      { studentId: 'M2612', noIc: '151014105337', name: 'Daniel Chong', tahun: 'Tahun 5', kelas: '5 Amanah', unit: 'Bulan Sabit Merah Malaysia', jawatan: 'Bendahari', skorJawatan: 8, jantina: 'L' },
      { studentId: 'M2601', noIc: '140214105121', name: 'Muhammad Danish Hakim bin Azlan', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Rumah Merah', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'L' },
      { studentId: 'M2602', noIc: '140522105432', name: 'Nurul Izzah binti Kamarulzaman', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Rumah Merah', jawatan: 'Setiausaha', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2603', noIc: '150311105211', name: 'Aiman Hakimi bin Rosli', tahun: 'Tahun 5', kelas: '5 Cerdas', unit: 'Rumah Merah', jawatan: 'Ahli Aktif', skorJawatan: 4, jantina: 'L' },
      { studentId: 'M2604', noIc: '150719105322', name: 'Putri Balqis binti Razak', tahun: 'Tahun 5', kelas: '5 Bestari', unit: 'Rumah Biru', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'P' },
      { studentId: 'M2605', noIc: '160108105143', name: 'Harith Iskandar bin Nordin', tahun: 'Tahun 4', kelas: '4 Amanah', unit: 'Rumah Biru', jawatan: 'Ahli Aktif', skorJawatan: 4, jantina: 'L' },
      { studentId: 'M2606', noIc: '140812105511', name: 'Tan Wei Ming', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Rumah Biru', jawatan: 'Bendahari', skorJawatan: 8, jantina: 'L' },
      { studentId: 'M2607', noIc: '141103105624', name: 'Kavitha a/p Subramaniam', tahun: 'Tahun 6', kelas: '6 Cerdas', unit: 'Rumah Hijau', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'P' },
      { studentId: 'M2608', noIc: '150427105742', name: 'Syafiqah Damia binti Halim', tahun: 'Tahun 5', kelas: '5 Bestari', unit: 'Rumah Hijau', jawatan: 'Setiausaha', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2609', noIc: '140618105819', name: 'Irfan Zaki bin Zamri', tahun: 'Tahun 6', kelas: '6 Amanah', unit: 'Rumah Hijau', jawatan: 'AJK', skorJawatan: 6, jantina: 'L' },
      { studentId: 'M2610', noIc: '150902105913', name: 'Adam Mikhail bin Firdaus', tahun: 'Tahun 5', kelas: '5 Cerdas', unit: 'Rumah Kuning', jawatan: 'Pengerusi', skorJawatan: 10, jantina: 'L' },
      { studentId: 'M2611', noIc: '141225105248', name: 'Nur Sofia binti Mazlan', tahun: 'Tahun 6', kelas: '6 Bestari', unit: 'Rumah Kuning', jawatan: 'Setiausaha', skorJawatan: 8, jantina: 'P' },
      { studentId: 'M2612', noIc: '151014105337', name: 'Daniel Chong', tahun: 'Tahun 5', kelas: '5 Amanah', unit: 'Rumah Kuning', jawatan: 'Bendahari', skorJawatan: 8, jantina: 'L' },
    ],
    kehadiran: [
      { unit: 'Pengakap', week: 'Minggu 1', date: '2026-01-21', totalAhli: 5, totalHadir: 5, absentIds: [], absentNames: '' },
      { unit: 'Pengakap', week: 'Minggu 2', date: '2026-02-04', totalAhli: 5, totalHadir: 4, absentIds: ['M2605'], absentNames: 'Harith Iskandar bin Nordin' },
      { unit: 'Pengakap', week: 'Minggu 3', date: '2026-02-18', totalAhli: 5, totalHadir: 5, absentIds: [], absentNames: '' },
      { unit: 'Kelab STEM & Robotik', week: 'Minggu 4', date: '2026-02-25', totalAhli: 3, totalHadir: 3, absentIds: [], absentNames: '' },
      { unit: 'Rumah Merah', week: 'Minggu 1', date: '2026-02-11', totalAhli: 3, totalHadir: 3, absentIds: [], absentNames: '' },
    ],
  };
}

function readStaticDb(): LocalDbState {
  try {
    const raw = localStorage.getItem(STORAGE_STATIC_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalDbState;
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
      const record: AhliJawatan = {
        studentId: String(m.studentId).trim(),
        noIc: m.noIc ? String(m.noIc).trim() : idx !== -1 ? db.ahli[idx].noIc : undefined,
        name: String(m.name).trim(),
        tahun: String(m.tahun || 'Tahun 6').trim(),
        kelas: String(m.kelas || '').trim(),
        unit: String(m.unit).trim(),
        jawatan: String(m.jawatan || 'Ahli Biasa').trim(),
        skorJawatan: Number(m.skorJawatan || 2),
        jantina: m.jantina ? String(m.jantina).trim() : undefined,
      };
      if (idx !== -1) db.ahli[idx] = record;
      else db.ahli.push(record);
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
