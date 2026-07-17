'use client';

import { useState } from 'react';
import { exportToCSV, exportToExcel } from '@/lib/utils/export';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';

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
    <div className="flex gap-2 print:hidden">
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
  );
}
