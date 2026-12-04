'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useToast } from '@/lib/hooks/use-toast';
import { changeMyPasswordAction } from '@/lib/actions/profile';

function Field({ placeholder, value, onChange, auto }: { placeholder: string; value: string; onChange: (v: string) => void; auto: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="flex h-[72px] items-center gap-2 rounded-[22px] bg-ink/[0.045] px-6 focus-within:ring-2 focus-within:ring-rose/40">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={auto}
        enterKeyHint="next"
        className="min-w-0 flex-1 bg-transparent text-[18px] text-ink outline-none placeholder:text-warm-gray"
      />
      <button type="button" onClick={() => setShow(!show)} className="p-1 text-warm-gray" aria-label={show ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}>
        {show ? <Eye size={22} /> : <EyeOff size={22} />}
      </button>
    </label>
  );
}

export function ChangePasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [rep, setRep] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const rules: [string, boolean][] = [
    ['8+ ta belgi', next.length >= 8],
    ['Raqamlar', /\d/.test(next)],
    ['Bosh harflar', /[A-ZА-ЯЁ]/.test(next)],
    ['Kichik harflar', /[a-zа-яё]/.test(next)],
    ['Maxsus belgi', /[^A-Za-zА-Яа-яЁё0-9\s]/.test(next)],
  ];
  const strongEnough = rules[0][1] && rules[1][1] && (rules[2][1] || rules[3][1]);
  const same = !!next && next === rep;
  const ready = !!cur && strongEnough && same && !pending;

  const save = () => {
    setErr(null);
    if (!strongEnough) return setErr('Parol kamida 8 ta belgi, raqam va harfdan iborat bo‘lsin');
    if (!same) return setErr('Yangi parollar bir xil emas');
    start(async () => {
      const r = await changeMyPasswordAction(cur, next);
      if (r.error) return setErr(r.error);
      showToast('Parol o‘zgartirildi', 'success');
      router.push('/profile');
    });
  };

  return (
    <div className="mx-auto max-w-2xl animate-fade-in pb-32">
      <h1 className="sr-only">Parol</h1>
      <section className="rounded-[28px] bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-7">
        <h2 className="mb-6 font-display text-[26px] font-semibold text-ink">Parolni o‘zgartirish</h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) save();
          }}
        >
          <Field placeholder="Avvalgi parol" value={cur} onChange={setCur} auto="current-password" />
          <Field placeholder="Yangi parol" value={next} onChange={setNext} auto="new-password" />
          <Field placeholder="Parolni takrorlang" value={rep} onChange={setRep} auto="new-password" />
          {rep && !same ? <p className="px-2 text-[14px] text-danger">Parollar bir xil emas</p> : null}
          <ul className="grid grid-cols-2 gap-x-4 gap-y-3 pt-4" aria-label="Parol talablari">
            {rules.map(([label, ok]) => (
              <li key={label} className={`flex items-center gap-2.5 text-[16px] ${ok ? 'text-sage' : 'text-warm-gray'}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${ok ? 'border-sage bg-sage text-white' : 'border-warm-gray/60'}`}>
                  {ok ? <Check size={12} strokeWidth={3} /> : null}
                </span>
                {label}
              </li>
            ))}
          </ul>
          {err ? <p className="px-1 pt-2 text-[14px] text-danger">{err}</p> : null}
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      </section>

      {/* Pastdagi doimiy tugma */}
      <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 px-4 pb-3 md:static md:mt-4 md:px-0 md:pb-0">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={save}
            disabled={!ready}
            className="h-[60px] w-full rounded-[22px] bg-rose text-[18px] font-semibold text-white shadow-[0_10px_30px_-10px_rgb(71_69_219/0.6)] transition-opacity disabled:opacity-45"
          >
            {pending ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
        </div>
      </div>
    </div>
  );
}
