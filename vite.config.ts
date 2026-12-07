import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * In sviluppo serve /api/* con lo stesso codice della Netlify Function,
 * salvando i dati in .data/dev-db.json. PIN predefinito in sviluppo: 1234.
 */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    async configureServer(server) {
      const env: Record<string, string> = { APP_PIN: '1234', ...loadEnv(server.config.mode, process.cwd(), '') }
      const { memoryKV } = await server.ssrLoadModule('/server/kv.ts')
      const kv = memoryKV(env.DEV_DB_FILE || '.data/dev-db.json')
      server.middlewares.use('/api', async (req, res) => {
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const { handleApi } = await server.ssrLoadModule('/server/api.ts')
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        const r: Response = await handleApi(
          new Request(`http://localhost/api${req.url}`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
          }),
          kv,
          env,
        )
        res.statusCode = r.status
        r.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await r.arrayBuffer()))
      })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    devApi(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Spesa Bowling Lucca',
        short_name: 'Spesa',
        description: 'Lista della spesa condivisa dello staff del Bowling Lucca',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1c1c1c',
        theme_color: '#1c1c1c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Aggiungi', url: '/#aggiungi' },
          { name: 'Modalità spesa', url: '/#spesa' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
