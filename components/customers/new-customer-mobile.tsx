'use client';

import { useRouter } from 'next/navigation';
import { NewCustomerPage } from '@/components/pos/mobile-pos-pages';

/** Telefonda: Billz uslubidagi to'liq ekranli "Yangi mijoz" oynasi. */
export function NewCustomerMobile() {
  const router = useRouter();
  return (
    <NewCustomerPage
      initialName=""
      initialPhone=""
      onCancel={() => (window.history.length > 1 ? router.back() : router.push('/customers'))}
      onSaved={(c) => router.push(`/customers/${c.id}`)}
    />
  );
}
