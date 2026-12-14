import type { Config } from "tailwindcss";

// V2-inspired editorial palette. Existing semantic tokens stay intact.
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F6F3EE",
        surface: "#FFFCF8",
        "surface-elevated": "#EEE9E2",
        border: "#DDD6CB",
        "text-primary": "#231C36",
        "text-secondary": "#61596F",
        "accent-primary": "#5B2CF4",
        "accent-secondary": "#126D84",
        fact: "#157253",
        ai: "#6940B7",
        danger: "#B52943",
        warning: "#945515",
        success: "#147653",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
        serif: ["Georgia", "Cambria", "Times New Roman", "serif"],
      },
      borderRadius: {
        DEFAULT: "8px",
      },
    },
  },
  plugins: [],
};

export default config;
