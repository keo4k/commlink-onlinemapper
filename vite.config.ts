import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base: '/' – nötig für die Kurz-URLs (/ABCD1234)
export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  // lokal: PHP-API vom Live-Server nutzen
  server: { proxy: { '/api': { target: 'https://commlink.olekrieger.de', changeOrigin: true } } },
  test: { environment: 'jsdom', globals: true },
})
