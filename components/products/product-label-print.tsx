'use client';

import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Printer, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { Button } from '@/components/ui/button';

export function ProductLabelPrint({
  sku,
  name,
  price,
  barcode,
  onClose,
}: {
  sku: string;
  name: string;
  price: number;
  barcode: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [copies, setCopies] = useState('1');
  const barcodeValue = barcode?.trim() || sku;
  const copyCount = Math.min(Math.max(Number(copies) || 1, 1), 50);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 animate-fade-in print:bg-transparent print:p-0">
      <style>{`
        @media print {
          @page { size: auto; margin: 3mm; }
          html, body { margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden; }
          #product-label-print-root, #product-label-print-root * {
            visibility: visible !important;
            color: #000 !important;
            background: #fff !important;
          }
          #product-label-print-root {
            position: fixed;
            top: 0;
            left: 0;
          }
        }
      `}</style>
      <div className="flex max-h-[90vh] w-full max-w-sm flex-col rounded-xl bg-white shadow-xl print:m-0 print:h-auto print:max-h-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3 print:hidden">
          <p className="font-medium">{t('print_label_title')}</p>
          <button onClick={onClose} aria-label={t('close')} className="text-warm-gray hover:text-ink">
            <X size={16} />
          </button>
        </div>

        <div className="p-4 print:hidden">
          <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('label_copies_label')}</label>
          <input
            type="number"
            min={1}
            max={50}
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            className="w-24 rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>

        <div id="product-label-print-root" className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3 print:grid-cols-2">
            {Array.from({ length: copyCount }).map((_, i) => (
              <ProductLabel key={i} sku={sku} name={name} price={price} barcodeValue={barcodeValue} />
            ))}
          </div>
        </div>

        <div className="border-t border-ink/10 p-4 print:hidden">
          <Button className="w-full" onClick={() => window.print()}>
            <Printer size={15} className="mr-1.5" />
            {t('print_label_button')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ProductLabel({
  sku,
  name,
  price,
  barcodeValue,
}: {
  sku: string;
  name: string;
  price: number;
  barcodeValue: string;
}) {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (svgRef.current) {
      try {
        JsBarcode(svgRef.current, barcodeValue, {
          format: 'CODE128',
          width: 1.3,
          height: 32,
          fontSize: 10,
          margin: 2,
        });
      } catch {
        // Shtrix-kod uchun mos bo'lmagan belgi bo'lsa — jim o'tkazamiz
      }
    }
  }, [barcodeValue]);

  return (
    <div className="flex flex-col items-center gap-0.5 rounded border border-ink/10 p-2 text-center">
      <p className="line-clamp-1 w-full text-[10px] font-medium text-ink">{name}</p>
      <p className="font-data text-xs font-bold text-ink">{formatNumber(price)} {t('som')}</p>
      <svg ref={svgRef} />
      <p className="font-data text-[9px] text-warm-gray">{sku}</p>
    </div>
  );
}
