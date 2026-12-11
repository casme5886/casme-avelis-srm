'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, Pencil, Plus, ShoppingBag } from 'lucide-react';
import { saveShopOrderSettingsAction, testBtsConnectionAction } from '@/lib/actions/shop-orders';
import { UZ_TAXIS } from '@/lib/shop-orders/taxi';
import { AUTO_POSTS, UZ_POSTS, UZ_REGIONS } from '@/lib/uz-regions';
import { useToast } from '@/lib/hooks/use-toast';

/** 8600123412341234 → «8600 1234 1234 1234» (yozayotganda). */
const fmtCard = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
const num = (v: string, max = 8) => Number(v.replace(/[^\d.]/g, '').slice(0, max)) || 0;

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

/** O'zbekistondagi taksilardan bir nechtasini tanlash; ro'yxatda yo'q bo'lsa — «Boshqa» bilan qo'shish. */
function TaxiPicker({ value, onChange, options = UZ_TAXIS, noun = 'Taksi' }: { value: string[]; onChange: (v: string[]) => void; options?: readonly string[]; noun?: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const extra = value.filter((v) => !options.includes(v));
  const toggle = (t: string) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  const pill = (on: boolean) => `flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${on ? 'bg-rose text-white' : 'bg-surface text-ink ring-1 ring-ink/10'}`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {[...options, ...extra].map((t) => (
          <button key={t} type="button" onClick={() => toggle(t)} className={pill(value.includes(t))} aria-pressed={value.includes(t)}>
            {value.includes(t) && <Check size={15} strokeWidth={3} />}
            {t}
          </button>
        ))}
        <button type="button" onClick={() => setAdding((v) => !v)} className={pill(false)}>
          <Plus size={15} strokeWidth={2.6} /> Boshqa
        </button>
      </div>
      {adding && (
        <div className="flex gap-2">
          <input className={input} placeholder={`${noun} nomi`} value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 40))} />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={() => {
              const t = draft.trim();
              if (t && !value.includes(t)) onChange([...value, t]);
              setDraft('');
              setAdding(false);
            }}
            className="h-14 shrink-0 rounded-2xl bg-rose px-5 text-[15px] font-semibold text-white disabled:opacity-40"
          >
            Qo&apos;shish
          </button>
        </div>
      )}
      {value.length === 0 && noun === 'Taksi' && <p className="px-1 text-[12px] text-warm-gray">Hech biri tanlanmagan — yetkazishda taksini o&apos;zingiz yozasiz.</p>}
    </div>
  );
}

/** 🛒 Telegram bot orqali buyurtma: karta, olib ketish/yetkazish va narxi. */
export function ShopOrdersForm({
  initial,
  available,
}: {
  initial: {
    enabled: boolean;
    card: string;
    cardName: string;
    pickup: boolean;
    delivery: boolean;
    payCash: boolean;
    payCard: boolean;
    fee: number;
    baseKm: number;
    perKm: number;
    maxKm: number;
    hasStoreGeo: boolean;
    storeGeo?: { lat: number; lng: number } | null;
    taxi: { card: string[]; cash: string[] };
    note: string;
    post: boolean;
    postServices: string[];
    postFee: number;
    postCod: boolean;
    postFromRegion: string;
    postFromDistrict: string;
    itemGrams: number;
    postManualDays: string;
    btsLogin: string;
    btsHasPassword: boolean;
    btsServer: string;
  };
  available: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [s, setS] = useState({ ...initial, card: fmtCard(initial.card), btsPassword: '' });
  const [btsTest, setBtsTest] = useState<{ busy?: boolean; msg?: string; ok?: boolean }>({});
  const [saving, setSaving] = useState(false);
  // Saqlangandan keyin yig'iladi; o'zgartirish — «Tahrirlash» orqali
  const [editing, setEditing] = useState(!initial.enabled);
  const [savedS, setSavedS] = useState(s);
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS((p) => ({ ...p, [k]: v }));

  async function save() {
    setSaving(true);
    const { hasStoreGeo: _g, storeGeo: _sg, btsHasPassword: _bp, ...payload } = s;
    void _bp;
    void _g;
    void _sg;
    const r = await saveShopOrderSettingsAction({ ...payload, itemGrams: Math.max(10, Math.round(payload.itemGrams || 150)) }).catch((e: Error) => ({ error: e.message }));
    setSaving(false);
    if ('error' in r) return showToast(r.error, 'error');
    showToast('Saqlandi', 'success');
    setS((p) => ({ ...p, btsPassword: '', btsHasPassword: p.btsLogin.trim() ? p.btsHasPassword || !!p.btsPassword : false }));
    setSavedS({ ...s, btsPassword: '' });
    setEditing(false);
    router.refresh();
  }

  const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} so'm`;
  const deliveryText = !s.delivery
    ? "O'chirilgan"
    : s.perKm > 0
      ? `${money(s.fee)} (${s.baseKm || 0} km gacha) + har km ${money(s.perKm)}${s.maxKm ? `, ${s.maxKm} km gacha` : ''}`
      : s.fee
        ? `${money(s.fee)}, hamma manzilga`
        : 'Taksi narxida';
  const summary: [string, string][] = !s.enabled
    ? [['Buyurtma qabul qilish', "O'chirilgan"]]
    : [
        ['Buyurtma qabul qilish', 'Yoqilgan ✓'],
        ["To'lov", [s.payCash && 'Naqd', s.payCard && `Karta${s.card ? ` · ${s.card.slice(0, 4)} •••• ${s.card.replace(/\D/g, '').slice(-4)}` : ''}`].filter(Boolean).join(', ') || '—'],
        ['Olish usuli', [s.pickup && 'Olib ketish', s.delivery && 'Yetkazib berish', s.post && 'Viloyatlarga pochta'].filter(Boolean).join(', ') || '—'],
        ['Yetkazish narxi', deliveryText],
        ...(s.delivery
          ? ([
              ['Taksi (karta)', s.taxi.card.join(', ') || '—'],
              ['Taksi (naqd)', s.taxi.cash.join(', ') || '—'],
            ] as [string, string][])
          : []),
        ...(s.post
          ? ([
              ['Pochtalar', s.postServices.join(', ') || '—'],
              ["Jo'natish joyi", s.postFromDistrict ? `${s.postFromRegion}, ${s.postFromDistrict}` : '—'],
              ["Mahsulot og'irligi", `~${s.itemGrams} g`],
              ['Pochtada naqd', s.postCod ? "Olganda to'laydi" : 'Faqat karta'],
            ] as [string, string][])
          : []),
      ];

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
          {!editing ? (
            <>
              <dl className="divide-y divide-ink/[0.06] rounded-2xl bg-ink/[0.03] px-4">
                {summary.map(([k, v]) => (
                  <div key={k} className="flex items-start justify-between gap-4 py-3">
                    <dt className="shrink-0 text-[14px] text-warm-gray">{k}</dt>
                    <dd className="min-w-0 text-right text-[15px] font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose/[0.08] text-[16px] font-semibold text-rose"
              >
                <Pencil size={17} /> Tahrirlash
              </button>
            </>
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
                  onChange={(e) => set('card', fmtCard(e.target.value))}
                />
                <input className={input} placeholder="Karta egasi (ixtiyoriy)" value={s.cardName} onChange={(e) => set('cardName', e.target.value)} />
              </div>
              )}

              <div className="divide-y divide-ink/[0.06]">
                <Toggle on={s.pickup} onChange={(v) => set('pickup', v)} label="Do'kondan olib ketish" />
                <Toggle on={s.delivery} onChange={(v) => set('delivery', v)} label="Yetkazib berish" />
                <Toggle on={s.post} onChange={(v) => set('post', v)} label="Viloyatlarga pochta orqali" hint="Mijoz viloyat va tumanni tanlaydi" />
              </div>

              {s.post && (
                <div className="space-y-3">
                  <p className="px-1 text-[13px] font-semibold text-warm-gray">Qaysi pochtalar bilan yuborasiz</p>
                  <div className="rounded-2xl bg-ink/[0.03] p-3">
                    <TaxiPicker value={s.postServices} onChange={(list) => set('postServices', list)} options={UZ_POSTS} noun="Pochta" />
                  </div>
                  <p className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-[13px] leading-snug text-warm-gray">
                    {AUTO_POSTS.join(', ')} narxi ularning kalkulyatori orqali avtomatik hisoblanadi va mijozga ko&apos;rsatiladi. Mijoz manzilida bo&apos;lmagan pochta
                    ro&apos;yxatda chiqmaydi.
                  </p>
                  <p className="px-1 pt-1 text-[13px] font-semibold text-warm-gray">Pochtaga qayerdan topshirasiz</p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      className={input}
                      value={s.postFromRegion}
                      onChange={(e) => setS((p) => ({ ...p, postFromRegion: e.target.value, postFromDistrict: '' }))}
                    >
                      <option value="">Viloyat</option>
                      {UZ_REGIONS.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <select className={input} value={s.postFromDistrict} disabled={!s.postFromRegion} onChange={(e) => set('postFromDistrict', e.target.value)}>
                      <option value="">Tuman / shahar</option>
                      {(UZ_REGIONS.find((r) => r.name === s.postFromRegion)?.districts ?? []).map((d) => (
                        <option key={d[1]} value={d[1]}>
                          {d[1]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="block space-y-1">
                    <span className="block px-1 text-[12px] text-warm-gray">Bitta mahsulotning o&apos;rtacha og&apos;irligi, gramm</span>
                    <input className={input} inputMode="numeric" placeholder="150" value={s.itemGrams ? String(s.itemGrams) : ''} onChange={(e) => set('itemGrams', num(e.target.value) || 0)} />
                  </label>
                  {s.postServices.some((p) => !(AUTO_POSTS as readonly string[]).includes(p)) && (
                    <label className="block space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">
                        {s.postServices.filter((p) => !(AUTO_POSTS as readonly string[]).includes(p)).join(', ')} narxi, so&apos;m (avtomatik hisoblanmaydi; 0 — mijoz pochtada to&apos;laydi)
                      </span>
                      <input className={input} inputMode="numeric" placeholder="0" value={s.postFee ? String(s.postFee) : ''} onChange={(e) => set('postFee', num(e.target.value))} />
                    </label>
                  )}
                  {s.postServices.includes('BTS Express') && (
                    <div className="space-y-2 rounded-2xl bg-ink/[0.03] p-3">
                      <p className="px-1 text-[13px] font-semibold text-ink">BTS Express API</p>
                      <p className="px-1 text-[12px] leading-snug text-warm-gray">
                        BTS bergan API login va parolni yozing — shunda BTS narxi ham avtomatik hisoblanadi. Parol shifrlangan holda saqlanadi.
                      </p>
                      <input className={input} placeholder="BTS API login" autoComplete="off" value={s.btsLogin} onChange={(e) => set('btsLogin', e.target.value)} />
                      <input
                        className={input}
                        type="password"
                        autoComplete="new-password"
                        placeholder={s.btsHasPassword ? 'Parol saqlangan — o\'zgartirish uchun yangisini yozing' : 'BTS API parol'}
                        value={s.btsPassword}
                        onChange={(e) => set('btsPassword', e.target.value)}
                      />
                      <input
                        className={input}
                        placeholder="Server (bo'sh — https://apitest.bts.uz:28345)"
                        autoComplete="off"
                        value={s.btsServer}
                        onChange={(e) => set('btsServer', e.target.value)}
                      />
                      <button
                        type="button"
                        disabled={btsTest.busy || !s.btsLogin.trim()}
                        onClick={async () => {
                          setBtsTest({ busy: true });
                          const r = await testBtsConnectionAction({ login: s.btsLogin, password: s.btsPassword, server: s.btsServer }).catch((e: Error) => ({ error: e.message }));
                          setBtsTest('error' in r ? { msg: r.error, ok: false } : { msg: 'Ulandi ✓ — BTS narxi avtomatik hisoblanadi (saqlashni unutmang)', ok: true });
                        }}
                        className="h-12 w-full rounded-2xl bg-rose/[0.08] text-[15px] font-semibold text-rose disabled:opacity-50"
                      >
                        {btsTest.busy ? 'Tekshirilmoqda…' : 'Ulanishni tekshirish'}
                      </button>
                      {btsTest.msg && <p className={`px-1 text-[13px] ${btsTest.ok ? 'text-sage' : 'text-danger'}`}>{btsTest.msg}</p>}
                    </div>
                  )}
                  {s.postServices.some((p) => !(AUTO_POSTS as readonly string[]).includes(p)) && (
                    <label className="block space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">
                        {s.postServices.filter((p) => !(AUTO_POSTS as readonly string[]).includes(p)).join(', ')} yetkazish muddati
                      </span>
                      <input className={input} placeholder="1–3 kun" value={s.postManualDays} onChange={(e) => set('postManualDays', e.target.value.slice(0, 30))} />
                    </label>
                  )}
                  <div className="divide-y divide-ink/[0.06]">
                    <Toggle
                      on={s.postCod}
                      onChange={(v) => set('postCod', v)}
                      label="Pochtada olganda to'lash"
                      hint="O'chiq bo'lsa, viloyatga faqat kartaga o'tkazma bilan buyurtma beriladi"
                    />
                  </div>
                </div>
              )}

              {s.delivery && (
                <div className="space-y-3">
                  <p className="px-1 text-[13px] font-semibold text-warm-gray">Yetkazish narxi — joylashuvga qarab</p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">Boshlang&apos;ich narx</span>
                      <input className={input} inputMode="numeric" placeholder="15 000" value={s.fee ? String(s.fee) : ''} onChange={(e) => set('fee', num(e.target.value))} />
                    </label>
                    <label className="space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">Shu narxga, km gacha</span>
                      <input className={input} inputMode="decimal" placeholder="3" value={s.baseKm ? String(s.baseKm) : ''} onChange={(e) => set('baseKm', num(e.target.value, 5))} />
                    </label>
                    <label className="space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">Har qo&apos;shimcha km</span>
                      <input className={input} inputMode="numeric" placeholder="2 000" value={s.perKm ? String(s.perKm) : ''} onChange={(e) => set('perKm', num(e.target.value))} />
                    </label>
                    <label className="space-y-1">
                      <span className="block px-1 text-[12px] text-warm-gray">Eng uzoq, km (0 — cheksiz)</span>
                      <input className={input} inputMode="decimal" placeholder="0" value={s.maxKm ? String(s.maxKm) : ''} onChange={(e) => set('maxKm', num(e.target.value, 5))} />
                    </label>
                  </div>
                  <p className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-[13px] leading-snug text-warm-gray">
                    {s.perKm > 0
                      ? `Masalan: ${s.baseKm || 0} km gacha — ${(s.fee || 0).toLocaleString('ru-RU')} so'm, 10 km — ${(Math.ceil(((s.fee || 0) + Math.max(0, 10 - (s.baseKm || 0)) * s.perKm) / 1000) * 1000).toLocaleString('ru-RU')} so'm. Masofa do'kondan mijoz tasdiqlagan joygacha taxminan hisoblanadi.`
                      : s.fee
                        ? `Hamma manzilga ${s.fee.toLocaleString('ru-RU')} so'm. Masofaga qarab o'zgarishi uchun «Har qo'shimcha km» narxini yozing.`
                        : "Narx yozilmasa, mijozga «taksi narxida» deb ko'rsatiladi — aniq narxni yetkazishga berishda kiritasiz."}
                  </p>
                  {!s.hasStoreGeo && (s.perKm > 0 || s.maxKm > 0) && (
                    <p className="rounded-2xl bg-amber/[0.12] px-4 py-3 text-[13px] leading-snug text-ink">
                      Masofani hisoblash uchun yuqorida do&apos;kon joylashuvini xaritada belgilang.
                    </p>
                  )}
                  <input className={input} placeholder="Izoh: masalan «Toshkent bo'ylab, 1 kunda»" value={s.note} onChange={(e) => set('note', e.target.value)} />

                  <p className="px-1 pt-2 text-[13px] font-semibold text-warm-gray">Qaysi taksi bilan yuborasiz</p>
                  {(
                    [
                      ['card', "Karta to'lovida"],
                      ['cash', 'Naqd to\'lovda (kuryer pulni oladi)'],
                    ] as const
                  ).map(([k, label]) => (
                    <div key={k} className="space-y-1.5 rounded-2xl bg-ink/[0.03] p-3">
                      <p className="px-1 text-[13px] font-semibold text-ink">{label}</p>
                      <TaxiPicker value={s.taxi[k]} onChange={(list) => set('taxi', { ...s.taxi, [k]: list })} />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <button type="button" disabled={saving} onClick={save} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-50">
            {saving ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
          {savedS.enabled && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setS(savedS);
                setEditing(false);
              }}
              className="h-12 w-full rounded-2xl bg-ink/[0.05] text-[15px] font-semibold text-ink/70"
            >
              Bekor qilish
            </button>
          )}
          </>
          )}

          <Link href="/orders/bot" className="flex items-center justify-between rounded-2xl bg-ink/[0.04] px-4 py-3.5 text-[15px] font-semibold text-ink">
            Bot buyurtmalari ro&apos;yxati
            <ChevronRight size={18} className="text-ink/30" />
          </Link>
        </>
      )}
    </div>
  );
}
