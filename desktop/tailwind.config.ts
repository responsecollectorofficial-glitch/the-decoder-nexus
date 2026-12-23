import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#FAF9F6",
        surface: "#FFFFFF",
        ink: { DEFAULT: "#0F172A", muted: "#475569", subtle: "#64748B" },
        rule: { DEFAULT: "#E2E8F0", strong: "#CBD5E1" },
        navy: { DEFAULT: "#1E3A5F", hover: "#162B47", soft: "#E8EEF5", tint: "#F1F5F9" },
        verified: { DEFAULT: "#166534", bg: "#F0FDF4", border: "#BBF7D0" },
        amberwarn: { DEFAULT: "#92400E", bg: "#FFFBEB", border: "#FDE68A" },
        crimson: { DEFAULT: "#991B1B", bg: "#FEF2F2", border: "#FECACA" },
      },
      fontFamily: {
        serif: ['"Newsreader"', "Georgia", "Cambria", "serif"],
        sans: ['"Inter"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
