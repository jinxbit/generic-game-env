import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'
// Registers this deployment's games before anything runs their rules.
import './games/registry'

// Dev server only (stripped from builds). A phone drops a backgrounded tab's
// socket, and Vite's client answers a lost socket with location.reload(), so
// every return from another app reloaded the page. Vite awaits this listener
// before reloading, so never settling keeps the page as it was. The cost: after
// a drop the phone gets no more hot updates until it is refreshed by hand.
if (import.meta.hot && window.matchMedia('(pointer: coarse)').matches) {
  import.meta.hot.on('vite:ws:disconnect', () => new Promise<void>(() => {}))
}

const root = createRoot(document.getElementById('root')!)

// Dynamically imported so a missing Supabase env var (thrown from
// src/lib/supabase.ts at module load) shows a readable message instead of a
// blank white screen with only a console error.
import('./App.tsx')
  .then(({ default: App }) => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  })
  .catch((error: unknown) => {
    root.render(
      <div className="mx-auto max-w-lg p-8 text-neutral-100">
        <h1 className="text-xl font-semibold text-red-400">Configuration error</h1>
        <p className="mt-2 text-neutral-400">{error instanceof Error ? error.message : String(error)}</p>
      </div>,
    )
  })
