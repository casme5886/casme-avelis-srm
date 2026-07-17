'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { uploadCompanyLogoAction } from '@/lib/actions/admin';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

export function LogoUploadForm({ currentLogoUrl }: { currentLogoUrl: string | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentLogoUrl);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setPreview(URL.createObjectURL(file));
    }
  }

  async function handleUpload() {
    setError(null);
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setError(t('file_not_selected'));
      return;
    }

    const formData = new FormData();
    formData.set('logo', file);

    setIsSubmitting(true);
    try {
      await uploadCompanyLogoAction(formData);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('upload_error'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded border border-ink/10 bg-white">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Logo" className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs text-warm-gray">{t('no_logo')}</span>
          )}
        </div>
        <div className="flex-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleFileChange}
            className="w-full text-sm"
          />
          <p className="mt-1 text-xs text-warm-gray">{t('logo_hint')}</p>
        </div>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <Button size="sm" variant="secondary" onClick={handleUpload} disabled={isSubmitting}>
        {isSubmitting ? t('uploading') : t('upload_logo_button')}
      </Button>
    </div>
  );
}
