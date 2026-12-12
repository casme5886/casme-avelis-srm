/**
 * Enterprise darajadagi rasm qayta ishlash — barchasi CLIENT (brauzer)
 * tomonda, canvas orqali. Bu yondashuvning afzalligi: server/worker
 * infratuzilmasi shart emas; kamchiligi: brauzer resursidan foydalanadi
 * (katta rasmlar uchun sekinroq — shuning uchun asl fayl 1.5MB bilan
 * cheklangan).
 *
 * ⚠️ EXIF METADATA TOZALASH: canvas orqali qayta chizilgan (`drawImage`)
 * har qanday rasm AVTOMATIK ravishda EXIF'siz chiqadi — canvas EXIF
 * ma'lumotini o'qimaydi/saqlamaydi. Demak shu modulning o'zi allaqachon
 * EXIF tozalovchi (join location/camera data mijozga oshkor bo'lmaydi).
 */

export type ProcessedImage = {
  original: File;       // WebP'ga o'tkazilgan, siqilgan asosiy fayl
  thumbSmall: File;      // 150x150
  thumbMedium: File;     // 500x500
  thumbLarge: File;      // 1200x1200
  blurDataUrl: string;   // LQIP — 20x20 base64
  contentHash: string;   // SHA-256 (duplicate tekshiruvi uchun)
  width: number;
  height: number;
};

async function fileToBitmap(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

type Drawable = ImageBitmap | HTMLCanvasElement;

/** iPhone'da canvas xotirasi darhol bo'shatilmasa, kamera rasmidan keyin ilova xotira yetmay qayta ishga tushadi */
function freeCanvas(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

function canvasToWebPFile(
  bitmap: Drawable,
  maxDimension: number,
  quality: number,
  filename: string
): Promise<File> {
  let { width, height } = bitmap;
  if (width > maxDimension || height > maxDimension) {
    const scale = maxDimension / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  // iPhone Safari WebP'ga saqlay olmaydi (PNG qaytaradi — juda katta) —
  // u holda JPEG'ga o'tamiz.
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.type === 'image/webp') {
          freeCanvas(canvas);
          resolve(new File([blob], filename, { type: 'image/webp' }));
          return;
        }
        canvas.toBlob(
          (jpg) => {
            freeCanvas(canvas);
            resolve(new File([jpg!], filename.replace(/\.webp$/, '.jpg'), { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      },
      'image/webp',
      quality
    );
  });
}

/** Rasmni TO'G'RI burchakda (EXIF orientatsiyasi hisobga olinib) o'qiydi.
 * <img> elementi barcha brauzerlarda (iPhone Safari ham) orientatsiyani
 * to'g'ri qo'llaydi — createImageBitmap esa ba'zi Safari versiyalarida
 * rasmni yon/teskari qilib qo'yadi. */
async function decodeOriented(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Rasmni o\'qib bo\'lmadi'));
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Markazdan kvadrat (1:1) qilib kesadi — barcha mahsulot rasmlari bir xil o'lchamda. */
function squareCanvas(img: HTMLImageElement, max = 1600): HTMLCanvasElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const side = Math.min(w, h);
  const out = Math.min(side, max);
  const c = document.createElement('canvas');
  c.width = out;
  c.height = out;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
  return c;
}

async function computeContentHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function makeBlurDataUrl(bitmap: Drawable): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 20;
  canvas.height = Math.round((bitmap.height / bitmap.width) * 20) || 20;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = 'blur(2px)';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.4);
}

/**
 * To'liq enterprise pipeline: WebP konvertatsiya + 3 thumbnail + LQIP +
 * hash — bittada. SVG uchun ishlatilmaydi (vector, qayta ishlash
 * shart emas — chaqiruvchi tomonda alohida tekshiriladi).
 */
export async function processImageEnterprise(
  file: File,
  baseName: string
): Promise<ProcessedImage> {
  // `imageOrientation: 'from-image'` — EXIF orientation'ni hurmat qilib
  // to'g'ri burchakda dekodlaydi, keyin canvas'ga chizilganda orientatsiya
  // MA'LUMOTI (va boshqa barcha EXIF) butunlay yo'qoladi.
  const img = await decodeOriented(file);
  const bitmap = squareCanvas(img);
  img.src = '';

  // Ketma-ket: bir vaqtda 4 ta katta canvas iPhone xotirasini to'ldirib, ilovani qayta yuklatib yuborardi
  const original = await canvasToWebPFile(bitmap, 1600, 0.82, `${baseName}.webp`);
  const thumbLarge = await canvasToWebPFile(bitmap, 1200, 0.8, `${baseName}-lg.webp`);
  const thumbMedium = await canvasToWebPFile(bitmap, 500, 0.78, `${baseName}-md.webp`);
  const thumbSmall = await canvasToWebPFile(bitmap, 150, 0.75, `${baseName}-sm.webp`);
  const blurDataUrl = await makeBlurDataUrl(bitmap);
  const contentHash = await computeContentHash(file);
  const width = bitmap.width;
  const height = bitmap.height;
  freeCanvas(bitmap);

  return {
    original,
    thumbSmall,
    thumbMedium,
    thumbLarge,
    blurDataUrl,
    contentHash,
    width,
    height,
  };
}

/**
 * IMAGE CROPPING — 1:1, 4:5, 16:9. Foydalanuvchi tanlagan crop
 * to'rtburchagi (px, asl rasm koordinatalarida) asosida kesib, WebP
 * qilib qaytaradi.
 */
export type CropRect = { x: number; y: number; width: number; height: number };
export const CROP_RATIOS = {
  square: { label: '1:1 (Kvadrat)', ratio: 1 },
  portrait: { label: '4:5 (Vertikal)', ratio: 4 / 5 },
  wide: { label: '16:9 (Panorama)', ratio: 16 / 9 },
} as const;

export async function cropImage(file: File, crop: CropRect): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);

  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(
    bitmap,
    crop.x, crop.y, crop.width, crop.height,
    0, 0, crop.width, crop.height
  );

  const blob: Blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/webp', 0.85)
  );

  return new File([blob], file.name.replace(/\.\w+$/, '.webp'), { type: 'image/webp' });
}

/**
 * Telefon kamerasidan kelgan katta rasmni tanlangan zahoti kichraytiradi (eng uzun tomoni ≤ 2000px, JPEG).
 * Shunda «Yaratish» bosilganda xotira to'lib, iPhone sahifani qayta yuklatib yubormaydi.
 */
export async function shrinkPhoto(file: File, maxSide = 2000): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') return file;
  if (file.size < 900 * 1024) return file;
  const img = await decodeOriented(file);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.src = '';
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  freeCanvas(c);
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified });
}
