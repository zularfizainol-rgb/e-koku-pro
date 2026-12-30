import { AdminAuthStatus, EkokuDataset, SchoolProfile } from '../types/ekoku';
import { applyStaticAction, getStaticDataset } from '../utils/localFallbackDb';
import { convertImageUrlToPortableBase64 } from '../utils/imageCompress';

const STORAGE_GAS_URL_KEY = 'ekoku_pro_gas_url';
const STORAGE_MODE_KEY = 'ekoku_pro_backend_mode';
const STORAGE_SCHOOL_KEY = 'ekoku_pro_school_profile';

const ENV_GAS_URL = (import.meta.env.VITE_GAS_URL || '').trim();
const memoryStorage = new Map<string, string>();

let staticHostFallbackActive = false;
let adminSessionToken: string | null = null;
const adminAuthExpiredListeners = new Set<() => void>();

export function getAdminSessionToken(): string | null {
  return adminSessionToken;
}

export function setAdminSessionToken(token: string | null): void {
  adminSessionToken = token && token.trim() ? token.trim() : null;
}

export function subscribeAdminAuthExpired(listener: () => void): () => void {
  adminAuthExpiredListeners.add(listener);
  return () => {
    adminAuthExpiredListeners.delete(listener);
  };
}

function notifyAdminAuthExpired(): void {
  adminSessionToken = null;
  adminAuthExpiredListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore subscriber render edge cases
    }
  });
}

function jsonHeadersWithAuth(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminSessionToken) {
    headers.Authorization = `Bearer ${adminSessionToken}`;
  }
  return headers;
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { message?: string; code?: string };
    if (res.status === 401 && json?.code === 'ADMIN_AUTH_REQUIRED') {
      notifyAdminAuthExpired();
    }
    if (json?.message) return json.message;
  } catch {
    // Ignore non-JSON error body
  }
  if (res.status === 401) {
    notifyAdminAuthExpired();
  }
  return fallback;
}

async function fetchServerAdminAuthStatus(): Promise<AdminAuthStatus | null> {
  try {
    const res = await fetch('/api/admin/status', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const json = (await res.json()) as {
      status?: string;
      adminAuthStatus?: AdminAuthStatus;
    };
    return json.adminAuthStatus || null;
  } catch {
    return null;
  }
}

function isUnknownGasActionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /tidak dikenali|unknown action|not supported/i.test(msg);
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus | null> {
  const serverStatus = await fetchServerAdminAuthStatus();
  if (serverStatus?.source === 'env') {
    return serverStatus;
  }
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  if (mode === 'gas' && gasUrl) {
    try {
      const res = await fetchGasPostOnce<{ adminAuthStatus?: AdminAuthStatus }>(gasUrl, {
        action: 'ADMIN_STATUS',
        data: {},
      });
      if (res.adminAuthStatus) return res.adminAuthStatus;
    } catch {
      // Old Code.gs without ADMIN_STATUS -> fall back to serverStatus below
    }
  }
  return serverStatus;
}

async function parseAdminAuthJson(
  res: Response,
  fallbackMessage: string
): Promise<{
  status: string;
  token: string;
  adminAuthStatus: AdminAuthStatus;
  message?: string;
}> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
    if (!res.ok && ct.includes('application/json')) {
      throw new Error(await parseErrorMessage(res, fallbackMessage));
    }
    throw new Error(
      'Pelayan pada pautan ini belum menyokong tetapan PIN (mungkin pautan statik atau skrip Code.gs belum dikemas kini). Sila kemas kini Code.gs terkini di Tetapan & GAS atau buka pautan pelayan terkini.'
    );
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, fallbackMessage));
  }
  const json = (await res.json()) as {
    status: string;
    token?: string;
    adminAuthStatus?: AdminAuthStatus;
    message?: string;
  };
  if (json.status === 'error' || !json.token || !json.adminAuthStatus) {
    throw new Error(json.message || fallbackMessage);
  }
  return {
    status: json.status,
    token: json.token,
    adminAuthStatus: json.adminAuthStatus,
    message: json.message,
  };
}

export async function setupAdminPin(pin: string): Promise<{
  token: string;
  adminAuthStatus: AdminAuthStatus;
  message?: string;
}> {
  const serverStatus = await fetchServerAdminAuthStatus();
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  if (serverStatus?.source !== 'env' && mode === 'gas' && gasUrl) {
    try {
      const gasRes = await fetchGasPostOnce<{
        token?: string;
        adminAuthStatus?: AdminAuthStatus;
        message?: string;
      }>(gasUrl, {
        action: 'ADMIN_SETUP',
        data: { pin },
      });
      if (!gasRes.token || !gasRes.adminAuthStatus) {
        throw new Error(gasRes.message || 'Gagal menetapkan PIN pada Google Apps Script.');
      }
      setAdminSessionToken(gasRes.token);
      return {
        token: gasRes.token,
        adminAuthStatus: gasRes.adminAuthStatus,
        message: gasRes.message,
      };
    } catch (err) {
      if (!isUnknownGasActionError(err)) {
        throw err;
      }
      // If Code.gs is still old, try Express server when available
      if (!serverStatus) {
        throw new Error(
          'Skrip Google Apps Script (Code.gs) anda masih versi lama. Sila salin Kod Apps Script terkini di Tetapan & GAS, tampal ke Code.gs, kemudian buat Deploy > Manage deployments > New version.'
        );
      }
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ pin }),
    });
  } catch {
    throw new Error(
      'Gagal menghubungi pelayan untuk menetapkan PIN. Sila semak sambungan internet dan muat semula halaman.'
    );
  }
  const json = await parseAdminAuthJson(res, `Gagal menetapkan PIN (${res.status})`);
  setAdminSessionToken(json.token);
  return json;
}

export async function loginAdminPin(pin: string): Promise<{
  token: string;
  adminAuthStatus: AdminAuthStatus;
  message?: string;
}> {
  const serverStatus = await fetchServerAdminAuthStatus();
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  if (serverStatus?.source !== 'env' && mode === 'gas' && gasUrl) {
    try {
      const gasRes = await fetchGasPostOnce<{
        token?: string;
        adminAuthStatus?: AdminAuthStatus;
        message?: string;
      }>(gasUrl, {
        action: 'ADMIN_LOGIN',
        data: { pin },
      });
      if (!gasRes.token || !gasRes.adminAuthStatus) {
        throw new Error(gasRes.message || 'PIN tidak sah.');
      }
      setAdminSessionToken(gasRes.token);
      return {
        token: gasRes.token,
        adminAuthStatus: gasRes.adminAuthStatus,
        message: gasRes.message,
      };
    } catch (err) {
      if (!isUnknownGasActionError(err)) {
        throw err;
      }
      if (!serverStatus) {
        throw new Error(
          'Skrip Google Apps Script (Code.gs) anda masih versi lama. Sila kemas kini Code.gs dan buat New version.'
        );
      }
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ pin }),
    });
  } catch {
    throw new Error(
      'Gagal menghubungi pelayan untuk pengesahan PIN. Sila semak sambungan internet dan cuba semula.'
    );
  }
  const json = await parseAdminAuthJson(res, `PIN tidak sah (${res.status})`);
  setAdminSessionToken(json.token);
  return json;
}

export async function logoutAdminPin(): Promise<void> {
  const currentToken = adminSessionToken;
  setAdminSessionToken(null);
  if (!currentToken) return;
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  if (mode === 'gas' && gasUrl) {
    void fetchGasPostOnce(gasUrl, {
      action: 'ADMIN_LOGOUT',
      adminToken: currentToken,
      data: {},
    }).catch(() => undefined);
  }
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${currentToken}` },
    });
  } catch {
    // Ignore network error on logout; in-memory token already cleared
  }
}

export async function changeAdminPin(
  currentPin: string,
  newPin: string
): Promise<{
  token: string;
  adminAuthStatus: AdminAuthStatus;
  message?: string;
}> {
  const serverStatus = await fetchServerAdminAuthStatus();
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  if (serverStatus?.source !== 'env' && mode === 'gas' && gasUrl) {
    try {
      const gasRes = await fetchGasPostOnce<{
        token?: string;
        adminAuthStatus?: AdminAuthStatus;
        message?: string;
      }>(gasUrl, {
        action: 'ADMIN_CHANGE_PIN',
        adminToken: adminSessionToken || '',
        data: { currentPin, newPin },
      });
      if (!gasRes.token || !gasRes.adminAuthStatus) {
        throw new Error(gasRes.message || 'Gagal menukar PIN.');
      }
      setAdminSessionToken(gasRes.token);
      return {
        token: gasRes.token,
        adminAuthStatus: gasRes.adminAuthStatus,
        message: gasRes.message,
      };
    } catch (err) {
      if (!isUnknownGasActionError(err)) {
        throw err;
      }
      if (!serverStatus) {
        throw new Error(
          'Skrip Google Apps Script (Code.gs) anda masih versi lama. Sila kemas kini Code.gs dan buat New version.'
        );
      }
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/admin/change-pin', {
      method: 'POST',
      headers: { ...jsonHeadersWithAuth(), Accept: 'application/json' },
      body: JSON.stringify({ currentPin, newPin }),
    });
  } catch {
    throw new Error(
      'Gagal menghubungi pelayan untuk menukar PIN. Sila semak sambungan internet dan cuba semula.'
    );
  }
  const json = await parseAdminAuthJson(res, `Gagal menukar PIN (${res.status})`);
  setAdminSessionToken(json.token);
  return json;
}

type DatasetMutationListener = (
  action: string,
  data: unknown,
  response?: Record<string, unknown>
) => void;

const mutationListeners = new Set<DatasetMutationListener>();

export function subscribeDatasetMutation(listener: DatasetMutationListener): () => void {
  mutationListeners.add(listener);
  return () => {
    mutationListeners.delete(listener);
  };
}

function notifyDatasetMutation(
  action: string,
  data: unknown,
  response?: Record<string, unknown>
): void {
  mutationListeners.forEach((listener) => {
    try {
      listener(action, data, response);
    } catch {
      // Ignore subscriber render edge cases
    }
  });
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientGasError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('tamat masa') ||
    msg.includes('timeout') ||
    msg.includes('lock') ||
    msg.includes('sibuk') ||
    msg.includes('too many times') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('429')
  );
}

function safeStorageGet(key: string): string {
  try {
    const val = localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Fallback to in-memory storage in restricted mobile WebViews / Private Mode
  }
  return memoryStorage.get(key) || '';
}

function safeStorageSet(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage restriction errors safely
  }
}

export function isStaticFallbackMode(): boolean {
  return staticHostFallbackActive;
}

export function getShareBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.startsWith('https://ais-dev-')) {
    return origin.replace('https://ais-dev-', 'https://ais-pre-');
  }
  return origin;
}

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
  schoolCode: 'BBA8201',
  headmasterName: '',
  schoolLogo: '',
  ts25Logo: '',
};

export type BackendMode = 'local' | 'gas';

export function getSavedGasUrl(): string {
  return safeStorageGet(STORAGE_GAS_URL_KEY) || ENV_GAS_URL;
}

export function saveGasUrl(url: string): void {
  safeStorageSet(STORAGE_GAS_URL_KEY, url.trim());
}

export function getBackendMode(): BackendMode {
  const saved = safeStorageGet(STORAGE_MODE_KEY);
  if (saved === 'gas' && getSavedGasUrl()) return 'gas';
  if (!saved && ENV_GAS_URL) return 'gas';
  return 'local';
}

export function setBackendMode(mode: BackendMode): void {
  safeStorageSet(STORAGE_MODE_KEY, mode);
}

export function isDefaultSchoolName(name?: string | null): boolean {
  const cleaned = String(name || '').trim();
  return !cleaned || cleaned === DEFAULT_SCHOOL_PROFILE.schoolName;
}

export function isDefaultSchoolCode(code?: string | null): boolean {
  const cleaned = String(code || '').trim().toUpperCase();
  return !cleaned || cleaned === DEFAULT_SCHOOL_PROFILE.schoolCode;
}

export function isCustomizedSchoolProfile(profile?: Partial<SchoolProfile> | null): boolean {
  if (!profile) return false;
  return (
    !isDefaultSchoolName(profile.schoolName) ||
    !isDefaultSchoolCode(profile.schoolCode) ||
    Boolean(String(profile.headmasterName || '').trim()) ||
    Boolean(String(profile.schoolLogo || '').trim()) ||
    Boolean(String(profile.ts25Logo || '').trim())
  );
}

function pickBestLogo(
  candidates: Array<Partial<SchoolProfile>>,
  field: 'schoolLogo' | 'ts25Logo'
): string {
  const values = candidates
    .map((c) => String(c[field] || '').trim())
    .filter(Boolean);
  const portable = values.find(
    (v) => v.startsWith('data:') || v.startsWith('http://') || v.startsWith('https://')
  );
  return portable || values[0] || '';
}

export function mergeSchoolProfiles(
  ...candidates: Array<Partial<SchoolProfile> | null | undefined>
): SchoolProfile {
  const valid = candidates.filter((c): c is Partial<SchoolProfile> => Boolean(c));

  const customName = valid
    .map((c) => String(c.schoolName || '').trim())
    .find((n) => n && !isDefaultSchoolName(n));
  const anyName = valid.map((c) => String(c.schoolName || '').trim()).find(Boolean);

  const customCode = valid
    .map((c) => String(c.schoolCode || '').trim())
    .find((code) => code && !isDefaultSchoolCode(code));
  const anyCode = valid.map((c) => String(c.schoolCode || '').trim()).find(Boolean);

  const headmasterName =
    valid.map((c) => String(c.headmasterName || '').trim()).find(Boolean) || '';
  const schoolLogo = pickBestLogo(valid, 'schoolLogo');
  const ts25Logo = pickBestLogo(valid, 'ts25Logo');

  return {
    schoolName: customName || anyName || DEFAULT_SCHOOL_PROFILE.schoolName,
    schoolCode: customCode || anyCode || DEFAULT_SCHOOL_PROFILE.schoolCode,
    headmasterName,
    schoolLogo,
    ts25Logo,
  };
}

export function getLocalSchoolProfile(): SchoolProfile {
  try {
    const raw = safeStorageGet(STORAGE_SCHOOL_KEY);
    if (raw) {
      return { ...DEFAULT_SCHOOL_PROFILE, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore invalid JSON
  }
  return DEFAULT_SCHOOL_PROFILE;
}

export function saveLocalSchoolProfile(profile: SchoolProfile): void {
  safeStorageSet(STORAGE_SCHOOL_KEY, JSON.stringify(profile));
}

function getUrlSchoolFallback(): Partial<SchoolProfile> | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    const sn = (params.get('sn') || '').trim();
    const sc = (params.get('sc') || '').trim();
    if (!sn && !sc) return undefined;
    return {
      schoolName: sn || undefined,
      schoolCode: sc || undefined,
    };
  } catch {
    return undefined;
  }
}

export async function saveServerGasConfig(mode: BackendMode, gasUrl: string): Promise<void> {
  try {
    await fetch('/api/ekoku', {
      method: 'POST',
      headers: jsonHeadersWithAuth(),
      body: JSON.stringify({
        action: 'SAVE_GAS_CONFIG',
        data: { mode, gasUrl: gasUrl.trim() },
      }),
    });
  } catch {
    // Ignore on static hosting
  }
}

async function fetchGasGetOnce(gasUrl: string): Promise<EkokuDataset> {
  try {
    const proxyRes = await fetch(
      `/api/gas-proxy?url=${encodeURIComponent(gasUrl)}&_t=${Date.now()}`,
      {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      }
    );
    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await proxyRes.json();
        if (json.status === 'error') {
          throw new Error(json.message || 'Ralat daripada Google Apps Script');
        }
        return json as EkokuDataset;
      }
    } else if (proxyRes.status >= 500) {
      throw new Error(`Pelayan proksi GAS sibuk (${proxyRes.status})`);
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith('Ralat daripada Google Apps Script') ||
        err.message.startsWith('Pelayan proksi GAS'))
    ) {
      throw err;
    }
  }

  let directRes: Response;
  try {
    const sep = gasUrl.includes('?') ? '&' : '?';
    directRes = await fetch(`${gasUrl}${sep}_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Gagal menyambung ke Google Apps Script (CORS / Sekatan Akses). Pastikan: (1) URL berakhir dengan /exec, (2) "Who has access" ditetapkan kepada "Anyone" (bukan "Anyone with Google account"), (3) fungsi setupDatabase telah dijalankan & dibenarkan akses, dan (4) jika guna akaun DELIMa yang disekat pentadbir, cuba akaun @gmail.com.'
    );
  }

  if (!directRes.ok) {
    throw new Error(`Pelayan GAS membalas kod ${directRes.status}. Sila semak semula URL Web App (/exec).`);
  }

  const rawText = await directRes.text();
  try {
    const directJson = JSON.parse(rawText);
    if (directJson.status === 'error') {
      throw new Error(directJson.message || 'Ralat daripada Google Apps Script');
    }
    return directJson as EkokuDataset;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Ralat daripada Google Apps Script')) {
      throw err;
    }
    throw new Error(
      'GAS tidak memulangkan data JSON. Pastikan anda telah menampal kod Code.gs lengkap, memilih "Who has access: Anyone", dan menggunakan URL /exec.'
    );
  }
}

async function fetchGasGet(gasUrl: string): Promise<EkokuDataset> {
  try {
    return await fetchGasGetOnce(gasUrl);
  } catch (err) {
    if (isTransientGasError(err)) {
      await sleepMs(450 + Math.round(Math.random() * 350));
      return fetchGasGetOnce(gasUrl);
    }
    throw err;
  }
}

async function fetchGasPostOnce<T = Record<string, unknown>>(
  gasUrl: string,
  payload: unknown
): Promise<{ status: string; message?: string; code?: string } & T> {
  const finalPayload =
    adminSessionToken && payload && typeof payload === 'object' && !('adminToken' in payload)
      ? { ...(payload as Record<string, unknown>), adminToken: adminSessionToken }
      : payload;
  let proxyGasError: Error | null = null;
  let proxyBusyError: Error | null = null;
  try {
    const proxyRes = await fetch('/api/gas-proxy', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: gasUrl, payload: finalPayload }),
    });
    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await proxyRes.json();
        if (json.status === 'error') {
          if (json.code === 'ADMIN_AUTH_REQUIRED') notifyAdminAuthExpired();
          proxyGasError = new Error(json.message || 'Tindakan GAS gagal');
        } else {
          return json;
        }
      }
    } else if (proxyRes.status >= 500) {
      proxyBusyError = new Error(`Pelayan proksi GAS sibuk (${proxyRes.status})`);
    }
  } catch {
    // Fall back to direct GAS request (e.g. static hosting without /api/gas-proxy)
  }
  if (proxyGasError) throw proxyGasError;
  if (proxyBusyError) throw proxyBusyError;

  let directRes: Response;
  try {
    directRes = await fetch(gasUrl, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(finalPayload),
      redirect: 'follow',
    });
  } catch {
    throw new Error(
      'Gagal menghantar data ke Google Apps Script (CORS / Sekatan Akses). Pastikan "Who has access" ialah "Anyone" dan URL berakhir dengan /exec.'
    );
  }

  if (!directRes.ok) {
    throw new Error(`Ralat penghantaran GAS (${directRes.status})`);
  }

  const rawText = await directRes.text();
  let directJson: { status?: string; message?: string; code?: string } & T;
  try {
    directJson = JSON.parse(rawText);
  } catch {
    throw new Error('Respons daripada GAS bukan JSON yang sah. Sila deploy semula Web App.');
  }
  if (directJson.status === 'error') {
    if (directJson.code === 'ADMIN_AUTH_REQUIRED') notifyAdminAuthExpired();
    throw new Error(directJson.message || 'Tindakan GAS gagal');
  }
  return directJson as { status: string; message?: string; code?: string } & T;
}

async function fetchGasPost<T = Record<string, unknown>>(
  gasUrl: string,
  payload: unknown
): Promise<{ status: string; message?: string } & T> {
  const maxAttempts = 3;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fetchGasPostOnce<T>(gasUrl, payload);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientGasError(err)) {
        const backoff = attempt * 550 + Math.round(Math.random() * 450);
        await sleepMs(backoff);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function saveSchoolProfile(profile: SchoolProfile): Promise<SchoolProfile> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  const [portableSchoolLogo, portableTs25Logo] = await Promise.all([
    convertImageUrlToPortableBase64(String(profile.schoolLogo || '')),
    convertImageUrlToPortableBase64(String(profile.ts25Logo || '')),
  ]);
  const normalizedInput: SchoolProfile = {
    schoolName: String(profile.schoolName || '').trim(),
    schoolCode: String(profile.schoolCode || '').trim().toUpperCase(),
    headmasterName: String(profile.headmasterName || '').trim(),
    schoolLogo: portableSchoolLogo,
    ts25Logo: portableTs25Logo,
  };

  if (mode === 'gas' && gasUrl) {
    const res = await fetchGasPost<{ schoolProfile?: SchoolProfile }>(gasUrl, {
      action: 'SAVE_SCHOOL_PROFILE',
      data: normalizedInput,
    });
    const saved: SchoolProfile = res.schoolProfile
      ? {
          schoolName: res.schoolProfile.schoolName || normalizedInput.schoolName,
          schoolCode: res.schoolProfile.schoolCode || normalizedInput.schoolCode,
          headmasterName:
            res.schoolProfile.headmasterName ?? normalizedInput.headmasterName,
          schoolLogo: res.schoolProfile.schoolLogo || normalizedInput.schoolLogo,
          ts25Logo: res.schoolProfile.ts25Logo || normalizedInput.ts25Logo,
        }
      : normalizedInput;
    saveLocalSchoolProfile(saved);
    notifyDatasetMutation('SAVE_SCHOOL_PROFILE', saved, { schoolProfile: saved });
    try {
      applyStaticAction('SAVE_SCHOOL_PROFILE', saved);
    } catch {
      // Ignore storage quota edge case
    }
    // Mirror ke pelayan tempatan secara latar supaya tidak melambatkan simpanan
    void fetch('/api/ekoku', {
      method: 'POST',
      headers: jsonHeadersWithAuth(),
      body: JSON.stringify({ action: 'SAVE_SCHOOL_PROFILE', data: saved }),
    }).catch(() => undefined);
    return saved;
  }

  try {
    const res = await fetch('/api/ekoku', {
      method: 'POST',
      headers: jsonHeadersWithAuth(),
      body: JSON.stringify({ action: 'SAVE_SCHOOL_PROFILE', data: normalizedInput }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
      staticHostFallbackActive = true;
      const fallback = applyStaticAction<{ schoolProfile?: SchoolProfile }>(
        'SAVE_SCHOOL_PROFILE',
        normalizedInput
      );
      const saved: SchoolProfile = fallback.schoolProfile || normalizedInput;
      saveLocalSchoolProfile(saved);
      return saved;
    }
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, `Ralat pelayan (${res.status})`));
    }
    const json = await res.json();
    if (json.status === 'error') {
      throw new Error(json.message || 'Gagal menyimpan profil sekolah.');
    }
    const saved: SchoolProfile = json.schoolProfile || normalizedInput;
    saveLocalSchoolProfile(saved);
    try {
      applyStaticAction('SAVE_SCHOOL_PROFILE', saved);
    } catch {
      // Ignore storage quota edge case
    }
    return saved;
  } catch (err) {
    if (staticHostFallbackActive) {
      const fallback = applyStaticAction<{ schoolProfile?: SchoolProfile }>(
        'SAVE_SCHOOL_PROFILE',
        normalizedInput
      );
      const saved: SchoolProfile = fallback.schoolProfile || normalizedInput;
      saveLocalSchoolProfile(saved);
      return saved;
    }
    throw err;
  }
}

export async function fetchEkokuData(): Promise<EkokuDataset> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  const localCacheProfile = getLocalSchoolProfile();
  const urlSchoolFallback = getUrlSchoolFallback();
  let staticProfile: Partial<SchoolProfile> | undefined;
  try {
    staticProfile = getStaticDataset().schoolProfile;
  } catch {
    staticProfile = undefined;
  }

  if (mode === 'gas' && gasUrl) {
    staticHostFallbackActive = false;
    const data = await fetchGasGet(gasUrl);
    const gasProfileComplete =
      !isDefaultSchoolName(data.schoolProfile?.schoolName) &&
      !isDefaultSchoolCode(data.schoolProfile?.schoolCode) &&
      Boolean(data.schoolProfile?.schoolLogo) &&
      Boolean(data.schoolProfile?.ts25Logo);

    let serverMirrorProfile: Partial<SchoolProfile> | undefined;
    if (!gasProfileComplete) {
      const localProfileRes = await fetch('/api/ekoku', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      }).catch(() => null);
      if (localProfileRes && localProfileRes.ok) {
        const ct = localProfileRes.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          try {
            const localJson = await localProfileRes.json();
            serverMirrorProfile = localJson.schoolProfile;
          } catch {
            // Fallback to localStorage
          }
        }
      }
    }

    const schoolProfile = mergeSchoolProfiles(
      data.schoolProfile,
      serverMirrorProfile,
      localCacheProfile,
      staticProfile,
      urlSchoolFallback
    );
    saveLocalSchoolProfile(schoolProfile);
    return { ...data, schoolProfile };
  }

  try {
    const res = await fetch('/api/ekoku', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';

    // Static hosting (404 or SPA HTML fallback) -> seamlessly switch to local browser storage
    if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
      staticHostFallbackActive = true;
      const staticData = getStaticDataset();
      const mergedProfile = mergeSchoolProfiles(
        staticData.schoolProfile,
        localCacheProfile,
        urlSchoolFallback
      );
      saveLocalSchoolProfile(mergedProfile);
      return { ...staticData, schoolProfile: mergedProfile };
    }

    if (!res.ok) {
      throw new Error(`Ralat pelayan (${res.status})`);
    }
    staticHostFallbackActive = false;
    const json = (await res.json()) as EkokuDataset;

    // Auto-adopt server-persisted GAS config if this new device/browser has no local GAS URL yet
    if (
      !safeStorageGet(STORAGE_MODE_KEY) &&
      json.gasConfig?.mode === 'gas' &&
      json.gasConfig.gasUrl &&
      json.gasConfig.gasUrl.startsWith('https://script.google.com/')
    ) {
      saveGasUrl(json.gasConfig.gasUrl);
      setBackendMode('gas');
      const gasData = await fetchGasGet(json.gasConfig.gasUrl);
      const mergedFromGas = mergeSchoolProfiles(
        gasData.schoolProfile,
        json.schoolProfile,
        localCacheProfile,
        staticProfile,
        urlSchoolFallback
      );
      saveLocalSchoolProfile(mergedFromGas);
      return { ...gasData, schoolProfile: mergedFromGas };
    }

    const schoolProfile = mergeSchoolProfiles(
      json.schoolProfile,
      localCacheProfile,
      staticProfile,
      urlSchoolFallback
    );
    saveLocalSchoolProfile(schoolProfile);
    return {
      ...json,
      schoolProfile,
    };
  } catch (err) {
    if (err instanceof TypeError) {
      staticHostFallbackActive = true;
      const staticData = getStaticDataset();
      const mergedProfile = mergeSchoolProfiles(
        staticData.schoolProfile,
        localCacheProfile,
        urlSchoolFallback
      );
      saveLocalSchoolProfile(mergedProfile);
      return { ...staticData, schoolProfile: mergedProfile };
    }
    throw err;
  }
}

export async function postEkokuAction<T = Record<string, unknown>>(
  action:
    | 'SUBMIT_REPORT'
    | 'UPDATE_REPORT'
    | 'DELETE_REPORT'
    | 'VERIFY_REPORT'
    | 'ADD_TAKWIM'
    | 'UPDATE_TAKWIM'
    | 'UPDATE_TAKWIM_STATUS'
    | 'DELETE_TAKWIM'
    | 'UPLOAD_CARTA'
    | 'DELETE_CARTA'
    | 'SAVE_SILIBUS'
    | 'DELETE_SILIBUS'
    | 'SAVE_MEMBER'
    | 'SAVE_MEMBERS_BATCH'
    | 'DELETE_STUDENT'
    | 'DELETE_MEMBER'
    | 'SET_DEFAULT_JAWATAN_AKTIF'
    | 'SAVE_REGISTRATION_SETTINGS'
    | 'PARENT_REGISTER_UNITS'
    | 'SAVE_ATTENDANCE'
    | 'RESET_ATTENDANCE'
    | 'SAVE_SCHOOL_PROFILE'
    | 'SAVE_UNIT'
    | 'SAVE_UNITS'
    | 'UPDATE_UNIT'
    | 'DELETE_UNIT'
    | 'CLEAR_UNITS'
    | 'SYNC_AND_CLEAN_DB'
    | 'ADD_BORANG'
    | 'DELETE_BORANG'
    | 'SAVE_TAKWIM_SUKAN'
    | 'DELETE_TAKWIM_SUKAN'
    | 'SAVE_UNIT_DOCUMENT'
    | 'DELETE_UNIT_DOCUMENT'
    | 'CLEAR_ALL_DATA',
  data: unknown
): Promise<{ status: string; message?: string } & T> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  const payload = { action, data };

  if (mode === 'gas' && gasUrl) {
    const res = await fetchGasPost<T>(gasUrl, payload);
    if (action === 'CLEAR_ALL_DATA') {
      try {
        applyStaticAction('CLEAR_ALL_DATA', data);
      } catch {
        // Ignore storage errors
      }
      if (!(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
        saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
      }
      void fetch('/api/ekoku', {
        method: 'POST',
        headers: jsonHeadersWithAuth(),
        body: JSON.stringify(payload),
      }).catch(() => undefined);
    }
    notifyDatasetMutation(action, data, res as Record<string, unknown>);
    return res;
  }

  if (staticHostFallbackActive) {
    const fallbackRes = applyStaticAction<T>(action, data);
    if (action === 'CLEAR_ALL_DATA' && !(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
      saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
    }
    notifyDatasetMutation(action, data, fallbackRes as Record<string, unknown>);
    return fallbackRes;
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    headers: jsonHeadersWithAuth(),
    body: JSON.stringify(payload),
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
    staticHostFallbackActive = true;
    const fallbackRes = applyStaticAction<T>(action, data);
    if (action === 'CLEAR_ALL_DATA' && !(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
      saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
    }
    notifyDatasetMutation(action, data, fallbackRes as Record<string, unknown>);
    return fallbackRes;
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `Ralat pelayan (${res.status})`));
  }
  const json = await res.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Tindakan gagal');
  }
  if (action === 'CLEAR_ALL_DATA') {
    try {
      applyStaticAction('CLEAR_ALL_DATA', data);
    } catch {
      // Ignore storage errors
    }
    if (!(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
      saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
    }
  }
  notifyDatasetMutation(action, data, json as Record<string, unknown>);
  return json;
}

export async function saveMembersBatch(
  members: Array<{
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
  }>,
  onProgress?: (current: number, total: number) => void
): Promise<{ status: string; message?: string }> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();

  if (mode === 'gas' && gasUrl) {
    const chunkSize = 500;
    let savedSoFar = 0;
    for (let i = 0; i < members.length; i += chunkSize) {
      const chunk = members.slice(i, i + chunkSize);
      try {
        await fetchGasPost(gasUrl, { action: 'SAVE_MEMBERS_BATCH', data: chunk });
      } catch (firstErr) {
        try {
          await sleepMs(750);
          await fetchGasPost(gasUrl, { action: 'SAVE_MEMBERS_BATCH', data: chunk });
        } catch (retryErr) {
          const reason =
            retryErr instanceof Error
              ? retryErr.message
              : firstErr instanceof Error
                ? firstErr.message
                : 'Ralat sambungan GAS';
          throw new Error(
            `Sebahagian data berhenti selepas ${savedSoFar}/${members.length} rekod disimpan: ${reason}`
          );
        }
      }
      notifyDatasetMutation('SAVE_MEMBERS_BATCH', chunk);
      savedSoFar = Math.min(i + chunk.length, members.length);
      onProgress?.(savedSoFar, members.length);
    }
    return {
      status: 'success',
      message: `${members.length} rekod murid berjaya dihantar ke Google Sheets.`,
    };
  }

  if (staticHostFallbackActive) {
    const res = applyStaticAction('SAVE_MEMBERS_BATCH', members);
    notifyDatasetMutation('SAVE_MEMBERS_BATCH', members, res as Record<string, unknown>);
    onProgress?.(members.length, members.length);
    return res;
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    cache: 'no-store',
    headers: jsonHeadersWithAuth(),
    body: JSON.stringify({ action: 'SAVE_MEMBERS_BATCH', data: members }),
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
    staticHostFallbackActive = true;
    const fallback = applyStaticAction('SAVE_MEMBERS_BATCH', members);
    notifyDatasetMutation('SAVE_MEMBERS_BATCH', members, fallback as Record<string, unknown>);
    onProgress?.(members.length, members.length);
    return fallback;
  }
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `Ralat pelayan (${res.status})`));
  }
  const json = await res.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Import Excel gagal');
  }
  notifyDatasetMutation('SAVE_MEMBERS_BATCH', members, json as Record<string, unknown>);
  onProgress?.(members.length, members.length);
  return json;
}

export async function setDefaultJawatanAktif(
  currentAhli: Array<{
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
  }>,
  options: { mode: 'legacy' | 'all'; unit?: string },
  onProgress?: (current: number, total: number) => void
): Promise<{ status: string; updatedCount: number; message?: string }> {
  const targetUnitKey =
    options.unit && options.unit.trim() && options.unit.trim() !== 'Semua'
      ? options.unit.trim().replace(/\s+/g, ' ').toLowerCase()
      : '';

  const rowsToUpdate = currentAhli
    .filter((a) => {
      const unitKey = String(a.unit || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (targetUnitKey && unitKey !== targetUnitKey) return false;
      const cleaned = String(a.jawatan || '').trim().toLowerCase();
      const shouldUpdate =
        options.mode === 'all' || !cleaned || cleaned === '-' || cleaned === 'ahli biasa';
      if (!shouldUpdate) return false;
      return !(a.jawatan === 'Ahli Aktif' && Number(a.skorJawatan) === 4);
    })
    .map((a) => ({
      ...a,
      jawatan: 'Ahli Aktif',
      skorJawatan: 4,
    }));

  if (rowsToUpdate.length === 0) {
    return {
      status: 'success',
      updatedCount: 0,
      message: 'Semua rekod murid dalam skop dipilih sudah berjawatan Ahli Aktif (4 markah).',
    };
  }

  try {
    const res = await postEkokuAction<{ status: string; updatedCount?: number; message?: string }>(
      'SET_DEFAULT_JAWATAN_AKTIF',
      { mode: options.mode, unit: options.unit || 'Semua' }
    );
    const updatedCount =
      typeof res.updatedCount === 'number' ? res.updatedCount : rowsToUpdate.length;
    onProgress?.(updatedCount, updatedCount);
    return {
      status: 'success',
      updatedCount,
      message:
        res.message ||
        `${updatedCount} rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isUnknownAction =
      /tidak dikenali|unknown action|not supported/i.test(msg);
    if (!isUnknownAction) {
      throw err;
    }
    // Fallback for already-deployed GAS Web Apps without SET_DEFAULT_JAWATAN_AKTIF
    await saveMembersBatch(rowsToUpdate, onProgress);
    return {
      status: 'success',
      updatedCount: rowsToUpdate.length,
      message: `${rowsToUpdate.length} rekod jawatan murid telah dikemas kini kepada Ahli Aktif (4 markah).`,
    };
  }
}

export async function testGasConnection(url: string): Promise<EkokuDataset> {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://script.google.com/')) {
    throw new Error('URL mestilah bermula dengan https://script.google.com/');
  }
  return fetchGasGet(trimmed);
}

