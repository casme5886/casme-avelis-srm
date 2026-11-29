import Link from 'next/link';
import { MerkoLogo } from '@/components/brand/merko-logo';

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-porcelain">
      <header className="border-b border-ink/[0.06] bg-surface">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/">
            <MerkoLogo height={30} />
          </Link>
          <nav className="flex gap-4 text-[14px] text-ink/60">
            <Link href="/oferta" className="hover:text-rose">Oferta</Link>
            <Link href="/privacy" className="hover:text-rose">Maxfiylik</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-8">
        <article className="rounded-[28px] bg-surface px-6 py-8 text-[16px] leading-relaxed text-ink/80 sm:px-10 [&_h1]:mb-2 [&_h1]:text-[28px] [&_h1]:font-bold [&_h1]:text-ink [&_h2]:mb-2 [&_h2]:mt-7 [&_h2]:text-[19px] [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mb-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </article>
      </main>
    </div>
  );
}
