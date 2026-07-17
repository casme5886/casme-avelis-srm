import type { ReactNode } from 'react';

/**
 * Ro'yxat bo'sh bo'lganda ko'rsatiladi — "хеч нарса топилмади" o'rniga
 * NIMA QILISH KERAKLIGINI aytadi (frontend-design tamoyili: bo'sh
 * ekran — harakatga taklif).
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="max-w-sm text-sm text-warm-gray">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
