import { cx } from "./ui";

/**
 * Masam logo mark: a rounded green tile with a soft, single-stroke "M"
 * whose valley holds an amber dot — the person at their desk ("masam").
 * Keep in sync with src/app/icon.svg (favicon).
 */
export function MasamMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="Masam" className={cx("shrink-0", className)}>
      <rect width="40" height="40" rx="11" fill="#00684A" />
      <path
        d="M11 28.5V16a3.6 3.6 0 0 1 6.5-2.15L20 17.2l2.5-3.35A3.6 3.6 0 0 1 29 16v12.5"
        fill="none" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"
      />
      <circle cx="20" cy="26" r="2.6" fill="#F59E0B" />
    </svg>
  );
}

const SIZES = {
  md: { mark: 40, text: "text-[22px] leading-none" },
  lg: { mark: 52, text: "text-[30px] leading-none" },
} as const;

/** Mark + "Masam" wordmark. Used in the same spot (top-left) on every screen. */
export function MasamLogo({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  return (
    <div className={cx("flex items-center gap-3", className)}>
      <MasamMark size={s.mark} />
      <span className={cx("font-display font-extrabold tracking-tight text-on-surface", s.text)}>Masam</span>
    </div>
  );
}
