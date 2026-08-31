import { S3Client, PutObjectCommand, DeleteObjectsCommand } from '@aws-sdk/client-s3';

// Cloudflare R2 — S3-compatible object storage. Mahsulot suratlari va
// kompaniya logotipi shu yerda saqlanadi (avvalgi Supabase Storage
// o'rniga — 2026-08-31'dagi ko'chirish).
//
// Kerakli environment variable'lar (.env.local / Vercel):
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
//   R2_BUCKET_NAME, R2_PUBLIC_URL (masalan https://srm-images.casme.uz)

let cachedClient: S3Client | null = null;

function getR2Client(): S3Client {
  if (cachedClient) return cachedClient;

  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('R2 environment variable\'lari to\'liq sozlanmagan (R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY)');
  }

  cachedClient = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return cachedClient;
}

function getBucketName(): string {
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) throw new Error('R2_BUCKET_NAME sozlanmagan');
  return bucket;
}

/**
 * Faylni R2 bucket'ga yuklaydi. `file` — Server Action FormData'dan
 * kelgan `File`/`Blob` obyekti bo'lishi mumkin.
 */
export async function uploadToR2(
  path: string,
  file: File | Blob,
  options: { contentType: string; cacheControl?: string }
): Promise<{ error: string | null }> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const body = Buffer.from(arrayBuffer);

    await getR2Client().send(
      new PutObjectCommand({
        Bucket: getBucketName(),
        Key: path,
        Body: body,
        ContentType: options.contentType,
        CacheControl: options.cacheControl
          ? `public, max-age=${options.cacheControl}, immutable`
          : undefined,
      })
    );

    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'R2 ga yuklashda xatolik' };
  }
}

/**
 * Bir yoki bir nechta faylni R2'dan o'chiradi (batch delete, S3 API).
 */
export async function deleteFromR2(paths: string[]): Promise<{ error: string | null }> {
  if (paths.length === 0) return { error: null };

  try {
    await getR2Client().send(
      new DeleteObjectsCommand({
        Bucket: getBucketName(),
        Delete: { Objects: paths.map((Key) => ({ Key })) },
      })
    );

    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'R2 dan o\'chirishda xatolik' };
  }
}

/**
 * Berilgan path uchun ochiq (public) URL qaytaradi — bucket'ga ulangan
 * custom domain (R2_PUBLIC_URL) orqali.
 */
export function getR2PublicUrl(path: string): string {
  const publicUrl = process.env.R2_PUBLIC_URL;
  if (!publicUrl) throw new Error('R2_PUBLIC_URL sozlanmagan');
  return `${publicUrl.replace(/\/$/, '')}/${path}`;
}
