import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  type LucideIcon,
  Camera,
  ChevronRight,
  Clock,
  Globe,
  ImageOff,
  Link2,
  MapPin,
  MessageCircle,
  Music2,
  Phone,
  PlayCircle,
  Search,
  Send,
  ShoppingBag,
  Store,
  ThumbsUp,
} from 'lucide-react';
import { STORE_PLATFORMS } from '@/lib/store-page/platforms';
import { storeBySlug, storeCatalog } from '@/lib/store-page/public';
import { openNow } from '@/lib/store-page/schedule';
import { AddressRow } from '@/components/maps/open-in-maps';
import { BrandIcon } from '@/components/store/brand-icon';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await storeBySlug(slug);
  return { title: d?.name ?? 'Merko', description: d?.bio ?? undefined };
}

const ICON: Record<string, LucideIcon> = {
  telegram: Send,
  instagram: Camera,
  facebook: ThumbsUp,
  tiktok: Music2,
  youtube: PlayCircle,
  whatsapp: MessageCircle,
  phone: Phone,
  website: Globe,
  uzum: ShoppingBag,
  yandex: ShoppingBag,
  location: MapPin,
  other: Link2,
};
const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');
const PER_PAGE = 40;

export default async function StorePublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; n?: string; k?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const d = await storeBySlug(slug);
  if (!d) notFound();
  // O'chirilgan sahifa: oddiy havola ishlamaydi, faqat chekdagi QR (maxfiy kalit bilan).
  const { storeQrKey } = await import('@/lib/store-page/qr-key');
  const key = !d.pageEnabled ? storeQrKey(slug) : null;
  if (key && sp.k !== key) notFound();

  const q = (sp.q ?? '').slice(0, 60);
  const shown = Math.min(Math.max(Number(sp.n) || PER_PAGE, PER_PAGE), 400);
  const catalog = d.online ? await storeCatalog(d.tenantId, q, 0, shown) : null;
  const tel = d.phone && d.phone.replace(/\D/g, '').length >= 9 ? `tel:+${d.phone.replace(/\D/g, '')}` : null;
  const status = d.schedule ? openNow(d.schedule) : null;
  const links = d.links.filter((l) => !(l.platform === 'phone' && tel));

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#ECEBFF] via-[#F6F5FF] to-white px-4 pb-12 pt-10 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex justify-end">
          <Link href="/s" className="flex items-center gap-1.5 rounded-full bg-white/80 px-4 py-2 text-[14px] font-semibold text-[#4745DB] shadow-sm">
            <Store size={16} /> Boshqa do&apos;konlar
          </Link>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_8px_30px_rgba(71,69,219,0.18)] ring-4 ring-white">
            {d.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.logo} alt={d.name} className="h-full w-full bg-white object-cover" />
            ) : (
              <Store size={44} className="text-[#4745DB]" />
            )}
          </div>
          <h1 className="mt-5 text-[28px] font-bold tracking-tight">{d.name}</h1>
          {d.bio && <p className="mt-2 max-w-sm whitespace-pre-line text-[16px] leading-relaxed text-slate-600">{d.bio}</p>}
        </div>

        {/* Ma'lumot: manzil, telefon, ish vaqti */}
        {(d.address || d.mapUrl || tel || d.hours) && (
          <div className="mx-auto mt-6 max-w-md space-y-2">
            {(d.address || d.lat != null) && (
              <AddressRow
                target={{ lat: d.lat, lng: d.lng, name: d.name, address: d.address }}
                className="rounded-2xl bg-white px-4 py-3 text-[15px] shadow-sm"
                iconClassName="text-[#4745DB]"
              />
            )}
            {tel && (
              <a href={tel} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-[15px] shadow-sm">
                <Phone size={19} className="shrink-0 text-[#4745DB]" />
                <span className="flex-1">{d.phone}</span>
              </a>
            )}
            {d.hours && (
              <div className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3 text-[15px] shadow-sm">
                <Clock size={19} className="mt-0.5 shrink-0 text-[#4745DB]" />
                <span className="flex-1">
                  {status && (
                    <span className={`block font-semibold ${status.open ? 'text-emerald-600' : 'text-red-600'}`}>
                      {status.open ? 'Ochiq' : 'Yopiq'} · {status.note}
                    </span>
                  )}
                  <span className="block">{d.hours}</span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Ijtimoiy tarmoqlar */}
        {links.length > 0 && (
          <div className="mx-auto mt-6 max-w-md space-y-3">
            {links.map((l, i) => {
              const title = l.label || STORE_PLATFORMS.find((p) => p.id === l.platform)?.name || l.url;
              return (
                <a
                  key={i}
                  href={l.url}
                  target={l.url.startsWith('tel:') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="relative flex h-14 w-full items-center justify-center rounded-full border border-[#4745DB]/15 bg-white px-16 text-[16px] font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.04)] active:scale-[0.98]"
                >
                  <span className="absolute left-2">
                    <BrandIcon platform={l.platform} size={40} />
                  </span>
                  <span className="truncate">{title}</span>
                </a>
              );
            })}
          </div>
        )}

        {/* Onlayn do'kon: mavjud mahsulotlar */}
        {catalog && (
          <section className="mt-10">
            <h2 className="mb-3 text-[22px] font-bold">Mahsulotlar</h2>
            <form className="relative mb-4">
              {key && <input type="hidden" name="k" value={key} />}
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search"
                name="q"
                defaultValue={q}
                placeholder="Mahsulot qidirish"
                className="h-12 w-full rounded-2xl bg-white pl-11 pr-4 text-[16px] shadow-sm outline-none"
              />
            </form>
            {catalog.products.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-slate-400 shadow-sm">Mahsulot topilmadi</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {catalog.products.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-[20px] bg-white shadow-sm">
                    <div className="aspect-square w-full bg-slate-100">
                      {p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-300">
                          <ImageOff size={26} />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 min-h-[2.5rem] text-[14px] font-medium leading-snug">{p.name}</p>
                      {p.price > 0 ? (
                        <p className="mt-1 text-[16px] font-bold text-[#4745DB]">{fmt(p.price)} so&apos;m</p>
                      ) : (
                        <p className="mt-1 text-[14px] font-semibold text-[#6B6B70]">Narxi do&apos;konda</p>
                      )}
                      {(p.offline || !(p.price > 0)) && <p className="mt-0.5 text-[12px] text-[#6B6B70]">🏪 Faqat do&apos;konda sotiladi</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {catalog.hasMore && (
              <Link
                href={`/s/${slug}?${new URLSearchParams({ ...(q ? { q } : {}), n: String(shown + PER_PAGE), ...(key ? { k: key } : {}) }).toString()}`}
                scroll={false}
                className="mt-4 flex h-12 w-full items-center justify-center rounded-2xl bg-white text-[16px] font-semibold text-[#4745DB] shadow-sm"
              >
                Yana ko&apos;rsatish
              </Link>
            )}
          </section>
        )}

        <div className="mt-10 text-center">
          <a href="https://merko.uz" className="text-[12px] text-slate-400">
            Merko
          </a>
        </div>
      </div>
    </main>
  );
}
