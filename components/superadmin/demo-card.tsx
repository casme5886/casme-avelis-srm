'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn, RefreshCw, Sparkles } from 'lucide-react';
import { enterTenantAsSuperadminAction, rebuildDemoAction } from '@/lib/actions/superadmin';
import { useToast } from '@/lib/hooks/use-toast';
import { confirmDialog } from '@/components/ui/confirm-dialog';

/** Admin paneldagi "Demo SRM" kartasi — mijozlarga ko'rsatish uchun namunaviy do'kon. */
export function DemoCard({ demo }: { demo: { id: string; name: string; created_at: string } | null }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();

  function rebuild() {
    start(async () => {
      if (demo && !(await confirmDialog("Demo'dagi barcha o'zgarishlar o'chib, namunaviy ma'lumotlar qaytadan yaratiladi. Davom etasizmi?", { confirmText: 'Yangilash' })))
        return;
      showToast("Demo tayyorlanmoqda… (taxminan 30 soniya)");
      const r = await rebuildDemoAction();
      if (r.error) return showToast(r.error, 'error');
      showToast('Demo tayyor');
      router.refresh();
    });
  }

  function enter() {
    if (!demo) return;
    start(async () => {
      const r = await enterTenantAsSuperadminAction(demo.id);
      if (r.error) return showToast(r.error, 'error');
      window.location.href = '/dashboard';
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-[22px] bg-surface p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose/[0.12] text-rose">
        <Sparkles size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-semibold text-ink">Demo SRM</p>
        <p className="text-[14px] text-warm-gray">
          {demo
            ? "Mijozlarga ko'rsatish uchun namunaviy do'kon: mahsulotlar, qoldiq, mijozlar va 2 haftalik sotuvlar. Faqat siz kirasiz."
            : "Hali yaratilmagan. Mijozlarga Merko'ni ko'rsatish uchun namunaviy ma'lumotli do'kon yarating."}
        </p>
      </div>
      <div className="flex gap-2">
        {demo && (
          <button
            type="button"
            onClick={enter}
            disabled={pending}
            className="flex h-11 items-center gap-2 rounded-full bg-rose px-4 text-[15px] font-semibold text-white disabled:opacity-50"
          >
            <LogIn size={17} /> Demo&apos;ga kirish
          </button>
        )}
        <button
          type="button"
          onClick={rebuild}
          disabled={pending}
          className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[15px] font-semibold text-ink disabled:opacity-50"
        >
          <RefreshCw size={17} className={pending ? 'animate-spin' : ''} /> {demo ? 'Yangilash' : 'Demo yaratish'}
        </button>
      </div>
    </div>
  );
}
