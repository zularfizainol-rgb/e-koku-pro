import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const BASE_DIR = import.meta.dirname || process.cwd();
let DATA_DIR = path.resolve(BASE_DIR, '.data');
let UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
let DB_FILE = path.join(DATA_DIR, 'ekoku-db.json');

function switchToFallbackDataDir() {
  const fallbackRoot = path.join(os.tmpdir(), 'ekoku-pro-data');
  if (DATA_DIR === fallbackRoot) return;
  DATA_DIR = fallbackRoot;
  UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
  DB_FILE = path.join(DATA_DIR, 'ekoku-db.json');
  console.warn(`Direktori .data tidak boleh ditulis; menggunakan storan sementara di ${DATA_DIR}`);
}

interface DatabaseState {
  schoolProfile?: {
    schoolName: string;
    schoolCode: string;
    headmasterName?: string;
    schoolLogo: string;
    ts25Logo: string;
  };
  gasConfig?: {
    mode: 'local' | 'gas';
    gasUrl: string;
  };
  adminAuthHash?: string;
  units?: Array<{
    name: string;
    type: string;
  }>;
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
    location?: string;
    administrator?: string;
    objective?: string;
    constraints?: string;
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
    kategori?: string;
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
  registrationSettings?: {
    isOpen: boolean;
    allowedStreams: string[];
    lockAfterSubmit: boolean;
    allowRumahSukanEdit: boolean;
    note?: string;
    unitRules: Record<string, { enabled: boolean; quota: number; quotaL?: number; quotaP?: number }>;
  };
  borang?: Array<{
    id: string;
    title: string;
    code?: string;
    category: string;
    description?: string;
    fileUrl: string;
    fileName: string;
    fileType?: 'pdf' | 'image';
    updatedAt: string;
  }>;
  takwimSukan?: Array<{
    id: string;
    year: number;
    title: string;
    referenceNo?: string;
    description?: string;
    fileUrl: string;
    fileName: string;
    fileType?: 'pdf' | 'image';
    updatedAt: string;
  }>;
  unitDocuments?: Array<{
    id: string;
    unit: string;
    category: 'perlembagaan' | 'ajk' | 'surat' | 'rancangan' | 'carta' | 'minit';
    title: string;
    description?: string;
    fileUrl: string;
    fileName: string;
    fileType?: 'pdf' | 'image';
    updatedAt: string;
  }>;
}

function resolveJantinaServer(name: string, explicit?: string): 'L' | 'P' {
  const val = String(explicit || '').trim().toUpperCase();
  if (val === 'L' || val === 'LELAKI' || val === 'M') return 'L';
  if (val === 'P' || val === 'PEREMPUAN' || val === 'F') return 'P';
  const lower = String(name || '').toLowerCase();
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

const VALID_KATEGORI_SET = new Set([
  'Unit Beruniform',
  'Kelab & Persatuan',
  'Sukan & Permainan',
  'Rumah Sukan',
]);

function normalizeUnitKeyServer(raw?: string): string {
  return String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeIcServer(raw?: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(Math.round(raw)) : '';
  }
  return String(raw).replace(/[-\s]/g, '').trim();
}

function normalizeTahunServer(raw?: string, fallbackKelas = ''): string {
  const cleaned = String(raw || '').trim();
  if (cleaned) {
    if (/^[1-6]$/.test(cleaned)) return `Tahun ${cleaned}`;
    const m = cleaned.match(/^(?:d|t|tahun|darjah)?\s*([1-6])(?:\b|[a-z])/i);
    if (m) return `Tahun ${m[1]}`;
    return cleaned;
  }
  const km = String(fallbackKelas || '').trim().match(/^(?:d|t|tahun|darjah)?\s*([1-6])(?:\b|[a-z])/i);
  if (km) return `Tahun ${km[1]}`;
  return 'Tahun 4';
}

function normalizeDbStudentIdsServer(db: DatabaseState): boolean {
  let changed = false;
  const aliasMap = new Map<string, string>();
  const dedupedAhli: DatabaseState['ahli'] = [];
  const rowMap = new Map<string, number>();

  // Detect 12-digit ICs starting with '0' so 11-digit Excel/Sheet numbers merge cleanly
  const zeroPrefixed12Map = new Map<string, string>();
  for (const a of db.ahli || []) {
    const rawIc = normalizeIcServer(a.noIc) || normalizeIcServer(a.studentId);
    if (/^0\d{11}$/.test(rawIc)) {
      zeroPrefixed12Map.set(rawIc.slice(1), rawIc);
    }
  }

  for (const a of db.ahli || []) {
    let cleanIc = normalizeIcServer(a.noIc);
    let cleanSid = normalizeIcServer(a.studentId);
    if (/^\d{11}$/.test(cleanIc) && zeroPrefixed12Map.has(cleanIc)) {
      cleanIc = zeroPrefixed12Map.get(cleanIc)!;
    }
    if (/^\d{11}$/.test(cleanSid) && zeroPrefixed12Map.has(cleanSid)) {
      cleanSid = zeroPrefixed12Map.get(cleanSid)!;
    }
    const resolvedId = cleanIc || cleanSid;
    if (!resolvedId) continue;
    if (cleanSid && cleanSid.toLowerCase() !== resolvedId.toLowerCase()) {
      aliasMap.set(cleanSid.toLowerCase(), resolvedId);
    }
    if (a.studentId !== resolvedId || (a.noIc || '') !== resolvedId) {
      changed = true;
    }
    const unitClean = String(a.unit || '').trim().replace(/\s+/g, ' ');
    const key = `${resolvedId.toLowerCase()}||${normalizeUnitKeyServer(unitClean)}`;
    const nextRow = {
      ...a,
      studentId: resolvedId,
      noIc: resolvedId,
      unit: unitClean,
      tahun: normalizeTahunServer(a.tahun, a.kelas),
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

  if (Array.isArray(db.units)) {
    const unitMap = new Map<string, { name: string; type: string }>();
    for (const u of db.units) {
      const name = String(u.name || '').trim().replace(/\s+/g, ' ');
      const type = String(u.type || '').trim();
      if (!name || !VALID_KATEGORI_SET.has(type)) continue;
      unitMap.set(normalizeUnitKeyServer(name), { name, type });
    }
    const nextUnits = Array.from(unitMap.values());
    if (nextUnits.length !== db.units.length) {
      db.units = nextUnits;
      changed = true;
    }
  }

  if (Array.isArray(db.kehadiran)) {
    const attMap = new Map<string, DatabaseState['kehadiran'][number]>();
    for (const k of db.kehadiran) {
      const cleanUnit = String(k.unit || '').trim().replace(/\s+/g, ' ');
      const cleanWeek = String(k.week || '').trim();
      const nextAbsent = Array.isArray(k.absentIds)
        ? Array.from(
            new Set(
              k.absentIds
                .map((rawId) => {
                  let norm = normalizeIcServer(rawId);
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
      const key = `${normalizeUnitKeyServer(cleanUnit)}||${cleanWeek.toLowerCase()}`;
      attMap.set(key, { ...k, unit: cleanUnit, week: cleanWeek, absentIds: nextAbsent });
    }
    const nextKehadiran = Array.from(attMap.values());
    if (nextKehadiran.length !== db.kehadiran.length) {
      db.kehadiran = nextKehadiran;
      changed = true;
    } else {
      db.kehadiran = nextKehadiran;
    }
  }

  return changed;
}

function upsertUnitEntry(db: DatabaseState, rawName?: string, rawType?: string) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  const type = String(rawType || '').trim();
  if (!name || !VALID_KATEGORI_SET.has(type)) return;
  if (
    name === 'Semua Unit (Perhimpunan Sekolah)' ||
    name.toLowerCase() === 'belum didaftar' ||
    name.toLowerCase().startsWith('peringkat ')
  ) return;
  if (!Array.isArray(db.units)) db.units = [];
  const targetKey = normalizeUnitKeyServer(name);
  const idx = db.units.findIndex((u) => normalizeUnitKeyServer(u.name) === targetKey);
  if (idx !== -1) {
    db.units[idx] = { name, type };
  } else {
    db.units.push({ name, type });
  }
}

function buildSeedDatabase(): DatabaseState {
  return {
    schoolProfile: {
      schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
      schoolCode: 'BBA8201',
      headmasterName: '',
      schoolLogo: '',
      ts25Logo: '',
    },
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

function ensureStorage() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(buildSeedDatabase(), null, 2), 'utf-8');
      return;
    }
    try {
      const existing = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as DatabaseState;
      if (!Array.isArray(existing.units)) {
        existing.units = [];
        fs.writeFileSync(DB_FILE, JSON.stringify(existing, null, 2), 'utf-8');
      }
    } catch {
      // Ignore parse edge-cases and let readDb handle normally
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
      switchToFallbackDataDir();
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, JSON.stringify(buildSeedDatabase(), null, 2), 'utf-8');
      }
      return;
    }
    throw err;
  }
}

function readDb(): DatabaseState {
  ensureStorage();
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw) as DatabaseState;
}

function writeDb(db: DatabaseState) {
  ensureStorage();
  const writeOnce = () => {
    const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  };
  try {
    writeOnce();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
      switchToFallbackDataDir();
      ensureStorage();
      writeOnce();
      return;
    }
    throw err;
  }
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

function inlineLocalUploadLogo(rawLogo?: string): string {
  const trimmed = String(rawLogo || '').trim();
  if (!trimmed.startsWith('/uploads/')) return trimmed;
  try {
    const fileName = path.basename(trimmed);
    const fullPath = path.join(UPLOADS_DIR, fileName);
    if (!fs.existsSync(fullPath)) return trimmed;
    const buf = fs.readFileSync(fullPath);
    if (buf.length > 200000) return trimmed;
    const ext = path.extname(fileName).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.svg'
            ? 'image/svg+xml'
            : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return trimmed;
  }
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const ADMIN_RATE_WINDOW_MS = 5 * 60 * 1000;
const ADMIN_MAX_FAILED_ATTEMPTS = 5;

const ADMIN_ONLY_ACTIONS = new Set([
  'SAVE_UNIT',
  'SAVE_UNITS',
  'UPDATE_UNIT',
  'DELETE_UNIT',
  'CLEAR_UNITS',
  'SAVE_SCHOOL_PROFILE',
  'SAVE_GAS_CONFIG',
  'SAVE_MEMBER',
  'SAVE_MEMBERS_BATCH',
  'SET_DEFAULT_JAWATAN_AKTIF',
  'SAVE_REGISTRATION_SETTINGS',
  'SYNC_AND_CLEAN_DB',
  'ADD_BORANG',
  'DELETE_BORANG',
  'CLEAR_ALL_DATA',
  'DELETE_STUDENT',
  'DELETE_MEMBER',
]);

const adminSessions = new Map<string, number>();
const failedAdminAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvAdminPin(): string {
  const raw = String(process.env.GPK_ADMIN_PIN || '').trim();
  return raw.length >= 4 ? raw : '';
}

function getAdminAuthStatus(db: DatabaseState): {
  configured: boolean;
  source: 'env' | 'db' | 'none';
} {
  if (getEnvAdminPin()) return { configured: true, source: 'env' };
  if (db.adminAuthHash && db.adminAuthHash.includes(':')) {
    return { configured: true, source: 'db' };
  }
  return { configured: false, source: 'none' };
}

function isAdminPinConfigured(db: DatabaseState): boolean {
  return getAdminAuthStatus(db).configured;
}

function hashAdminPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, keyHex] = parts;
  if (!saltHex || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(pin, saltHex, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyPlainSecret(input: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(input, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPin(pin: string, db: DatabaseState): boolean {
  const envPin = getEnvAdminPin();
  if (envPin) return verifyPlainSecret(pin, envPin);
  if (db.adminAuthHash) return verifyScryptHash(pin, db.adminAuthHash);
  return false;
}

function issueAdminSessionToken(): string {
  const now = Date.now();
  for (const [tok, exp] of adminSessions.entries()) {
    if (exp <= now) adminSessions.delete(tok);
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, now + ADMIN_SESSION_TTL_MS);
  return token;
}

function extractBearerToken(req: express.Request): string {
  const header = String(req.headers.authorization || '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

function getValidAdminToken(req: express.Request): string | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const exp = adminSessions.get(token);
  if (!exp) return null;
  if (exp <= Date.now()) {
    adminSessions.delete(token);
    return null;
  }
  return token;
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const entry = failedAdminAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) return true;
  return entry.count < ADMIN_MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const entry = failedAdminAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) {
    failedAdminAttempts.set(clientKey, { count: 1, resetAt: now + ADMIN_RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(clientKey: string): void {
  failedAdminAttempts.delete(clientKey);
}

async function startServer() {
  ensureStorage();
  const app = express();

  app.use(express.json({ limit: '35mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/admin/status', (_req, res) => {
    try {
      const db = readDb();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ status: 'success', adminAuthStatus: getAdminAuthStatus(db) });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/admin/setup', (req, res) => {
    try {
      const db = readDb();
      if (isAdminPinConfigured(db)) {
        res.status(409).json({
          status: 'error',
          message: 'PIN GPK / SU Koku telah pun ditetapkan. Sila log masuk menggunakan PIN sedia ada.',
        });
        return;
      }
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (pin.length < 4 || pin.length > 128) {
        res.status(400).json({
          status: 'error',
          message: 'PIN / kata laluan mestilah antara 4 hingga 128 aksara.',
        });
        return;
      }
      db.adminAuthHash = hashAdminPin(pin);
      writeDb(db);
      const token = issueAdminSessionToken();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'success',
        token,
        adminAuthStatus: getAdminAuthStatus(db),
        message: 'PIN GPK / SU Koku berjaya ditetapkan.',
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/admin/login', (req, res) => {
    try {
      const clientKey = String(req.ip || req.socket.remoteAddress || 'unknown');
      if (!checkRateLimit(clientKey)) {
        res.status(429).json({
          status: 'error',
          message: 'Terlalu banyak percubaan PIN salah. Sila tunggu 5 minit dan cuba semula.',
        });
        return;
      }
      const db = readDb();
      if (!isAdminPinConfigured(db)) {
        res.status(409).json({
          status: 'error',
          code: 'ADMIN_PIN_NOT_SETUP',
          message: 'PIN GPK / SU Koku belum ditetapkan lagi.',
        });
        return;
      }
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (!pin || !verifyAdminPin(pin, db)) {
        recordFailedAttempt(clientKey);
        res.status(401).json({
          status: 'error',
          message: 'PIN / kata laluan GPK tidak sah.',
        });
        return;
      }
      clearFailedAttempts(clientKey);
      const token = issueAdminSessionToken();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'success',
        token,
        adminAuthStatus: getAdminAuthStatus(db),
        message: 'Mod GPK / SU Koku berjaya dibuka.',
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'success', message: 'Sesi Mod GPK / SU Koku telah dikunci.' });
  });

  app.post('/api/admin/change-pin', (req, res) => {
    try {
      if (!getValidAdminToken(req)) {
        res.status(401).json({
          status: 'error',
          code: 'ADMIN_AUTH_REQUIRED',
          message: 'Sesi GPK / SU Koku diperlukan untuk menukar PIN.',
        });
        return;
      }
      if (getEnvAdminPin()) {
        res.status(409).json({
          status: 'error',
          message: 'PIN ini diurus melalui tetapan rahsia pelayan (GPK_ADMIN_PIN). Kemas kini di situ untuk menukar PIN.',
        });
        return;
      }
      const db = readDb();
      const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
      const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
      if (!currentPin || !verifyAdminPin(currentPin, db)) {
        res.status(401).json({
          status: 'error',
          message: 'PIN / kata laluan semasa tidak sah.',
        });
        return;
      }
      if (newPin.length < 4 || newPin.length > 128) {
        res.status(400).json({
          status: 'error',
          message: 'PIN / kata laluan baharu mestilah antara 4 hingga 128 aksara.',
        });
        return;
      }
      db.adminAuthHash = hashAdminPin(newPin);
      writeDb(db);
      adminSessions.clear();
      const token = issueAdminSessionToken();
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'success',
        token,
        adminAuthStatus: getAdminAuthStatus(db),
        message: 'PIN GPK / SU Koku berjaya dikemas kini.',
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  // Built-in API mirroring the exact GAS doGet / doPost specification
  app.get('/api/ekoku', (_req, res) => {
    try {
      const db = readDb();
      let dirty = normalizeDbStudentIdsServer(db);
      if (db.schoolProfile) {
        const nextSchoolLogo = inlineLocalUploadLogo(db.schoolProfile.schoolLogo);
        const nextTs25Logo = inlineLocalUploadLogo(db.schoolProfile.ts25Logo);
        if (
          nextSchoolLogo !== db.schoolProfile.schoolLogo ||
          nextTs25Logo !== db.schoolProfile.ts25Logo
        ) {
          db.schoolProfile = {
            ...db.schoolProfile,
            schoolLogo: nextSchoolLogo,
            ts25Logo: nextTs25Logo,
          };
          dirty = true;
        }
      }
      if (dirty) {
        writeDb(db);
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'success',
        schoolProfile: db.schoolProfile || {
          schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
          schoolCode: 'BBA8201',
          headmasterName: '',
          schoolLogo: '',
          ts25Logo: '',
        },
        gasConfig: db.gasConfig,
        adminAuthStatus: getAdminAuthStatus(db),
        units: Array.isArray(db.units) ? db.units : [],
        reports: [...db.reports].sort((a, b) => b.id - a.id),
        takwim: db.takwim,
        silibus: db.silibus,
        carta: db.carta,
        ahli: db.ahli,
        kehadiran: db.kehadiran,
        borang: Array.isArray(db.borang) ? db.borang : [],
        takwimSukan: Array.isArray(db.takwimSukan) ? db.takwimSukan : [],
        unitDocuments: Array.isArray(db.unitDocuments) ? db.unitDocuments : [],
        registrationSettings: db.registrationSettings || {
          isOpen: false,
          allowedStreams: ['Tahun 4'],
          lockAfterSubmit: true,
          allowRumahSukanEdit: true,
          note: '',
          unitRules: {},
        },
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/ekoku', (req, res) => {
    try {
      const { action, data } = req.body || {};
      const db = readDb();

      if (
        typeof action === 'string' &&
        ADMIN_ONLY_ACTIONS.has(action) &&
        isAdminPinConfigured(db) &&
        !getValidAdminToken(req)
      ) {
        res.status(401).json({
          status: 'error',
          code: 'ADMIN_AUTH_REQUIRED',
          message: 'Akses ditolak. Sila buka Mod GPK / SU Koku menggunakan PIN untuk melakukan tindakan ini.',
        });
        return;
      }

      if (action === 'SAVE_UNIT') {
        upsertUnitEntry(db, data?.name, data?.type);
        writeDb(db);
        res.json({ status: 'success', units: db.units || [], message: 'Unit kokurikulum disimpan.' });
        return;
      }

      if (action === 'SAVE_UNITS') {
        const incoming = Array.isArray(data) ? data : [];
        for (const item of incoming) {
          upsertUnitEntry(db, item?.name, item?.type);
        }
        writeDb(db);
        res.json({ status: 'success', units: db.units || [], message: 'Senarai unit kokurikulum dikemas kini.' });
        return;
      }

      if (action === 'UPDATE_UNIT') {
        const oldName = String(data?.oldName || '').trim().replace(/\s+/g, ' ');
        const newName = String(data?.name || '').trim().replace(/\s+/g, ' ');
        const newType = String(data?.type || '').trim();
        if (!oldName || !newName || !VALID_KATEGORI_SET.has(newType)) {
          res.status(400).json({ status: 'error', message: 'Maklumat suntingan unit tidak lengkap atau kategori tidak sah.' });
          return;
        }
        if (newName === 'Semua Unit (Perhimpunan Sekolah)' || newName.toLowerCase().startsWith('peringkat ')) {
          res.status(400).json({ status: 'error', message: 'Nama unit ini dikhaskan oleh sistem.' });
          return;
        }
        const oldKey = normalizeUnitKeyServer(oldName);
        const newKey = normalizeUnitKeyServer(newName);
        if (!Array.isArray(db.units)) db.units = [];

        const existingOldIdx = db.units.findIndex((u) => normalizeUnitKeyServer(u.name) === oldKey);
        const nextUnits: Array<{ name: string; type: string }> = [];
        let inserted = false;
        for (let i = 0; i < db.units.length; i++) {
          const k = normalizeUnitKeyServer(db.units[i].name);
          if (k === oldKey || k === newKey) {
            if (!inserted) {
              nextUnits.push({ name: newName, type: newType });
              inserted = true;
            }
          } else {
            nextUnits.push(db.units[i]);
          }
        }
        if (!inserted) {
          if (existingOldIdx !== -1) nextUnits.splice(existingOldIdx, 0, { name: newName, type: newType });
          else nextUnits.push({ name: newName, type: newType });
        }
        db.units = nextUnits;

        // Sync updated unit name & category across all related records
        for (const a of db.ahli || []) {
          if (normalizeUnitKeyServer(a.unit) === oldKey) {
            a.unit = newName;
            a.kategori = newType;
          }
        }
        // Deduplicate ahli if merging two units with same studentId
        const ahliMap = new Map<string, DatabaseState['ahli'][number]>();
        for (const a of db.ahli || []) {
          const dedupKey = `${normalizeIcServer(a.studentId).toLowerCase()}||${normalizeUnitKeyServer(a.unit)}`;
          ahliMap.set(dedupKey, a);
        }
        db.ahli = Array.from(ahliMap.values());

        for (const k of db.kehadiran || []) {
          if (normalizeUnitKeyServer(k.unit) === oldKey) {
            k.unit = newName;
          }
        }
        for (const r of db.reports || []) {
          if (
            r.reportCategory !== 'Laporan Pertandingan / Program' &&
            normalizeUnitKeyServer(r.unit) === oldKey
          ) {
            r.unit = newName;
            r.type = newType;
          }
        }
        for (const s of db.silibus || []) {
          if (normalizeUnitKeyServer(s.unit) === oldKey) {
            s.unit = newName;
          }
        }
        for (const c of db.carta || []) {
          if (normalizeUnitKeyServer(c.unit) === oldKey) {
            c.unit = newName;
          }
        }

        writeDb(db);
        res.json({ status: 'success', units: db.units, message: 'Unit kokurikulum berjaya dikemas kini.' });
        return;
      }

      if (action === 'DELETE_UNIT') {
        const targetName = String(data?.name || '').trim().toLowerCase();
        db.units = (db.units || []).filter((u) => u.name.trim().toLowerCase() !== targetName);
        writeDb(db);
        res.json({ status: 'success', units: db.units, message: 'Unit dipadam daripada senarai.' });
        return;
      }

      if (action === 'CLEAR_UNITS') {
        db.units = [];
        writeDb(db);
        res.json({ status: 'success', units: [], message: 'Semua senarai unit sekolah telah dikosongkan.' });
        return;
      }

      if (action === 'SUBMIT_REPORT') {
        const rep = data;
        const imgUrls: string[] = [];
        for (let i = 0; i < 4; i++) {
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
          customImages: imgUrls,
        };
        if (newReport.reportCategory !== 'Laporan Pertandingan / Program') {
          upsertUnitEntry(db, newReport.unit, newReport.type);
        }
        db.reports.unshift(newReport);
        writeDb(db);
        res.json({
          status: 'success',
          message: 'Laporan & gambar berjaya disimpan ke pangkalan data.',
          imageUrls: imgUrls,
        });
        return;
      }

      if (action === 'UPDATE_REPORT') {
        const rep = data || {};
        const idx = db.reports.findIndex((r) => String(r.id) === String(rep.id));
        if (idx === -1) {
          res.status(404).json({ status: 'error', message: 'Laporan yang hendak dikemas kini tidak ditemui.' });
          return;
        }
        const existing = db.reports[idx];
        const imgUrls: string[] = [];
        for (let i = 0; i < 4; i++) {
          const rawImg = rep.customImages?.[i] || '';
          if (rawImg && rawImg.startsWith('data:')) {
            imgUrls.push(saveBase64Local(rawImg, `${rep.unit || existing.unit}_${rep.week || existing.week}_Img${i + 1}_${existing.id}`));
          } else {
            imgUrls.push(rawImg || '');
          }
        }
        const nextCategory = String(rep.reportCategory || existing.reportCategory || 'Laporan Perjumpaan Mingguan');
        const updatedReport = {
          ...existing,
          reportCategory: nextCategory,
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
          customImages: imgUrls,
        };
        db.reports[idx] = updatedReport;
        if (nextCategory !== 'Laporan Pertandingan / Program') {
          upsertUnitEntry(db, updatedReport.unit, updatedReport.type);
        }
        writeDb(db);
        res.json({
          status: 'success',
          message: 'Laporan OPR berjaya dikemas kini.',
          imageUrls: imgUrls,
        });
        return;
      }

      if (action === 'DELETE_REPORT') {
        const targetId = String(data?.id);
        const beforeCount = db.reports.length;
        db.reports = db.reports.filter((r) => String(r.id) !== targetId);
        if (db.reports.length === beforeCount) {
          res.status(404).json({ status: 'error', message: 'Laporan tidak ditemui.' });
          return;
        }
        writeDb(db);
        res.json({
          status: 'success',
          message: 'Laporan OPR berjaya dipadam.',
        });
        return;
      }

      if (action === 'SAVE_SCHOOL_PROFILE') {
        const sp = data || {};
        const rawSchoolLogo = String(sp.schoolLogo || '');
        const rawTs25Logo = String(sp.ts25Logo || '');
        const schoolLogo =
          rawSchoolLogo.startsWith('data:') && rawSchoolLogo.length > 150000
            ? saveBase64Local(rawSchoolLogo, 'logo_sekolah')
            : inlineLocalUploadLogo(rawSchoolLogo);
        const ts25Logo =
          rawTs25Logo.startsWith('data:') && rawTs25Logo.length > 150000
            ? saveBase64Local(rawTs25Logo, 'logo_ts25')
            : inlineLocalUploadLogo(rawTs25Logo);
        db.schoolProfile = {
          schoolName: String(sp.schoolName || ''),
          schoolCode: String(sp.schoolCode || ''),
          headmasterName: String(sp.headmasterName || '').trim(),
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

      if (action === 'SAVE_GAS_CONFIG') {
        const nextUrl = String(data?.gasUrl || '').trim();
        const nextMode = data?.mode === 'gas' && nextUrl ? 'gas' : 'local';
        db.gasConfig = {
          mode: nextMode,
          gasUrl: nextUrl,
        };
        writeDb(db);
        res.json({
          status: 'success',
          gasConfig: db.gasConfig,
          message: 'Konfigurasi sambungan GAS pelayan dikemas kini.',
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

      if (action === 'UPDATE_TAKWIM') {
        const payload = data || {};
        const nextDate = String(payload.date || '').trim();
        const nextTitle = String(payload.title || '').trim();
        const nextCat = String(payload.cat || '').trim();
        const nextStatus = String(payload.status || 'Dirancang').trim();
        if (!nextDate || !nextTitle) {
          res.status(400).json({ status: 'error', message: 'Tarikh dan tajuk takwim wajib diisi.' });
          return;
        }
        if (!['Dirancang', 'Selesai', 'Ditangguh'].includes(nextStatus)) {
          res.status(400).json({ status: 'error', message: 'Status takwim tidak sah.' });
          return;
        }
        const origDate = String(payload.origDate || payload.date || '');
        const origTitle = String(payload.origTitle || payload.title || '');
        const idx = db.takwim.findIndex((t) => {
          if (payload.id != null && t.id != null) {
            return String(t.id) === String(payload.id);
          }
          return t.date === origDate && t.title === origTitle;
        });
        if (idx === -1) {
          res.status(404).json({ status: 'error', message: 'Rekod takwim tidak ditemui.' });
          return;
        }
        db.takwim[idx] = {
          ...db.takwim[idx],
          id: db.takwim[idx].id ?? Date.now(),
          date: nextDate,
          title: nextTitle,
          cat: nextCat || db.takwim[idx].cat,
          status: nextStatus,
          linkedId: payload.linkedId ? Number(payload.linkedId) : null,
        };
        db.takwim.sort((a, b) => a.date.localeCompare(b.date));
        writeDb(db);
        res.json({ status: 'success', message: 'Aktiviti takwim berjaya dikemas kini.' });
        return;
      }

      if (action === 'DELETE_TAKWIM') {
        const payload = data || {};
        const targetDate = String(payload.date || '');
        const targetTitle = String(payload.title || '');
        const idx = db.takwim.findIndex((t) => {
          if (payload.id != null && t.id != null) {
            return String(t.id) === String(payload.id);
          }
          return t.date === targetDate && t.title === targetTitle;
        });
        if (idx === -1) {
          res.status(404).json({ status: 'error', message: 'Rekod takwim tidak ditemui.' });
          return;
        }
        db.takwim.splice(idx, 1);
        writeDb(db);
        res.json({ status: 'success', message: 'Aktiviti takwim berjaya dipadam.' });
        return;
      }

      if (action === 'UPLOAD_CARTA') {
        const cleanUnit = String(data?.unit || '').trim();
        const unitKey = normalizeUnitKeyServer(cleanUnit);
        const rawFileData = String(data?.fileData || '');
        const idx = db.carta.findIndex((c) => normalizeUnitKeyServer(c.unit) === unitKey);
        const existingUrl = idx !== -1 ? db.carta[idx].fileUrl : '';
        const cleanFileName = String(
          data?.fileName || (idx !== -1 ? db.carta[idx].fileName : 'Carta')
        ).trim();
        const fileUrl = rawFileData
          ? saveBase64Local(rawFileData, `Carta_${cleanUnit}_${cleanFileName}`)
          : existingUrl;
        if (!cleanUnit || !fileUrl) {
          res.status(400).json({ status: 'error', message: 'Unit dan fail carta organisasi diperlukan.' });
          return;
        }
        const updatedAt = new Date().toLocaleDateString('ms-MY');
        if (idx !== -1) {
          db.carta[idx] = { unit: cleanUnit, fileUrl, fileName: cleanFileName, updatedAt };
        } else {
          db.carta.push({ unit: cleanUnit, fileUrl, fileName: cleanFileName, updatedAt });
        }
        writeDb(db);
        res.json({ status: 'success', fileUrl, updatedAt, message: 'Carta organisasi dikemas kini.' });
        return;
      }

      if (action === 'DELETE_CARTA') {
        const unitKey = normalizeUnitKeyServer(String(data?.unit || ''));
        const beforeCount = db.carta.length;
        db.carta = db.carta.filter((c) => normalizeUnitKeyServer(c.unit) !== unitKey);
        if (db.carta.length === beforeCount) {
          res.status(404).json({ status: 'error', message: 'Carta organisasi tidak ditemui.' });
          return;
        }
        writeDb(db);
        res.json({ status: 'success', message: 'Carta organisasi berjaya dipadam.' });
        return;
      }

      if (action === 'SAVE_SILIBUS') {
        const cleanUnit = String(data?.unit || '').trim();
        const unitKey = normalizeUnitKeyServer(cleanUnit);
        const { topics, pdfData, pdfName, removePdf } = data || {};
        let pdfUrl = '';
        if (pdfData && String(pdfData).startsWith('data:')) {
          pdfUrl = saveBase64Local(String(pdfData), `Silibus_${cleanUnit}_${pdfName || 'dokumen'}`);
        } else if (!removePdf) {
          const existingWithPdf = db.silibus.find(
            (s) => normalizeUnitKeyServer(s.unit) === unitKey && s.pdfUrl
          );
          if (existingWithPdf) pdfUrl = existingWithPdf.pdfUrl;
        }
        db.silibus = db.silibus.filter((s) => normalizeUnitKeyServer(s.unit) !== unitKey);
        for (const t of topics || []) {
          db.silibus.push({
            unit: cleanUnit,
            week: String(t.week),
            topic: String(t.topic || ''),
            skill: String(t.skill || ''),
            done: Boolean(t.done),
            pdfUrl,
          });
        }
        writeDb(db);
        res.json({ status: 'success', pdfUrl, message: 'Silibus berjaya disimpan.' });
        return;
      }

      if (action === 'DELETE_SILIBUS') {
        const unitKey = normalizeUnitKeyServer(String(data?.unit || ''));
        const mode = String(data?.mode || 'all');
        if (mode === 'pdf') {
          let changed = false;
          db.silibus = db.silibus.map((s) => {
            if (normalizeUnitKeyServer(s.unit) === unitKey && s.pdfUrl) {
              changed = true;
              return { ...s, pdfUrl: '' };
            }
            return s;
          });
          if (!changed) {
            res.status(404).json({ status: 'error', message: 'Dokumen PDF silibus tidak ditemui.' });
            return;
          }
          writeDb(db);
          res.json({ status: 'success', message: 'Dokumen PDF silibus berjaya dipadam.' });
          return;
        }
        const beforeCount = db.silibus.length;
        db.silibus = db.silibus.filter((s) => normalizeUnitKeyServer(s.unit) !== unitKey);
        if (db.silibus.length === beforeCount) {
          res.status(404).json({ status: 'error', message: 'Silibus unit tidak ditemui.' });
          return;
        }
        writeDb(db);
        res.json({ status: 'success', message: 'Silibus unit berjaya dipadam.' });
        return;
      }

      if (action === 'SAVE_MEMBER') {
        const m = data;
        normalizeDbStudentIdsServer(db);
        const cleanIc = normalizeIcServer(m?.noIc);
        const cleanSid = normalizeIcServer(m?.studentId);
        const targetId = cleanIc || cleanSid;
        const targetUnit = String(m?.unit || '').trim().replace(/\s+/g, ' ');
        const targetUnitKey = normalizeUnitKeyServer(targetUnit);
        if (!targetId || !m?.name || !targetUnit) {
          res.status(400).json({ status: 'error', message: 'No. IC (ID Murid), nama dan unit diperlukan.' });
          return;
        }
        let idx = db.ahli.findIndex(
          (a) =>
            normalizeIcServer(a.studentId).toLowerCase() === targetId.toLowerCase() &&
            normalizeUnitKeyServer(a.unit) === targetUnitKey
        );
        if (idx === -1 && cleanSid && cleanSid.toLowerCase() !== targetId.toLowerCase()) {
          idx = db.ahli.findIndex(
            (a) =>
              normalizeIcServer(a.studentId).toLowerCase() === cleanSid.toLowerCase() &&
              normalizeUnitKeyServer(a.unit) === targetUnitKey
          );
        }
        const kategoriVal = m.kategori ? String(m.kategori).trim() : idx !== -1 ? db.ahli[idx].kategori : undefined;
        const kelasVal = String(m.kelas || '').trim();
        const record = {
          studentId: targetId,
          noIc: targetId,
          name: String(m.name || '').trim(),
          tahun: normalizeTahunServer(m.tahun, kelasVal),
          kelas: kelasVal,
          kategori: kategoriVal,
          unit: targetUnit,
          jawatan: String(m.jawatan || 'Ahli Aktif').trim(),
          skorJawatan: Number(m.skorJawatan || 4),
          jantina: m.jantina ? String(m.jantina).trim() : undefined,
        };
        if (idx !== -1) {
          db.ahli[idx] = record;
        } else {
          db.ahli.push(record);
        }
        upsertUnitEntry(db, record.unit, record.kategori);
        writeDb(db);
        res.json({ status: 'success', message: 'Maklumat ahli & jawatan berjaya disimpan!' });
        return;
      }

      if (action === 'SAVE_MEMBERS_BATCH') {
        const list = Array.isArray(data) ? data : [];
        normalizeDbStudentIdsServer(db);
        let inserted = 0;
        let updated = 0;
        const memberIndex = new Map<string, number>();
        db.ahli.forEach((a, i) => {
          memberIndex.set(
            `${normalizeIcServer(a.studentId).toLowerCase()}||${normalizeUnitKeyServer(a.unit)}`,
            i
          );
        });
        for (const m of list) {
          if (!m?.name || !m?.unit) continue;
          const cleanIc = normalizeIcServer(m.noIc);
          const cleanSid = normalizeIcServer(m.studentId);
          const targetId = cleanIc || cleanSid;
          if (!targetId) continue;
          const targetUnit = String(m.unit).trim().replace(/\s+/g, ' ');
          const unitKey = normalizeUnitKeyServer(targetUnit);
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
          const record = {
            studentId: targetId,
            noIc: targetId,
            name: String(m.name).trim(),
            tahun: normalizeTahunServer(m.tahun, kelasVal),
            kelas: kelasVal,
            kategori: kategoriVal,
            unit: targetUnit,
            jawatan: String(m.jawatan || 'Ahli Aktif').trim(),
            skorJawatan: Number(m.skorJawatan || 4),
            jantina: m.jantina ? String(m.jantina).trim() : undefined,
          };
          if (idx !== -1) {
            db.ahli[idx] = record;
            updated++;
          } else {
            memberIndex.set(key, db.ahli.length);
            db.ahli.push(record);
            inserted++;
          }
          upsertUnitEntry(db, record.unit, record.kategori);
        }
        writeDb(db);
        res.json({
          status: 'success',
          message: `Import selesai: ${inserted} rekod baharu ditambah, ${updated} rekod dikemas kini.`,
        });
        return;
      }

      if (action === 'SET_DEFAULT_JAWATAN_AKTIF') {
        const mode = data?.mode === 'all' ? 'all' : 'legacy';
        const targetUnit =
          data?.unit && String(data.unit).trim() && String(data.unit).trim() !== 'Semua'
            ? normalizeUnitKeyServer(String(data.unit))
            : '';
        let updatedCount = 0;
        db.ahli = db.ahli.map((a) => {
          if (targetUnit && normalizeUnitKeyServer(a.unit) !== targetUnit) return a;
          const cleaned = String(a.jawatan || '').trim().toLowerCase();
          const shouldUpdate =
            mode === 'all' || !cleaned || cleaned === '-' || cleaned === 'ahli biasa';
          if (!shouldUpdate) return a;
          if (a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4) return a;
          updatedCount++;
          return { ...a, jawatan: 'Ahli Aktif', skorJawatan: 4 };
        });
        writeDb(db);
        res.json({
          status: 'success',
          updatedCount,
          message: `${updatedCount} rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).`,
        });
        return;
      }

      if (action === 'SAVE_REGISTRATION_SETTINGS') {
        const raw = data || {};
        const rawRules = raw.unitRules && typeof raw.unitRules === 'object' ? raw.unitRules : {};
        const cleanRules: Record<string, { enabled: boolean; quota: number; quotaL: number; quotaP: number }> = {};
        for (const [k, v] of Object.entries(rawRules)) {
          const normKey = normalizeUnitKeyServer(k);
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
        const allowed = Array.isArray(raw.allowedStreams)
          ? raw.allowedStreams.map((s: unknown) => String(s || '').trim()).filter(Boolean)
          : ['Tahun 4'];
        db.registrationSettings = {
          isOpen: Boolean(raw.isOpen),
          allowedStreams: allowed.length > 0 ? allowed : ['Tahun 4'],
          lockAfterSubmit: raw.lockAfterSubmit !== false,
          allowRumahSukanEdit: Boolean(raw.allowRumahSukanEdit),
          note: String(raw.note || '').trim(),
          unitRules: cleanRules,
        };
        writeDb(db);
        res.json({
          status: 'success',
          registrationSettings: db.registrationSettings,
          message: 'Tetapan pendaftaran kokurikulum berjaya disimpan.',
        });
        return;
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
          res.status(403).json({
            status: 'error',
            message: 'Pendaftaran unit kokurikulum sedang ditutup oleh SU Kokurikulum.',
          });
          return;
        }
        const rawId = normalizeIcServer(data?.studentId).toLowerCase();
        if (!rawId) {
          res.status(400).json({ status: 'error', message: 'Sila masukkan No. IC murid yang sah.' });
          return;
        }
        const studentRows = db.ahli.filter((a) => {
          const aid = normalizeIcServer(a.studentId).toLowerCase();
          const aic = normalizeIcServer(a.noIc).toLowerCase();
          if (aid === rawId || (aic && aic === rawId)) return true;
          if (rawId.length === 12 && rawId.startsWith('0') && (aid === rawId.slice(1) || aic === rawId.slice(1))) return true;
          if (rawId.length === 11 && (aid === `0${rawId}` || aic === `0${rawId}`)) return true;
          return false;
        });
        if (studentRows.length === 0) {
          res.status(404).json({
            status: 'error',
            message: 'No. IC murid tidak ditemui dalam sistem sekolah. Sila hubungi guru.',
          });
          return;
        }
        const baseStudent = studentRows[0];
        const canonicalId = normalizeIcServer(baseStudent.noIc) || normalizeIcServer(baseStudent.studentId);
        const canonicalKey = canonicalId.toLowerCase();
        const studentTahun = normalizeTahunServer(baseStudent.tahun, baseStudent.kelas);
        const allowedSet = new Set(settings.allowedStreams.map((s) => s.trim().toLowerCase()));
        if (allowedSet.size > 0 && !allowedSet.has(studentTahun.trim().toLowerCase())) {
          res.status(403).json({
            status: 'error',
            message: `Pendaftaran dalam talian hanya dibuka untuk aliran: ${settings.allowedStreams.join(', ')}.`,
          });
          return;
        }

        const existingNonPendingCats = new Set<string>();
        const existingByUnitKey = new Map<string, (typeof db.ahli)[number]>();
        for (const r of studentRows) {
          const uk = normalizeUnitKeyServer(r.unit);
          if (!uk || uk === 'belum didaftar') continue;
          existingByUnitKey.set(uk, r);
          if (r.kategori && VALID_KATEGORI_SET.has(r.kategori)) {
            existingNonPendingCats.add(r.kategori);
          }
        }
        const hasRequiredRumah =
          !settings.allowRumahSukanEdit || existingNonPendingCats.has('Rumah Sukan');
        if (
          settings.lockAfterSubmit &&
          existingNonPendingCats.has('Unit Beruniform') &&
          existingNonPendingCats.has('Kelab & Persatuan') &&
          existingNonPendingCats.has('Sukan & Permainan') &&
          hasRequiredRumah
        ) {
          res.status(409).json({
            status: 'error',
            message: 'Pendaftaran anak anda telah dikunci selepas dihantar. Sila hubungi guru jika perlu perubahan.',
          });
          return;
        }

        const selectionsRaw = data?.units && typeof data.units === 'object' ? data.units : {};
        const desiredSelections: Array<{ kategori: string; unitName: string; unitKey: string }> = [];
        const catEntries: Array<[string, unknown]> = [
          ['Unit Beruniform', selectionsRaw.beruniform],
          ['Kelab & Persatuan', selectionsRaw.kelab],
          ['Sukan & Permainan', selectionsRaw.sukan],
        ];
        if (settings.allowRumahSukanEdit) {
          catEntries.push(['Rumah Sukan', selectionsRaw.rumah]);
        }

        for (const [kategori, rawUnit] of catEntries) {
          const unitName = String(rawUnit || '').trim().replace(/\s+/g, ' ');
          if (!unitName) continue;
          const unitKey = normalizeUnitKeyServer(unitName);
          if (unitKey === 'belum didaftar') continue;
          const rule = settings.unitRules?.[unitKey];
          if (!rule?.enabled) {
            res.status(400).json({
              status: 'error',
              message: `Unit "${unitName}" tidak dibuka untuk pendaftaran.`,
            });
            return;
          }
          // Count current distinct students in unit for the target registration stream(s) only (e.g. Tahun 4)
          const streamLabel = settings.allowedStreams.length > 0 ? settings.allowedStreams.join(', ') : 'Tahun 4';
          const studentGender = resolveJantinaServer(baseStudent.name, baseStudent.jantina);
          const enrolledIds = new Set<string>();
          const enrolledL = new Set<string>();
          const enrolledP = new Set<string>();
          for (const a of db.ahli) {
            if (normalizeUnitKeyServer(a.unit) !== unitKey) continue;
            const aTahun = normalizeTahunServer(a.tahun, a.kelas).trim().toLowerCase();
            if (allowedSet.size > 0 && !allowedSet.has(aTahun)) continue;
            const aid = (normalizeIcServer(a.noIc) || normalizeIcServer(a.studentId)).toLowerCase();
            if (!aid || aid === canonicalKey) continue;
            enrolledIds.add(aid);
            const ag = resolveJantinaServer(a.name, a.jantina);
            if (ag === 'P') enrolledP.add(aid);
            else enrolledL.add(aid);
          }
          if (rule.quota > 0 && enrolledIds.size >= rule.quota) {
            res.status(409).json({
              status: 'error',
              message: `Maaf, kuota ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledIds.size}/${rule.quota}). Sila pilih unit lain.`,
            });
            return;
          }
          const qL = Number(rule.quotaL || 0);
          const qP = Number(rule.quotaP || 0);
          if (studentGender === 'L' && qL > 0 && enrolledL.size >= qL) {
            res.status(409).json({
              status: 'error',
              message: `Maaf, kuota Lelaki ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledL.size}/${qL}). Sila pilih unit lain.`,
            });
            return;
          }
          if (studentGender === 'P' && qP > 0 && enrolledP.size >= qP) {
            res.status(409).json({
              status: 'error',
              message: `Maaf, kuota Perempuan ${streamLabel} bagi unit "${unitName}" telah penuh (${enrolledP.size}/${qP}). Sila pilih unit lain.`,
            });
            return;
          }
          desiredSelections.push({ kategori, unitName, unitKey });
        }

        if (desiredSelections.length === 0) {
          res.status(400).json({
            status: 'error',
            message: 'Sila pilih sekurang-kurangnya satu unit kokurikulum.',
          });
          return;
        }

        const updatedCats = new Set(desiredSelections.map((d) => d.kategori));
        // Keep all other students untouched, keep Rumah Sukan unless allowed to edit, remove pending rows for this student
        db.ahli = db.ahli.filter((a) => {
          const aid = normalizeIcServer(a.studentId).toLowerCase();
          const aic = normalizeIcServer(a.noIc).toLowerCase();
          const isSameStudent = aid === canonicalKey || (aic && aic === canonicalKey);
          if (!isSameStudent) return true;
          const uk = normalizeUnitKeyServer(a.unit);
          if (uk === 'belum didaftar') return false;
          if (a.kategori && updatedCats.has(a.kategori)) return false;
          return true;
        });

        for (const sel of desiredSelections) {
          const prevSameUnit = existingByUnitKey.get(sel.unitKey);
          db.ahli.push({
            studentId: canonicalId,
            noIc: canonicalId,
            name: baseStudent.name,
            tahun: studentTahun,
            kelas: baseStudent.kelas,
            kategori: sel.kategori,
            unit: sel.unitName,
            jawatan: prevSameUnit?.jawatan ? prevSameUnit.jawatan : 'Ahli Aktif',
            skorJawatan: prevSameUnit?.skorJawatan ? Number(prevSameUnit.skorJawatan) : 4,
            jantina: baseStudent.jantina,
          });
        }

        writeDb(db);
        res.json({
          status: 'success',
          message: 'Pendaftaran unit kokurikulum berjaya disimpan sebagai Ahli Aktif (4 markah).',
        });
        return;
      }

      if (action === 'SAVE_ATTENDANCE') {
        const att = data || {};
        const cleanUnit = String(att.unit || '').trim().replace(/\s+/g, ' ');
        const cleanWeek = String(att.week || '').trim();
        const targetUnitKey = normalizeUnitKeyServer(cleanUnit);
        const idx = db.kehadiran.findIndex(
          (k) =>
            normalizeUnitKeyServer(k.unit) === targetUnitKey &&
            String(k.week || '').trim().toLowerCase() === cleanWeek.toLowerCase()
        );
        const record = {
          unit: cleanUnit,
          week: cleanWeek,
          date: String(att.date || ''),
          totalAhli: Number(att.totalAhli || 0),
          totalHadir: Number(att.totalHadir || 0),
          absentIds: Array.isArray(att.absentIds)
            ? att.absentIds.map((id: unknown) => normalizeIcServer(id)).filter(Boolean)
            : [],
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

      if (action === 'RESET_ATTENDANCE') {
        const mode = String(data?.mode || 'single');
        if (mode === 'all') {
          const removedCount = db.kehadiran.length;
          db.kehadiran = [];
          writeDb(db);
          res.json({
            status: 'success',
            removedCount,
            message: `Semua ${removedCount} rekod kehadiran telah direset.`,
          });
          return;
        }
        const cleanUnit = String(data?.unit || '').trim();
        const cleanWeek = String(data?.week || '').trim();
        const targetUnitKey = normalizeUnitKeyServer(cleanUnit);
        const targetWeekKey = cleanWeek.toLowerCase();
        const beforeCount = db.kehadiran.length;
        db.kehadiran = db.kehadiran.filter(
          (k) =>
            !(
              normalizeUnitKeyServer(k.unit) === targetUnitKey &&
              String(k.week || '').trim().toLowerCase() === targetWeekKey
            )
        );
        const removedCount = Math.max(0, beforeCount - db.kehadiran.length);
        if (removedCount === 0) {
          res.status(404).json({
            status: 'error',
            message: 'Rekod kehadiran yang hendak direset tidak ditemui.',
          });
          return;
        }
        writeDb(db);
        res.json({
          status: 'success',
          removedCount,
          message: `Rekod kehadiran ${cleanUnit} (${cleanWeek}) telah direset.`,
        });
        return;
      }

      if (action === 'SYNC_AND_CLEAN_DB') {
        const beforeCount = (db.ahli || []).length;
        normalizeDbStudentIdsServer(db);
        for (const a of db.ahli || []) {
          upsertUnitEntry(db, a.unit, a.kategori);
        }
        const afterCount = (db.ahli || []).length;
        const removedDuplicates = Math.max(0, beforeCount - afterCount);
        writeDb(db);
        res.json({
          status: 'success',
          removedDuplicates,
          totalAhli: afterCount,
          totalUnits: (db.units || []).length,
          message:
            removedDuplicates > 0
              ? `Penyegerakan selesai: ${removedDuplicates} rekod duplikasi dibersihkan (${afterCount} rekod aktif).`
              : `Pangkalan data telah disegerakkan (${afterCount} rekod ahli aktif, tiada duplikasi).`,
        });
        return;
      }

      if (action === 'CLEAR_ALL_DATA') {
        const keepSchool = data?.keepSchoolProfile !== false;
        const preservedProfile = keepSchool
          ? db.schoolProfile
          : {
              schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
              schoolCode: 'BBA8201',
              headmasterName: '',
              schoolLogo: '',
              ts25Logo: '',
            };
        db.schoolProfile = preservedProfile;
        db.units = [];
        db.reports = [];
        db.takwim = [];
        db.silibus = [];
        db.carta = [];
        db.ahli = [];
        db.kehadiran = [];
        writeDb(db);
        res.json({
          status: 'success',
          message: 'Semua data kokurikulum dalam pangkalan data telah dipadamkan.',
        });
        return;
      }

      if (action === 'DELETE_STUDENT') {
        const targetId = normalizeIcServer(data?.studentId).toLowerCase();
        if (!targetId) {
          res.status(400).json({ status: 'error', message: 'ID murid diperlukan.' });
          return;
        }
        db.ahli = db.ahli.filter(
          (a) =>
            normalizeIcServer(a.studentId).toLowerCase() !== targetId &&
            normalizeIcServer(a.noIc).toLowerCase() !== targetId
        );
        writeDb(db);
        res.json({ status: 'success', message: 'Rekod murid berjaya dipadam.' });
        return;
      }

      if (action === 'DELETE_MEMBER') {
        const targetId = normalizeIcServer(data?.studentId).toLowerCase();
        const targetUnit = normalizeUnitKeyServer(data?.unit);
        if (!targetId) {
          res.status(400).json({ status: 'error', message: 'ID ahli diperlukan.' });
          return;
        }
        db.ahli = db.ahli.filter((a) => {
          const matchStudent =
            normalizeIcServer(a.studentId).toLowerCase() === targetId ||
            normalizeIcServer(a.noIc).toLowerCase() === targetId;
          return targetUnit
            ? !(matchStudent && normalizeUnitKeyServer(a.unit) === targetUnit)
            : !matchStudent;
        });
        writeDb(db);
        res.json({ status: 'success', message: 'Rekod ahli berjaya dipadam.' });
        return;
      }

      if (action === 'ADD_BORANG') {
        const title = String(data?.title || '').trim();
        const code = String(data?.code || '').trim().slice(0, 32);
        const category = String(data?.category || 'Lain-lain').trim().slice(0, 64);
        const description = String(data?.description || '').trim().slice(0, 500);
        const rawFileData = String(data?.fileData || '').trim();
        const rawFileUrl = String(data?.fileUrl || '').trim();
        const rawFileName = String(data?.fileName || '').trim().replace(/[\\/]/g, '_');

        if (!title) {
          res.status(400).json({ status: 'error', message: 'Tajuk borang wajib diisi.' });
          return;
        }

        let fileUrl = '';
        let fileType: 'pdf' | 'image' = 'pdf';

        if (rawFileData) {
          const match = rawFileData.match(/^data:(application\/pdf|image\/png|image\/jpeg|image\/jpg|image\/webp);base64,([A-Za-z0-9+/=]+)$/i);
          if (!match) {
            res.status(400).json({
              status: 'error',
              message: 'Format fail tidak disokong. Sila muat naik fail PDF, PNG, JPG atau WebP sahaja.',
            });
            return;
          }
          const mime = match[1].toLowerCase();
          const buf = Buffer.from(match[2], 'base64');
          if (buf.length > 18 * 1024 * 1024) {
            res.status(400).json({
              status: 'error',
              message: 'Saiz fail terlalu besar (had maksimum 18MB).',
            });
            return;
          }
          const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
          fileType = mime === 'application/pdf' ? 'pdf' : 'image';
          const baseSafe = (rawFileName || title).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.(pdf|png|jpe?g|webp)$/i, '').slice(0, 60) || 'borang';
          const storedName = `${Date.now()}_Borang_${baseSafe}.${ext}`;
          try {
            ensureStorage();
            fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
          } catch (writeErr) {
            const errCode = (writeErr as NodeJS.ErrnoException)?.code;
            if (errCode === 'EROFS' || errCode === 'EACCES' || errCode === 'EPERM') {
              switchToFallbackDataDir();
              ensureStorage();
              fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
            } else {
              throw writeErr;
            }
          }
          fileUrl = `/uploads/${storedName}`;
        } else if (rawFileUrl) {
          let validHttp = false;
          if (rawFileUrl.startsWith('/assets/') || rawFileUrl.startsWith('/uploads/')) {
            validHttp = !rawFileUrl.includes('..');
          } else {
            try {
              const parsed = new URL(rawFileUrl);
              validHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
            } catch {
              validHttp = false;
            }
          }
          if (!validHttp) {
            res.status(400).json({
              status: 'error',
              message: 'Pautan borang tidak sah. Sila masukkan URL yang bermula dengan https:// atau http://.',
            });
            return;
          }
          fileUrl = rawFileUrl;
          fileType = data?.fileType === 'image' || /\.(png|jpe?g|webp)(\?|$)/i.test(rawFileUrl) ? 'image' : 'pdf';
        } else {
          res.status(400).json({
            status: 'error',
            message: 'Sila muat naik fail borang (PDF/imej) atau masukkan pautan dokumen.',
          });
          return;
        }

        const id = String(data?.id || `borang-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`);
        const fileName = rawFileName || `${title.replace(/\s+/g, '_').slice(0, 60)}.${fileType === 'image' ? 'png' : 'pdf'}`;
        const updatedAt = new Date().toLocaleDateString('ms-MY');
        const borangItem = {
          id,
          title,
          code: code || undefined,
          category,
          description: description || undefined,
          fileUrl,
          fileName,
          fileType,
          updatedAt,
        };
        if (!Array.isArray(db.borang)) db.borang = [];
        db.borang = [borangItem, ...db.borang.filter((b) => b.id !== id)];
        writeDb(db);
        res.json({
          status: 'success',
          borangItem,
          message: 'Borang baharu berjaya ditambah ke sistem.',
        });
        return;
      }

      if (action === 'DELETE_BORANG') {
        const targetId = String(data?.id || '').trim();
        const builtInIds = new Set([
          'default-r01-mssm',
          'default-r02-mssm',
          'default-kebenaran-ibubapa',
          'default-perakuan-kesihatan',
        ]);
        if (!targetId || builtInIds.has(targetId)) {
          res.status(400).json({
            status: 'error',
            message: 'Borang rasmi terbina dalam tidak boleh dipadam.',
          });
          return;
        }
        const existingList = Array.isArray(db.borang) ? db.borang : [];
        const target = existingList.find((b) => b.id === targetId);
        if (!target) {
          res.status(404).json({ status: 'error', message: 'Borang tidak ditemui.' });
          return;
        }
        db.borang = existingList.filter((b) => b.id !== targetId);
        writeDb(db);
        if (target.fileUrl && target.fileUrl.startsWith('/uploads/')) {
          try {
            const safeBase = path.basename(target.fileUrl);
            const fullPath = path.join(UPLOADS_DIR, safeBase);
            if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
          } catch {
            // Ignore cleanup failure after DB removal
          }
        }
        res.json({ status: 'success', message: 'Borang berjaya dipadam.' });
        return;
      }

      if (action === 'SAVE_TAKWIM_SUKAN') {
        const yearNum = Math.floor(Number(data?.year));
        const title = String(data?.title || '').trim().slice(0, 220);
        const referenceNo = String(data?.referenceNo || '').trim().slice(0, 120);
        const description = String(data?.description || '').trim().slice(0, 500);
        const rawFileData = String(data?.fileData || '').trim();
        const rawFileUrl = String(data?.fileUrl || '').trim();
        const rawFileName = String(data?.fileName || '').trim().replace(/[\\/]/g, '_');

        if (!Number.isFinite(yearNum) || yearNum < 2020 || yearNum > 2100) {
          res.status(400).json({
            status: 'error',
            message: 'Tahun tidak sah. Sila masukkan tahun antara 2020 hingga 2100.',
          });
          return;
        }
        if (!title) {
          res.status(400).json({
            status: 'error',
            message: 'Tajuk takwim kejohanan majlis sukan wajib diisi.',
          });
          return;
        }

        let fileUrl = '';
        let fileType: 'pdf' | 'image' = 'image';

        if (rawFileData) {
          const match = rawFileData.match(
            /^data:(application\/pdf|image\/png|image\/jpeg|image\/jpg|image\/webp);base64,([A-Za-z0-9+/=]+)$/i
          );
          if (!match) {
            res.status(400).json({
              status: 'error',
              message:
                'Format fail tidak disokong. Sila muat naik fail imej (PNG, JPG, WebP) atau PDF sahaja.',
            });
            return;
          }
          const mime = match[1].toLowerCase();
          const buf = Buffer.from(match[2], 'base64');
          if (buf.length > 18 * 1024 * 1024) {
            res.status(400).json({
              status: 'error',
              message: 'Saiz fail terlalu besar (had maksimum 18MB).',
            });
            return;
          }
          const ext =
            mime === 'application/pdf'
              ? 'pdf'
              : mime === 'image/png'
                ? 'png'
                : mime === 'image/webp'
                  ? 'webp'
                  : 'jpg';
          fileType = mime === 'application/pdf' ? 'pdf' : 'image';
          const baseSafe =
            (rawFileName || `Takwim_Sukan_${yearNum}`)
              .replace(/[^a-zA-Z0-9._-]/g, '_')
              .replace(/\.(pdf|png|jpe?g|webp)$/i, '')
              .slice(0, 60) || `takwim_sukan_${yearNum}`;
          const storedName = `${Date.now()}_TakwimSukan_${yearNum}_${baseSafe}.${ext}`;
          try {
            ensureStorage();
            fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
          } catch (writeErr) {
            const errCode = (writeErr as NodeJS.ErrnoException)?.code;
            if (errCode === 'EROFS' || errCode === 'EACCES' || errCode === 'EPERM') {
              switchToFallbackDataDir();
              ensureStorage();
              fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
            } else {
              throw writeErr;
            }
          }
          fileUrl = `/uploads/${storedName}`;
        } else if (rawFileUrl) {
          let validHttp = false;
          if (rawFileUrl.startsWith('/assets/') || rawFileUrl.startsWith('/uploads/')) {
            validHttp = !rawFileUrl.includes('..');
          } else {
            try {
              const parsed = new URL(rawFileUrl);
              validHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
            } catch {
              validHttp = false;
            }
          }
          if (!validHttp) {
            res.status(400).json({
              status: 'error',
              message:
                'Pautan takwim tidak sah. Sila masukkan URL yang bermula dengan https:// atau http://.',
            });
            return;
          }
          fileUrl = rawFileUrl;
          fileType =
            data?.fileType === 'pdf' || /\.pdf(\?|$)/i.test(rawFileUrl)
              ? 'pdf'
              : data?.fileType === 'image' || /\.(png|jpe?g|webp)(\?|$)/i.test(rawFileUrl)
                ? 'image'
                : 'pdf';
        } else {
          res.status(400).json({
            status: 'error',
            message: 'Sila muat naik fail takwim (imej/PDF) atau masukkan pautan dokumen.',
          });
          return;
        }

        const id = String(
          data?.id || `takwim-sukan-${yearNum}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
        );
        const fileName =
          rawFileName ||
          `Takwim_Majlis_Sukan_${yearNum}.${fileType === 'pdf' ? 'pdf' : 'png'}`;
        const updatedAt = new Date().toLocaleDateString('ms-MY');
        const takwimSukanItem = {
          id,
          year: yearNum,
          title,
          referenceNo: referenceNo || undefined,
          description: description || undefined,
          fileUrl,
          fileName,
          fileType,
          updatedAt,
        };
        if (!Array.isArray(db.takwimSukan)) db.takwimSukan = [];
        // Replace any previous custom upload for the same year cleanly & remove orphaned local upload
        const replaced = db.takwimSukan.filter(
          (item) => item.id === id || item.year === yearNum
        );
        db.takwimSukan = [
          takwimSukanItem,
          ...db.takwimSukan.filter((item) => item.id !== id && item.year !== yearNum),
        ].sort((a, b) => b.year - a.year);
        writeDb(db);
        for (const oldItem of replaced) {
          if (oldItem.fileUrl && oldItem.fileUrl.startsWith('/uploads/') && oldItem.fileUrl !== fileUrl) {
            try {
              const oldPath = path.join(UPLOADS_DIR, path.basename(oldItem.fileUrl));
              if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            } catch {
              // Ignore cleanup failure
            }
          }
        }
        res.json({
          status: 'success',
          takwimSukanItem,
          message: `Takwim Kejohanan Majlis Sukan Tahun ${yearNum} berjaya dimuat naik.`,
        });
        return;
      }

      if (action === 'DELETE_TAKWIM_SUKAN') {
        const targetId = String(data?.id || '').trim();
        const builtInIds = new Set(['default-takwim-sukan-2027']);
        if (!targetId || builtInIds.has(targetId)) {
          res.status(400).json({
            status: 'error',
            message: 'Takwim rasmi terbina dalam tidak boleh dipadam.',
          });
          return;
        }
        const existingList = Array.isArray(db.takwimSukan) ? db.takwimSukan : [];
        const target = existingList.find((item) => item.id === targetId);
        if (!target) {
          res.status(404).json({ status: 'error', message: 'Takwim majlis sukan tidak ditemui.' });
          return;
        }
        db.takwimSukan = existingList.filter((item) => item.id !== targetId);
        writeDb(db);
        if (target.fileUrl && target.fileUrl.startsWith('/uploads/')) {
          try {
            const fullPath = path.join(UPLOADS_DIR, path.basename(target.fileUrl));
            if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
          } catch {
            // Ignore cleanup failure
          }
        }
        res.json({ status: 'success', message: 'Takwim majlis sukan berjaya dipadam.' });
        return;
      }

      if (action === 'SAVE_UNIT_DOCUMENT') {
        const unit = String(data?.unit || '').trim();
        const rawCat = String(data?.category || '').trim().toLowerCase();
        const allowedCats = new Set([
          'perlembagaan',
          'ajk',
          'surat',
          'rancangan',
          'carta',
          'minit',
        ]);
        if (!unit || !allowedCats.has(rawCat)) {
          res.status(400).json({
            status: 'error',
            message: 'Sila pilih unit dan jenis dokumen yang sah.',
          });
          return;
        }
        const category = rawCat as 'perlembagaan' | 'ajk' | 'surat' | 'rancangan' | 'carta' | 'minit';
        const title = String(data?.title || '').trim();
        const description = String(data?.description || '').trim();
        const rawFileName = String(data?.fileName || '').trim();
        const rawFileData = String(data?.fileData || '').trim();
        const rawFileUrl = String(data?.fileUrl || '').trim();
        if (!title) {
          res.status(400).json({
            status: 'error',
            message: 'Sila masukkan tajuk dokumen unit.',
          });
          return;
        }

        const MAX_DOC_BYTES = 15 * 1024 * 1024;
        const mimeExtMap: Record<string, { ext: string; type: 'pdf' | 'image' }> = {
          'application/pdf': { ext: 'pdf', type: 'pdf' },
          'image/png': { ext: 'png', type: 'image' },
          'image/jpeg': { ext: 'jpg', type: 'image' },
          'image/jpg': { ext: 'jpg', type: 'image' },
          'image/webp': { ext: 'webp', type: 'image' },
        };

        let fileUrl = '';
        let fileType: 'pdf' | 'image' = 'pdf';

        if (rawFileData) {
          const match = rawFileData.match(/^data:([^;]+);base64,(.+)$/s);
          if (!match) {
            res.status(400).json({
              status: 'error',
              message: 'Format fail tidak sah. Sila muat naik fail PDF atau imej (PNG/JPG/WebP).',
            });
            return;
          }
          const mime = match[1].toLowerCase().trim();
          const mapped = mimeExtMap[mime];
          if (!mapped) {
            res.status(400).json({
              status: 'error',
              message: 'Hanya fail PDF, PNG, JPG dan WebP dibenarkan.',
            });
            return;
          }
          const buf = Buffer.from(match[2], 'base64');
          if (buf.length === 0 || buf.length > MAX_DOC_BYTES) {
            res.status(400).json({
              status: 'error',
              message: 'Saiz fail melebihi had 15MB atau fail kosong.',
            });
            return;
          }
          fileType = mapped.type;
          const safeUnitSlug = unit.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32) || 'Unit';
          const storedName = `Dok_${category}_${safeUnitSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${mapped.ext}`;
          try {
            ensureStorage();
            fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
          } catch (writeErr) {
            const errCode = (writeErr as NodeJS.ErrnoException)?.code;
            if (errCode === 'EROFS' || errCode === 'EACCES' || errCode === 'EPERM') {
              switchToFallbackDataDir();
              ensureStorage();
              fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
            } else {
              throw writeErr;
            }
          }
          fileUrl = `/uploads/${storedName}`;
        } else if (rawFileUrl) {
          let validHttp = false;
          if (rawFileUrl.startsWith('/assets/') || rawFileUrl.startsWith('/uploads/')) {
            validHttp = !rawFileUrl.includes('..');
          } else {
            try {
              const parsed = new URL(rawFileUrl);
              validHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
            } catch {
              validHttp = false;
            }
          }
          if (!validHttp) {
            res.status(400).json({
              status: 'error',
              message: 'Pautan dokumen tidak sah. Sila gunakan URL bermula dengan https:// atau http://.',
            });
            return;
          }
          fileUrl = rawFileUrl;
          fileType =
            data?.fileType === 'image' || /\.(png|jpe?g|webp)(\?|$)/i.test(rawFileUrl)
              ? 'image'
              : 'pdf';
        } else {
          res.status(400).json({
            status: 'error',
            message: 'Sila pilih fail (PDF/imej) atau masukkan pautan dokumen.',
          });
          return;
        }

        const id = String(
          data?.id || `doc-${category}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
        );
        const fileName =
          rawFileName || `${title.replace(/\s+/g, '_')}.${fileType === 'pdf' ? 'pdf' : 'png'}`;
        const updatedAt = new Date().toLocaleDateString('ms-MY');
        const unitDocumentItem = {
          id,
          unit,
          category,
          title,
          description: description || undefined,
          fileUrl,
          fileName,
          fileType,
          updatedAt,
        };
        if (!Array.isArray(db.unitDocuments)) db.unitDocuments = [];
        db.unitDocuments = [
          unitDocumentItem,
          ...db.unitDocuments.filter((item) => item.id !== id),
        ];
        writeDb(db);
        res.json({
          status: 'success',
          unitDocumentItem,
          message: `Dokumen "${title}" berjaya disimpan.`,
        });
        return;
      }

      if (action === 'DELETE_UNIT_DOCUMENT') {
        const targetId = String(data?.id || '').trim();
        if (!targetId) {
          res.status(400).json({ status: 'error', message: 'ID dokumen tidak sah.' });
          return;
        }
        const existingDocs = Array.isArray(db.unitDocuments) ? db.unitDocuments : [];
        const target = existingDocs.find((item) => item.id === targetId);
        if (!target) {
          res.status(404).json({ status: 'error', message: 'Dokumen tidak ditemui.' });
          return;
        }
        db.unitDocuments = existingDocs.filter((item) => item.id !== targetId);
        writeDb(db);
        if (target.fileUrl && target.fileUrl.startsWith('/uploads/')) {
          try {
            const fullPath = path.join(UPLOADS_DIR, path.basename(target.fileUrl));
            if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
          } catch {
            // Ignore cleanup failure
          }
        }
        res.json({ status: 'success', message: 'Dokumen unit berjaya dipadam.' });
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
      const upstream = await fetch(targetUrl, {
        redirect: 'follow',
        cache: 'no-store',
        signal: AbortSignal.timeout(45000),
      });
      const text = await upstream.text();
      res.setHeader('Cache-Control', 'no-store');
      res.type('application/json').send(text);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      res.status(isTimeout ? 504 : 502).json({
        status: 'error',
        message: isTimeout
          ? 'Sambungan GAS tamat masa (sibuk). Sila cuba sebentar lagi.'
          : `Gagal menghubungi GAS: ${String(err)}`,
      });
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
        signal: AbortSignal.timeout(45000),
      });
      const text = await upstream.text();
      res.type('application/json').send(text);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      res.status(isTimeout ? 504 : 502).json({
        status: 'error',
        message: isTimeout
          ? 'Penghantaran ke GAS tamat masa (ramai pengguna serentak). Sila cuba semula.'
          : `Gagal menghantar ke GAS: ${String(err)}`,
      });
    }
  });

  const distPath = path.resolve(BASE_DIR, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const hasDistBuild = fs.existsSync(distIndexPath);
  const isProduction =
    hasDistBuild &&
    process.env.NODE_ENV !== 'development' &&
    (process.env.NODE_ENV === 'production' ||
      process.env.npm_lifecycle_event === 'start' ||
      Boolean(process.env.K_SERVICE));

  if (isProduction) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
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
