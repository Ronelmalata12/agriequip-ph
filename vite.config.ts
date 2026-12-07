import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  cacheDir: '.cache/vite',
  server: { proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT || 3001}`, changeOrigin: false } } },
  preview: { proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT || 3001}`, changeOrigin: false } } },
})
