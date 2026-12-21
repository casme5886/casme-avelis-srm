'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HelpCircle } from 'lucide-react';

/** Har sahifada «?» — Merko chatini shu sahifa bilan ochadi (AI qaysi sahifadan yozilganini biladi). */
export function TopbarHelpButton() {
  const path = usePathname() || '/';
  if (path.startsWith('/help') || path.startsWith('/pos')) return null;
  return (
    <Link
      href={`/help/support?from=${encodeURIComponent(path)}`}
      aria-label="Yordam: shu sahifa bo'yicha savol berish"
      title="Shu sahifa bo'yicha AI'dan so'rash"
      className="flex h-9 w-9 items-center justify-center rounded-full text-warm-gray transition-colors hover:bg-ink/5 hover:text-rose"
    >
      <HelpCircle size={20} />
    </Link>
  );
}
