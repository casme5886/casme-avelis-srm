'use client';

export function ProductEditHeader({ name, sku }: { name: string; sku: string }) {
  return (
    <div>
      <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{name}</h1>
      <p className="font-data text-sm text-warm-gray">{sku}</p>
    </div>
  );
}
