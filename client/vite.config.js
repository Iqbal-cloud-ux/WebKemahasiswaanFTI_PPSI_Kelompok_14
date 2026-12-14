import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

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
