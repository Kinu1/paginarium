import { defineConfig, loadEnv, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// Production hosts map these public URLs to the same two HTML entrypoints.
function usePageRoutes(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((request, _response, next) => {
    if (request.method === 'GET' || request.method === 'HEAD') {
      const url = request.url ?? ''
      const path = url.split('?', 1)[0]
      const entry = /^\/(app|conta\/acao)\/?$/.test(path) ? '/app/index.html'
        : /^\/sobre\/?$/.test(path) ? '/index.html' : null
      if (entry) request.url = entry + url.slice(path.length)
    }
    next()
  })
}

export default defineConfig(({mode}) => {
  const { API_PROXY_TARGET } = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'API_PROXY_')
  return {
    plugins: [
      { name: 'paginarium-page-routes', configureServer: usePageRoutes, configurePreviewServer: usePageRoutes },
      react(), tailwindcss(),
    ],
    build: {
      rollupOptions: {
        input: {
          app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
          landing: fileURLToPath(new URL('./index.html', import.meta.url)),
        },
      },
    },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy: { '/api': API_PROXY_TARGET || 'http://localhost:3000' } },
  }
})
