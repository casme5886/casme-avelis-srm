'use client';

import { useState, useRef } from 'react';
import { cropImage, CROP_RATIOS, type CropRect } from '@/lib/utils/image-processing';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function ImageCropModal({
  file,
  onConfirm,
  onCancel,
}: {
  file: File;
  onConfirm: (cropped: File) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [ratioKey, setRatioKey] = useState<keyof typeof CROP_RATIOS>('square');
  const [previewUrl] = useState(() => URL.createObjectURL(file));
  const imgRef = useRef<HTMLImageElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  async function handleConfirm() {
    const img = imgRef.current;
    if (!img) return;

    setIsProcessing(true);
    const ratio = CROP_RATIOS[ratioKey].ratio;
    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;

    let cropW = naturalW;
    let cropH = naturalW / ratio;
    if (cropH > naturalH) {
      cropH = naturalH;
      cropW = naturalH * ratio;
    }

    const crop: CropRect = {
      x: Math.round((naturalW - cropW) / 2),
      y: Math.round((naturalH - cropH) / 2),
      width: Math.round(cropW),
      height: Math.round(cropH),
    };

    const cropped = await cropImage(file, crop);
    setIsProcessing(false);
    onConfirm(cropped);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded bg-white p-4">
        <p className="mb-3 font-medium">{t('crop_image_title')}</p>

        <div className="mb-3 flex gap-2">
          {Object.entries(CROP_RATIOS).map(([key, r]) => (
            <button
              key={key}
              onClick={() => setRatioKey(key as keyof typeof CROP_RATIOS)}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                ratioKey === key ? 'bg-rose text-white' : 'bg-ink/5 text-ink'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-center overflow-hidden rounded border border-ink/10 bg-ink/5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imgRef} src={previewUrl} alt={t('crop_image_title')} className="max-h-80 w-auto" />
        </div>
        <p className="mt-1 text-xs text-warm-gray">
          {t('crop_center_note').replace('{ratio}', CROP_RATIOS[ratioKey].label)}
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button size="sm" onClick={handleConfirm} disabled={isProcessing}>
            {isProcessing ? t('cropping') : t('crop_and_continue')}
          </Button>
        </div>
      </div>
    </div>
  );
}
