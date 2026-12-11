/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  /** Guest (anonymous) sign-in is offered unless this is `false` — see `isGuestAuthAllowed()` in src/lib/auth.ts. */
  readonly VITE_ALLOW_GUEST_AUTH?: string
  /** How many one-click "Tester N" accounts a NON-production build offers (1–8, or `true` for 4). Unset in production — see src/lib/testAccounts.ts. */
  readonly VITE_TEST_ACCOUNTS?: string
  /** Password of those test accounts; defaults to a fixed one. Must match across builds that share a Supabase project. */
  readonly VITE_TEST_ACCOUNT_PASSWORD?: string
  /** Public half of the VAPID keypair used for Web Push (see README's "Push notifications" section). Unset hides the notification opt-in entirely. */
  readonly VITE_VAPID_PUBLIC_KEY?: string
  /** Names a NON-production environment ("Preview", "Local", …) so the build says on screen which backend it talks to. Deliberately unset in production — see src/components/environmentBadge.ts. */
  readonly VITE_ENVIRONMENT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Injected by vite.config.ts at build time; unique per deploy. */
declare const __BUILD_ID__: string
/** Injected by vite.config.ts from Vercel's `VERCEL_GIT_COMMIT_REF`; empty outside Vercel. */
declare const __GIT_COMMIT_REF__: string
/** Injected by vite.config.ts from Vercel's `VERCEL_GIT_COMMIT_SHA`; empty outside Vercel. */
declare const __GIT_COMMIT_SHA__: string
