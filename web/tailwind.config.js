/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        milo: {
          cream: "#FAFBF9",
          sage: "#ECFDF5",
          mint: "#D1FAE5",
          emerald: "#15803D",
          emeraldBright: "#10B981",
          ink: "#0F172A",
        },
      },
    },
  },
  plugins: [],
};
