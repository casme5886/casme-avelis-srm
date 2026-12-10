'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDateTime } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';
import { RU, renderReceiptPng, isIOS } from '@/lib/pos/receipt-image';

type ReceiptItem = { name: string; quantity: number; price: number; subtotal: number };
type ReceiptPayment = { label: string; code: string; amount: number };

type CompanyInfo = {
  name: string | null;
  address: string | null;
  phone: string | null;
  taxId: string | null;
  legalEntityInfo: string | null;
  qrContent: string | null;
  footerText: string | null;
};

// ✅ MUHIM: bu yerda hech qanday soxta "Fiscal imzo" / MXIK / RRN kabi
// haqiqiy fiskal terminal generatsiya qiladigan raqamlar YO'Q — faqat
// admin Sozlamalar'dan qo'lda kiritgan STIR/JSHSHR ko'rsatiladi.
// Ko'rinishi termal chek uslubida, lekin bu RASMIY FISKAL HUJJAT EMAS.
export function PosReceipt({
  company,
  orderNumber,
  createdAt,
  cashierName,
  customerName,
  items,
  subtotal,
  discount,
  total,
  payments,
  onClose,
}: {
  company: CompanyInfo;
  orderNumber: string;
  createdAt: string;
  cashierName: string;
  customerName?: string | null;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  total: number;
  payments: ReceiptPayment[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qrRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (qrRef.current) {
      const qrText = company.qrContent?.trim() || orderNumber;
      QRCode.toCanvas(qrRef.current, qrText, { width: 96, margin: 0 }).catch(() => {});
    }
  }, [orderNumber, company.qrContent]);

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const [printing, setPrinting] = useState(false);
  const fileRef = useRef<File | null>(null);

  // iPhone'da window.print() ishlamaydi: chekni rasm qilib "Ulashish" oynasini ochamiz
  // (u yerda "Chop etish" va printer ilovalari bor). Rasm OLDINDAN tayyorlanadi —
  // iPhone ulashishni faqat bosilgan zahoti ruxsat beradi.
  useEffect(() => {
    if (!isIOS()) return;
    renderReceiptPng({ company, orderNumber, date: formatDateTime(createdAt), cashierName, customerName, items, subtotal, discount, total, payments })
      .then((blob) => {
        fileRef.current = new File([blob], `chek-${orderNumber}.png`, { type: 'image/png' });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber]);

  function handlePrint() {
    if (!isIOS()) {
      window.print();
      return;
    }
    const file = fileRef.current;
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      setPrinting(true);
      navigator
        .share({ files: [file], title: `Чек ${orderNumber}` })
        .catch(() => {})
        .finally(() => setPrinting(false));
    } else {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 animate-fade-in print:static print:block print:bg-transparent print:p-0">
      {/* ✅ Xprinter XP-58IIH (58mm termal printer) uchun moslashtirilgan.
          MUHIM: chop etishda FAQAT chek ko'rinishi kerak — orqadagi butun
          sahifa (POS) berkitiladi (`visibility` trikidan foydalanilgan).
          Rang ham majburan qora qilingan — termal printer uchun rang
          ahamiyatsiz, va ba'zi brauzerlarda CSS o'zgaruvchilar chop
          etishda noto'g'ri (ko'k/yashil) chiqishi mumkin edi. */}
      <style>{`
        @media print {
          @page { size: 58mm auto; margin: 0; }
          html, body { margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden; }
          #pos-receipt-print-root, #pos-receipt-print-root * {
            visibility: visible !important;
            color: #000 !important;
            background: #fff !important;
          }
          #pos-receipt-print-root {
            position: fixed;
            top: 0;
            left: 0;
            width: 48mm;
          }
        }
      `}</style>
      <div className="flex max-h-[90vh] w-full max-w-sm flex-col rounded-xl bg-white shadow-xl print:m-0 print:h-auto print:max-h-none print:w-[48mm] print:max-w-none print:rounded-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3 print:hidden">
          <p className="font-medium">{t('print_receipt')}</p>
          <button onClick={onClose} aria-label={t('close')} className="text-warm-gray hover:text-ink">
            <X size={16} />
          </button>
        </div>

        <div
          id="pos-receipt-print-root"
          className="flex-1 overflow-y-auto p-5 font-data text-[13px] leading-relaxed text-ink print:w-[48mm] print:overflow-visible print:p-1 print:text-[10px] print:leading-tight"
        >
          <div className="space-y-0.5 pb-2 text-center">
            {company.name && (
              <p className="font-display text-2xl font-bold uppercase tracking-tight print:text-base">{company.name}</p>
            )}
            {company.legalEntityInfo && <p className="text-xs text-warm-gray">{company.legalEntityInfo}</p>}
          </div>

          <div className="border-t border-dashed border-ink/30" />

          <div className="space-y-0.5 py-2 text-xs">
            {company.address && (
              <div className="flex justify-between gap-4">
                <span className="shrink-0">{RU.address}</span>
                <span className="text-right font-normal text-warm-gray">{company.address}</span>
              </div>
            )}
            {company.phone && (
              <div className="flex justify-between">
                <span>{RU.phone}</span>
                <span className="font-normal text-warm-gray">{company.phone}</span>
              </div>
            )}
            {company.taxId && (
              <div className="flex justify-between">
                <span>{RU.taxId}</span>
                <span className="font-medium">{company.taxId}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>{RU.date}</span>
              <span className="font-medium">{formatDateTime(createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span>{RU.check}</span>
              <span className="font-medium">{orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>{RU.cashier}</span>
              <span className="font-medium">{cashierName}</span>
            </div>
            {customerName && (
              <div className="flex justify-between">
                <span>{RU.customer}</span>
                <span className="font-medium">{customerName}</span>
              </div>
            )}
          </div>

          <div className="border-t border-dashed border-ink/30" />

          <p className="py-2 text-center font-display text-lg font-semibold print:text-sm">{RU.sale}</p>

          <div className="space-y-1.5 pb-2">
            {items.map((item, i) => (
              <div key={i}>
                <p>
                  {i + 1}. {item.name}
                </p>
                <div className="flex justify-between text-warm-gray">
                  <span>
                    {item.quantity.toFixed(3)} × {formatNumber(item.price)}
                  </span>
                  <span className="font-medium text-ink">{formatNumber(item.subtotal)}</span>
                </div>
              </div>
            ))}
            <div className="flex justify-between pt-1 text-warm-gray">
              <span>{RU.totalQty}</span>
              <span>{totalQty}</span>
            </div>
          </div>

          <div className="border-t border-dashed border-ink/30" />

          {discount > 0 && (
            <>
              <div className="space-y-0.5 py-2 text-xs">
                <div className="flex justify-between">
                  <span>{RU.subtotal}</span>
                  <span>{formatNumber(subtotal)}</span>
                </div>
                <div className="flex justify-between text-amber">
                  <span>{RU.discount}</span>
                  <span>-{formatNumber(discount)}</span>
                </div>
              </div>
              <div className="border-t border-dashed border-ink/30" />
            </>
          )}

          <div className="space-y-0.5 py-2 text-xs">
            {payments.map((p, i) => (
              <div key={i} className="flex justify-between">
                <span>{p.label}</span>
                <span className="font-medium">{formatNumber(p.amount)}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-dashed border-ink/30" />

          <div className="space-y-1 py-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-warm-gray">{RU.total}</span>
              <span className="font-display text-2xl font-bold print:text-base">{formatNumber(total)} {RU.sum}</span>
            </div>
            <div className="flex justify-between text-xs text-warm-gray">
              <span>{RU.vat}</span>
              <span>0.00</span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5 pt-3 text-center">
            <canvas ref={qrRef} className="print:h-16 print:w-16" />
            <p className="text-xs text-warm-gray">{RU.scan}</p>
            <p className="text-xs text-warm-gray">{company.footerText || RU.thanks}</p>
          </div>
        </div>

        <div className="flex gap-2 border-t border-ink/10 p-4 print:hidden">
          <Button variant="secondary" className="flex-1" onClick={handlePrint} disabled={printing}>
            <Printer size={15} className="mr-1.5" />
            {t('print_receipt')}
          </Button>
          <Button className="flex-1" onClick={onClose}>
            {t('close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
