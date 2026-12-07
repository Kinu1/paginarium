import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({mode}) => {
  const { API_PROXY_TARGET } = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'API_PROXY_')
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy: { '/api': API_PROXY_TARGET || 'http://localhost:3000' } },
  }
})
