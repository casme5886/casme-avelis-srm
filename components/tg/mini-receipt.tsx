'use client';

import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

type R = {
  company: {
    name: string;
    address: string | null;
    phone: string | null;
    taxId: string | null;
    legalEntityInfo: string | null;
    qrContent: string | null;
    footerText: string | null;
  };
  cashier: string | null;
  customer: string | null;
  number: string;
  date: string;
  subtotal: number;
  total: number;
  discount: number;
  debt: number;
  items: { name: string; quantity: number; price: number; subtotal: number }[];
  payments: { label: string; amount: number }[];
};

const n = (v: number) => Math.round(v).toLocaleString('ru-RU').replace(/ /g, ' ');
const dt = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function Line({ l, r, bold }: { l: string; r: React.ReactNode; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0">{l}</span>
      <span className={`text-right ${bold ? 'font-medium' : 'text-[#6b6b6b]'}`}>{r}</span>
    </div>
  );
}

/** Mijozga mini-ilovada ko'rsatiladigan chek — kassada chiqadigan chek bilan bir xil ko'rinishda. */
export function MiniReceipt({ r }: { r: R }) {
  const qr = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (qr.current) QRCode.toCanvas(qr.current, r.company.qrContent?.trim() || r.number, { width: 96, margin: 0 }).catch(() => {});
  }, [r.company.qrContent, r.number]);
  const totalQty = r.items.reduce((a, i) => a + i.quantity, 0);
  const discount = r.discount > 0 ? r.discount : Math.max(0, r.subtotal - r.total - 0.004);
  const hr = <div className="border-t border-dashed border-black/30" />;

  return (
    <div className="rounded-[18px] bg-white p-5 font-data text-[13px] leading-relaxed text-[#111] shadow-sm">
      <div className="space-y-0.5 pb-2 text-center">
        <p className="font-display text-2xl font-bold uppercase tracking-tight">{r.company.name}</p>
        {r.company.legalEntityInfo && <p className="text-xs text-[#6b6b6b]">{r.company.legalEntityInfo}</p>}
      </div>
      {hr}
      <div className="space-y-0.5 py-2 text-xs">
        {r.company.address && <Line l="Manzil" r={r.company.address} />}
        {r.company.phone && <Line l="Telefon" r={r.company.phone} />}
        {r.company.taxId && <Line l="STIR/JSHSHR" r={r.company.taxId} bold />}
        <Line l="Sana" r={dt(r.date)} bold />
        <Line l="Chek" r={r.number} bold />
        {r.cashier && <Line l="Kassir" r={r.cashier} bold />}
        {r.customer && <Line l="Mijoz" r={r.customer} bold />}
      </div>
      {hr}
      <p className="py-2 text-center font-display text-lg font-semibold">Sotuv</p>
      <div className="space-y-1.5 pb-2">
        {r.items.map((it, i) => (
          <div key={i}>
            <p>
              {i + 1}. {it.name}
            </p>
            <div className="flex justify-between text-[#6b6b6b]">
              <span>
                {it.quantity.toFixed(3)} × {n(it.price)}
              </span>
              <span className="font-medium text-[#111]">{n(it.subtotal)}</span>
            </div>
          </div>
        ))}
        <div className="flex justify-between pt-1 text-[#6b6b6b]">
          <span>Jami mahsulot</span>
          <span>{totalQty}</span>
        </div>
      </div>
      {hr}
      {discount > 0.5 && (
        <>
          <div className="space-y-0.5 py-2 text-xs">
            <Line l="Oraliq summa" r={n(r.subtotal)} />
            <div className="flex justify-between text-[#b45309]">
              <span>Chegirma</span>
              <span>-{n(discount)}</span>
            </div>
          </div>
          {hr}
        </>
      )}
      <div className="space-y-0.5 py-2 text-xs">
        {r.payments.map((p, i) => (
          <Line key={i} l={p.label} r={n(p.amount)} bold />
        ))}
        {r.debt > 0 && (
          <div className="flex justify-between text-[#dc2626]">
            <span>Qarzga</span>
            <span className="font-medium">{n(r.debt)}</span>
          </div>
        )}
      </div>
      {hr}
      <div className="space-y-1 py-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-[#6b6b6b]">Jami to'lov</span>
          <span className="font-display text-2xl font-bold">{n(r.total)} so'm</span>
        </div>
        <div className="flex justify-between text-xs text-[#6b6b6b]">
          <span>Jami QQS</span>
          <span>0.00</span>
        </div>
      </div>
      <div className="flex items-end justify-between gap-3 pt-2">
        {r.company.footerText ? <p className="text-xs text-[#6b6b6b]">{r.company.footerText}</p> : <span className="text-xs text-[#6b6b6b]">Xaridingiz uchun rahmat!</span>}
        <canvas ref={qr} className="shrink-0" />
      </div>
    </div>
  );
}
