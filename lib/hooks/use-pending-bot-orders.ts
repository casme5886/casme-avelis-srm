'use client';

import { useSyncExternalStore } from 'react';
import { pendingShopOrdersAction } from '@/lib/actions/shop-orders';

/**
 * Botdan kelgan, tasdiqlanmagan buyurtmalar — bitta umumiy so'rov (har 20 s,
 * sahifa yashirin bo'lsa 60 s). Qo'ng'iroqcha, pastki «Sotuv» nuqtasi va
 * jonli banner shu ma'lumotdan foydalanadi.
 */
export type PendingBotOrders = Awaited<ReturnType<typeof pendingShopOrdersAction>>;

const EMPTY: PendingBotOrders = { enabled: false, count: 0, latest: [] };
let state: PendingBotOrders = EMPTY;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

async function tick() {
  try {
    state = await pendingShopOrdersAction();
    subs.forEach((f) => f());
  } catch {}
  if (subs.size) timer = setTimeout(tick, document.hidden ? 60_000 : 20_000);
  else running = false;
}

function subscribe(cb: () => void) {
  subs.add(cb);
  if (!running) {
    running = true;
    void tick();
  }
  return () => {
    subs.delete(cb);
    if (!subs.size && timer) {
      clearTimeout(timer);
      timer = null;
      running = false;
    }
  };
}

export function usePendingBotOrders(enabled = true): PendingBotOrders {
  return useSyncExternalStore(
    enabled ? subscribe : () => () => {},
    () => (enabled ? state : EMPTY),
    () => EMPTY
  );
}

/** Buyurtma holati o'zgarganda — belgilarni darhol yangilash (20 s kutmasdan). */
export function refreshPendingBotOrders() {
  if (!subs.size) return;
  if (timer) clearTimeout(timer);
  void tick();
}
