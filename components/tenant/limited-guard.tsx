'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';

// Qisman bloklangan biznesda yopiladigan sahifalar (sotuv va yangi qo'shish).
const BLOCKED = ['/pos', '/products/new', '/warehouse/receive', '/returns/new', '/customers/new', '/employees/new', '/import'];

/** Obuna muddati o'tib, imtiyozli davrda: ko'rish ochiq, sotuv va qo'shish yopiq. */
export function LimitedGuard({ limited, blockDate, children }: { limited: boolean; blockDate: string | null; children: React.ReactNode }) {
  const path = usePathname() ?? '';
  if (!limited) return <>{children}</>;
  const blocked = BLOCKED.some((p) => path === p || path.startsWith(p + '/'));
  const banner = (
    <Link href="/settings/subscription" className="mb-4 flex items-center gap-3 rounded-2xl bg-danger/[0.1] px-4 py-3 text-danger">
      <Lock size={20} className="shrink-0" />
      <span className="text-[15px] font-semibold leading-snug">
        Obuna muddati tugadi — hisob qisman bloklangan. Sotuv va yangi qo&apos;shish yopiq.
        {blockDate && <span className="font-normal"> {blockDate} dan keyin to&apos;liq bloklanadi.</span>}
      </span>
    </Link>
  );
  if (!blocked)
    return (
      <>
        {banner}
        {children}
      </>
    );
  return (
    <div className="mx-auto mt-10 max-w-md rounded-[28px] bg-surface p-8 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-danger/[0.1] text-danger">
        <Lock size={28} />
      </span>
      <h1 className="mt-4 text-[22px] font-bold text-ink">Bu bo&apos;lim vaqtincha yopiq</h1>
      <p className="mt-2 text-[15px] leading-snug text-warm-gray">
        Obuna muddati tugagani uchun sotuv va yangi ma&apos;lumot qo&apos;shish to&apos;xtatildi. Hisobotlar va ma&apos;lumotlarni ko&apos;rish mumkin.
        {blockDate && ` ${blockDate} dan keyin hisob to'liq bloklanadi.`}
      </p>
      <Link href="/settings/subscription" className="mt-6 flex h-14 items-center justify-center rounded-2xl bg-rose text-[17px] font-semibold text-white">
        Obunani uzaytirish
      </Link>
    </div>
  );
}
