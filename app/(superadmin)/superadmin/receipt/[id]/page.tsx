import { notFound } from 'next/navigation';
import { getPaymentReceiptAction } from '@/lib/actions/superadmin';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { PrintButton } from '@/components/superadmin/print-button';

export const dynamic = 'force-dynamic';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');

/** Obuna to'lovi uchun chek (chop etish yoki PDF sifatida saqlash). */
export default async function ReceiptPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const r = await getPaymentReceiptAction(params.id);
  if (!r) notFound();
  const p = r.payment;
  const gross = Number(p.amount) + Number(p.discount ?? 0);
  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <div className="rounded-[24px] bg-surface p-7 print:rounded-none print:p-0">
        <div className="flex items-center justify-between">
          <MerkoLogo height={28} />
          <span className="text-[13px] text-warm-gray">№ {String(p.receipt_no ?? '').padStart(5, '0')}</span>
        </div>
        <h1 className="mt-5 text-[22px] font-bold text-ink">To&apos;lov cheki</h1>
        <p className="text-[14px] text-warm-gray">{String(p.paid_at).split('-').reverse().join('.')}</p>
        <div className="my-5 border-t border-dashed border-ink/20" />
        <dl className="space-y-2 text-[15px]">
          {[
            ['Mijoz', r.tenant?.name],
            ['Manzil', r.tenant?.slug ? `${r.tenant.slug}.merko.uz` : '—'],
            ['Tarif', r.tenant?.plan_name],
            ["Mas'ul", [r.tenant?.contact_name, r.tenant?.contact_phone].filter(Boolean).join(', ') || '—'],
            ['Davr', `${p.months} oy`],
            ['Izoh', p.note || '—'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-warm-gray">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="my-5 border-t border-dashed border-ink/20" />
        {Number(p.discount) > 0 && (
          <>
            <div className="flex justify-between text-[15px] text-warm-gray">
              <span>Summa</span>
              <span>{fmt(gross)}</span>
            </div>
            <div className="flex justify-between text-[15px] text-warm-gray">
              <span>Chegirma {p.promo_code ? `(${p.promo_code})` : ''}</span>
              <span>−{fmt(Number(p.discount))}</span>
            </div>
          </>
        )}
        <div className="mt-1 flex justify-between text-[20px] font-bold text-ink">
          <span>Jami to&apos;langan</span>
          <span>{fmt(Number(p.amount))} so&apos;m</span>
        </div>
        <p className="mt-6 text-center text-[13px] text-warm-gray">Merko — savdo va ombor tizimi · merko.uz</p>
      </div>
    </div>
  );
}
