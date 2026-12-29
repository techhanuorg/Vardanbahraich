/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        wp: {
          bg: '#f0f0f1',
          sidebar: '#1d2327',
          sidebarHover: '#2c3338',
          sidebarActive: '#2271b1',
          primary: '#2271b1',
          primaryHover: '#135e96',
          border: '#c3c4c7',
          card: '#ffffff',
          text: '#2c3338',
          textMuted: '#646970',
          success: '#008a20',
          warning: '#dba617',
          danger: '#d63638'
        }
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif']
      }
    },
  },
  plugins: [],
}
