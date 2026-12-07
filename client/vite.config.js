import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Halaman aplikasi tidak boleh disematkan di situs lain (clickjacking). Saat deploy, header yang sama
// dipasang di web server yang menyajikan folder dist/.
const HEADER_KEAMANAN = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export default defineConfig({
  plugins: [react()],
  preview: { headers: HEADER_KEAMANAN },
  server: {
    headers: HEADER_KEAMANAN,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
