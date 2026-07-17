import { TableSkeleton } from '@/components/ui/skeleton';

/**
 * ✅ SENIOR REVIEW FIX: avval app/ daraxtida bitta ham loading.tsx
 * yo'q edi — sahifalar orasida navigatsiyada hech qanday vizual
 * signal ko'rsatilmasdi. Next.js App Router bu faylni avtomatik,
 * `<Suspense>` chegarasi sifatida ishlatadi — Server Component
 * ma'lumot yuklayotganda darhol ko'rsatiladi.
 */
export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-48 animate-pulse rounded bg-ink/10" />
      <div className="rounded border border-ink/10 bg-white">
        <TableSkeleton rows={6} columns={5} />
      </div>
    </div>
  );
}
