/**
 * Pastki menyu uchun to'liq bo'yalgan (filled) ikonkalar.
 * Faol bo'limda urg'u rangida, qolganlarida kulrang-ko'kda chiziladi;
 * ikkinchi darajali qismlar biroz ochroq (opacity) — ikki tonli ko'rinish.
 */
export type BottomGlyph = 'home' | 'catalog' | 'sale' | 'transactions' | 'menu';

export function BottomNavGlyph({ name, size = 26 }: { name: BottomGlyph; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;

  switch (name) {
    case 'home':
      return (
        <svg {...common} fill="currentColor">
          <path d="M10.6 2.55a2.2 2.2 0 0 1 2.8 0l7.2 5.95c.57.47.9 1.17.9 1.9v8.9A2.7 2.7 0 0 1 18.8 22h-3.3a1 1 0 0 1-1-1v-4.3a2.5 2.5 0 0 0-5 0V21a1 1 0 0 1-1 1H5.2a2.7 2.7 0 0 1-2.7-2.7v-8.9c0-.73.33-1.43.9-1.9l7.2-5.95Z" />
        </svg>
      );
    case 'catalog':
      return (
        <svg {...common} fill="currentColor">
          <path d="M2 3.2c0-.55.45-1 1-1h1.3c.9 0 1.68.62 1.9 1.5l.25 1H20a1.5 1.5 0 0 1 1.46 1.86l-1.6 6.6A2.5 2.5 0 0 1 17.44 15H8.2a2.5 2.5 0 0 1-2.43-1.9L4.3 4.2H3a1 1 0 0 1-1-1Z" />
          <rect x="10" y="8.2" width="6" height="1.8" rx=".9" fill="rgb(var(--surface))" opacity=".9" />
          <circle cx="8.5" cy="19.5" r="1.7" opacity=".45" />
          <circle cx="17" cy="19.5" r="1.7" opacity=".45" />
        </svg>
      );
    case 'sale':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" opacity=".45" />
          <rect x="7" y="7.5" width="10" height="6" rx="2" fill="currentColor" stroke="none" />
          <path d="M2.5 12h19" />
        </svg>
      );
    case 'transactions':
      return (
        <svg {...common} fill="currentColor">
          <rect x="4" y="2" width="16" height="20" rx="3.5" opacity=".45" />
          <rect x="8" y="8" width="5" height="1.8" rx=".9" />
          <rect x="8" y="11.2" width="8" height="1.8" rx=".9" />
          <rect x="8" y="14.4" width="6" height="1.8" rx=".9" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...common} fill="currentColor">
          <rect x="3" y="3" width="8" height="8" rx="2.5" />
          <rect x="13" y="3" width="8" height="8" rx="2.5" opacity=".45" />
          <rect x="3" y="13" width="8" height="8" rx="2.5" />
          <rect x="13" y="13" width="8" height="8" rx="2.5" />
        </svg>
      );
  }
}
