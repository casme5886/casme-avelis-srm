'use client';

import { useState } from 'react';
import { Check, Copy, Gift, Send } from 'lucide-react';

/** Sozlamalar → Obuna: do'stni taklif qilish havolasi. */
export function ReferralCard({ link, months }: { link: string; months: number }) {
  const [copied, setCopied] = useState(false);
  if (months <= 0) return null;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Do'koningiz uchun Merko — savdo, ombor va mijozlar bir joyda. Shu havola orqali ulaning:")}`;
  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#4745DB] to-[#6B69F0] p-5 text-white">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <Gift size={22} />
        </span>
        <div>
          <p className="text-[18px] font-bold">Do&apos;stingizni taklif qiling</p>
          <p className="mt-0.5 text-[14px] leading-snug text-white/85">
            Havolangiz orqali ulangan do&apos;kon birinchi to&apos;lovni qilganda <b>ikkalangizga {months} oy bepul</b> qo&apos;shiladi.
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white/12 p-1.5 pl-4">
        <span className="min-w-0 flex-1 truncate font-data text-[14px]">{link.replace(/^https?:\/\//, '')}</span>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard?.writeText(link).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
          }
          className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-[14px] font-semibold text-[#4745DB]"
        >
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Nusxa olindi' : 'Nusxa'}
        </button>
        <a href={share} target="_blank" rel="noreferrer" className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20" aria-label="share">
          <Send size={16} />
        </a>
      </div>
    </section>
  );
}
