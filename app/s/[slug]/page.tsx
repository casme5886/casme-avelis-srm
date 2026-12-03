import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { type LucideIcon, Camera, Globe, MapPin, MessageCircle, Phone, PlayCircle, Send, ShoppingBag, Store, ThumbsUp, Link2, Music2 } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { STORE_PLATFORMS, type StoreLink } from '@/lib/store-page/platforms';

export const dynamic = 'force-dynamic';

type Data = { name: string; logo: string | null; bio: string | null; address: string | null; phone: string | null; links: StoreLink[] };

async function load(slug: string): Promise<Data | null> {
  if (!/^[a-z0-9-]{1,63}$/.test(slug)) return null;
  const admin = createAdminClient();
  const { data: tenant } = await admin.from('tenants').select('id, name, status, is_demo').eq('slug', slug).maybeSingle();
  if (!tenant || (tenant as any).status !== 'active' || slug === 'system') return null;
  const { data: cs } = await admin
    .from('company_settings')
    .select('company_name, company_logo_url, company_address, company_phone, store_bio, store_links')
    .eq('tenant_id', (tenant as any).id)
    .maybeSingle();
  const c = (cs ?? {}) as any;
  return {
    name: c.company_name || (tenant as any).name,
    logo: c.company_logo_url ?? null,
    bio: c.store_bio ?? null,
    address: c.company_address ?? null,
    phone: c.company_phone ?? null,
    links: Array.isArray(c.store_links) ? (c.store_links as StoreLink[]) : [],
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await load(slug);
  return { title: d?.name ?? 'Merko', description: d?.bio ?? undefined, robots: { index: false } };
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

export default async function StorePublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) notFound();

  const links = [...d.links];
  if (d.phone && !links.some((l) => l.platform === 'phone')) {
    const digits = d.phone.replace(/\D/g, '');
    if (digits.length >= 9) links.push({ platform: 'phone', url: `tel:+${digits}`, label: d.phone });
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#ECEBFF] via-[#F6F5FF] to-white px-5 pb-12 pt-14 text-slate-900">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_8px_30px_rgba(71,69,219,0.18)] ring-4 ring-white">
          {d.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.logo} alt={d.name} className="h-full w-full object-contain p-2" />
          ) : (
            <Store size={44} className="text-[#4745DB]" />
          )}
        </div>
        <h1 className="mt-5 text-[28px] font-bold tracking-tight">{d.name}</h1>
        {d.bio && <p className="mt-2 max-w-sm whitespace-pre-line text-[16px] leading-relaxed text-slate-600">{d.bio}</p>}

        <div className="mt-8 w-full space-y-3.5">
          {links.map((l, i) => {
            const Icon = ICON[l.platform] ?? Link2;
            const title = l.label || STORE_PLATFORMS.find((p) => p.id === l.platform)?.name || l.url;
            return (
              <a
                key={i}
                href={l.url}
                target={l.url.startsWith('tel:') ? undefined : '_blank'}
                rel="noopener noreferrer"
                className="relative flex h-16 w-full items-center justify-center rounded-full border border-[#4745DB]/15 bg-white px-16 text-[16px] font-semibold shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-transform active:scale-[0.98]"
              >
                <span className="absolute left-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#4745DB]/[0.08] text-[#4745DB]">
                  <Icon size={21} />
                </span>
                <span className="truncate">{title}</span>
              </a>
            );
          })}
          {links.length === 0 && <p className="text-[15px] text-slate-400">Havolalar hali qo&apos;shilmagan</p>}
        </div>

        {d.address && (
          <p className="mt-8 flex items-center gap-1.5 text-[14px] text-slate-500">
            <MapPin size={15} /> {d.address}
          </p>
        )}
        <a href="https://merko.uz" className="mt-10 text-[12px] text-slate-400">
          Merko
        </a>
      </div>
    </main>
  );
}
