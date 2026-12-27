import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { SITE } from './src/site.ts'

// Unique per build so the client can detect a newer deploy is live.
const buildId = Date.now().toString(36)

// Vercel populates these in `process.env` for every Build Step automatically —
// no "Automatically expose System Environment Variables" toggle needed, since
// that setting only governs Serverless/Edge Function *runtime* env, not the
// build. Empty outside Vercel (local dev, CI, tests), which the environment
// badge already treats as "nothing to show".
const gitCommitRef = process.env.VERCEL_GIT_COMMIT_REF ?? ''
const gitCommitSha = process.env.VERCEL_GIT_COMMIT_SHA ?? ''

/** Fills index.html's %SITE_TITLE%/%SITE_TAGLINE% placeholders from src/site.ts. */
function siteBranding(): Plugin {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  return {
    name: 'site-branding',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_TITLE%', escape(SITE.title)).replaceAll('%SITE_SHORT_NAME%', escape(SITE.shortName)).replaceAll('%SITE_TAGLINE%', escape(SITE.tagline))
    },
  }
}

/** Emits version.json into the build output so running tabs can poll for a newer buildId. */
function writeVersionFile(): Plugin {
  let outDir = 'dist'
  return {
    name: 'write-version-file',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      writeFileSync(resolve(process.cwd(), outDir, 'version.json'), JSON.stringify({ buildId }))
    },
  }
}

/** Package tests that `vi.mock` a module, so they can't share a module graph with others (see `test.projects`). */
const mocksModules = ['packages/chronicle-lab/src/__tests__/batchWriter.test.ts']

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    writeVersionFile(),
    siteBranding(),
    VitePWA({
      // Custom src/sw.ts (not the default generated worker) so it can also
      // handle `push`/`notificationclick` for turn notifications — see that
      // file's doc comment for why navigations are deliberately left alone.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        // Only the hashed, content-addressed build output — never index.html
        // or version.json, which must always be fetched fresh.
        globPatterns: ['assets/**/*.{js,css,woff2}'],
      },
      registerType: 'autoUpdate',
      devOptions: { enabled: false },
      manifest: {
        // Site branding — src/site.ts, the one place to change it.
        name: SITE.title,
        short_name: SITE.shortName,
        description: SITE.tagline,
        start_url: '/',
        display: 'standalone',
        background_color: '#0a0a0a',
        theme_color: '#0a0a0a',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // Listen on all interfaces so the dev server is reachable from other devices on the LAN.
  server: { host: true },
  // The computer players' worker (src/games/computerPlayer.worker.ts) downloads the game it plays, which needs module workers.
  // Outside assets/, as the play-test page below: only a room with a computer player should fetch it, so it isn't precached.
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'worker-assets/[name]-[hash].js', chunkFileNames: 'worker-assets/[name]-[hash].js' } } },
  build: {
    rollupOptions: {
      // A second page: 7 Ages' play-test page for the manual test cases
      // (packages/seven-ages/ux/playtest.tsx), served at /playtest (vercel.json).
      // Its own files go to playtest-assets/, outside assets/, so the app's service
      // worker never precaches them (the page carries source text for its
      // "changed since it passed" check).
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        playtest: resolve(import.meta.dirname, 'packages/seven-ages/ux/playtest.html'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'playtest' ? 'playtest-assets/[name]-[hash].js' : 'assets/[name]-[hash].js'),
        chunkFileNames: (chunk) => (chunk.moduleIds.some((id) => id.endsWith('?raw') || id.includes('/packages/seven-ages/ux/') || id.includes('/packages/seven-ages/effects/')) ? 'playtest-assets/[name]-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
    __GIT_COMMIT_REF__: JSON.stringify(gitCommitRef),
    __GIT_COMMIT_SHA__: JSON.stringify(gitCommitSha),
  },
  test: {
    globals: true,
    // Three projects, so each file only pays for what it needs. A DOM costs about
    // half a second per file and most files are pure rules tests, so `.test.ts`
    // runs in plain Node and `.test.tsx` in jsdom. A `.test.ts` that does need a
    // DOM (a hook, a rendered string) says so in its first line:
    // `// @vitest-environment jsdom`.
    //
    // `packages` also shares one module graph per worker (isolate: false) instead
    // of loading every game again for each file. So a test in a package must not
    // leave anything behind: restore its spies and undo any global it stubs. A file
    // that mocks a module is listed in `mocksModules` and runs with the platform's
    // own tests, which stay isolated.
    //
    // `dom` tests get 30 seconds: one that plays a game forward and draws the whole
    // 7 Ages table takes 2 to 3 seconds alone, and went past the default 5 on a
    // busy CI runner (27 Dec 2026).
    projects: [
      { extends: true, test: { name: 'packages', environment: 'node', isolate: false, include: ['packages/**/*.test.ts'], exclude: [...configDefaults.exclude, ...mocksModules], setupFiles: ['./src/test/setup.ts'] } },
      { extends: true, test: { name: 'platform', environment: 'node', include: ['src/**/*.test.ts', ...mocksModules], setupFiles: ['./src/test/setup.ts'] } },
      { extends: true, test: { name: 'dom', environment: 'jsdom', testTimeout: 30_000, include: ['**/*.test.tsx'], setupFiles: ['./src/test/setup.ts', './src/test/setupDom.ts'] } },
    ],
    alias: {
      'jsr:@supabase/supabase-js@2': '@supabase/supabase-js',
    },
  },
})
