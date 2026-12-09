'use client';

import { isStaleVersionError } from '@/components/version-watcher';

import { ImageDropzone, AddImageTile } from '@/components/products/image-picker-parts';
import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState, useCallback, useRef } from 'react';
import { Eye, RefreshCw, Star, Trash2 } from 'lucide-react';
import {
  uploadProductImageAction,
  deleteProductImageAction,
  reorderProductImagesAction,
  setCoverImageAction,
  replaceProductImageAction,
  updateImageAltTextAction,
} from '@/lib/actions/product-images';
import { processImageEnterprise } from '@/lib/utils/image-processing';
import { useTranslation } from '@/lib/i18n/language-context';
import { Badge } from '@/components/ui/badge';
import { ImageCropModal } from './image-crop-modal';
import { ImageZoomModal } from './image-zoom-modal';

type ProductImage = {
  id: string;
  is_cover: boolean;
  alt_text: string | null;
  blur_data_url: string | null;
  urls: { original: string; small: string | null; medium: string | null; large: string | null };
};

export function ProductImageGallery({
  productId,
  initialImages,
}: {
  productId: string;
  initialImages: ProductImage[];
}) {
  const { t } = useTranslation();
  const [images, setImages] = useState(initialImages);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Eski versiya (Merko yangilangan) bo'lsa — tushunarli xabar va sahifani yangilash */
  const [sheetImg, setSheetImg] = useState<string | null>(null);
  const [busyReplace, setBusyReplace] = useState(false);
  const replaceInput = useRef<HTMLInputElement>(null);

  async function handleReplace(imageId: string, file: File) {
    setError(null);
    setBusyReplace(true);
    try {
      const processed = await processImageEnterprise(file, `${Date.now()}`);
      const formData = new FormData();
      formData.set('original', processed.original);
      formData.set('thumbSmall', processed.thumbSmall);
      formData.set('thumbMedium', processed.thumbMedium);
      formData.set('thumbLarge', processed.thumbLarge);
      await replaceProductImageAction(imageId, formData, {
        contentHash: processed.contentHash,
        width: processed.width,
        height: processed.height,
        blurDataUrl: processed.blurDataUrl,
      });
      window.location.reload();
    } catch (e) {
      onFail(e, t('upload_error_short'));
      setBusyReplace(false);
    }
  }

  function onFail(e: unknown, fallback: string) {
    if (isStaleVersionError(e)) {
      setError(t('app_updated_reload'));
      setTimeout(() => window.location.reload(), 1200);
      return;
    }
    setError(e instanceof Error ? e.message : fallback);
  }
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [zoomImage, setZoomImage] = useState<{ src: string; alt: string } | null>(null);
  const [editingAltId, setEditingAltId] = useState<string | null>(null);

  const canAddMore = images.length < 10;

  /** Rasm yuklashning yakuniy bosqichi — crop'dan (yoki to'g'ridan-to'g'ri) kelgan faylni qayta ishlaydi va yuklaydi. */
  const processAndUpload = useCallback(
    async (file: File) => {
      setError(null);
      setIsUploading(true);
      try {
        const isSvg = file.type === 'image/svg+xml';
        const baseName = `${Date.now()}`;

        if (isSvg) {
          const formData = new FormData();
          formData.set('original', file);
          formData.set('thumbSmall', file);
          formData.set('thumbMedium', file);
          formData.set('thumbLarge', file);
          const uploaded = await uploadProductImageAction(productId, formData, {
            contentHash: await sha256(file),
            width: 0,
            height: 0,
            blurDataUrl: '',
          });
          setImages((prev) => [...prev, { ...uploaded, urls: { original: '', small: null, medium: null, large: null } }]);
        } else {
          const processed = await processImageEnterprise(file, baseName);
          const formData = new FormData();
          formData.set('original', processed.original);
          formData.set('thumbSmall', processed.thumbSmall);
          formData.set('thumbMedium', processed.thumbMedium);
          formData.set('thumbLarge', processed.thumbLarge);

          const uploaded = await uploadProductImageAction(productId, formData, {
            contentHash: processed.contentHash,
            width: processed.width,
            height: processed.height,
            blurDataUrl: processed.blurDataUrl,
          });

          setImages((prev) => [
            ...prev,
            { ...uploaded, urls: { original: '', small: null, medium: null, large: null } },
          ]);
        }
      } catch (e) {
        onFail(e, t('upload_error_short'));
      } finally {
        setIsUploading(false);
      }
    },
    [productId, t]
  );

  function handleFiles(files: FileList | File[]) {
    const fileArray = Array.from(files).slice(0, 10 - images.length);
    if (fileArray.length === 0) {
      setError(t('image_limit_reached'));
      return;
    }
    const [first, ...rest] = fileArray;
    if (first.type !== 'image/svg+xml') {
      setPendingCropFile(first);
    } else {
      processAndUpload(first);
    }
    rest.forEach((f) => processAndUpload(f));
  }

  async function handleDelete(imageId: string) {
    if (!await confirmDialog(t('delete_confirm_image'))) return;
    try {
      await deleteProductImageAction(imageId);
      setImages((prev) => prev.filter((i) => i.id !== imageId));
    } catch (e) {
      onFail(e, t('delete_error'));
    }
  }

  async function handleSetCover(imageId: string) {
    try {
      await setCoverImageAction(imageId);
      setImages((prev) => prev.map((i) => ({ ...i, is_cover: i.id === imageId })));
    } catch (e) {
      onFail(e, t('error_occurred'));
    }
  }

  async function handleAltTextSave(imageId: string, value: string) {
    try {
      await updateImageAltTextAction(imageId, value);
      setImages((prev) => prev.map((i) => (i.id === imageId ? { ...i, alt_text: value } : i)));
    } catch (e) {
      onFail(e, t('error_occurred'));
    } finally {
      setEditingAltId(null);
    }
  }

  function handleDragStart(imageId: string) {
    setDraggedId(imageId);
  }
  function handleDragOverImage(e: React.DragEvent, targetId: string) {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;
    setImages((prev) => {
      const from = prev.findIndex((i) => i.id === draggedId);
      const to = prev.findIndex((i) => i.id === targetId);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [removed] = next.splice(from, 1);
      next.splice(to, 0, removed);
      return next;
    });
  }
  async function handleDragEnd() {
    setDraggedId(null);
    try {
      await reorderProductImagesAction({ productId, orderedImageIds: images.map((i) => i.id) });
    } catch (e) {
      onFail(e, t('reorder_error'));
    }
  }

  return (
    <div className="space-y-4">
      {images.length === 0 && (
        <ImageDropzone cameraLabel={t('take_photo')} onFiles={(f) => handleFiles(f)} title={t('images_dropzone_cta')} hint={`${images.length}${t('image_count_hint')}`} />
      )}

      {isUploading && <p className="text-sm text-warm-gray">{t('processing_uploading')}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {images.map((img) => (
          <div
            key={img.id}
            draggable
            onDragStart={() => handleDragStart(img.id)}
            onDragOver={(e) => handleDragOverImage(e, img.id)}
            onDragEnd={handleDragEnd}
            className="group relative aspect-square cursor-move overflow-hidden rounded-2xl border border-ink/10 bg-white"
            style={
              img.blur_data_url
                ? { backgroundImage: `url(${img.blur_data_url})`, backgroundSize: 'cover' }
                : undefined
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img.urls.medium || img.urls.original}
              srcSet={
                img.urls.small && img.urls.medium && img.urls.large
                  ? `${img.urls.small} 150w, ${img.urls.medium} 500w, ${img.urls.large} 1200w`
                  : undefined
              }
              sizes="(max-width: 640px) 150px, (max-width: 1024px) 500px, 1200px"
              loading="lazy"
              decoding="async"
              alt={img.alt_text ?? ''}
              className="h-full w-full cursor-zoom-in object-cover"
              onClick={() => (window.matchMedia('(max-width: 639px)').matches ? setSheetImg(img.id) : setZoomImage({ src: img.urls.large || img.urls.original, alt: img.alt_text ?? '' }))}
            />

            {img.is_cover && (
              <Badge tone="accent" className="absolute left-1 top-1">
                {t('cover_badge')}
              </Badge>
            )}
            {!img.alt_text && (
              <Badge tone="warning" className="absolute right-1 top-1 hidden sm:inline-flex">
                {t('no_alt_badge')}
              </Badge>
            )}

            <div className="absolute inset-0 hidden flex-col justify-end gap-1 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 sm:flex">
              {editingAltId === img.id ? (
                <input
                  autoFocus
                  defaultValue={img.alt_text ?? ''}
                  onBlur={(e) => handleAltTextSave(img.id, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAltTextSave(img.id, e.currentTarget.value)}
                  placeholder={t('alt_text_placeholder')}
                  className="w-full rounded px-1 py-0.5 text-xs"
                />
              ) : (
                <button
                  onClick={() => setEditingAltId(img.id)}
                  className="truncate rounded bg-white/90 px-2 py-1 text-left text-xs hover:bg-white"
                >
                  {img.alt_text || t('add_alt_text')}
                </button>
              )}

              <div className="flex flex-wrap gap-1">
                {!img.is_cover && (
                  <button
                    onClick={() => handleSetCover(img.id)}
                    className="rounded bg-white/90 px-2 py-1 text-xs font-medium hover:bg-white"
                  >
                    {t('cover_badge')}
                  </button>
                )}
                <label className="cursor-pointer rounded bg-white/90 px-2 py-1 text-xs font-medium hover:bg-white">
                  {t('replace_button')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleReplace(img.id, file);
                    }}
                  />
                </label>
                <button
                  onClick={() => handleDelete(img.id)}
                  className="rounded bg-red-600/90 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  {t('delete_button')}
                </button>
              </div>
            </div>
          </div>
        ))}

        {images.length > 0 && canAddMore && (
          <AddImageTile onFiles={(f) => handleFiles(f)} label={t('images_dropzone_cta')} />
        )}
      </div>

      {/* Telefon: rasmga bosilganda amallar (Billz uslubi) — sichqoncha bo'lmagani uchun */}
      <input
        ref={replaceInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const id = sheetImg;
          e.target.value = '';
          setSheetImg(null);
          if (file && id) void handleReplace(id, file);
        }}
      />
      {busyReplace && <p className="mt-2 text-sm text-warm-gray">{t('uploading')}…</p>}
      {sheetImg && (() => {
        const img = images.find((i) => i.id === sheetImg);
        if (!img) return null;
        const items = [
          { key: 'view', label: t('np_img_view'), icon: <Eye size={22} className="text-rose" />, run: () => { setSheetImg(null); setZoomImage({ src: img.urls.large || img.urls.original, alt: img.alt_text ?? '' }); } },
          !img.is_cover ? { key: 'cover', label: t('np_img_make_cover'), icon: <Star size={22} className="text-rose" />, run: () => { setSheetImg(null); void handleSetCover(img.id); } } : null,
          { key: 'replace', label: t('replace_button'), icon: <RefreshCw size={22} className="text-rose" />, run: () => replaceInput.current?.click() },
          { key: 'delete', label: t('delete_button'), icon: <Trash2 size={22} className="text-danger" />, run: () => { setSheetImg(null); void handleDelete(img.id); } },
        ].filter(Boolean) as { key: string; label: string; icon: React.ReactNode; run: () => void }[];
        return (
          <div className="fixed inset-0 z-[90] flex items-end justify-center" role="dialog" aria-modal="true">
            <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setSheetImg(null)} aria-hidden="true" />
            <div className="relative w-full max-w-md space-y-3 rounded-t-[28px] bg-surface px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-6 shadow-2xl animate-slide-up">
              <p className="pb-2 text-center text-[22px] font-bold text-ink">{t('choose_action')}</p>
              {items.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={o.run}
                  className="flex w-full items-center gap-4 rounded-2xl bg-ink/[0.045] px-5 py-4 text-left text-[17px] font-medium text-ink active:bg-ink/[0.08]"
                >
                  <span className="flex w-6 justify-center">{o.icon}</span>
                  {o.label}
                </button>
              ))}
              <button type="button" onClick={() => setSheetImg(null)} className="mt-3 h-14 w-full rounded-2xl bg-ink/[0.045] text-[17px] font-medium text-ink/70">
                {t('close')}
              </button>
            </div>
          </div>
        );
      })()}

      {pendingCropFile && (
        <ImageCropModal
          file={pendingCropFile}
          onCancel={() => {
            processAndUpload(pendingCropFile);
            setPendingCropFile(null);
          }}
          onConfirm={(cropped) => {
            processAndUpload(cropped);
            setPendingCropFile(null);
          }}
        />
      )}

      {zoomImage && (
        <ImageZoomModal src={zoomImage.src} alt={zoomImage.alt} onClose={() => setZoomImage(null)} />
      )}
    </div>
  );
}

async function sha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
