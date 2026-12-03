'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { sendSuperOtpAction, verifySuperOtpAction } from '@/lib/actions/super-security';

/** Admin panelga kirishda Telegram kod bilan tasdiqlash. */
export function SuperTwoFactor() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const sent = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  function send() {
    setErr('');
    start(async () => {
      const r = await sendSuperOtpAction();
      if (r.error) setErr(r.error);
      else {
        setMsg('Kod Telegram botga yuborildi');
        input.current?.focus();
      }
    });
  }
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function verify(v = code) {
    if (v.length !== 6) return;
    setErr('');
    start(async () => {
      const r = await verifySuperOtpAction(v);
      if (r.error) {
        setErr(r.error);
        setCode('');
      } else router.refresh();
    });
  }

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-[28px] bg-surface p-7 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
        <ShieldCheck size={30} />
      </span>
      <h1 className="mt-4 text-[22px] font-bold text-ink">Kirishni tasdiqlang</h1>
      <p className="mt-1 text-[15px] text-warm-gray">Telegram botga kelgan 6 xonali kodni kiriting</p>
      <input
        ref={input}
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(v);
          if (v.length === 6) verify(v);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="••••••"
        className="mt-5 h-16 w-full rounded-2xl bg-ink/[0.05] text-center font-data text-[30px] tracking-[0.4em] text-ink outline-none focus:ring-2 focus:ring-rose/30"
      />
      {msg && !err && <p className="mt-3 text-[14px] text-sage">{msg}</p>}
      {err && <p className="mt-3 text-[14px] text-danger">{err}</p>}
      <button
        type="button"
        onClick={() => verify()}
        disabled={pending || code.length !== 6}
        className="mt-4 h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
      >
        {pending ? 'Tekshirilmoqda…' : 'Tasdiqlash'}
      </button>
      <button type="button" onClick={send} disabled={pending} className="mt-3 text-[14px] font-semibold text-rose disabled:opacity-40">
        Kodni qayta yuborish
      </button>
    </div>
  );
}
