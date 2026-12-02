import type { Config } from "tailwindcss";
import forms from "@tailwindcss/forms";

// Design tokens ported 1:1 from the Stitch "Bank Agent Experience Hub" design.
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#00684A", "on-primary": "#FFFFFF", "primary-hover": "#005139",
        "primary-container": "#E8F5EF", "on-primary-container": "#004E36",
        amber: "#D97706", "on-amber": "#2A2A2A", "amber-container": "#FEF3C7", "on-amber-container": "#92400E",
        background: "#F4F6F8", "on-background": "#1E293B",
        surface: "#F4F6F8", "on-surface": "#1E293B",
        "surface-card": "#FFFFFF", "on-surface-card": "#1E293B",
        "surface-subtle": "#F8FAFC", "on-surface-subtle": "#334155",
        "surface-muted": "#E2E8F0", "on-surface-muted": "#475569",
        outline: "#CBD5E1", "outline-variant": "#E2E8F0", "text-muted": "#64748B",
        success: "#047857", "on-success": "#FFFFFF", "success-container": "#ECFDF5", "on-success-container": "#065F46",
        warning: "#B45309", "on-warning": "#FFFFFF", "warning-container": "#FFFBEB", "on-warning-container": "#92400E",
        error: "#B91C1C", "on-error": "#FFFFFF", "error-container": "#FEF2F2", "on-error-container": "#991B1B",
      },
      borderRadius: { sm: "6px", DEFAULT: "8px", md: "12px", lg: "16px", full: "9999px" },
      spacing: {
        "gutter-xs": "4px", "gutter-sm": "8px", "gutter-md": "12px", "gutter-lg": "16px", "gutter-xl": "20px",
        "card-pad": "20px", "page-pad": "24px",
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', "sans-serif"], headline: ['"Plus Jakarta Sans"', "sans-serif"],
        title: ['"Plus Jakarta Sans"', "sans-serif"], body: ['"Inter"', "sans-serif"], label: ['"Inter"', "sans-serif"],
        mono: ['"Spline Sans Mono"', "monospace"],
      },
      fontSize: {
        "display-md": ["36px", { lineHeight: "44px", letterSpacing: "-0.5px", fontWeight: "700" }],
        "headline-lg": ["24px", { lineHeight: "32px", letterSpacing: "-0.25px", fontWeight: "700" }],
        "headline-md": ["18px", { lineHeight: "26px", letterSpacing: "-0.15px", fontWeight: "600" }],
        "title-md": ["15px", { lineHeight: "22px", fontWeight: "600" }],
        "body-md": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-sm": ["13px", { lineHeight: "18px", fontWeight: "400" }],
        "label-lg": ["13px", { lineHeight: "18px", fontWeight: "600" }],
        "label-sm": ["11px", { lineHeight: "16px", letterSpacing: "0.2px", fontWeight: "600" }],
        "mono-sm": ["12px", { lineHeight: "16px", fontWeight: "500" }],
      },
      transitionDuration: { "state-change": "120ms", "surface-enter": "220ms", "surface-exit": "150ms" },
    },
  },
  plugins: [forms],
} satisfies Config;
