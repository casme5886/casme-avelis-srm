import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, Clock, Search, Store } from 'lucide-react';
import { onlineStores } from '@/lib/store-page/public';
import { storeQrKey } from '@/lib/store-page/qr-key';
import { matchesQuery } from '@/lib/search';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: "Merko do'konlari" };

/** Merko'ga a'zo, onlayn do'koni yoqilgan barcha do'konlar. */
export default async function StoresDirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const s = q.trim().toLowerCase();
  const stores = (await onlineStores()).filter((x) => !s || matchesQuery(s, x.name, x.address));

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#ECEBFF] via-[#F6F5FF] to-white px-4 pb-12 pt-10 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-[30px] font-bold tracking-tight">Merko do&apos;konlari</h1>
        <p className="mt-1 text-[15px] text-slate-500">Do&apos;konni tanlang — manzili, ish vaqti va mahsulotlari</p>
        <form className="relative mt-5">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="search" name="q" defaultValue={q} placeholder="Do'kon nomi yoki manzil" className="h-12 w-full rounded-2xl bg-white pl-11 pr-4 text-[16px] shadow-sm outline-none" />
        </form>
        <div className="mt-4 overflow-hidden rounded-[22px] bg-white shadow-sm">
          {stores.length === 0 && <p className="p-6 text-center text-slate-400">Do&apos;kon topilmadi</p>}
          {stores.map((st, i) => (
            <Link key={st.slug} href={`/s/${st.slug}?k=${storeQrKey(st.slug)}`} className={`flex items-center gap-3 px-4 py-3.5 active:bg-slate-50 ${i ? 'border-t border-slate-100' : ''}`}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#4745DB]/[0.08] text-[#4745DB]">
                {st.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={st.logo} alt="" className="h-full w-full bg-white object-cover" />
                ) : (
                  <Store size={24} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold">{st.name}</span>
                {st.address && <span className="block truncate text-[13px] text-slate-500">{st.address}</span>}
                {st.hours && (
                  <span className="flex items-center gap-1 truncate text-[13px] text-emerald-600">
                    <Clock size={12} /> {st.hours}
                  </span>
                )}
              </span>
              <ChevronRight size={20} className="shrink-0 text-slate-300" />
            </Link>
          ))}
        </div>
        <div className="mt-10 text-center">
          <a href="https://merko.uz" className="text-[12px] text-slate-400">
            Merko
          </a>
        </div>
      </div>
    </main>
  );
}
