import type { Config } from "tailwindcss";

// Design tokens per Master Specification Section 13.1.
// This is the ONLY palette/type source for Vanessa — no per-module overrides (Section 17.1).
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#0A0A0F",
        surface: "#13131A",
        "surface-elevated": "#1C1C26",
        border: "#2A2A3A",
        "text-primary": "#EEEEF0",
        "text-secondary": "#8888A0",
        "accent-primary": "#6366F1",
        "accent-secondary": "#22D3EE",
        fact: "#34D399",
        ai: "#A78BFA",
        danger: "#EF4444",
        warning: "#F59E0B",
        success: "#10B981",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      borderRadius: {
        DEFAULT: "8px",
      },
    },
  },
  plugins: [],
};

export default config;
