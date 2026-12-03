'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { tgCompleteRegistrationAction } from '@/lib/actions/telegram-webapp';

const TX = {
  uz: {
    title: "Ro'yxatdan o'tish",
    sub: "Bir marta to'ldirasiz — keyin kassada QR kodingizni ko'rsatsangiz, bonus va cheklar botga keladi.",
    phone: 'Telefon',
    name: 'Ismingiz',
    namePh: 'Masalan: Dilnoza',
    gender: 'Jinsingiz',
    male: 'Erkak',
    female: 'Ayol',
    birth: "Tug'ilgan sana",
    birthHint: "Ixtiyoriy — tug'ilgan kuningizda do'konlar sovg'a bonus berishi mumkin 🎂",
    day: 'Kun',
    month: 'Oy',
    year: 'Yil',
    months: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
    submit: "Ro'yxatdan o'tish",
    saving: 'Saqlanmoqda…',
    errName: "Ismingizni to'g'ri yozing",
    errBirth: "Sanani to'liq tanlang yoki bo'sh qoldiring",
    errOther: "Xatolik yuz berdi. Qaytadan urinib ko'ring.",
    noPhone: 'Avval botga telefon raqamingizni yuboring, keyin shu yerga qayting.',
  },
  ru: {
    title: 'Регистрация',
    sub: 'Заполните один раз — затем покажите QR-код на кассе, и бонусы и чеки будут приходить в бот.',
    phone: 'Телефон',
    name: 'Ваше имя',
    namePh: 'Например: Дилноза',
    gender: 'Пол',
    male: 'Мужской',
    female: 'Женский',
    birth: 'Дата рождения',
    birthHint: 'Необязательно — в день рождения магазины могут подарить бонус 🎂',
    day: 'День',
    month: 'Месяц',
    year: 'Год',
    months: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    submit: 'Зарегистрироваться',
    saving: 'Сохраняем…',
    errName: 'Напишите имя правильно',
    errBirth: 'Выберите дату полностью или оставьте пустой',
    errOther: 'Произошла ошибка. Попробуйте ещё раз.',
    noPhone: 'Сначала отправьте номер телефона в боте, затем вернитесь сюда.',
  },
} as const;

const field = 'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30';

export function RegisterForm({
  lang,
  phone,
  defaultName,
  initData,
  onDone,
}: {
  lang: 'uz' | 'ru';
  phone: string | null;
  defaultName: string;
  initData: () => string;
  onDone: () => void;
}) {
  const t = TX[lang];
  const [name, setName] = useState(defaultName);
  const [gender, setGender] = useState<'erkak' | 'ayol' | null>(null);
  const [d, setD] = useState('');
  const [m, setM] = useState('');
  const [y, setY] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  if (!phone) return <div className="rounded-[24px] bg-surface p-6 text-center text-[16px] text-ink">{t.noPhone}</div>;

  const nowY = new Date().getFullYear();
  const years = Array.from({ length: nowY - 1930 - 5 }, (_, i) => nowY - 6 - i);
  const daysIn = y && m ? new Date(Date.UTC(+y, +m, 0)).getUTCDate() : 31;

  async function submit() {
    setErr('');
    const n = name.replace(/\s+/g, ' ').trim();
    if (n.length < 2) return setErr(t.errName);
    const any = d || m || y;
    const all = d && m && y;
    if (any && !all) return setErr(t.errBirth);
    const birth = all ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : null;
    setSaving(true);
    const r = await tgCompleteRegistrationAction(initData(), { name: n, gender, birth });
    setSaving(false);
    if ('error' in r) setErr(r.error === 'name' ? t.errName : r.error === 'birth' ? t.errBirth : t.errOther);
    else {
      (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success');
      onDone();
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[24px] bg-surface p-5">
        <h1 className="text-[24px] font-bold text-ink">{t.title}</h1>
        <p className="mt-1 text-[14px] leading-snug text-warm-gray">{t.sub}</p>
        <div className="mt-4 flex items-center justify-between rounded-2xl bg-rose/[0.06] px-4 py-3">
          <span className="text-[14px] text-warm-gray">{t.phone}</span>
          <span className="flex items-center gap-1.5 font-data text-[15px] font-semibold text-ink">
            {phone} <Check size={16} className="text-sage" />
          </span>
        </div>
      </div>

      <div className="space-y-5 rounded-[24px] bg-surface p-5">
        <label className="block">
          <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t.name}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} maxLength={80} autoComplete="given-name" className={field} />
        </label>

        <div>
          <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t.gender}</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['erkak', '👨', t.male],
                ['ayol', '👩', t.female],
              ] as const
            ).map(([v, e, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setGender(v)}
                className={`flex h-14 items-center justify-center gap-2 rounded-2xl border-2 text-[16px] font-semibold transition-colors ${
                  gender === v ? 'border-rose bg-rose/[0.08] text-rose' : 'border-transparent bg-ink/[0.05] text-ink/80'
                }`}
              >
                <span className="text-[20px]">{e}</span> {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block px-1 text-[14px] font-medium text-warm-gray">{t.birth}</span>
          <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
            <select value={d} onChange={(e) => setD(e.target.value)} className={`${field} px-3 ${d ? '' : 'text-warm-gray'}`}>
              <option value="">{t.day}</option>
              {Array.from({ length: daysIn }, (_, i) => (
                <option key={i} value={String(i + 1)}>
                  {i + 1}
                </option>
              ))}
            </select>
            <select value={m} onChange={(e) => setM(e.target.value)} className={`${field} px-3 ${m ? '' : 'text-warm-gray'}`}>
              <option value="">{t.month}</option>
              {t.months.map((mm, i) => (
                <option key={i} value={String(i + 1)}>
                  {mm}
                </option>
              ))}
            </select>
            <select value={y} onChange={(e) => setY(e.target.value)} className={`${field} px-3 ${y ? '' : 'text-warm-gray'}`}>
              <option value="">{t.year}</option>
              {years.map((yy) => (
                <option key={yy} value={String(yy)}>
                  {yy}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1.5 px-1 text-[13px] leading-snug text-warm-gray">{t.birthHint}</p>
        </div>

        {err && <p className="rounded-2xl bg-danger/[0.08] px-4 py-3 text-[14px] text-danger">{err}</p>}

        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-[0_10px_24px_rgba(71,69,219,0.3)] active:scale-[0.99] disabled:opacity-60"
        >
          {saving ? t.saving : t.submit}
        </button>
      </div>
    </div>
  );
}
