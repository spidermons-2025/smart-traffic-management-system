import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { handleAnprHttpRequest } from './api/_anprProxy.js'

function anprDevProxyPlugin() {
  return {
    name: 'stms-anpr-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/anpr-scan', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        const token = env.PLATE_RECOGNIZER_API_TOKEN || process.env.PLATE_RECOGNIZER_API_TOKEN
        await handleAnprHttpRequest(req, res, token)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), anprDevProxyPlugin()],
})
