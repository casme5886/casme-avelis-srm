import type { ReactNode } from 'react';

/**
 * Barcha jadvallarni shu bilan o'rash tavsiya etiladi — kichik ekranda
 * ustunlar siqilib, o'qib bo'lmas holga kelish o'rniga gorizontal
 * scroll paydo bo'ladi.
 *
 * ⚠️ RETROFIT ESLATMASI: bu komponent avvalgi modullardagi (products,
 * warehouse/stock, orders, customers, suppliers, promotions,
 * gift-cards) jadvallarga ham qo'llanishi kerak — ular hozircha
 * to'g'ridan-to'g'ri `<table>` ishlatadi, wrapper'siz. Bu SQL/UI patch
 * emas, balki mexanik "retrofit" ishi — SQL patch ro'yxatida alohida
 * eslatib o'tilgan.
 */
export function TableScroll({ children }: { children: ReactNode }) {
  return <div className="w-full overflow-x-auto">{children}</div>;
}
