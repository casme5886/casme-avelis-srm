'use client';

import { useState, useRef } from 'react';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { cn } from '@/lib/utils';

export type DropdownItem = {
  label: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  icon?: React.ReactNode;
};

export function Dropdown({
  trigger,
  items,
  align = 'right',
}: {
  trigger: React.ReactNode;
  items: DropdownItem[];
  align?: 'left' | 'right';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useFocusTrap(containerRef, isOpen, () => setIsOpen(false));

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="inline-flex"
      >
        {trigger}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            className={cn(
              'absolute z-50 mt-2 min-w-[180px] rounded-lg border border-ink/10 bg-surface p-1 shadow-lg animate-scale-in',
              align === 'right' ? 'right-0' : 'left-0'
            )}
          >
            {items.map((item) => (
              <button
                key={item.label}
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setIsOpen(false);
                  item.onClick();
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm transition-colors disabled:opacity-40',
                  item.tone === 'danger' ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-ink/5'
                )}
              >
                {item.icon && <span aria-hidden="true">{item.icon}</span>}
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
