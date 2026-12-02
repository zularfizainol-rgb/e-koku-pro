import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const BASE_DIR = import.meta.dirname || process.cwd();
const DATA_DIR = path.resolve(BASE_DIR, '.data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'ekoku-db.json');

interface DatabaseState {
  schoolProfile?: {
    schoolName: string;
    schoolCode: string;
    schoolLogo: string;
    ts25Logo: string;
  };
  reports: Array<{
    id: number;
    reportCategory?: string;
    type: string;
    unit: string;
    week: string;
    date: string;
    attendance: string;
    participantCount?: string;
    achievement?: string;
    pikebm: string;
    kbat: string;
    title: string;
    summary: string;
    impact: string;
    teacher: string;
    status: string;
    verifiedBy: string;
    verifiedDate: string;
    photoTheme?: string;
    customImages: string[];
  }>;
  takwim: Array<{
    id: number;
    date: string;
    title: string;
    cat: string;
    status: string;
    linkedId: number | null;
  }>;
  silibus: Array<{
    unit: string;
    week: string;
    topic: string;
    skill: string;
    done: boolean;
    pdfUrl: string;
  }>;
  carta: Array<{
    unit: string;
    fileUrl: string;
    fileName: string;
    updatedAt: string;
  }>;
  ahli: Array<{
    studentId: string;
    noIc?: string;
    name: string;
    tahun: string;
    kelas: string;
    unit: string;
    jawatan: string;
    skorJawatan: number;
    jantina?: string;
  }>;
  kehadiran: Array<{
    unit: string;
    week: string;
    date: string;
    totalAhli: number;
    totalHadir: number;
    absentIds: string[];
    absentNames: string;
  }>;
}

function buildSeedDatabase(): DatabaseState {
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
        customImages: [
          '/src/assets/images/opr_pengakap_khemah_1796130903963.jpg',
          '',
          '',
          '',
          '',
          '',
        ],
      },
      {
        id: 20260302,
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
        customImages: [
          '/src/assets/images/opr_robotik_stem_1796130904324.jpg',
          '',
          '',
          '',
          '',
          '',
        ],
      },
      {
        id: 20260303,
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
        customImages: [
          '/src/assets/images/opr_bola_sepak_1796130904418.jpg',
          '',
          '',
          '',
          '',
          '',
        ],
      },
      {
        id: 20260304,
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
        customImages: [
          '/src/assets/images/opr_bsmm_pertolongan_1796130904730.jpg',
          '',
          '',
          '',
          '',
          '',
        ],
      },
    ],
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
        date: '2026-02-18',
        title: 'Perjumpaan Mingguan 3 — Unit Beruniform (Ikatan & Khemah)',
        cat: 'Perjumpaan Mingguan',
        status: 'Selesai',
        linkedId: 20260301,
      },
      {
        id: 3,
        date: '2026-02-25',
        title: 'Perjumpaan Mingguan 4 — Kelab & Persatuan (Bengkel STEM)',
        cat: 'Perjumpaan Mingguan',
        status: 'Selesai',
        linkedId: 20260302,
      },
      {
        id: 4,
        date: '2026-03-14',
        title: 'Kejohanan Bola Sepak & Bola Jaring MSSD Peringkat Zon',
        cat: 'Pertandingan / Karnival',
        status: 'Dirancang',
        linkedId: null,
      },
      {
        id: 5,
        date: '2026-04-17',
        title: 'Perkhemahan Perdana Unit Beruniform Peringkat Sekolah 2026',
        cat: 'Perkhemahan / Kursus',
        status: 'Dirancang',
        linkedId: null,
      },
      {
        id: 6,
        date: '2026-03-09',
        title: 'Perhimpunan Bulanan Kokurikulum — Unit Beruniform Pengakap',
        cat: 'Perhimpunan Bulanan',
        status: 'Dirancang',
        linkedId: null,
      },
    ],
    silibus: [
      { unit: 'Pengakap', week: 'Minggu 1', topic: 'Mesyuarat Agung & Pengenalan Persetiaan Pengakap', skill: 'Kepimpinan & Protokol', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 2', topic: 'Laung Agung, Hormat Pengakap & Sejarah Kepengakapan', skill: 'Disiplin & Kawad', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 3', topic: 'Ikatan Buku Sila, Tindih Kasih & Pemasangan Khemah', skill: 'Kemahiran Perkhemahan', done: true, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 4', topic: 'Asas Kompas & Pandu Arah (Orienteering)', skill: 'Navigasi Luar', done: false, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 5', topic: 'Pertolongan Cemas Asas & Balutan Anduh', skill: 'Keselamatan', done: false, pdfUrl: '' },
      { unit: 'Pengakap', week: 'Minggu 6', topic: 'Masakan Rimba & Pengurusan Tapak Perkhemahan', skill: 'Ikhtiar Hidup', done: false, pdfUrl: '' },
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
      {
        unit: 'Pengakap',
        week: 'Minggu 1',
        date: '2026-01-21',
        totalAhli: 5,
        totalHadir: 5,
        absentIds: [],
        absentNames: '',
      },
      {
        unit: 'Pengakap',
        week: 'Minggu 2',
        date: '2026-02-04',
        totalAhli: 5,
        totalHadir: 4,
        absentIds: ['M2605'],
        absentNames: 'Harith Iskandar bin Nordin',
      },
      {
        unit: 'Pengakap',
        week: 'Minggu 3',
        date: '2026-02-18',
        totalAhli: 5,
        totalHadir: 5,
        absentIds: [],
        absentNames: '',
      },
      {
        unit: 'Kelab STEM & Robotik',
        week: 'Minggu 4',
        date: '2026-02-25',
        totalAhli: 3,
        totalHadir: 3,
        absentIds: [],
        absentNames: '',
      },
      {
        unit: 'Rumah Merah',
        week: 'Minggu 1',
        date: '2026-02-11',
        totalAhli: 3,
        totalHadir: 3,
        absentIds: [],
        absentNames: '',
      },
    ],
  };
}

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(buildSeedDatabase(), null, 2), 'utf-8');
    return;
  }
  try {
    const existing = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as DatabaseState;
    let changed = false;
    const seed = buildSeedDatabase();
    const rumahUnits = new Set(['Rumah Merah', 'Rumah Biru', 'Rumah Hijau', 'Rumah Kuning']);
    const hasRumah = existing.ahli?.some((a) => rumahUnits.has(a.unit));
    if (!hasRumah) {
      const seedRumahAhli = seed.ahli.filter((a) => rumahUnits.has(a.unit));
      const existingIds = new Set((existing.ahli || []).map((a) => a.studentId));
      const matchingSeed = seedRumahAhli.filter((a) => existingIds.has(a.studentId));
      if (matchingSeed.length > 0) {
        existing.ahli = [...(existing.ahli || []), ...matchingSeed];
        if (!existing.kehadiran?.some((k) => rumahUnits.has(k.unit))) {
          existing.kehadiran = [
            ...(existing.kehadiran || []),
            ...seed.kehadiran.filter((k) => rumahUnits.has(k.unit)),
          ];
        }
        changed = true;
      }
    }
    const seedIcByStudentId = new Map<string, string>();
    for (const s of seed.ahli) {
      if (s.noIc) seedIcByStudentId.set(s.studentId, s.noIc);
    }
    if (Array.isArray(existing.ahli)) {
      for (const a of existing.ahli) {
        if (!a.noIc && seedIcByStudentId.has(a.studentId)) {
          a.noIc = seedIcByStudentId.get(a.studentId);
          changed = true;
        }
      }
    }
    if (
      Array.isArray(existing.takwim) &&
      existing.takwim.length <= 5 &&
      !existing.takwim.some((t) => t.cat === 'Perhimpunan Bulanan')
    ) {
      const seedBulanan = seed.takwim.find((t) => t.cat === 'Perhimpunan Bulanan');
      if (seedBulanan) {
        existing.takwim.push(seedBulanan);
        existing.takwim.sort((a, b) => a.date.localeCompare(b.date));
        changed = true;
      }
    }
    if (changed) {
      fs.writeFileSync(DB_FILE, JSON.stringify(existing, null, 2), 'utf-8');
    }
  } catch {
    // Ignore parse edge-cases and let readDb handle normally
  }
}

function readDb(): DatabaseState {
  ensureStorage();
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw) as DatabaseState;
}

function writeDb(db: DatabaseState) {
  ensureStorage();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function saveBase64Local(base64Data: string, fileName: string): string {
  if (!base64Data || !base64Data.startsWith('data:')) {
    return base64Data || '';
  }
  const match = base64Data.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return '';
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const ext = mimeType.includes('pdf')
    ? 'pdf'
    : mimeType.includes('png')
      ? 'png'
      : 'jpg';
  const safeName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, safeName), buffer);
  return `/uploads/${safeName}`;
}

async function startServer() {
  ensureStorage();
  const app = express();

  app.use(express.json({ limit: '35mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Built-in API mirroring the exact GAS doGet / doPost specification
  app.get('/api/ekoku', (_req, res) => {
    try {
      const db = readDb();
      res.json({
        status: 'success',
        schoolProfile: db.schoolProfile || {
          schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
          schoolCode: 'BBA8201',
          schoolLogo: '',
          ts25Logo: '',
        },
        reports: [...db.reports].sort((a, b) => b.id - a.id),
        takwim: db.takwim,
        silibus: db.silibus,
        carta: db.carta,
        ahli: db.ahli,
        kehadiran: db.kehadiran,
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/ekoku', (req, res) => {
    try {
      const { action, data } = req.body || {};
      const db = readDb();

      if (action === 'SUBMIT_REPORT') {
        const rep = data;
        const imgUrls: string[] = [];
        for (let i = 0; i < 6; i++) {
          const rawImg = rep.customImages?.[i] || '';
          if (rawImg && rawImg.startsWith('data:')) {
            imgUrls.push(saveBase64Local(rawImg, `${rep.unit}_${rep.week}_Img${i + 1}_${rep.id}`));
          } else {
            imgUrls.push(rawImg || '');
          }
        }
        const newReport = {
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
          customImages: imgUrls,
        };
        db.reports.unshift(newReport);
        writeDb(db);
        res.json({
          status: 'success',
          message: 'Laporan & gambar berjaya disimpan ke pangkalan data.',
          imageUrls: imgUrls,
        });
        return;
      }

      if (action === 'SAVE_SCHOOL_PROFILE') {
        const sp = data || {};
        const schoolLogo =
          sp.schoolLogo && String(sp.schoolLogo).startsWith('data:')
            ? saveBase64Local(String(sp.schoolLogo), 'logo_sekolah')
            : String(sp.schoolLogo || '');
        const ts25Logo =
          sp.ts25Logo && String(sp.ts25Logo).startsWith('data:')
            ? saveBase64Local(String(sp.ts25Logo), 'logo_ts25')
            : String(sp.ts25Logo || '');
        db.schoolProfile = {
          schoolName: String(sp.schoolName || ''),
          schoolCode: String(sp.schoolCode || ''),
          schoolLogo,
          ts25Logo,
        };
        writeDb(db);
        res.json({
          status: 'success',
          schoolProfile: db.schoolProfile,
          message: 'Profil sekolah berjaya disimpan.',
        });
        return;
      }

      if (action === 'VERIFY_REPORT') {
        const verifyData = data || {};
        const idx = db.reports.findIndex((r) => String(r.id) === String(verifyData.id));
        if (idx !== -1) {
          db.reports[idx].status = 'Disahkan';
          db.reports[idx].verifiedBy = String(verifyData.verifiedBy || 'GPK Kokurikulum');
          db.reports[idx].verifiedDate = String(verifyData.verifiedDate || new Date().toISOString().slice(0, 10));
          writeDb(db);
        }
        res.json({ status: 'success', message: 'Pengesahan digital direkodkan!' });
        return;
      }

      if (action === 'ADD_TAKWIM') {
        const item = data;
        db.takwim.push({
          id: Date.now(),
          date: String(item.date || ''),
          title: String(item.title || ''),
          cat: String(item.cat || ''),
          status: String(item.status || 'Dirancang'),
          linkedId: item.linkedId ? Number(item.linkedId) : null,
        });
        db.takwim.sort((a, b) => a.date.localeCompare(b.date));
        writeDb(db);
        res.json({ status: 'success', message: 'Takwim dikemas kini!' });
        return;
      }

      if (action === 'UPDATE_TAKWIM_STATUS') {
        const payload = data || {};
        const nextStatus = String(payload.status || '').trim();
        if (!['Dirancang', 'Selesai', 'Ditangguh'].includes(nextStatus)) {
          res.status(400).json({ status: 'error', message: 'Status takwim tidak sah.' });
          return;
        }
        const idx = db.takwim.findIndex((t) => {
          if (payload.id != null && t.id != null) {
            return String(t.id) === String(payload.id);
          }
          return t.date === String(payload.date || '') && t.title === String(payload.title || '');
        });
        if (idx === -1) {
          res.status(404).json({ status: 'error', message: 'Rekod takwim tidak ditemui.' });
          return;
        }
        db.takwim[idx].status = nextStatus;
        writeDb(db);
        res.json({ status: 'success', message: 'Status takwim berjaya dikemas kini.' });
        return;
      }

      if (action === 'UPLOAD_CARTA') {
        const { unit, fileData, fileName } = data;
        const fileUrl = saveBase64Local(fileData, `Carta_${unit}_${fileName}`);
        const updatedAt = new Date().toLocaleDateString('ms-MY');
        const idx = db.carta.findIndex((c) => c.unit === unit);
        if (idx !== -1) {
          db.carta[idx] = { unit, fileUrl, fileName, updatedAt };
        } else {
          db.carta.push({ unit, fileUrl, fileName, updatedAt });
        }
        writeDb(db);
        res.json({ status: 'success', fileUrl });
        return;
      }

      if (action === 'SAVE_SILIBUS') {
        const { unit, topics, pdfData, pdfName } = data;
        let pdfUrl = '';
        if (pdfData && String(pdfData).startsWith('data:')) {
          pdfUrl = saveBase64Local(pdfData, `Silibus_${unit}_${pdfName || 'dokumen'}`);
        } else {
          const existingWithPdf = db.silibus.find((s) => s.unit === unit && s.pdfUrl);
          if (existingWithPdf) pdfUrl = existingWithPdf.pdfUrl;
        }
        db.silibus = db.silibus.filter((s) => s.unit !== unit);
        for (const t of topics || []) {
          db.silibus.push({
            unit,
            week: String(t.week),
            topic: String(t.topic || ''),
            skill: String(t.skill || ''),
            done: Boolean(t.done),
            pdfUrl,
          });
        }
        writeDb(db);
        res.json({ status: 'success', pdfUrl });
        return;
      }

      if (action === 'SAVE_MEMBER') {
        const m = data;
        const idx = db.ahli.findIndex(
          (a) => String(a.studentId) === String(m.studentId) && a.unit === m.unit
        );
        const record = {
          studentId: String(m.studentId),
          noIc: m.noIc ? String(m.noIc).trim() : idx !== -1 ? db.ahli[idx].noIc : undefined,
          name: String(m.name),
          tahun: String(m.tahun),
          kelas: String(m.kelas),
          unit: String(m.unit),
          jawatan: String(m.jawatan),
          skorJawatan: Number(m.skorJawatan || 2),
          jantina: m.jantina ? String(m.jantina) : undefined,
        };
        if (idx !== -1) {
          db.ahli[idx] = record;
        } else {
          db.ahli.push(record);
        }
        writeDb(db);
        res.json({ status: 'success', message: 'Maklumat ahli & jawatan berjaya disimpan!' });
        return;
      }

      if (action === 'SAVE_MEMBERS_BATCH') {
        const list = Array.isArray(data) ? data : [];
        let inserted = 0;
        let updated = 0;
        for (const m of list) {
          if (!m?.studentId || !m?.name || !m?.unit) continue;
          const idx = db.ahli.findIndex(
            (a) => String(a.studentId) === String(m.studentId) && a.unit === m.unit
          );
          const record = {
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
          if (idx !== -1) {
            db.ahli[idx] = record;
            updated++;
          } else {
            db.ahli.push(record);
            inserted++;
          }
        }
        writeDb(db);
        res.json({
          status: 'success',
          message: `Import selesai: ${inserted} murid baharu ditambah, ${updated} rekod dikemas kini.`,
        });
        return;
      }

      if (action === 'SAVE_ATTENDANCE') {
        const att = data;
        const idx = db.kehadiran.findIndex(
          (k) => k.unit === att.unit && k.week === att.week
        );
        const record = {
          unit: String(att.unit),
          week: String(att.week),
          date: String(att.date),
          totalAhli: Number(att.totalAhli || 0),
          totalHadir: Number(att.totalHadir || 0),
          absentIds: Array.isArray(att.absentIds) ? att.absentIds.map(String) : [],
          absentNames: Array.isArray(att.absentNames)
            ? att.absentNames.join(', ')
            : String(att.absentNames || ''),
        };
        if (idx !== -1) {
          db.kehadiran[idx] = record;
        } else {
          db.kehadiran.push(record);
        }
        writeDb(db);
        res.json({ status: 'success', message: 'Rekod kehadiran disimpan secara efisien!' });
        return;
      }

      if (action === 'DELETE_STUDENT') {
        const targetId = String(data?.studentId || '').trim();
        if (!targetId) {
          res.status(400).json({ status: 'error', message: 'ID murid diperlukan.' });
          return;
        }
        db.ahli = db.ahli.filter((a) => String(a.studentId) !== targetId);
        writeDb(db);
        res.json({ status: 'success', message: 'Rekod murid berjaya dipadam.' });
        return;
      }

      if (action === 'DELETE_MEMBER') {
        const targetId = String(data?.studentId || '').trim();
        const targetUnit = String(data?.unit || '').trim();
        if (!targetId) {
          res.status(400).json({ status: 'error', message: 'ID ahli diperlukan.' });
          return;
        }
        db.ahli = db.ahli.filter((a) =>
          targetUnit
            ? !(String(a.studentId) === targetId && a.unit === targetUnit)
            : String(a.studentId) !== targetId
        );
        writeDb(db);
        res.json({ status: 'success', message: 'Rekod ahli berjaya dipadam.' });
        return;
      }

      res.status(400).json({ status: 'error', message: 'Tindakan tidak dikenali.' });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  // Server-side proxy for Google Apps Script Web App URLs (handles GAS 302 redirects cleanly)
  app.get('/api/gas-proxy', async (req, res) => {
    try {
      const targetUrl = String(req.query.url || '');
      if (!targetUrl.startsWith('https://script.google.com/')) {
        res.status(400).json({ status: 'error', message: 'URL GAS tidak sah.' });
        return;
      }
      const upstream = await fetch(targetUrl, { redirect: 'follow' });
      const text = await upstream.text();
      res.type('application/json').send(text);
    } catch (err) {
      res.status(502).json({ status: 'error', message: `Gagal menghubungi GAS: ${String(err)}` });
    }
  });

  app.post('/api/gas-proxy', async (req, res) => {
    try {
      const { url, payload } = req.body || {};
      if (!url || !String(url).startsWith('https://script.google.com/')) {
        res.status(400).json({ status: 'error', message: 'URL GAS tidak sah.' });
        return;
      }
      const upstream = await fetch(String(url), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
      });
      const text = await upstream.text();
      res.type('application/json').send(text);
    } catch (err) {
      res.status(502).json({ status: 'error', message: `Gagal menghantar ke GAS: ${String(err)}` });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    Boolean(process.env.K_SERVICE);

  if (isProduction) {
    const distPath = path.resolve(BASE_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sistem e-Koku Pro 2026 berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
