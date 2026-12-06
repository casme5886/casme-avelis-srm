'use client';

export function ProductEditHeader({ name, sku }: { name: string; sku: string }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-medium">{name}</h1>
      <p className="font-data text-sm text-warm-gray">{sku}</p>
    </div>
  );
}
