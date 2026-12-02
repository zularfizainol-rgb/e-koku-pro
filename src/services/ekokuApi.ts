import { EkokuDataset, SchoolProfile } from '../types/ekoku';

const STORAGE_GAS_URL_KEY = 'ekoku_pro_gas_url';
const STORAGE_MODE_KEY = 'ekoku_pro_backend_mode';
const STORAGE_SCHOOL_KEY = 'ekoku_pro_school_profile';

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  schoolName: 'Sekolah Kebangsaan Taman Seri Ilmu (TS25)',
  schoolCode: 'BBA8201',
  schoolLogo: '',
  ts25Logo: '',
};

export type BackendMode = 'local' | 'gas';

export function getSavedGasUrl(): string {
  return localStorage.getItem(STORAGE_GAS_URL_KEY) || '';
}

export function saveGasUrl(url: string): void {
  localStorage.setItem(STORAGE_GAS_URL_KEY, url.trim());
}

export function getBackendMode(): BackendMode {
  const saved = localStorage.getItem(STORAGE_MODE_KEY);
  return saved === 'gas' && getSavedGasUrl() ? 'gas' : 'local';
}

export function setBackendMode(mode: BackendMode): void {
  localStorage.setItem(STORAGE_MODE_KEY, mode);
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
  // Try server proxy first (when Node server is running), then fall back to direct CORS fetch
  try {
    const proxyRes = await fetch(`/api/gas-proxy?url=${encodeURIComponent(gasUrl)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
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
    // Proxy unavailable (e.g. static hosting) -> try direct fetch
  }

  const directRes = await fetch(gasUrl, {
    method: 'GET',
    redirect: 'follow',
  });
  if (!directRes.ok) {
    throw new Error(`Ralat sambungan GAS (${directRes.status})`);
  }
  const directJson = await directRes.json();
  if (directJson.status === 'error') {
    throw new Error(directJson.message || 'Ralat daripada Google Apps Script');
  }
  return directJson as EkokuDataset;
}

async function fetchGasPost<T = Record<string, unknown>>(
  gasUrl: string,
  payload: unknown
): Promise<{ status: string; message?: string } & T> {
  try {
    const proxyRes = await fetch('/api/gas-proxy', {
      method: 'POST',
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
      // If proxy responded with an explicit GAS error, rethrow it
      if (!err.message.includes('JSON')) throw err;
    }
  }

  // Direct CORS POST to GAS (text/plain avoids preflight OPTIONS)
  const directRes = await fetch(gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  if (!directRes.ok) {
    throw new Error(`Ralat penghantaran GAS (${directRes.status})`);
  }
  const directJson = await directRes.json();
  if (directJson.status === 'error') {
    throw new Error(directJson.message || 'Tindakan GAS gagal');
  }
  return directJson;
}

export async function saveSchoolProfile(profile: SchoolProfile): Promise<SchoolProfile> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();

  if (mode === 'gas' && gasUrl) {
    const res = await fetchGasPost<{ schoolProfile?: SchoolProfile }>(gasUrl, {
      action: 'SAVE_SCHOOL_PROFILE',
      data: profile,
    });
    const saved: SchoolProfile = res.schoolProfile || profile;
    saveLocalSchoolProfile(saved);
    return saved;
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'SAVE_SCHOOL_PROFILE', data: profile }),
  });
  if (!res.ok) {
    throw new Error(`Ralat pelayan (${res.status})`);
  }
  const json = await res.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Gagal menyimpan profil sekolah.');
  }
  const saved: SchoolProfile = json.schoolProfile || profile;
  saveLocalSchoolProfile(saved);
  return saved;
}

export async function fetchEkokuData(): Promise<EkokuDataset> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();

  if (mode === 'gas' && gasUrl) {
    const [data, localProfileRes] = await Promise.all([
      fetchGasGet(gasUrl),
      fetch('/api/ekoku', { method: 'GET', headers: { Accept: 'application/json' } }).catch(
        () => null
      ),
    ]);

    let schoolProfile = data.schoolProfile || getLocalSchoolProfile();
    if (!data.schoolProfile && localProfileRes && localProfileRes.ok) {
      try {
        const localJson = await localProfileRes.json();
        if (localJson.schoolProfile) {
          schoolProfile = localJson.schoolProfile;
        }
      } catch {
        // Fallback to localStorage
      }
    }
    saveLocalSchoolProfile(schoolProfile);
    return { ...data, schoolProfile };
  }

  const res = await fetch('/api/ekoku', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Ralat pelayan (${res.status})`);
  }
  const json = (await res.json()) as EkokuDataset;
  if (json.schoolProfile) {
    saveLocalSchoolProfile(json.schoolProfile);
  }
  return {
    ...json,
    schoolProfile: json.schoolProfile || getLocalSchoolProfile(),
  };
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
    | 'SAVE_SCHOOL_PROFILE',
  data: unknown
): Promise<{ status: string; message?: string } & T> {
  const mode = getBackendMode();
  const gasUrl = getSavedGasUrl();
  const payload = { action, data };

  if (mode === 'gas' && gasUrl) {
    return fetchGasPost<T>(gasUrl, payload);
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Ralat pelayan (${res.status})`);
  }
  const json = await res.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Tindakan gagal');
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
    const chunkSize = 40;
    for (let i = 0; i < members.length; i += chunkSize) {
      const chunk = members.slice(i, i + chunkSize);
      await fetchGasPost(gasUrl, { action: 'SAVE_MEMBERS_BATCH', data: chunk });
      onProgress?.(Math.min(i + chunk.length, members.length), members.length);
    }
    return {
      status: 'success',
      message: `${members.length} rekod murid berjaya dihantar ke Google Sheets.`,
    };
  }

  const res = await fetch('/api/ekoku', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'SAVE_MEMBERS_BATCH', data: members }),
  });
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
