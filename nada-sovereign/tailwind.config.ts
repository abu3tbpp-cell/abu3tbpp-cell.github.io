import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        oled: "#000000",
        text: "#e8f7fb",
        cyan: {
          DEFAULT: "#00e5ff",
          dim: "#00b7cc",
          soft: "#7af3ff",
        },
        panel: {
          DEFAULT: "#0a1216",
          2: "#0d171c",
        },
        muted: "#7fa8b3",
        danger: "#ff4d6d",
        ok: "#3dffb5",
        warn: "#ffc857",
      },
      boxShadow: {
        cyan: "0 0 30px rgba(0, 229, 255, 0.18)",
      },
      fontFamily: {
        arabic: ['"IBM Plex Sans Arabic"', "Tajawal", "sans-serif"],
        display: ['"Orbitron"', '"IBM Plex Sans Arabic"', "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;
