'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Settings } from 'lucide-react';

/** Telefonda sozlamalar tugmasi faqat bosh sahifada (va Menyu'da — u yerda o'zining tugmasi bor). */
export function TopbarSettingsLink() {
  const pathname = usePathname();
  if (pathname !== '/dashboard' && pathname !== '/') return null;
  return (
    <Link
      href="/settings"
      aria-label="Sozlamalar"
      className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.06] text-rose sm:hidden"
    >
      <Settings size={24} />
    </Link>
  );
}
