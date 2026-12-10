'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Check } from 'lucide-react';

/** Saqlash tugmasi chiqadigan sahifalar va ulardagi formaning id'si. */
const SAVE_PAGES: [RegExp, string][] = [
  [/^\/products\/[^/]+\/edit\/?$/, 'product-edit-form'],
  [/^\/products\/new\/?$/, 'product-create-form'],
];

/**
 * Telefonda tepadagi o'ng tugma: mahsulot yaratish/tahrirlash sahifasida
 * profil o'rniga ✓ «Saqlash» (sahifadagi formani yuboradi), boshqa joyda — profil.
 */
export function TopbarAccountOrSave({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const formId = SAVE_PAGES.find(([re]) => re.test(pathname))?.[1];
  if (!formId) return <>{children}</>;
  return (
    <button
      type="button"
      aria-label="Saqlash"
      disabled={busy}
      onClick={() => {
        const form = document.getElementById(formId) as HTMLFormElement | null;
        if (!form) return;
        setBusy(true);
        form.requestSubmit();
        setTimeout(() => setBusy(false), 2500);
      }}
      className="flex h-12 w-12 items-center justify-center rounded-full bg-rose text-white shadow-sm active:scale-95 disabled:opacity-60"
    >
      <Check size={26} strokeWidth={2.8} />
    </button>
  );
}
