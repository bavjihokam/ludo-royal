/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
    "./lib/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        royal: {
          950: "#070B1A",
          900: "#0D1430",
          800: "#151F47",
          700: "#1E2C63",
          600: "#2A3D82",
        },
        gold: {
          300: "#FDE08D",
          400: "#F8C856",
          500: "#F0AE2C",
          600: "#C98614",
        },
        ludo: {
          red: "#E63946",
          redDark: "#A41623",
          green: "#16A34A",
          greenDark: "#0F6E32",
          yellow: "#F59E0B",
          yellowDark: "#B45309",
          blue: "#2563EB",
          blueDark: "#1D4ED8",
        },
      },
      boxShadow: {
        royal: "0 14px 40px -12px rgba(0, 0, 0, 0.65)",
        gold: "0 0 24px rgba(240, 174, 44, 0.35)",
      },
      keyframes: {
        diceShake: {
          "0%, 100%": { transform: "rotate(0deg) scale(1)" },
          "20%": { transform: "rotate(-18deg) scale(1.12)" },
          "40%": { transform: "rotate(16deg) scale(0.95)" },
          "60%": { transform: "rotate(-12deg) scale(1.1)" },
          "80%": { transform: "rotate(10deg) scale(1.02)" },
        },
        tokenPulse: {
          "0%, 100%": { transform: "scale(1)", opacity: "0.9" },
          "50%": { transform: "scale(1.22)", opacity: "0.35" },
        },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "dice-shake": "diceShake 0.42s ease-in-out infinite",
        "token-pulse": "tokenPulse 1.15s ease-in-out infinite",
        "float-slow": "floatSlow 3.5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
