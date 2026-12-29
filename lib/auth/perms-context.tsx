'use client';

import { createContext, useContext, type ReactNode } from 'react';

/** isOwner — bosh administrator (filialga bog'lanmagan admin yoki Merko bosh admini). */
export type Perms = { role: string; canSeeCost: boolean; canWholesale: boolean; isAdmin: boolean; isOwner?: boolean; canManageShift?: boolean; canWriteOff?: boolean };

const PermsContext = createContext<Perms>({ role: 'operator', canSeeCost: false, canWholesale: false, isAdmin: false });

export function PermsProvider({ value, children }: { value: Perms; children: ReactNode }) {
  return <PermsContext.Provider value={value}>{children}</PermsContext.Provider>;
}

/** Joriy xodim huquqlari (tan narx, ulgurji savdo) — klient komponentlar uchun. */
export function usePerms() {
  return useContext(PermsContext);
}
