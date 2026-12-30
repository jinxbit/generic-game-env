import { Suspense } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom'
import { PRACTICES, type Practice } from './games/practice'
import { HomePage } from './pages/HomePage'
import { MyGamesPage } from './pages/MyGamesPage'
import { ProfilePage } from './pages/ProfilePage'
import { PublicRoomsPage } from './pages/PublicRoomsPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { EnvironmentBadge } from './components/EnvironmentBadge.tsx'
import { resolveEnvironmentBadge } from './components/environmentBadge'
import { UpdateBanner } from './components/UpdateBanner'
import { useAppUpdateAvailable } from './hooks/useAppUpdateAvailable'
import { lazyPage } from './lib/lazyPage'

// The pages that create, set up or draw a game are loaded when first opened, as
// the admin's pages are (and each game's own React half only when that game is:
// src/games/ui.ts). The rest is what a visit usually starts with.
const AdminImportPage = lazyPage(() => import('./pages/AdminImportPage').then((m) => m.AdminImportPage))
const AdminRoomsPage = lazyPage(() => import('./pages/AdminRoomsPage').then((m) => m.AdminRoomsPage))
const CreateGamePage = lazyPage(() => import('./pages/CreateGamePage').then((m) => m.CreateGamePage))
const GameAssetsPage = lazyPage(() => import('./pages/GameAssetsPage').then((m) => m.GameAssetsPage))
const GamePage = lazyPage(() => import('./pages/GamePage').then((m) => m.GamePage))
const LobbyPage = lazyPage(() => import('./pages/LobbyPage').then((m) => m.LobbyPage))

/** The games' practice pages (src/games/practice.ts), each at its own address. */
const PRACTICE_PAGES = PRACTICES.map((p) => ({ path: p.path, Page: practicePage(p) }))
function practicePage({ load }: Practice) {
  return lazyPage(async () => {
    const Practise = await load()
    return function PracticePage() {
      const navigate = useNavigate()
      return <Practise onLeave={() => navigate('/')} />
    }
  })
}

function App() {
  const updateAvailable = useAppUpdateAvailable()
  // Non-production builds say so on screen — see ./components/environmentBadge.ts
  // for why, and why production is the case that needs no configuration.
  const environmentBadge = resolveEnvironmentBadge(import.meta.env.VITE_ENVIRONMENT, import.meta.env.VITE_SUPABASE_URL, __GIT_COMMIT_REF__, __GIT_COMMIT_SHA__)

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-neutral-950 text-neutral-100">
        {updateAvailable && <UpdateBanner onReload={() => window.location.reload()} />}
        <Suspense fallback={<div className="p-8 text-neutral-400">Loading…</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/create" element={<CreateGamePage />} />
            <Route path="/admin/rooms" element={<AdminRoomsPage />} />
            <Route path="/admin/import" element={<AdminImportPage />} />
            <Route path="/games" element={<MyGamesPage />} />
            <Route path="/public" element={<PublicRoomsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/lobby/:roomCode" element={<LobbyPage />} />
            <Route path="/game/:roomCode" element={<GamePage />} />
            <Route path="/assets/:gameType/:kind" element={<GameAssetsPage />} />
            {PRACTICE_PAGES.map(({ path, Page }) => (
              <Route key={path} path={path} element={<Page />} />
            ))}
            {/* A mistyped or cut-off link was a blank page. */}
            <Route
              path="*"
              element={
                <div className="flex flex-col gap-4 p-8 text-neutral-400">
                  <p>There is no page at this address.</p>
                  <Link to="/" className="underline hover:text-neutral-200">
                    Home
                  </Link>
                </div>
              }
            />
          </Routes>
        </Suspense>
        {environmentBadge && <EnvironmentBadge {...environmentBadge} />}
      </div>
      <Analytics />
    </BrowserRouter>
  )
}

export default App
