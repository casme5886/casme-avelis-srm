'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Loader2 } from 'lucide-react';
import { uploadCompanyLogoAction } from '@/lib/actions/admin';
import { useTranslation } from '@/lib/i18n/language-context';

/** Logotip: kvadratga bosib rasm tanlanadi va darhol yuklanadi. */
export function LogoUploadForm({ currentLogoUrl, companyName }: { currentLogoUrl: string | null; companyName?: string | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentLogoUrl);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const prev = preview;
    setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.set('logo', file);
    setBusy(true);
    try {
      await uploadCompanyLogoAction(fd);
      router.refresh();
    } catch (err) {
      setPreview(prev);
      setError(err instanceof Error ? err.message : t('upload_error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center py-2 text-center">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="group relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-[30px] border-2 border-dashed border-ink/15 bg-ink/[0.03]"
        aria-label={t('upload_logo_button')}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Logo" className="h-full w-full object-contain p-2" />
        ) : (
          <Camera size={30} className="text-warm-gray" />
        )}
        <span className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-rose text-white shadow">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
        </span>
      </button>
      {companyName && <p className="mt-3 text-[22px] font-bold text-ink">{companyName}</p>}
      <button type="button" onClick={() => ref.current?.click()} className="mt-1 text-[15px] font-semibold text-rose">
        {preview ? t('co_change_logo') : t('upload_logo_button')}
      </button>
      <p className="mt-1 text-[12px] text-warm-gray">{t('logo_hint')}</p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={onPick} className="hidden" />
    </div>
  );
}
