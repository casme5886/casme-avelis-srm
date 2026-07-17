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

function canvasToWebPFile(
  bitmap: ImageBitmap,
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
  // EXIF ORIENTATION MASALASI: createImageBitmap({imageOrientation:
  // 'from-image'}) chaqirilgan bo'lsa, brauzer avtomatik to'g'rilaydi —
  // pastdagi processImageEnterprise() shuni ta'minlaydi.
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(new File([blob!], filename, { type: 'image/webp' })),
      'image/webp',
      quality
    );
  });
}

async function computeContentHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function makeBlurDataUrl(bitmap: ImageBitmap): Promise<string> {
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
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);

  const [original, thumbLarge, thumbMedium, thumbSmall, blurDataUrl, contentHash] =
    await Promise.all([
      canvasToWebPFile(bitmap, 1600, 0.82, `${baseName}.webp`),
      canvasToWebPFile(bitmap, 1200, 0.8, `${baseName}-lg.webp`),
      canvasToWebPFile(bitmap, 500, 0.78, `${baseName}-md.webp`),
      canvasToWebPFile(bitmap, 150, 0.75, `${baseName}-sm.webp`),
      makeBlurDataUrl(bitmap),
      computeContentHash(file),
    ]);

  return {
    original,
    thumbSmall,
    thumbMedium,
    thumbLarge,
    blurDataUrl,
    contentHash,
    width: bitmap.width,
    height: bitmap.height,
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
