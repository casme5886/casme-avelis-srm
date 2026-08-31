'use client';

import { useState } from 'react';
import { Download, Printer, MoreHorizontal } from 'lucide-react';
import { exportToCSV, exportToExcel } from '@/lib/utils/export';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';

export function ExportButtons({
  filename,
  data,
}: {
  filename: string;
  data: Record<string, unknown>[];
}) {
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const { t } = useTranslation();

  async function handleExcelExport() {
    setIsExportingExcel(true);
    try {
      await exportToExcel(filename, data);
    } finally {
      setIsExportingExcel(false);
    }
  }

  return (
    <>
      {/* Desktop (sm+): uchta alohida tugma yonma-yon. */}
      <div className="hidden gap-2 print:hidden sm:flex">
        <Button size="sm" variant="secondary" onClick={() => exportToCSV(filename, data)}>
          CSV
        </Button>
        <Button size="sm" variant="secondary" onClick={handleExcelExport} disabled={isExportingExcel}>
          {isExportingExcel ? t('downloading') : 'Excel'}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => window.print()}>
          {t('print_button')}
        </Button>
      </div>

      {/* ✅ YANGI: mobilda (sm dan kichik) CSV / Excel / Chop etish bitta
          "..." (ko'proq) tugmasi ostiga yashiriladi — joy tejash uchun,
          mahsulotlar sahifasidagi bilan bir xil uslub. */}
      <div className="sm:hidden print:hidden">
        <Dropdown
          align="right"
          trigger={
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink/10 bg-surface text-ink transition-colors hover:bg-ink/5">
              <MoreHorizontal size={18} />
            </span>
          }
          items={[
            { label: 'CSV', icon: <Download size={15} />, onClick: () => exportToCSV(filename, data) },
            {
              label: isExportingExcel ? t('downloading') : 'Excel',
              icon: <Download size={15} />,
              onClick: handleExcelExport,
              disabled: isExportingExcel,
            },
            { label: t('print_button'), icon: <Printer size={15} />, onClick: () => window.print() },
          ]}
        />
      </div>
    </>
  );
}
