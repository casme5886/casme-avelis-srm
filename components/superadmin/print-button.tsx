'use client';

import { Printer } from 'lucide-react';

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="flex h-11 items-center gap-2 rounded-full bg-rose px-5 text-[15px] font-semibold text-white">
      <Printer size={18} /> Chop etish / PDF
    </button>
  );
}
