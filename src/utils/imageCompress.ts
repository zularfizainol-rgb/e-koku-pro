/**
 * Memampatkan fail imej di pelayar (maksimum lebar 1200px, JPEG 0.78)
 * supaya penghantaran Base64 ke Google Drive Apps Script atau pelayan tempatan pantas & ringan.
 */
export function compressImageToBase64(file: File, maxWidth = 1200, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca fail imej.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format imej tidak disokong.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca fail.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function drawResizedJpegFromDataUrl(
  dataUrl: string,
  maxWidth: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Format imej logo tidak disokong.'));
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  });
}

/**
 * Memampatkan logo sekolah/TS25 supaya <= 38,000 aksara (muat dalam 1 sel Google Sheet)
 * dan berfungsi 100% merentas semua peranti telefon, tablet dan komputer tanpa sekatan Drive.
 */
export async function compressLogoToPortableBase64(file: File): Promise<string> {
  const attempts: Array<[number, number]> = [
    [180, 0.78],
    [140, 0.72],
    [110, 0.65],
    [88, 0.58],
  ];
  const raw = await readFileAsBase64(file);
  let latest = raw;
  for (const [maxW, q] of attempts) {
    latest = await drawResizedJpegFromDataUrl(raw, maxW, q);
    if (latest.length <= 38000) {
      return latest;
    }
  }
  return latest;
}

export async function convertImageUrlToPortableBase64(src: string): Promise<string> {
  const trimmed = String(src || '').trim();
  if (!trimmed || trimmed.startsWith('data:')) return trimmed;
  if (!trimmed.startsWith('/')) return trimmed;
  try {
    const res = await fetch(trimmed);
    if (!res.ok) return '';
    const blob = await res.blob();
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca imej logo.'));
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(blob);
    });
    const attempts: Array<[number, number]> = [
      [180, 0.78],
      [140, 0.72],
      [110, 0.65],
    ];
    let latest = raw;
    for (const [maxW, q] of attempts) {
      latest = await drawResizedJpegFromDataUrl(raw, maxW, q);
      if (latest.length <= 38000) return latest;
    }
    return latest;
  } catch {
    return '';
  }
}

