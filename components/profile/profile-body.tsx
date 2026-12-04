'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, ChevronRight, KeyRound, Lock, Send, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { ChangePinForm } from '@/components/profile/change-pin-form';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import {
  deleteMyAccountAction,
  requestAccountDeletionAction,
  removeMyAvatarAction,
  updateMyNameAction,
  uploadMyAvatarAction,
} from '@/lib/actions/profile';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

export type MyProfile = {
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: string;
  isOwner: boolean;
  isSuperadmin: boolean;
};

const initials = (n: string) =>
  n
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Rasmni 512px kvadrat WEBP'ga keltiradi (yuklash yengil bo'lsin) */
async function toAvatar(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 512, 512);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Rasm o‘qilmadi'))), 'image/webp', 0.88));
}

const card = 'rounded-[28px] bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-6';
const row =
  'flex w-full items-center justify-between gap-3 rounded-2xl bg-ink/[0.04] px-5 py-4 text-left text-[16px] text-ink transition-colors hover:bg-ink/[0.07] disabled:opacity-50';

export function ProfileBody({ profile }: { profile: MyProfile }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const parts = profile.fullName.trim().split(/\s+/);
  const [first, setFirst] = useState(parts[0] ?? '');
  const [last, setLast] = useState(parts.slice(1).join(' '));
  const [avatar, setAvatar] = useState(profile.avatarUrl);
  const [modal, setModal] = useState<null | 'pin' | 'delete'>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const changed = [first.trim(), last.trim()].filter(Boolean).join(' ') !== profile.fullName.trim();
  const name = [first, last].filter(Boolean).join(' ') || profile.fullName;

  const saveName = () =>
    start(async () => {
      const r = await updateMyNameAction(first, last);
      if (r.error) return showToast(r.error, 'error');
      showToast('Ism saqlandi', 'success');
      router.refresh();
    });

  const pickPhoto = (f: File | undefined) => {
    if (!f) return;
    start(async () => {
      try {
        const blob = await toAvatar(f);
        const fd = new FormData();
        fd.append('file', new File([blob], 'avatar.webp', { type: 'image/webp' }));
        const r = await uploadMyAvatarAction(fd);
        if (r.error) return showToast(r.error, 'error');
        setAvatar(r.url ?? null);
        showToast('Profil rasmi yangilandi', 'success');
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Xatolik', 'error');
      }
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 animate-fade-in">
      <h1 className="font-display text-2xl font-semibold text-ink">{t('profile_title')}</h1>

      {/* Rasm */}
      <section className={`${card} flex flex-col items-center gap-4 py-8`}>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative h-36 w-36 overflow-hidden rounded-full bg-rose text-5xl font-semibold text-white"
          aria-label="Profil rasmini o'zgartirish"
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center">{initials(name)}</span>
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera size={28} />
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
        <div className="flex flex-col items-center gap-1">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={pending} className="text-[17px] font-medium text-rose disabled:opacity-50">
            {pending ? 'Yuklanmoqda…' : 'Profil rasmini o‘zgartirish'}
          </button>
          {avatar ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await removeMyAvatarAction();
                  if (r.error) return showToast(r.error, 'error');
                  setAvatar(null);
                })
              }
              className="text-[13px] text-warm-gray hover:text-danger"
            >
              Rasmni olib tashlash
            </button>
          ) : null}
        </div>
        <div className="text-center">
          <p className="text-[15px] font-semibold text-ink">{name}</p>
          <p className="text-[13px] text-warm-gray">
            {ROLE_KEY[profile.role] ? t(ROLE_KEY[profile.role]) : profile.role}
            {profile.phone ? ` · ${profile.phone}` : ''}
          </p>
        </div>
      </section>

      {/* Ism va familiya */}
      <section className={card}>
        <h2 className="mb-4 font-display text-[22px] font-semibold text-ink">Ism va familiya</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['Ism', first, setFirst],
            ['Familiya', last, setLast],
          ].map(([label, value, set]) => (
            <label key={label as string} className="block rounded-2xl bg-ink/[0.04] px-5 py-3 focus-within:ring-2 focus-within:ring-rose/40">
              <span className="block text-[13px] text-warm-gray">{label as string}</span>
              <input
                value={value as string}
                onChange={(e) => (set as (v: string) => void)(e.target.value)}
                className="w-full bg-transparent text-[17px] text-ink outline-none"
                autoComplete={label === 'Ism' ? 'given-name' : 'family-name'}
                enterKeyHint="done"
              />
            </label>
          ))}
        </div>
        {changed ? (
          <button type="button" onClick={saveName} disabled={pending || !first.trim()} className="mt-4 h-12 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-50">
            Saqlash
          </button>
        ) : null}
      </section>

      {/* Xavfsizlik */}
      <section className={card}>
        <h2 className="mb-4 font-display text-[22px] font-semibold text-ink">Xavfsizlik</h2>
        <div className="space-y-2">
          <button type="button" className={row} onClick={() => router.push('/profile/password')}>
            <span className="flex items-center gap-3">
              <Lock size={18} className="text-rose" /> Parolni o‘zgartirish
            </span>
            <ChevronRight size={20} className="text-rose" />
          </button>
          <button type="button" className={row} onClick={() => setModal('pin')}>
            <span className="flex items-center gap-3">
              <KeyRound size={18} className="text-rose" /> Kassa PIN kodini o‘zgartirish
            </span>
            <ChevronRight size={20} className="text-rose" />
          </button>
        </div>
      </section>

      {/* Telegram */}
      <section className={card}>
        <h2 className="mb-2 flex items-center gap-2 font-display text-[18px] font-semibold text-ink">
          <Send size={18} className="text-rose" /> {t('telegram_notifications')}
        </h2>
        <p className="text-sm text-warm-gray">
          {t('telegram_link_hint')} <code className="font-data">/start</code> {t('start_command_hint')}
        </p>
      </section>

      {/* Hisobni boshqarish */}
      <section className={card}>
        <h2 className="mb-4 font-display text-[22px] font-semibold text-ink">Hisobni boshqarish</h2>
        <button
          type="button"
          className={`${row} justify-center text-danger`}
          onClick={() => setModal('delete')}
          disabled={profile.isSuperadmin}
        >
          <span className="flex items-center gap-2 font-medium">
            <Trash2 size={18} /> Hisobni o‘chirish
          </span>
        </button>
        {profile.isOwner ? <p className="mt-2 text-[12px] text-warm-gray">Bosh administrator hisobini o‘chirish so‘rovi Merko jamoasiga yuboriladi.</p> : null}
      </section>

      <Modal isOpen={modal === 'pin'} onClose={() => setModal(null)} title="Kassa PIN kodi" size="sm">
        <ChangePinForm />
      </Modal>
      <DeleteModal open={modal === 'delete'} onClose={() => setModal(null)} isOwner={profile.isOwner} />
    </div>
  );
}

function DeleteModal({ open, onClose, isOwner }: { open: boolean; onClose: () => void; isOwner: boolean }) {
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const r = await deleteMyAccountAction(txt);
      if (r.error) return setErr(r.error);
      window.location.href = '/login';
    });
  return (
    <Modal isOpen={open} onClose={onClose} title="Hisobni o‘chirish" size="sm">
      {isOwner ? (
        sent ? (
          <div className="space-y-3 text-[15px] text-ink">
            <p>✅ So‘rovingiz Merko jamoasiga yuborildi. Tez orada siz bilan bog‘lanishadi.</p>
            <button type="button" onClick={onClose} className="h-12 w-full rounded-2xl bg-ink/[0.06] font-semibold text-ink">
              Yopish
            </button>
          </div>
        ) : (
          <div className="space-y-3 text-[15px] text-ink">
            <p>Siz biznesning bosh administratorisiz. Hisobingiz va biznes ma‘lumotlarini o‘chirish uchun so‘rov Merko jamoasiga yuboriladi.</p>
            <label className="block rounded-2xl bg-ink/[0.04] px-5 py-3">
              <span className="block text-[13px] text-warm-gray">Sabab (ixtiyoriy)</span>
              <textarea value={txt} onChange={(e) => setTxt(e.target.value)} rows={3} className="w-full resize-none bg-transparent text-[16px] text-ink outline-none" />
            </label>
            {err ? <p className="text-sm text-danger">{err}</p> : null}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={onClose} className="h-12 rounded-2xl bg-ink/[0.06] font-semibold text-ink">
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await requestAccountDeletionAction(txt);
                    if (r.error) return setErr(r.error);
                    setSent(true);
                  })
                }
                className="h-12 rounded-2xl bg-danger font-semibold text-white disabled:opacity-50"
              >
                {pending ? '…' : 'So‘rov yuborish'}
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3">
          <p className="text-[15px] text-ink">Hisobingiz o‘chiriladi va bu telefon raqami bilan boshqa kira olmaysiz. Sotuvlar va boshqa yozuvlar biznesda saqlanib qoladi.</p>
          <label className="block rounded-2xl bg-ink/[0.04] px-5 py-3">
            <span className="block text-[13px] text-warm-gray">Tasdiqlash uchun O‘CHIRISH deb yozing</span>
            <input value={txt} onChange={(e) => setTxt(e.target.value)} className="w-full bg-transparent text-[17px] text-ink outline-none" autoCapitalize="characters" />
          </label>
          {err ? <p className="text-sm text-danger">{err}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onClose} className="h-12 rounded-2xl bg-ink/[0.06] font-semibold text-ink">
              Bekor qilish
            </button>
            <button type="button" onClick={submit} disabled={pending || !/^o.?chirish$/i.test(txt.trim().replace(/[ʻʼ'‘’`]/g, "'"))} className="h-12 rounded-2xl bg-danger font-semibold text-white disabled:opacity-50">
              {pending ? '…' : 'O‘chirish'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
