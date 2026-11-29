'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useTranslation } from '@/lib/i18n/language-context';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { initialsOf } from '@/components/settings/ios-list';

/**
 * Telefonda profil belgisini bosganda tepadan tushadigan varaq (Billz uslubida):
 * katta avatar, ism, do'kon nomi, "Do'konni almashtirish", "Yordam kerakmi?", "Chiqish".
 */
export function AccountSheet({ fullName, storeName }: { fullName: string; storeName: string | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useFocusTrap(panelRef, open, close);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  async function logout() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const initials = initialsOf(fullName);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('profile')}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-rose text-[17px] font-semibold text-white"
      >
        {initials}
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60]">
            <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={close} aria-hidden="true" />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              className="absolute inset-x-0 top-0 rounded-b-[28px] bg-surface px-5 pb-6 shadow-xl animate-[slide-down_0.25s_cubic-bezier(0.16,1,0.3,1)]"
              style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}
            >
              <button
                type="button"
                onClick={close}
                aria-label={t('close')}
                className="absolute right-4 flex h-10 w-10 items-center justify-center rounded-full bg-ink/[0.06] text-ink/60"
                style={{ top: 'max(1rem, env(safe-area-inset-top))' }}
              >
                <X size={20} />
              </button>
              <div className="flex flex-col items-center">
                <span className="flex h-24 w-24 items-center justify-center rounded-full bg-rose text-[34px] font-semibold text-white">{initials}</span>
                <p className="mt-4 text-center text-[22px] font-bold text-ink">{fullName}</p>
                {storeName && <p className="mt-0.5 text-[16px] text-warm-gray">{storeName}</p>}
              </div>

              <div className="mt-6 space-y-3">
                <Link
                  href="/settings/store"
                  onClick={close}
                  className="flex h-14 items-center justify-center rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/80"
                >
                  {t('acc_switch_store')}
                </Link>
                <Link
                  href="/help"
                  onClick={close}
                  className="flex h-14 items-center justify-center rounded-full bg-ink/[0.06] text-[17px] font-semibold text-ink/80"
                >
                  {t('acc_need_help')}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="flex h-14 w-full items-center justify-center rounded-full bg-ink/[0.06] text-[17px] font-semibold text-danger"
                >
                  {t('acc_logout')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
