"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useSession } from "@/lib/session";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Icon({ name, className, filled }: { name: string; className?: string; filled?: boolean }) {
  return (
    <span aria-hidden className={cx("material-symbols-outlined", className)} style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}>
      {name}
    </span>
  );
}

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={cx("bg-surface-card border border-outline-variant rounded-md shadow-sm", className)}>{children}</section>;
}

export function SectionTitle({ icon, title, right }: { icon?: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-sm">
        {icon && <Icon name={icon} className="text-[20px] text-primary" />}
        <h2 className="font-headline text-headline-md text-on-surface">{title}</h2>
      </div>
      {right}
    </div>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
export function Button({ variant = "primary", className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-primary text-on-primary hover:bg-primary-hover",
    secondary: "border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-subtle",
    ghost: "text-primary hover:underline px-1",
    danger: "border border-outline-variant bg-surface-card text-on-surface hover:bg-error-container hover:text-on-error-container",
  };
  return (
    <button
      type="button"
      {...rest}
      className={cx("inline-flex items-center justify-center gap-gutter-xs px-3 py-1.5 rounded font-label text-label-lg transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed", styles[variant], className)}
    >
      {children}
    </button>
  );
}

type Tone = "neutral" | "primary" | "amber" | "success" | "warning" | "error";
export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-surface-muted text-on-surface-muted",
    primary: "bg-primary-container text-on-primary-container",
    amber: "bg-amber-container text-on-amber-container",
    success: "bg-success-container text-on-success-container",
    warning: "bg-warning-container text-on-warning-container",
    error: "bg-error-container text-on-error-container",
  };
  return <span className={cx("inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap tabular-nums", tones[tone], className)}>{children}</span>;
}

const AVATAR_COLORS = ["#00684A", "#D97706", "#2563EB", "#7C3AED", "#DB2777", "#0891B2", "#65A30D", "#B45309"];
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const color = AVATAR_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <span className="inline-flex items-center justify-center rounded-full text-white font-label shrink-0"
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }} aria-hidden>
      {initials}
    </span>
  );
}

export function ProgressRing({ value, size = 44, stroke = 3.5, color = "#D97706", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = 24 - stroke / 2 - 1;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
      <svg className="-rotate-90 absolute inset-0" viewBox="0 0 48 48" width={size} height={size} aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} strokeLinecap="round" />
      </svg>
      {children}
    </div>
  );
}

export function Bar({ value, tone = "primary" }: { value: number; tone?: "primary" | "amber" | "error" | "success" }) {
  const bg = { primary: "bg-primary", amber: "bg-amber", error: "bg-error", success: "bg-success" }[tone];
  return (
    <div className="w-full h-2 rounded-full bg-surface-muted overflow-hidden">
      <div className={cx("h-full rounded-full transition-all duration-surface-enter", bg)} style={{ width: `${Math.min(100, Math.max(2, value))}%` }} />
    </div>
  );
}

export function Drawer({ open, title, subtitle, onClose, children, footer }: { open: boolean; title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-on-surface/40 flex justify-end" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-md bg-surface-card border-l border-outline-variant min-h-screen p-card-pad flex flex-col justify-between shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-col gap-gutter-lg overflow-y-auto">
          <div className="flex items-center justify-between pb-gutter-md border-b border-outline-variant">
            <div>
              <h3 className="font-headline text-headline-md text-on-surface">{title}</h3>
              {subtitle && <p className="font-body text-body-sm text-on-surface-muted">{subtitle}</p>}
            </div>
            <button type="button" aria-label="Kapat" onClick={onClose} className="text-on-surface-muted hover:text-on-surface"><Icon name="close" className="text-[22px]" /></button>
          </div>
          {children}
        </div>
        {footer && <div className="flex justify-end gap-gutter-sm pt-gutter-lg border-t border-outline-variant mt-gutter-lg">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-label text-label-sm text-on-surface-subtle">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "w-full rounded border-outline-variant bg-surface-subtle font-body text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary";

export function Empty({ icon = "inbox", text }: { icon?: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-gutter-sm py-8 text-on-surface-muted">
      <Icon name={icon} className="text-[28px]" />
      <p className="font-body text-body-sm text-center">{text}</p>
    </div>
  );
}

export function Loading() {
  return <div className="flex items-center gap-2 text-on-surface-muted font-body text-body-sm p-4"><Icon name="progress_activity" className="animate-spin text-[18px]" /> Yükleniyor…</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="rounded border border-error/30 bg-error-container text-on-error-container p-3 font-body text-body-sm">{message}</div>;
}

export function Toaster() {
  const { toasts } = useSession();
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx("rounded-md border shadow-lg p-3 bg-surface-card",
          t.tone === "error" ? "border-error/40" : t.tone === "success" ? "border-success/40" : "border-outline-variant")}>
          <p className="font-label text-label-lg text-on-surface">{t.title}</p>
          {t.body && <p className="font-body text-body-sm text-on-surface-muted mt-0.5 line-clamp-2">{t.body}</p>}
        </div>
      ))}
    </div>
  );
}
