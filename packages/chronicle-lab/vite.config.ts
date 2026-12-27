// The workbench page (`npm run lab:ui`): a local page over the runs folder.
// The page's API (src/api.ts) runs inside this dev server as middleware,
// loaded through Vite so the lab's TypeScript and the 7 Ages package need no
// build. It listens on 127.0.0.1 only: the API reads and writes files. It also
// answers to a Tailscale name (`tailscale serve`), the way to reach it over https.
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const api = resolve(import.meta.dirname, 'src/api.ts')

function labApi(): Plugin {
  return {
    name: 'chronicle-lab-api',
    configureServer(server) {
      // Loaded per request: Vite hands back its cached module until a file it
      // imports changes, so an edit to a stage's code is used by the next run.
      const jobs = new Map()
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        server.ssrLoadModule(api).then((m) => m.createApi({ jobs }).handle(req, res, next)).catch((e: unknown) => {
          res.statusCode = 500
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
        })
      })
    },
  }
}

export default defineConfig({
  // The game packages are workspace TypeScript: run them through Vite (and watch them) rather than load them as Node packages.
  ssr: { noExternal: [/^@game-platform\//] },
  root: resolve(import.meta.dirname, 'ui'),
  // Tailwind only for watch.html, which shows the game's own board (ui/watch.css).
  plugins: [react(), tailwindcss(), labApi()],
  server: { host: '127.0.0.1', port: 5190, open: true, allowedHosts: ['.ts.net'], fs: { allow: [resolve(import.meta.dirname, '../..')] } },
})
