'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import { saveShopOrderSettingsAction } from '@/lib/actions/shop-orders';
import { useToast } from '@/lib/hooks/use-toast';

const input =
  'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray/70 focus:ring-2 focus:ring-rose/30';

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="flex w-full items-center gap-3 py-3 text-left">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium text-ink">{label}</span>
        {hint && <span className="block text-[13px] leading-snug text-warm-gray">{hint}</span>}
      </span>
      <span className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? 'bg-rose' : 'bg-ink/15'}`}>
        <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-[2px]'}`} />
      </span>
    </button>
  );
}

/** 🛒 Telegram bot orqali buyurtma: karta, olib ketish/yetkazish va narxi. */
export function ShopOrdersForm({
  initial,
  available,
}: {
  initial: { enabled: boolean; card: string; cardName: string; pickup: boolean; delivery: boolean; payCash: boolean; payCard: boolean; fee: number; note: string };
  available: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [s, setS] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((p) => ({ ...p, [k]: v }));

  async function save() {
    setSaving(true);
    const r = await saveShopOrderSettingsAction(s).catch((e: Error) => ({ error: e.message }));
    setSaving(false);
    if ('error' in r) return showToast(r.error, 'error');
    showToast('Saqlandi', 'success');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose/[0.1] text-rose">
          <ShoppingBag size={22} />
        </span>
        <div className="min-w-0">
          <p className="text-[17px] font-bold text-ink">Bot orqali buyurtma</p>
          <p className="text-[14px] leading-snug text-warm-gray">
            Mijozlar Merko botidagi do&apos;koningiz sahifasidan savatga qo&apos;shib buyurtma beradi va naqd yoki kartaga o&apos;tkazib to&apos;laydi. Xodimlar saytda yoki botda tasdiqlaydi.
          </p>
        </div>
      </div>

      {!available ? (
        <p className="rounded-2xl bg-amber/[0.1] p-4 text-[14px] text-ink">«Onlayn buyurtmalar» Biznes va Pro tariflarida mavjud.</p>
      ) : (
        <>
          <div className="divide-y divide-ink/[0.06]">
            <Toggle on={s.enabled} onChange={(v) => set('enabled', v)} label="Buyurtma qabul qilish" hint="O'chirilsa, mijozlar faqat mahsulotlarni ko'radi" />
          </div>

          {s.enabled && (
            <>
              <div className="divide-y divide-ink/[0.06]">
                <Toggle on={s.payCash} onChange={(v) => set('payCash', v)} label="Naqd to'lov" hint="Topshirishda yoki kuryerga to'lanadi" />
                <Toggle on={s.payCard} onChange={(v) => set('payCard', v)} label="Kartaga o'tkazma" hint="Mijoz o'tkazib, chek suratini yuklaydi" />
              </div>
              {s.payCard && (
              <div className="space-y-2">
                <p className="px-1 text-[13px] font-semibold text-warm-gray">To&apos;lov kartasi</p>
                <input
                  className={`${input} font-data tracking-wider`}
                  inputMode="numeric"
                  placeholder="8600 0000 0000 0000"
                  value={s.card}
                  onChange={(e) => set('card', e.target.value.replace(/[^\d ]/g, '').slice(0, 19))}
                />
                <input className={input} placeholder="Karta egasi (ixtiyoriy)" value={s.cardName} onChange={(e) => set('cardName', e.target.value)} />
              </div>
              )}

              <div className="divide-y divide-ink/[0.06]">
                <Toggle on={s.pickup} onChange={(v) => set('pickup', v)} label="Do'kondan olib ketish" />
                <Toggle on={s.delivery} onChange={(v) => set('delivery', v)} label="Yetkazib berish" />
              </div>

              {s.delivery && (
                <div className="space-y-2">
                  <p className="px-1 text-[13px] font-semibold text-warm-gray">Taxminiy yetkazish narxi (so&apos;m, 0 — keyin aniqlanadi)</p>
                  <input
                    className={input}
                    inputMode="numeric"
                    value={s.fee ? String(s.fee) : ''}
                    placeholder="0"
                    onChange={(e) => set('fee', Number(e.target.value.replace(/\D/g, '').slice(0, 8)) || 0)}
                  />
                  <input className={input} placeholder="Izoh: masalan «Toshkent bo'ylab, 1 kunda»" value={s.note} onChange={(e) => set('note', e.target.value)} />
                </div>
              )}
            </>
          )}

          <button type="button" disabled={saving} onClick={save} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-50">
            {saving ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>

          <Link href="/orders/bot" className="flex items-center justify-between rounded-2xl bg-ink/[0.04] px-4 py-3.5 text-[15px] font-semibold text-ink">
            Bot buyurtmalari ro&apos;yxati
            <ChevronRight size={18} className="text-ink/30" />
          </Link>
        </>
      )}
    </div>
  );
}
