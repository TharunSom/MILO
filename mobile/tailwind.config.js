/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        milo: {
          cream: "#FAFBF9",
          sage: "#ECFDF5",
          mint: "#D1FAE5",
          emerald: "#15803D",
          bright: "#10B981",
          ink: "#0F172A",
        },
      },
    },
  },
  plugins: [],
};
