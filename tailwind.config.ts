import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#F1F3F6",
          100: "#E1E5EC",
          200: "#C3CAD8",
          300: "#98A2B8",
          400: "#5C6885",
          500: "#3A4666",
          600: "#2A3450",
          700: "#1F2740",
          800: "#181E33",
          900: "#13182B",
          lime: "#CEDA51",
          "lime-dark": "#8E9A28",
          "lime-soft": "#F6F9E2",
          sky: "#7EC6EE",
          "sky-dark": "#2E8BC4",
          "sky-soft": "#EAF6FD",
          gray: "#B2B2B2",
          surface: "#F2F2F2",
        },
      },
    },
  },
  plugins: [],
};
export default config;
