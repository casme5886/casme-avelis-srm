/**
 * Rasmni brauzerda (canvas orqali) siqadi — serverga yuborishdan oldin.
 * Maksimal o'lcham (masalan 1600px) va sifat (0.8) bilan qayta
 * kodlaydi. Bu ombor/server resurslarini tejaydi va yuklash tezligini
 * oshiradi.
 */
export async function compressImage(
  file: File,
  maxDimension = 1600,
  quality = 0.8
): Promise<File> {
  // SVG kabi formatlarni siqmaymiz (vector, sifat yo'qotilmaydi)
  if (file.type === 'image/svg+xml') return file;

  const imageBitmap = await createImageBitmap(file);

  let { width, height } = imageBitmap;
  if (width > maxDimension || height > maxDimension) {
    const scale = maxDimension / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;

  ctx.drawImage(imageBitmap, 0, 0, width, height);

  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob(resolve, file.type === 'image/png' ? 'image/png' : 'image/jpeg', quality)
  );

  if (!blob) return file;

  return new File([blob], file.name, { type: blob.type });
}
