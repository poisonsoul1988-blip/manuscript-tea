import { fileURLToPath } from 'node:url'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
const apiOrigin = process.env.VITE_API_URL || 'http://127.0.0.1:3000'
export default defineConfig(({ isSsrBuild }) => ({
  base: process.argv.includes('dev') && !isSsrBuild ? '/app/' : '/',
  build: { assetsDir: 'private-assets' },
  plugins: [reactRouter(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  optimizeDeps: { entries: ['src/root.tsx', 'src/routes/**/*.tsx'] },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': apiOrigin, '/openapi': apiOrigin, '/docs': apiOrigin } },
}))

