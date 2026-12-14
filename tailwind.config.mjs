import typography from "@tailwindcss/typography";
import forms from "@tailwindcss/forms";
import lineClamp from "@tailwindcss/line-clamp";

export default {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./pages/**/*.{js,ts,jsx,tsx}",
  ],
  plugins: [
    typography,
    forms,
    lineClamp,
  ],
};