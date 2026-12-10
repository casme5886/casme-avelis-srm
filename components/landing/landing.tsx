'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Onest } from 'next/font/google';
import {
  ScanLine,
  Boxes,
  Users,
  Send,
  BarChart3,
  FileSpreadsheet,
  Store,
  Shirt,
  Check,
  Minus,
  Phone,
  ChevronDown,
  Layers,
  Smartphone,
  Monitor,
  Apple,
  Download,
  Sparkles,
  Footprints,
  ShoppingBasket,
  Hammer,
  Watch,
  Sofa,
  Baby,
  Package,
  ArrowRight,
  X as XIcon,
  NotebookPen,
  Repeat,
  ShieldCheck,
  Headphones,
  Gift,
} from 'lucide-react';
import { submitLeadAction } from '@/lib/actions/leads';
import { PLANS, EXTRA_STORE_PRICE, TRIAL_LABEL, YEARLY_PAID_MONTHS } from '@/lib/tenant/plans';
import { formatPhoneOnInput } from '@/lib/phone';

const onest = Onest({ subsets: ['latin', 'cyrillic'], weight: ['400', '500', '600', '700', '800'], display: 'swap' });

const fmt = (n: number) => n.toLocaleString('ru-RU').replace(/ /g, ' ');

/* Palitra: siyoh #15153A · qog'oz #F6F6FB · Merko #4745DB · yalpiz #12B886 · lavanda #E9E8FB */

const FEATURES: { name: string; plans: [boolean, boolean, boolean] }[] = [
  { name: 'Kassa telefonda va kompyuterda', plans: [true, true, true] },
  { name: 'Ombor, qoldiq, kirim-chiqim', plans: [true, true, true] },
  { name: 'Mahsulot variantlari (rang, o\'lcham)', plans: [true, true, true] },
  { name: 'Excel\'dan mahsulot yuklash', plans: [true, true, true] },
  { name: 'Mijozlar, QR orqali qo\'shish', plans: [true, true, true] },
  { name: 'Telegramda chek va bonus', plans: [true, true, true] },
  { name: 'Bonus foizi', plans: [true, true, true] },
  { name: 'Sodiqlik kartalari, promo-kod', plans: [false, true, true] },
  { name: 'Sovg\'a kartalari', plans: [false, true, true] },
  { name: 'Onlayn buyurtmalar', plans: [false, true, true] },
  { name: 'Kunlik hisobot Telegramga', plans: [false, true, true] },
  { name: 'Buxgalteriya, xarajatlar', plans: [false, false, true] },
  { name: 'Fiskal (onlayn-NKM) ulanishi', plans: [false, false, true] },
  { name: 'Ustuvor yordam', plans: [false, false, true] },
];

const FAQ = [
  {
    q: 'Kompyuter yoki maxsus kassa apparati kerakmi?',
    a: "Yo'q. Merko oddiy telefonda, planshetda va kompyuterda brauzer orqali ishlaydi. Shtrix-kodni telefon kamerasi bilan o'qiysiz, USB skaner ham ulanadi.",
  },
  {
    q: "Mahsulotlarim ko'p — bittalab kiritamanmi?",
    a: "Yo'q. Excel faylingizni yuklaysiz, Merko ustunlarni o'zi taniydi va mahsulotlarni qoldig'i bilan birga kiritadi.",
  },
  {
    q: 'Mijozlarimga bonus qanday ishlaydi?',
    a: "Bonus foizini o'zingiz belgilaysiz. Mijoz @merko_bot'da bir marta ro'yxatdan o'tadi, kassada QR kodini ko'rsatadi — chek, bonus va sodiqlik kartasi Telegramiga keladi.",
  },
  {
    q: "Bir nechta do'konim bor, hammasini birga ko'ramanmi?",
    a: "Ha. Har do'kon va ombor alohida yuritiladi, hisobotlarni esa birga yoki alohida ko'rasiz. Tarifdagidan ko'p do'kon kerak bo'lsa, har biri oyiga " +
      fmt(EXTRA_STORE_PRICE) +
      " so'm.",
  },
  {
    q: "Ma'lumotlarim xavfsizmi?",
    a: "Har bir biznesning ma'lumoti boshqalardan ajratilgan, har kuni zaxira nusxa olinadi. Xodimlar faqat o'z roliga ruxsat berilgan bo'limlarni ko'radi.",
  },
  {
    q: "To'lov qanday qilinadi?",
    a: `Birinchi ${TRIAL_LABEL} bepul — Pro tarifi imkoniyatlari bilan. Keyin oylik yoki yillik to'laysiz — yillikda ${12 - YEARLY_PAID_MONTHS} oy bepul. Bank o'tkazmasi yoki karta orqali.`,
  },
];

function PhoneMock() {
  return (
    <div className="relative mx-auto w-[280px] sm:w-[300px]">
      <div className="rounded-[46px] bg-[#15153A] p-[10px] shadow-[0_40px_80px_-30px_rgba(21,21,58,0.55)]">
        <div className="overflow-hidden rounded-[37px] bg-[#F2F2F7]">
          <div className="flex items-center justify-between bg-white px-5 pb-3 pt-4">
            <span className="text-[15px] font-semibold text-[#15153A]">Savat</span>
            <span className="rounded-full bg-[#E9E8FB] px-2.5 py-1 text-[12px] font-semibold text-[#4745DB]">3 ta</span>
          </div>
          <div className="space-y-2 p-3">
            {[
              ['Retinol serum 30 ml', '1 × 140 000'],
              ['Krem SPF 50', '1 × 32 000'],
              ['Niqob (5 dona)', '2 × 7 000'],
            ].map(([n, p]) => (
              <div key={n} className="flex items-center gap-3 rounded-2xl bg-white p-3">
                <span className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-br from-[#E9E8FB] to-[#d6d4fb]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[#15153A]">{n}</p>
                  <p className="text-[12px] text-[#8A8AA3]">{p}</p>
                </div>
              </div>
            ))}
            <div className="rounded-2xl bg-white p-3">
              <div className="flex justify-between text-[13px] text-[#8A8AA3]">
                <span>Mijoz</span>
                <span className="font-medium text-[#15153A]">Dilnoza · QR</span>
              </div>
              <div className="mt-1.5 flex justify-between text-[16px] font-bold text-[#15153A]">
                <span>Jami</span>
                <span>186 000</span>
              </div>
            </div>
            <div className="flex h-12 items-center justify-center rounded-full bg-[#4745DB] text-[15px] font-semibold text-white">To&apos;lash</div>
          </div>
        </div>
      </div>

      {/* Bitta orkestrlangan lahza: chek mijozning Telegramiga "chiqib" keladi */}
      <div className="landing-receipt absolute -right-4 top-[46%] w-[230px] sm:-right-36">
        <div className="rounded-[20px] rounded-bl-[6px] bg-white p-3.5 text-[12px] leading-[1.45] text-[#15153A] shadow-[0_24px_50px_-20px_rgba(21,21,58,0.45)] ring-1 ring-[#15153A]/[0.06]">
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#229ED9]">
            <Send size={12} /> merko_bot
          </p>
          <p className="font-semibold">🧾 Chek №POS-000041</p>
          <p className="text-[#55557A]">Retinol serum · Krem SPF 50 · Niqob ×2</p>
          <p className="mt-1 font-bold">Jami: 186 000 so&apos;m</p>
          <p className="text-[#12B886]">➕ Bonus: +1 860 so&apos;m</p>
          <p className="mt-1 tracking-[2px] text-[#4745DB]">●●●●○○ <span className="tracking-normal text-[#55557A]">4/6 — sovg&apos;agacha 2 xarid</span></p>
        </div>
      </div>
    </div>
  );
}

function Receipt({
  plan,
  yearly,
  featured,
  index,
}: {
  plan: (typeof PLANS)[number];
  yearly: boolean;
  featured: boolean;
  index: number;
}) {
  const monthly = yearly ? Math.round((plan.price * YEARLY_PAID_MONTHS) / 12 / 1000) * 1000 : plan.price;
  return (
    <div className={`relative ${featured ? 'lg:-mt-6' : ''}`}>
      <div className="receipt-paper bg-white px-6 pb-10 pt-7 text-[#15153A] shadow-[0_30px_60px_-35px_rgba(21,21,58,0.5)]">
        <div className="flex items-baseline justify-between">
          <p className="text-[22px] font-extrabold">{plan.name}</p>
          {featured && <span className="rounded-full bg-[#4745DB] px-3 py-1 text-[12px] font-semibold text-white">Ko&apos;p tanlanadi</span>}
        </div>
        <p className="mt-1 text-[14px] text-[#6B6B8A]">
          {index === 0 ? "Bitta do'kon uchun" : index === 1 ? "O'sayotgan biznes uchun" : "Do'konlar tarmog'i uchun"}
        </p>

        <div className="my-5 border-t border-dashed border-[#15153A]/25" />

        <div className="space-y-1.5 text-[14px]">
          {[
            ["Do'konlar", String(plan.maxStores)],
            ['Kassalar', plan.maxTills ? String(plan.maxTills) : 'cheksiz'],
            ['Xodimlar', plan.maxUsers ? String(plan.maxUsers) : 'cheksiz'],
          ].map(([k, v]) => (
            <div key={k} className="flex items-end gap-2">
              <span>{k}</span>
              <span className="mb-[5px] flex-1 border-b border-dotted border-[#15153A]/30" />
              <span className="font-semibold tabular-nums">{v}</span>
            </div>
          ))}
        </div>

        <ul className="mt-5 space-y-2 text-[14px]">
          {FEATURES.map((f) => (
            <li key={f.name} className={`flex items-start gap-2 ${f.plans[index] ? '' : 'text-[#15153A]/35'}`}>
              {f.plans[index] ? (
                <Check size={16} className="mt-[2px] shrink-0 text-[#12B886]" strokeWidth={3} />
              ) : (
                <Minus size={16} className="mt-[2px] shrink-0" />
              )}
              <span>{f.name}</span>
            </li>
          ))}
        </ul>

        <div className="my-5 border-t border-dashed border-[#15153A]/25" />

        <div className="flex items-end justify-between">
          <span className="text-[15px] font-semibold">Jami</span>
          <span className="text-right">
            <span className="block text-[30px] font-extrabold leading-none tabular-nums">{fmt(monthly)}</span>
            <span className="text-[13px] text-[#6B6B8A]">so&apos;m / oy{yearly ? ', yillik to’lovda' : ''}</span>
          </span>
        </div>
        <a
          href="#ariza"
          onClick={() => window.dispatchEvent(new CustomEvent('merko-plan', { detail: plan.name }))}
          className={`mt-6 flex h-12 items-center justify-center rounded-full text-[16px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4745DB] ${
            featured ? 'bg-[#4745DB] text-white hover:bg-[#3a38c4]' : 'bg-[#E9E8FB] text-[#4745DB] hover:bg-[#dedcf9]'
          }`}
        >
          {TRIAL_LABEL} bepul sinash
        </a>
      </div>
    </div>
  );
}

function LeadForm() {
  const [plan, setPlan] = useState('Biznes');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    // Taklif havolasi: merko.uz/?ref=dokon — ariza bilan birga saqlanadi.
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (ref) localStorage.setItem('merko_ref', ref);
    } catch {}
  }, []);

  useEffect(() => {
    const on = (e: Event) => setPlan((e as CustomEvent<string>).detail);
    window.addEventListener('merko-plan', on);
    return () => window.removeEventListener('merko-plan', on);
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState('busy');
    setErr(null);
    const r = await submitLeadAction({
      name: String(fd.get('name') || ''),
      phone: String(fd.get('phone') || ''),
      business: String(fd.get('business') || ''),
      businessType: String(fd.get('type') || ''),
      stores: String(fd.get('stores') || ''),
      plan,
      website: String(fd.get('website') || ''),
      ref: (() => {
        try {
          return localStorage.getItem('merko_ref') || undefined;
        } catch {
          return undefined;
        }
      })(),
    });
    if (r.error) {
      setErr(r.error);
      setState('idle');
    } else setState('done');
  }

  const input =
    'h-[52px] w-full rounded-2xl border border-[#15153A]/10 bg-[#F6F6FB] px-4 text-[16px] text-[#15153A] outline-none placeholder:text-[#9A9AB3] focus:border-[#4745DB] focus:bg-white';

  if (state === 'done') {
    return (
      <div className="rounded-[28px] bg-white p-8 text-center text-[#15153A]">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#12B886]/15 text-[#12B886]">
          <Check size={32} strokeWidth={3} />
        </span>
        <p className="mt-4 text-[22px] font-bold">Ariza qabul qilindi</p>
        <p className="mt-2 text-[16px] text-[#55557A]">Bugun ish vaqtida qo&apos;ng&apos;iroq qilamiz va hisobingizni birga ochamiz.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-[28px] bg-white p-6 text-[#15153A] sm:p-8">
      <p className="text-[22px] font-bold">Bepul sinashni boshlang</p>
      <p className="pb-2 text-[15px] text-[#55557A]">Qo&apos;ng&apos;iroq qilib, hisobingizni ochamiz va mahsulotlaringizni yuklashga yordam beramiz.</p>
      <input name="name" required autoComplete="name" placeholder="Ismingiz" className={input} />
      <input name="phone" type="tel" required inputMode="tel" autoComplete="tel" onInput={formatPhoneOnInput} placeholder="+998 90 123 45 67" className={input} />
      <input name="business" placeholder="Do'kon nomi" className={input} />
      <div className="grid grid-cols-2 gap-3">
        <select name="type" defaultValue="" className={input}>
          <option value="" disabled>
            Faoliyat turi
          </option>
          {['Kosmetika', 'Kiyim va poyabzal', 'Oziq-ovqat', 'Telefon va aksessuar', "Qurilish mollari", "Bolalar mollari", 'Boshqa'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select name="stores" defaultValue="1" className={input}>
          {['1', '2–3', '4–10', '10+'].map((x) => (
            <option key={x} value={x}>
              {x} do&apos;kon
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2 pt-1">
        {PLANS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => setPlan(p.name)}
            aria-pressed={plan === p.name}
            className={`h-10 flex-1 rounded-full text-[14px] font-semibold transition ${
              plan === p.name ? 'bg-[#15153A] text-white' : 'bg-[#F6F6FB] text-[#55557A]'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {err && <p className="text-[14px] text-[#E03131]">{err}</p>}
      <button
        type="submit"
        disabled={state === 'busy'}
        className="mt-2 h-14 w-full rounded-full bg-[#4745DB] text-[17px] font-semibold text-white transition hover:bg-[#3a38c4] disabled:opacity-60"
      >
        {state === 'busy' ? 'Yuborilmoqda…' : 'Ariza qoldirish'}
      </button>
      <p className="text-center text-[12px] text-[#8A8AA3]">
        Ariza qoldirib, <Link href="/privacy" className="underline">maxfiylik siyosati</Link>ga rozilik bildirasiz.
      </p>
    </form>
  );
}

export function Landing({ supportPhone, supportTelegram }: { supportPhone: string; supportTelegram: string }) {
  const [yearly, setYearly] = useState(false);
  const tel = supportPhone.replace(/[^\d+]/g, '');
  const phonePretty = supportPhone.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');

  return (
    <div className={`${onest.className} landing min-h-screen bg-[#F6F6FB] text-[#15153A] antialiased`}>
      <style>{`
        .landing { -webkit-font-smoothing: antialiased; }
        .landing ::selection { background: #4745DB; color: white; }
        .receipt-paper {
          -webkit-mask: radial-gradient(10px 7px at 50% 100%, #0000 98%, #000) 50% / 20px 100% repeat-x;
                  mask: radial-gradient(10px 7px at 50% 100%, #0000 98%, #000) 50% / 20px 100% repeat-x;
          border-radius: 18px 18px 0 0;
        }
        @keyframes receipt-in {
          0% { opacity: 0; transform: translate(-40px, 30px) scale(.92); clip-path: inset(0 0 100% 0 round 20px); }
          60% { opacity: 1; }
          100% { opacity: 1; transform: none; clip-path: inset(0 0 0 0 round 20px); }
        }
        .landing-receipt { animation: receipt-in .9s cubic-bezier(.2,.8,.2,1) .7s both; }
        @media (prefers-reduced-motion: reduce) { .landing-receipt { animation: none; } }
        .landing a:focus-visible, .landing button:focus-visible, .landing summary:focus-visible { outline: 2px solid #4745DB; outline-offset: 3px; border-radius: 12px; }
      `}</style>

      {/* Sarlavha */}
      <header className="sticky top-0 z-40 border-b border-[#15153A]/[0.06] bg-[#F6F6FB]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2" aria-label="Merko">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/merko-mark.png" alt="" className="h-8 w-auto" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/merko-word.png" alt="Merko" className="h-6 w-auto" />
          </Link>
          <nav className="hidden items-center gap-7 text-[15px] text-[#55557A] md:flex">
            <a href="#nega" className="hover:text-[#15153A]">Nega Merko</a>
            <a href="#imkoniyatlar" className="hover:text-[#15153A]">Imkoniyatlar</a>
            <a href="#bot" className="hover:text-[#15153A]">Telegram bot</a>
            <a href="#ilovalar" className="hover:text-[#15153A]">Ilovalar</a>
            <a href="#tariflar" className="hover:text-[#15153A]">Tariflar</a>
            <a href="#savollar" className="hover:text-[#15153A]">Savollar</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/kirish" target="_blank" rel="noopener" className="flex h-10 items-center rounded-full px-3 text-[15px] font-medium text-[#15153A] hover:bg-[#15153A]/[0.05] sm:px-4">
              Kirish
            </Link>
            <a href="#ariza" className="flex h-10 items-center rounded-full bg-[#4745DB] px-5 text-[15px] font-semibold text-white hover:bg-[#3a38c4]">
              Bepul sinash
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div>
          <h1 className="text-[40px] font-extrabold leading-[1.04] tracking-[-0.03em] sm:text-[58px]">
            Do&apos;koningizni telefondan boshqaring. Qoldiq doim aniq.
          </h1>
          <p className="mt-6 max-w-[34rem] text-[18px] leading-[1.55] text-[#4A4A6A]">
            Merko bilan sotuvni telefondan qilasiz, qoldiqni real vaqtda ko&apos;rasiz, mijozlaringiz esa har xariddan keyin chek va bonusni
            Telegramda oladi.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#ariza" className="flex h-14 items-center rounded-full bg-[#4745DB] px-7 text-[17px] font-semibold text-white hover:bg-[#3a38c4]">
              {TRIAL_LABEL} bepul sinash
            </a>
            <a href={`tel:${tel}`} className="flex h-14 items-center gap-2 rounded-full bg-white px-6 text-[17px] font-semibold text-[#15153A] ring-1 ring-[#15153A]/10 hover:ring-[#15153A]/25">
              <Phone size={18} /> {phonePretty}
            </a>
          </div>
          <ul className="mt-7 grid max-w-[34rem] grid-cols-2 gap-x-6 gap-y-2.5 text-[15px] text-[#3A3A5C]">
            {[`${TRIAL_LABEL} bepul, Pro tarifida`, 'Karta talab qilinmaydi', "Bepul ko'chirib beramiz", "O'zbek tilida yordam"].map((x) => (
              <li key={x} className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#12B886] text-white">
                  <Check size={13} strokeWidth={3} />
                </span>
                {x}
              </li>
            ))}
          </ul>
        </div>
        <PhoneMock />
      </section>

      {/* Nega Merko: eski dasturdagi muammolar */}
      <section id="nega" className="scroll-mt-20 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <h2 className="max-w-[44rem] text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">
            Kassa dasturidagi muammolardan charchadingizmi?
          </h2>
          <p className="mt-4 max-w-[38rem] text-[17px] leading-[1.6] text-[#55557A]">
            Ko&apos;p do&apos;kon egalari bir xil muammoga duch keladi. Merko aynan shularni hal qilish uchun yaratilgan.
          </p>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {[
              ['Dasturda 20 ta, javonda 12 ta', "Merko'da qoldiq minusga tushmaydi. Har bir kirim, sotuv, qaytarish va brak — kim, qachon qilgani bilan yoziladi."],
              ['Sahifalar sekin ochiladi', "Telefonda ham tez: katalog, kassa va savdolar bir zumda. Internet uzilsa, sotuv yo'qolmaydi."],
              ['Yordam kutib qolasiz', "Telegram va telefon orqali o'zbek tilida javob beramiz. Savolingiz javobsiz qolmaydi."],
              ["O'tish qo'rqinchli", "Mahsulot, qoldiq va mijozlaringizni o'zimiz ko'chiramiz. Siz faqat sotishni davom ettirasiz."],
            ].map(([pain, fix]) => (
              <div key={pain} className="rounded-[28px] bg-[#F6F6FB] p-7">
                <p className="flex items-center gap-2.5 text-[17px] font-semibold text-[#B4232C]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B4232C]/10">
                    <XIcon size={16} strokeWidth={2.5} />
                  </span>
                  {pain}
                </p>
                <p className="mt-4 flex gap-2.5 text-[16px] leading-[1.6] text-[#15153A]">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#12B886] text-white">
                    <Check size={16} strokeWidth={3} />
                  </span>
                  <span>{fix}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sohalar */}
      <section className="mx-auto max-w-6xl px-5 pt-24">
        <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Merko istalgan do&apos;konga mos</h2>
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              [Sparkles, 'Kosmetika'],
              [Shirt, 'Kiyim'],
              [Footprints, 'Poyabzal'],
              [ShoppingBasket, 'Oziq-ovqat'],
              [Smartphone, 'Elektronika va aksessuar'],
              [Hammer, "Qurilish mollari"],
              [Baby, 'Bolalar mollari'],
              [Sofa, "Uy-ro'zg'or"],
            ] as const
          ).map(([Icon, label]) => (
            <div key={label} className="flex items-center gap-3 rounded-[22px] bg-white px-5 py-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E9E8FB] text-[#4745DB]">
                <Icon size={22} />
              </span>
              <span className="text-[16px] font-semibold leading-tight">{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Imkoniyatlar */}
      <section id="imkoniyatlar" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <h2 className="max-w-[40rem] text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">
          Kunlik ishning hammasi bir joyda, qog&apos;oz daftarsiz
        </h2>

        <div className="mt-12 grid gap-4 lg:grid-cols-6">
          <div className="rounded-[28px] bg-[#4745DB] p-8 text-white lg:col-span-4">
            <ScanLine size={30} />
            <p className="mt-6 text-[26px] font-bold leading-tight">Kassa — telefoningizda</p>
            <p className="mt-3 max-w-[30rem] text-[16px] leading-[1.6] text-white/80">
              Shtrix-kodni kamera bilan o&apos;qing, chegirma, qarz, aralash to&apos;lov va qaytarishni bir necha bosishda qiling. Smena ochish-yopish va
              kassadagi naqd pul hisobi o&apos;zi yuritiladi.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-[13px]">
              {['Naqd', 'Karta', 'Payme', 'Click', 'Qarzga', 'Aralash'].map((x) => (
                <span key={x} className="rounded-full bg-white/15 px-3 py-1.5">
                  {x}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-2">
            <Boxes size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Ombor va qoldiq</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              Kirim, ko&apos;chirish, inventarizatsiya. Kam qolgan va muddati o&apos;tayotgan mahsulotni oldindan ko&apos;rasiz.
            </p>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-2">
            <Layers size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Variantlar</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              10 rang × 6 o&apos;lcham — bitta mahsulot ichida. Har variantning o&apos;z shtrix-kodi, narxi va qoldig&apos;i.
            </p>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-2">
            <FileSpreadsheet size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Excel&apos;dan yuklash</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              Mavjud ro&apos;yxatingizni yuklang — ustunlarni Merko o&apos;zi taniydi, mahsulotlar qoldig&apos;i bilan tushadi.
            </p>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-2">
            <BarChart3 size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Foyda hisoboti</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              Har bir sotuvning tannarxi va sof foydasi. Kunlik natija kechqurun Telegramingizga keladi.
            </p>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-3">
            <Store size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Bir nechta do&apos;kon</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              Har do&apos;kon, ombor va kassa alohida. Egasi hammasini bitta ekrandan ko&apos;radi, sotuvchi esa faqat o&apos;z kassasini.
            </p>
          </div>
          <div className="rounded-[28px] bg-white p-8 lg:col-span-3">
            <Users size={28} className="text-[#4745DB]" />
            <p className="mt-6 text-[20px] font-bold">Xodimlar va ruxsatlar</p>
            <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">
              Admin, menejer, kassir, omborchi — har biri faqat o&apos;ziga kerakli bo&apos;limni ko&apos;radi. Chegirma limiti rol bo&apos;yicha.
            </p>
          </div>
        </div>
      </section>

      {/* Telegram bot */}
      <section id="bot" className="scroll-mt-20 bg-[#15153A] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-24 lg:grid-cols-2">
          <div>
            <Send size={30} className="text-[#7FC8F0]" />
            <h2 className="mt-6 text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Mijozlaringiz qaytib kelishi uchun</h2>
            <p className="mt-5 max-w-[32rem] text-[17px] leading-[1.6] text-white/70">
              Xaridor @merko_bot&apos;da bir marta ro&apos;yxatdan o&apos;tadi va shaxsiy QR kod oladi. Kassada QR ko&apos;rsatsa — mijozlar ro&apos;yxatingizga
              bir zumda qo&apos;shiladi.
            </p>
            <ul className="mt-8 space-y-4 text-[16px]">
              {[
                ['Chek Telegramga keladi', "Qog'oz chek yo'qolsa ham, xarid tarixi telefonda turadi."],
                ['Bonus va qarz ko\'rinib turadi', "Mijoz qancha bonusi borligini o'zi ko'radi — qaytib kelishga sabab."],
                ['Sodiqlik kartasi', "«300 000 so'mdan 6 ta xarid — sovg'a». Muhrlar o'zi hisoblanadi."],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <Check size={20} className="mt-[3px] shrink-0 text-[#12B886]" strokeWidth={3} />
                  <span>
                    <b className="font-semibold">{t}.</b> <span className="text-white/65">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mx-auto w-full max-w-[380px] space-y-3">
            <div className="ml-auto w-fit rounded-[18px] rounded-br-[6px] bg-[#4745DB] px-4 py-2.5 text-[15px]">/start</div>
            <div className="rounded-[18px] rounded-bl-[6px] bg-white/[0.08] p-4">
              <div className="mx-auto grid w-[132px] grid-cols-7 gap-[3px] rounded-xl bg-white p-2.5" aria-hidden="true">
                {'1110111100101111101011010111001000111011110101110101'
                  .padEnd(49, '0')
                  .slice(0, 49)
                  .split('')
                  .map((b, i) => (
                    <span key={i} className={`aspect-square rounded-[2px] ${b === '1' ? 'bg-[#15153A]' : 'bg-transparent'}`} />
                  ))}
              </div>
              <p className="mt-3 text-[15px] font-semibold">🔳 Sizning Merko QR kodingiz</p>
              <p className="mt-1 text-[14px] text-white/65">Kassirga ko&apos;rsating — bonus va cheklar shu yerga keladi.</p>
              <div className="mt-3 flex h-10 items-center justify-center rounded-xl bg-[#4745DB] text-[14px] font-semibold">🎁 Bonuslarim va xaridlarim</div>
            </div>
            <div className="rounded-[18px] rounded-bl-[6px] bg-white/[0.08] p-4">
              <p className="text-[14px] text-white/65">Sodiqlik kartasi</p>
              <div className="mt-2 flex gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <span
                    key={i}
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold ${
                      i <= 4 ? 'bg-[#4745DB]' : i === 6 ? 'bg-[#F59F00]/20 text-[#FFC34D]' : 'bg-white/10 text-white/50'
                    }`}
                  >
                    {i === 6 ? '🎁' : i}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[14px]">4/6 — sovg&apos;agacha 2 ta xarid</p>
            </div>
          </div>
        </div>
      </section>

      {/* O'rnatamiz. Sozlaymiz. O'rgatamiz. */}
      <section className="mx-auto max-w-6xl px-5 pt-24">
        <div className="rounded-[32px] bg-[#15153A] p-8 text-white sm:p-12">
          <h2 className="max-w-[40rem] text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[42px]">
            Ulaymiz. Sozlaymiz. O&apos;rgatamiz. Bepul.
          </h2>
          <p className="mt-4 max-w-[36rem] text-[17px] leading-[1.6] text-white/75">
            Qayerdan kelishingizdan qat&apos;i nazar, birinchi kundan to&apos;g&apos;ri ishlashingiz uchun hamma narsani o&apos;zimiz qilamiz.
          </p>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {[
              [NotebookPen, "Daftar yoki Excel'da yuritasiz", "Ro'yxatingizni yuborasiz — mahsulot, narx va qoldiqni o'zimiz kiritamiz, shtrix-kodlarni tayyorlaymiz."],
              [Repeat, 'Boshqa dasturdan o‘tasiz', "Mahsulotlar, qoldiqlar, rasmlar va mijozlar bazasini ko'chirib beramiz."],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof NotebookPen;
              return (
                <div key={t as string} className="rounded-[24px] bg-white/[0.07] p-7">
                  <I size={28} className="text-[#A9A7F5]" />
                  <p className="mt-5 text-[21px] font-bold">{t as string}</p>
                  <p className="mt-2 text-[15px] leading-[1.6] text-white/70">{d as string}</p>
                  <a href="#ariza" className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#15153A] hover:bg-white/90">
                    Menejer bilan bog&apos;lanish <ArrowRight size={17} />
                  </a>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[15px] text-white/80">
            {(
              [
                [Gift, `${TRIAL_LABEL} bepul, Pro tarifida`],
                [ShieldCheck, "Ma'lumotlar har kuni zaxiralanadi"],
                [Headphones, "O'zbek va rus tilida yordam"],
                [Package, 'Skaner va printer ulashga yordam'],
              ] as const
            ).map(([Icon, t]) => (
              <span key={t} className="flex items-center gap-2">
                <Icon size={18} className="text-[#12B886]" /> {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Boshlash bosqichlari (haqiqiy ketma-ketlik) */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Bir kunda ishga tushadi</h2>
        <ol className="mt-12 grid gap-8 md:grid-cols-3">
          {[
            ['Ariza qoldiring', "Qo'ng'iroq qilib, ehtiyojingizni so'raymiz va hisobingizni ochamiz."],
            ['Mahsulotlarni yuklang', "Excel ro'yxatingizni yuboring — o'zimiz kiritib beramiz. Xodimlarni qo'shasiz."],
            ['Sotishni boshlang', "Telefonda kassani oching. Birinchi oy davomida savollaringizga tezkor javob beramiz."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-2 border-[#15153A] pt-5">
              <span className="text-[15px] font-semibold tabular-nums text-[#4745DB]">{i + 1}-qadam</span>
              <p className="mt-2 text-[21px] font-bold">{t}</p>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#55557A]">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Ilovalar — kassa dasturini yuklab olish */}
      <section id="ilovalar" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Kassa ilovasini yuklab oling</h2>
        <p className="mt-4 max-w-[36rem] text-[17px] leading-[1.6] text-[#55557A]">
          Merko Kassa internet bo&apos;lmasa ham sotadi: sotuvlar qurilmada saqlanadi va internet qaytganda o&apos;zi yuboriladi. Chek printeriga to&apos;g&apos;ridan-to&apos;g&apos;ri chiqaradi.
        </p>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: <Smartphone size={26} />,
              title: 'Android',
              text: "Telefon va planshet uchun. Saytdagi hamma bo'limlar, internetsiz kassa, kamera bilan shtrix-kod va Bluetooth chek printeri (58 va 80 mm).",
              href: '/download/kassa',
              cta: 'Ilovani yuklab olish',
            },
            {
              icon: <Monitor size={26} />,
              title: 'Windows',
              text: "Kompyuter uchun dastur. USB shtrix-kod skaneri va kompyuterga o'rnatilgan istalgan chek printeri bilan ishlaydi.",
              href: '/download/windows',
              cta: 'Dasturni yuklab olish',
            },
            {
              icon: <Apple size={26} />,
              title: 'iPhone va iPad',
              text: "iOS ilovasi tayyorlanmoqda. Hozircha iPhone'da Merko'dan brauzer orqali foydalanish mumkin.",
              href: null,
              cta: 'Tez orada',
            },
          ].map((a) => (
            <div key={a.title} className="flex flex-col rounded-[24px] border border-[#15153A]/[0.08] bg-white p-7">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E9E8FB] text-[#4745DB]">{a.icon}</span>
              <p className="mt-5 text-[22px] font-bold">{a.title}</p>
              <p className="mt-2 flex-1 text-[15px] leading-[1.6] text-[#55557A]">{a.text}</p>
              {a.href ? (
                <a href={a.href} className="mt-6 flex h-12 items-center justify-center gap-2 rounded-full bg-[#4745DB] text-[16px] font-semibold text-white hover:bg-[#3a38c4]">
                  <Download size={18} /> {a.cta}
                </a>
              ) : (
                <span aria-disabled="true" className="mt-6 flex h-12 items-center justify-center rounded-full bg-[#15153A]/[0.06] text-[16px] font-semibold text-[#55557A]">
                  {a.cta}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Tariflar — cheklar ko'rinishida */}
      <section id="tariflar" className="scroll-mt-20 bg-[#E9E8FB]">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Tariflar</h2>
              <p className="mt-3 text-[17px] text-[#4A4A6A]">
                Birinchi {TRIAL_LABEL} bepul (Pro). Qo&apos;shimcha do&apos;kon — oyiga {fmt(EXTRA_STORE_PRICE)} so&apos;m.
              </p>
            </div>
            <div role="group" aria-label="To'lov davri" className="flex rounded-full bg-white p-1 text-[15px] font-semibold">
              <button type="button" onClick={() => setYearly(false)} aria-pressed={!yearly} className={`h-10 rounded-full px-5 ${!yearly ? 'bg-[#15153A] text-white' : 'text-[#55557A]'}`}>
                Oylik
              </button>
              <button type="button" onClick={() => setYearly(true)} aria-pressed={yearly} className={`h-10 rounded-full px-5 ${yearly ? 'bg-[#15153A] text-white' : 'text-[#55557A]'}`}>
                Yillik <span className={yearly ? 'text-[#7CE0BC]' : 'text-[#12B886]'}>−{Math.round((1 - YEARLY_PAID_MONTHS / 12) * 100)}%</span>
              </button>
            </div>
          </div>
          <div className="mt-14 grid gap-6 lg:grid-cols-3 lg:items-start">
            {PLANS.map((p, i) => (
              <Receipt key={p.name} plan={p} yearly={yearly} featured={i === 1} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* Savollar */}
      <section id="savollar" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24">
        <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Ko&apos;p beriladigan savollar</h2>
        <div className="mt-10 divide-y divide-[#15153A]/10 border-y border-[#15153A]/10">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[18px] font-semibold">
                {f.q}
                <ChevronDown size={22} className="shrink-0 text-[#4745DB] transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 max-w-[40rem] text-[16px] leading-[1.65] text-[#55557A]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Ariza */}
      <section id="ariza" className="scroll-mt-20 bg-[#4745DB]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 lg:grid-cols-2">
          <div className="text-white">
            <Shirt size={30} className="opacity-80" />
            <h2 className="mt-6 text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Bugun ariza qoldiring, ertaga sotuvni Merko&apos;da qiling</h2>
            <p className="mt-5 max-w-[30rem] text-[17px] leading-[1.6] text-white/80">
              {TRIAL_LABEL} Pro tarifining hamma imkoniyati ochiq. Yoqmasa — hech narsa to&apos;lamaysiz.
            </p>
            <div className="mt-8 space-y-2 text-[16px]">
              <a href={`tel:${tel}`} className="flex items-center gap-2 font-semibold hover:underline">
                <Phone size={18} /> {phonePretty}
              </a>
              {supportTelegram && (
                <a href={`https://t.me/${supportTelegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-semibold hover:underline">
                  <Send size={18} /> @{supportTelegram.replace(/^@/, '')}
                </a>
              )}
            </div>
          </div>
          <LeadForm />
        </div>
      </section>

      <footer className="bg-[#15153A] text-white/60">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 text-[15px] sm:grid-cols-2 lg:grid-cols-4">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/merko-word.png" alt="Merko" className="h-7 w-auto brightness-0 invert" />
            <p className="mt-4 max-w-[16rem] leading-[1.6]">Do&apos;konlar uchun kassa, ombor va mijozlar tizimi. O&apos;zbekiston.</p>
          </div>
          <div className="space-y-2.5">
            <p className="font-semibold text-white">Mahsulot</p>
            <a href="#imkoniyatlar" className="block hover:text-white">Imkoniyatlar</a>
            <a href="#bot" className="block hover:text-white">Telegram bot</a>
            <a href="#ilovalar" className="block hover:text-white">Ilovalar</a>
            <a href="#tariflar" className="block hover:text-white">Tariflar</a>
          </div>
          <div className="space-y-2.5">
            <p className="font-semibold text-white">Yordam</p>
            <a href="#savollar" className="block hover:text-white">Savollar</a>
            <a href="#ariza" className="block hover:text-white">Ariza qoldirish</a>
            <Link href="/kirish" target="_blank" rel="noopener" className="block hover:text-white">Tizimga kirish</Link>
          </div>
          <div className="space-y-2.5">
            <p className="font-semibold text-white">Aloqa</p>
            <a href={`tel:${tel}`} className="block hover:text-white">{phonePretty}</a>
            {supportTelegram && (
              <a href={`https://t.me/${supportTelegram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" className="block hover:text-white">
                @{supportTelegram.replace(/^@/, '')}
              </a>
            )}
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-[14px]">
            <span>© {new Date().getFullYear()} Merko</span>
            <div className="flex gap-6">
              <Link href="/oferta" className="hover:text-white">Ommaviy oferta</Link>
              <Link href="/privacy" className="hover:text-white">Maxfiylik siyosati</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
