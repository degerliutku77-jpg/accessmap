import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}", "./standalone/**/*.{ts,tsx,html}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#050d1f", 900: "#0b1a3a", 800: "#12264f", 700: "#1b3566", 600: "#284a85", 500: "#3a5fa3" },
        teal: { 50: "#effefb", 100: "#c8fff4", 200: "#92fde9", 300: "#5eead4", 400: "#2dd4bf", 500: "#14b8a6", 600: "#0d9488", 700: "#0f766e" },
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "Segoe UI", "Roboto", "sans-serif"] },
      boxShadow: {
        float: "0 10px 40px -10px rgba(5,13,31,.35), 0 2px 8px -2px rgba(5,13,31,.15)",
        glow: "0 0 0 4px rgba(20,184,166,.25)",
      },
      keyframes: {
        "slide-up": { from: { transform: "translateY(16px)", opacity: "0" }, to: { transform: "translateY(0)", opacity: "1" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "pulse-ring": { "0%": { transform: "scale(.6)", opacity: ".9" }, "100%": { transform: "scale(2.4)", opacity: "0" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "slide-up": "slide-up .35s cubic-bezier(.2,.8,.2,1) both",
        "fade-in": "fade-in .3s ease both",
        "pulse-ring": "pulse-ring 1.8s cubic-bezier(.2,.6,.4,1) infinite",
        shimmer: "shimmer 1.4s infinite",
      },
    },
  },
  plugins: [],
};
export default config;
