import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class", // Never auto-activates from OS; strictly institutional light mode
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#FAF9F6",
        surface: "#FFFFFF",
        ink: {
          DEFAULT: "#0F172A",
          muted: "#475569",
          subtle: "#64748B",
        },
        rule: {
          DEFAULT: "#E2E8F0",
          strong: "#CBD5E1",
        },
        navy: {
          DEFAULT: "#1E3A5F",
          hover: "#162B47",
          tint: "#F1F5F9",
          soft: "#E8EEF5",
        },
        verified: {
          DEFAULT: "#166534",
          bg: "#F0FDF4",
          border: "#BBF7D0",
        },
        amberwarn: {
          DEFAULT: "#92400E",
          bg: "#FFFBEB",
          border: "#FDE68A",
        },
        crimson: {
          DEFAULT: "#991B1B",
          bg: "#FEF2F2",
          border: "#FECACA",
        },
      },
      fontFamily: {
        serif: ["var(--font-newsreader)", "Georgia", "Cambria", "serif"],
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.04)",
        "card-hover": "0 4px 12px rgba(15, 23, 42, 0.06)",
        popover: "0 10px 25px -5px rgba(15, 23, 42, 0.1), 0 4px 10px -6px rgba(15, 23, 42, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
