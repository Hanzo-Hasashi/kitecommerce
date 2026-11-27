import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        kite: { 50: "#EEF4FF", 100: "#DCE8FF", 200: "#B9D1FF", 500: "#1F6BFF", 600: "#0B57F5", 700: "#0846C7" },
        navy: { 700: "#14284F", 800: "#0E1D3D", 900: "#0A1633" },
        surface: "#F4F7FC",
        ink: { DEFAULT: "#0A1633", soft: "#4A5878", faint: "#8592AD" },
        line: "#E3E9F4",
      },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"] },
      borderRadius: { xl2: "1.25rem" },
      boxShadow: { card: "0 1px 2px rgba(10,22,51,.04), 0 8px 24px -12px rgba(10,22,51,.12)", pop: "0 12px 40px -12px rgba(11,87,245,.35)" },
    },
  },
  plugins: [],
};
export default config;
