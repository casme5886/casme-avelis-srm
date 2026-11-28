/* eslint-disable @next/next/no-img-element */

/** Merko belgisi (do'kon peshtoqli "m"). Nisbati ~1.37 : 1. */
export function MerkoMark({ height = 32, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src="/brand/merko-mark.png"
      alt="Merko"
      height={height}
      width={Math.round(height * 1.37)}
      style={{ height, width: 'auto' }}
      className={`select-none ${className}`}
      draggable={false}
    />
  );
}

/** To'liq logotip: belgi + "merko" yozuvi. Tungi rejimda yozuv oq rangda. */
export function MerkoLogo({ height = 32, className = '' }: { height?: number; className?: string }) {
  const wordH = Math.round(height * 0.78);
  return (
    <span className={`inline-flex items-center gap-[0.35em] ${className}`} style={{ fontSize: height }} aria-label="Merko">
      <MerkoMark height={height} />
      <img
        src="/brand/merko-word.png"
        alt=""
        aria-hidden="true"
        style={{ height: wordH, width: 'auto' }}
        className="select-none dark:hidden"
        draggable={false}
      />
      <img
        src="/brand/merko-word-light.png"
        alt=""
        aria-hidden="true"
        style={{ height: wordH, width: 'auto' }}
        className="hidden select-none dark:block"
        draggable={false}
      />
    </span>
  );
}
