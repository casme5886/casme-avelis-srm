'use client';

import { useState } from 'react';
import Script from 'next/script';
import { MyOrdersPage } from '@/components/tg/my-orders-page';

/** Telegram Mini App: mijozning bot buyurtmalari (botdagi «🛒 Buyurtmalarim» tugmasi). */
export default function OrdersPage() {
  const [ready, setReady] = useState(false);
  return (
    <div className="min-h-screen bg-porcelain px-4 pb-10 pt-5">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onReady={() => setReady(true)} />
      <div className="mx-auto max-w-md">
        <MyOrdersPage ready={ready} />
      </div>
    </div>
  );
}
