'use client';

import { useTranslation } from '@/lib/i18n/language-context';
import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { BarcodeScannerModal } from '@/components/products/barcode-scanner-modal';
import { addCustomerByQrAction } from '@/lib/actions/customers';

export type QrCustomer = { id: string; full_name: string; phone: string; bonus_balance: number };

/**
 * Mijozning Merko QR kodini (Telegram botdan) skanerlab, do'kon
 * mijozlari ro'yxatiga bir zumda qo'shish.
 */
export function CustomerQrScan({
  onAdded,
  render,
}: {
  onAdded: (c: QrCustomer, created: boolean) => void;
  render: (open: () => void, busy: boolean) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handle(code: string) {
    if (busy) return;
    if (!code.trim().startsWith('MERKO-C:')) {
      setErr(t('cq_not_merko'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await addCustomerByQrAction(code);
      if ('error' in r) {
        setErr(r.error);
        return;
      }
      setOpen(false);
      onAdded(r.customer, r.created);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {render(() => {
        setErr(null);
        setOpen(true);
      }, busy)}
      <BarcodeScannerModal open={open} onClose={() => setOpen(false)} onDetected={handle} continuous title={t('cq_title')} />
      {open && err && (
        <div className="fixed inset-x-4 bottom-8 z-[200] rounded-2xl bg-danger px-4 py-3 text-center text-[15px] font-medium text-white shadow-lg">{err}</div>
      )}
    </>
  );
}

export function QrIcon({ size = 22 }: { size?: number }) {
  return <QrCode size={size} />;
}
