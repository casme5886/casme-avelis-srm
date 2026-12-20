'use server';

import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { uploadToR2, deleteFromR2, getR2PublicUrl } from '@/lib/utils/r2-client';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const MAX_SIZE = 1.5 * 1024 * 1024;

// CDN CACHE STRATEGY: Supabase Storage CDN har bir faylni shu
// `cacheControl` (soniyalarda) bo'yicha keshlaydi. Rasm fayllari hech
// qachon o'z joyida o'zgartirilmaydi (har doim YANGI storage_path
// bilan yuklanadi — replaceProductImageAction ham eski faylni o'chirib,
// YANGI nom bilan yuklaydi) — shuning uchun UZOQ muddatli, immutable
// cache xavfsiz: eski fayl hech qachon "boshqa mazmun bilan qayta
// yozilmaydi", faqat butunlay o'chiriladi.
const CDN_CACHE_CONTROL = '31536000'; // 1 yil, immutable content

/**
 * Ro'yxat sahifalari (masalan /products) uchun — bir nechta mahsulotning
 * COVER rasmini BITTA so'rovda oladi (N+1 muammosining oldini oladi).
 * Faqat kichik (thumb_small) variant qaytariladi — ro'yxatda katta rasm
 * shart emas.
 */
/**
 * ⚡ Do'kondagi BARCHA mahsulotlarning muqova rasmlari — ID ro'yxatini kutmasdan.
 * Sahifa mahsulotlar ro'yxati bilan PARALLEL so'raydi (avval mahsulotlar kelgach, keyin rasmlar so'ralardi).
 */
export async function getAllCoverImagesAction() {
  await requireAuth();
  const supabase = await createClient();
  const map: Record<string, { url: string; altText: string | null }> = {};
  const PAGE = 1000;
  for (let from = 0; from < 50_000; from += PAGE) {
    const { data, error } = await supabase
      .from('product_images')
      .select('product_id, path_thumb_small, storage_path, alt_text')
      .eq('is_cover', true)
      .is('deleted_at', null)
      .order('product_id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      map[row.product_id] = { url: getR2PublicUrl(row.path_thumb_small || row.storage_path), altText: row.alt_text };
    }
    if (!data || data.length < PAGE) break;
  }
  return map;
}

export async function getCoverImagesForProductsAction(productIds: string[]) {
  await requireAuth();

  const parsed = z.array(z.string().uuid()).safeParse(productIds);
  if (!parsed.success) throw formatZodError(parsed.error);
  if (parsed.data.length === 0) return {};

  const supabase = await createClient();

  // Ko'p mahsulotda (yuzlab ID) bitta so'rov URL'i juda uzun bo'lib server rad etadi —
  // 100 tadan bo'lib so'raymiz.
  const ids = Array.from(new Set(parsed.data));
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
  const results = await Promise.all(
    chunks.map((c) =>
      supabase
        .from('product_images')
        .select('product_id, path_thumb_small, storage_path, alt_text')
        .in('product_id', c)
        .eq('is_cover', true)
        .is('deleted_at', null)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const data = results.flatMap((r) => r.data ?? []);

  const map: Record<string, { url: string; altText: string | null }> = {};

  for (const row of data) {
    const path = row.path_thumb_small || row.storage_path;
    map[row.product_id] = {
      url: getR2PublicUrl(path),
      altText: row.alt_text,
    };
  }

  return map;
}

// =====================================================================
// O'QISH
// =====================================================================
export async function listProductImagesAction(productId: string) {
  await requireAuth();

  const parsed = z.string().uuid().safeParse(productId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('product_images')
    .select('*')
    .eq('product_id', productId)
    .is('deleted_at', null)
    .order('display_order');

  if (error) throw new Error(error.message);

  // RESPONSIVE IMAGES: har bir variant uchun public URL — frontend
  // srcset/sizes shulardan quriladi (components/products ichida).
  return data.map((img) => ({
    ...img,
    urls: {
      original: getR2PublicUrl(img.storage_path),
      small: img.path_thumb_small ? getR2PublicUrl(img.path_thumb_small) : null,
      medium: img.path_thumb_medium ? getR2PublicUrl(img.path_thumb_medium) : null,
      large: img.path_thumb_large ? getR2PublicUrl(img.path_thumb_large) : null,
    },
  }));
}

// =====================================================================
// YUKLASH — endi 4 fayl (original+3 thumb) + metadata bittada
// =====================================================================
const uploadMetaSchema = z.object({
  contentHash: z.string().length(64),
  // SVG uchun width/height/blurDataUrl mavjud emas (vector, canvas orqali
  // qayta ishlanmaydi) — shuning uchun 0 va bo'sh qatorga ruxsat beriladi.
  width: z.number().int().min(0),
  height: z.number().int().min(0),
  blurDataUrl: z.string().default(''),
  altText: z.string().optional(),
});

export async function uploadProductImageAction(
  productId: string,
  formData: FormData,
  meta: z.infer<typeof uploadMetaSchema>
) {
  const user = await requireRole(['admin', 'menejer']);

  const parsedId = z.string().uuid().safeParse(productId);
  if (!parsedId.success) throw formatZodError(parsedId.error);

  const parsedMeta = uploadMetaSchema.safeParse(meta);
  if (!parsedMeta.success) throw formatZodError(parsedMeta.error);
  const m = parsedMeta.data;

  const original = formData.get('original') as File | null;
  const thumbSmall = formData.get('thumbSmall') as File | null;
  const thumbMedium = formData.get('thumbMedium') as File | null;
  const thumbLarge = formData.get('thumbLarge') as File | null;

  if (!original || !thumbSmall || !thumbMedium || !thumbLarge) {
    throw new Error('Barcha rasm variantlari (original + 3 thumbnail) yuborilishi shart');
  }
  for (const f of [original, thumbSmall, thumbMedium, thumbLarge]) {
    if (!ALLOWED_TYPES.includes(f.type)) {
      throw new Error('Ruxsat etilmagan format');
    }
  }
  if (original.size > MAX_SIZE) {
    throw new Error('Fayl hajmi 1.5MB dan oshmasligi kerak');
  }

  const supabase = await createClient();

  // DUPLICATE IMAGE TEKSHIRUVI — bir xil content_hash bilan mavjud
  // rasm bormi (unique index ham bor, lekin bu yerda ANIQ, tushunarli
  // xato xabari berish uchun oldindan tekshiramiz).
  const { data: existing } = await supabase
    .from('product_images')
    .select('id')
    .eq('product_id', productId)
    .eq('content_hash', m.contentHash)
    .is('deleted_at', null)
    .maybeSingle();

  if (existing) {
    throw new Error('Bu rasm allaqachon yuklangan (duplicate)');
  }

  const { count } = await supabase
    .from('product_images')
    .select('*', { count: 'exact', head: true })
    .eq('product_id', productId)
    .is('deleted_at', null);

  if ((count ?? 0) >= 10) {
    throw new Error('Bu mahsulot uchun rasm limiti (10 ta) to\'lgan');
  }

  const baseId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const prefix = `products/${productId}/${baseId}`;

  const variants = [
    { path: `${prefix}.webp`, file: original },
    { path: `${prefix}-sm.webp`, file: thumbSmall },
    { path: `${prefix}-md.webp`, file: thumbMedium },
    { path: `${prefix}-lg.webp`, file: thumbLarge },
  ];

  const uploads = await Promise.all(
    variants.map(async (v) => ({
      path: v.path,
      error: (await uploadToR2(v.path, v.file, { contentType: v.file.type || 'image/webp', cacheControl: CDN_CACHE_CONTROL })).error,
    }))
  );

  const uploadError = uploads.find((u) => u.error)?.error;
  if (uploadError) {
    // Compensating action — muvaffaqiyatli yuklangan variantlarni tozalash
    await deleteFromR2(uploads.filter((u) => !u.error).map((u) => u.path));
    throw new Error(uploadError);
  }

  const isFirstImage = (count ?? 0) === 0;

  const { data: image, error: insertError } = await supabase
    .from('product_images')
    .insert({
      product_id: productId,
      storage_path: `${prefix}.webp`,
      path_thumb_small: `${prefix}-sm.webp`,
      path_thumb_medium: `${prefix}-md.webp`,
      path_thumb_large: `${prefix}-lg.webp`,
      is_cover: isFirstImage,
      display_order: count ?? 0,
      alt_text: m.altText ?? null,
      blur_data_url: m.blurDataUrl,
      content_hash: m.contentHash,
      original_format: original.type,
      file_size_bytes: original.size,
      width: m.width,
      height: m.height,
      created_by: user.id,
    })
    .select()
    .single();

  if (insertError) {
    await deleteFromR2(uploads.map((u) => u.path));
    if (insertError.code === '23505') {
      throw new Error('Bu rasm allaqachon yuklangan (duplicate)');
    }
    throw new Error(insertError.message);
  }

  await supabase.from('audit_logs').insert({
    table_name: 'product_images',
    record_id: image.id,
    action: 'insert',
    new_data: { product_id: productId, storage_path: image.storage_path },
    user_id: user.id,
  });

  revalidatePath(`/products/${productId}/edit`);
  return image;
}

// =====================================================================
// ALT TEXT YANGILASH
// =====================================================================
export async function updateImageAltTextAction(imageId: string, altText: string) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = z.object({
    imageId: z.string().uuid(),
    altText: z.string().max(200),
  }).safeParse({ imageId, altText });
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from('product_images')
    .update({ alt_text: parsed.data.altText })
    .eq('id', imageId);

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'product_images',
    record_id: imageId,
    action: 'update_alt_text',
    new_data: { alt_text: parsed.data.altText },
    user_id: user.id,
  });
}

// =====================================================================
// O'CHIRISH (soft delete + Storage cleanup queue — DB trigger orqali
// avtomatik, bu action faqat metadata'ni soft-delete qiladi)
// =====================================================================
export async function deleteProductImageAction(imageId: string) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(imageId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data: image, error: fetchError } = await supabase
    .from('product_images')
    .select('product_id, is_cover')
    .eq('id', imageId)
    .single();

  if (fetchError || !image) throw new Error('Rasm topilmadi');

  const { error } = await supabase
    .from('product_images')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', imageId);

  if (error) throw new Error(error.message);
  // ⚠️ Storage'dagi haqiqiy fayl BU YERDA o'chirilmaydi — 016-patchdagi
  // `trg_queue_image_cleanup` trigger uni `storage_cleanup_queue`ga
  // avtomatik qo'shadi, keyinroq (cron/Edge Function) tozalanadi.

  if (image.is_cover) {
    const { data: nextImage } = await supabase
      .from('product_images')
      .select('id')
      .eq('product_id', image.product_id)
      .is('deleted_at', null)
      .order('display_order')
      .limit(1)
      .maybeSingle();

    if (nextImage) {
      await supabase.rpc('set_cover_product_image', {
        p_image_id: nextImage.id,
        p_changed_by: user.id,
      });
    }
  }

  await supabase.from('audit_logs').insert({
    table_name: 'product_images',
    record_id: imageId,
    action: 'delete',
    new_data: null,
    user_id: user.id,
  });

  revalidatePath(`/products/${image.product_id}/edit`);
}

export async function replaceProductImageAction(
  imageId: string,
  formData: FormData,
  meta: z.infer<typeof uploadMetaSchema>
) {
  const supabase = await createClient();

  const { data: image, error } = await supabase
    .from('product_images')
    .select('product_id, is_cover')
    .eq('id', imageId)
    .single();

  if (error || !image) throw new Error('Rasm topilmadi');

  await deleteProductImageAction(imageId); // eskisini navbatga qo'shadi
  const newImage = await uploadProductImageAction(image.product_id, formData, meta);

  if (image.is_cover) {
    const user = await requireRole(['admin', 'menejer']);
    await supabase.rpc('set_cover_product_image', {
      p_image_id: newImage.id,
      p_changed_by: user.id,
    });
  }

  return newImage;
}

// =====================================================================
// TARTIB / COVER
// =====================================================================
const reorderSchema = z.object({
  productId: z.string().uuid(),
  orderedImageIds: z.array(z.string().uuid()).min(1),
});

export async function reorderProductImagesAction(input: z.input<typeof reorderSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = reorderSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  await Promise.all(
    d.orderedImageIds.map((imageId, index) =>
      supabase.from('product_images').update({ display_order: index }).eq('id', imageId)
    )
  );

  await supabase.from('audit_logs').insert({
    table_name: 'product_images',
    record_id: d.productId,
    action: 'reorder',
    new_data: { ordered_ids: d.orderedImageIds },
    user_id: user.id,
  });

  revalidatePath(`/products/${d.productId}/edit`);
}

export async function setCoverImageAction(imageId: string) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(imageId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data: image } = await supabase
    .from('product_images')
    .select('product_id')
    .eq('id', imageId)
    .single();

  const { error } = await supabase.rpc('set_cover_product_image', {
    p_image_id: imageId,
    p_changed_by: user.id,
  });

  if (error) throw new Error(error.message);

  if (image) revalidatePath(`/products/${image.product_id}/edit`);
}
