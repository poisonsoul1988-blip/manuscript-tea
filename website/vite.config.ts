import { fileURLToPath } from 'node:url'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { publicPaths } from './src/lib/public-paths'
const apiOrigin = process.env.VITE_API_URL || 'http://127.0.0.1:3000'
const workspaceOrigin = process.env.VITE_WORKSPACE_PROXY_TARGET || 'http://127.0.0.1:5173'
export default defineConfig({
  plugins: [reactRouter(), tailwindcss(), {
    name: 'public-static-preview',
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        const [pathname, query] = (request.url ?? '/').split('?')
        const path = pathname.replace(/\/$/, '')
        // Preview must serve each pre-rendered document before Vite's root SPA fallback.
        if (path && publicPaths.includes(path) && request.headers.accept?.includes('text/html')) {
          request.url = path + '/index.html' + (query ? '?' + query : '')
        }
        next()
      })
    },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  optimizeDeps: { entries: ['src/root.tsx', 'src/routes/**/*.tsx'] },
  server: { host: '127.0.0.1', port: 4321, strictPort: true, proxy: {
    '/api': apiOrigin, '/openapi': apiOrigin, '/docs': apiOrigin,
    '/health': apiOrigin, '/private-assets': workspaceOrigin, '/app': { target: workspaceOrigin, ws: true },
  } },
})

