import { EkokuDataset, SchoolProfile } from '../types/ekoku';
import { applyStaticAction, getStaticDataset } from '../utils/localFallbackDb';

const STORAGE_GAS_URL_KEY = 'ekoku_pro_gas_url';
const STORAGE_MODE_KEY = 'ekoku_pro_backend_mode';
const STORAGE_SCHOOL_KEY = 'ekoku_pro_school_profile';

const ENV_GAS_URL = (import.meta.env.VITE_GAS_URL || '').trim();

let staticHostFallbackActive = false;

export function isStaticFallbackMode(): boolean {
  return staticHostFallbackActive;
}

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
  schoolCode: 'BBA8201',
  schoolLogo: '',
  ts25Logo: '',
};

export type BackendMode = 'local' | 'gas';

export function getSavedGasUrl(): string {
  return localStorage.getItem(STORAGE_GAS_URL_KEY) || ENV_GAS_URL;
}

export function saveGasUrl(url: string): void {
  localStorage.setItem(STORAGE_GAS_URL_KEY, url.trim());
}

export function getBackendMode(): BackendMode {
  const saved = localStorage.getItem(STORAGE_MODE_KEY);
  if (saved === 'gas' && getSavedGasUrl()) return 'gas';
  if (!saved && ENV_GAS_URL) return 'gas';
  return 'local';
}

export function setBackendMode(mode: BackendMode): void {
  localStorage.setItem(STORAGE_MODE_KEY, mode);
}

function isDefaultSchoolName(name?: string | null): boolean {
  const cleaned = String(name || '').trim();
  return !cleaned || cleaned === DEFAULT_SCHOOL_PROFILE.schoolName;
}

function isDefaultSchoolCode(code?: string | null): boolean {
  const cleaned = String(code || '').trim().toUpperCase();
  return !cleaned || cleaned === DEFAULT_SCHOOL_PROFILE.schoolCode;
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

  const schoolLogo = valid.map((c) => String(c.schoolLogo || '').trim()).find(Boolean) || '';
  const ts25Logo = valid.map((c) => String(c.ts25Logo || '').trim()).find(Boolean) || '';

  return {
    schoolName: customName || anyName || DEFAULT_SCHOOL_PROFILE.schoolName,
    schoolCode: customCode || anyCode || DEFAULT_SCHOOL_PROFILE.schoolCode,
    schoolLogo,
    ts25Logo,
  };
}

export function getLocalSchoolProfile(): SchoolProfile {
  try {
    const raw = localStorage.getItem(STORAGE_SCHOOL_KEY);
    if (raw) {
      return { ...DEFAULT_SCHOOL_PROFILE, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore invalid JSON
  }
  return DEFAULT_SCHOOL_PROFILE;
}

export function saveLocalSchoolProfile(profile: SchoolProfile): void {
  localStorage.setItem(STORAGE_SCHOOL_KEY, JSON.stringify(profile));
}

async function fetchGasGet(gasUrl: string): Promise<EkokuDataset> {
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
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Ralat daripada Google Apps Script')) {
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

async function fetchGasPost<T = Record<string, unknown>>(
  gasUrl: string,
  payload: unknown
): Promise<{ status: string; message?: string } & T> {
  try {
    const proxyRes = await fetch('/api/gas-proxy', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: gasUrl, payload }),
    });
    if (proxyRes.ok) {
      const contentType = proxyRes.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await proxyRes.json();
        if (json.status === 'error') {
          throw new Error(json.message || 'Tindakan GAS gagal');
        }
        return json;
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message !== 'Failed to fetch') {
      if (!err.message.includes('JSON')) throw err;
    }
  }

  let directRes: Response;
  try {
    directRes = await fetch(gasUrl, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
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
  try {
    const directJson = JSON.parse(rawText);
    if (directJson.status === 'error') {
      throw new Error(directJson.message || 'Tindakan GAS gagal');
    }
    return directJson;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Tindakan GAS')) {
      throw err;
    }
    throw new Error('Respons daripada GAS bukan JSON yang sah. Sila deploy semula Web App.');
  }
}

export async function saveSchoolProfile(profile: SchoolProfile): Promise<SchoolProfile> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  const normalizedInput: SchoolProfile = {
    schoolName: String(profile.schoolName || '').trim(),
    schoolCode: String(profile.schoolCode || '').trim().toUpperCase(),
    schoolLogo: String(profile.schoolLogo || ''),
    ts25Logo: String(profile.ts25Logo || ''),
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
          schoolLogo: res.schoolProfile.schoolLogo || normalizedInput.schoolLogo,
          ts25Logo: res.schoolProfile.ts25Logo || normalizedInput.ts25Logo,
        }
      : normalizedInput;
    saveLocalSchoolProfile(saved);
    try {
      applyStaticAction('SAVE_SCHOOL_PROFILE', saved);
    } catch {
      // Ignore storage quota edge case
    }
    // Mirror ke pelayan tempatan supaya pautan Semakan Ibu Bapa tanpa parameter &gas= tetap memaparkan nama & logo sekolah
    try {
      await fetch('/api/ekoku', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SAVE_SCHOOL_PROFILE', data: saved }),
      });
    } catch {
      // Abaikan jika hos statik tanpa pelayan Express
    }
    return saved;
  }

  try {
    const res = await fetch('/api/ekoku', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
      throw new Error(`Ralat pelayan (${res.status})`);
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
  let staticProfile: Partial<SchoolProfile> | undefined;
  try {
    staticProfile = getStaticDataset().schoolProfile;
  } catch {
    staticProfile = undefined;
  }

  if (mode === 'gas' && gasUrl) {
    staticHostFallbackActive = false;
    const [data, localProfileRes] = await Promise.all([
      fetchGasGet(gasUrl),
      fetch('/api/ekoku', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      }).catch(() => null),
    ]);

    let serverMirrorProfile: Partial<SchoolProfile> | undefined;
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

    const schoolProfile = mergeSchoolProfiles(
      data.schoolProfile,
      serverMirrorProfile,
      localCacheProfile,
      staticProfile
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
      const mergedProfile = mergeSchoolProfiles(staticData.schoolProfile, localCacheProfile);
      saveLocalSchoolProfile(mergedProfile);
      return { ...staticData, schoolProfile: mergedProfile };
    }

    if (!res.ok) {
      throw new Error(`Ralat pelayan (${res.status})`);
    }
    staticHostFallbackActive = false;
    const json = (await res.json()) as EkokuDataset;
    const schoolProfile = mergeSchoolProfiles(
      json.schoolProfile,
      localCacheProfile,
      staticProfile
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
      const mergedProfile = mergeSchoolProfiles(staticData.schoolProfile, localCacheProfile);
      saveLocalSchoolProfile(mergedProfile);
      return { ...staticData, schoolProfile: mergedProfile };
    }
    throw err;
  }
}

export async function postEkokuAction<T = Record<string, unknown>>(
  action:
    | 'SUBMIT_REPORT'
    | 'VERIFY_REPORT'
    | 'ADD_TAKWIM'
    | 'UPDATE_TAKWIM_STATUS'
    | 'UPLOAD_CARTA'
    | 'SAVE_SILIBUS'
    | 'SAVE_MEMBER'
    | 'SAVE_MEMBERS_BATCH'
    | 'DELETE_STUDENT'
    | 'DELETE_MEMBER'
    | 'SAVE_ATTENDANCE'
    | 'SAVE_SCHOOL_PROFILE'
    | 'SAVE_UNIT'
    | 'SAVE_UNITS'
    | 'UPDATE_UNIT'
    | 'DELETE_UNIT'
    | 'CLEAR_UNITS'
    | 'SYNC_AND_CLEAN_DB'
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
      try {
        await fetch('/api/ekoku', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        // Ignore if static host
      }
    }
    return res;
  }

  if (staticHostFallbackActive) {
    const fallbackRes = applyStaticAction<T>(action, data);
    if (action === 'CLEAR_ALL_DATA' && !(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
      saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
    }
    return fallbackRes;
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
    staticHostFallbackActive = true;
    const fallbackRes = applyStaticAction<T>(action, data);
    if (action === 'CLEAR_ALL_DATA' && !(data as { keepSchoolProfile?: boolean } | undefined)?.keepSchoolProfile) {
      saveLocalSchoolProfile(DEFAULT_SCHOOL_PROFILE);
    }
    return fallbackRes;
  }
  if (!res.ok) {
    throw new Error(`Ralat pelayan (${res.status})`);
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
    const chunkSize = 250;
    let savedSoFar = 0;
    for (let i = 0; i < members.length; i += chunkSize) {
      const chunk = members.slice(i, i + chunkSize);
      try {
        await fetchGasPost(gasUrl, { action: 'SAVE_MEMBERS_BATCH', data: chunk });
      } catch (firstErr) {
        try {
          await new Promise((r) => setTimeout(r, 800));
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
    onProgress?.(members.length, members.length);
    return res;
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'SAVE_MEMBERS_BATCH', data: members }),
  });
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || (res.ok && !contentType.includes('application/json'))) {
    staticHostFallbackActive = true;
    const fallback = applyStaticAction('SAVE_MEMBERS_BATCH', members);
    onProgress?.(members.length, members.length);
    return fallback;
  }
  if (!res.ok) {
    throw new Error(`Ralat pelayan (${res.status})`);
  }
  const json = await res.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Import Excel gagal');
  }
  onProgress?.(members.length, members.length);
  return json;
}

export async function testGasConnection(url: string): Promise<EkokuDataset> {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://script.google.com/')) {
    throw new Error('URL mestilah bermula dengan https://script.google.com/');
  }
  return fetchGasGet(trimmed);
}
