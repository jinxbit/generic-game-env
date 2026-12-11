// One-click sign-in as a fixed, persistent test account, for test builds only.
//
// Testing a multiplayer game needs several identities that survive a restart:
// a guest (anonymous) session lives only in one browser and is gone on sign
// out, and registering throwaway email accounts by hand is a chore. So a test
// build can offer "Tester 1", "Tester 2", … buttons. Each is an ordinary
// email/password account with a fixed address and password, so its games and
// seats persist across restarts, browsers and machines that talk to the same
// Supabase project. The first click creates it (`signUp`), every later click
// just signs in — nobody registers anything.
//
// The gate is deliberately two locks, both build-time:
// - `VITE_TEST_ACCOUNTS` must name how many test accounts to offer (1–8).
//   Unset, the feature does not exist — that is the default everywhere.
// - the build must be non-production by the `VITE_ENVIRONMENT` convention
//   (`isProductionBuild`, src/lib/environment.ts), so a production build stays
//   closed even if the variable leaks into it.
//
// The password ships in the bundle, so anyone who can load the page can sign
// in as a tester. That is fine for a local Supabase stack, and a deliberate
// choice for a hosted test project — never turn it on for one real players use.
//
// Auto-creation needs the project to sign up without email confirmation
// (the local stack's `supabase/config.toml` has `enable_confirmations = false`).
// Where confirmation is on, the account is created but cannot sign in until
// confirmed, and `signInAsTestAccount` says so instead of failing silently.

import { isProductionBuild } from './environment'
import { supabase } from './supabase'

/** Most buttons a build may offer — enough for any game's seat count. */
export const MAX_TEST_ACCOUNTS = 8

const DEFAULT_PASSWORD = 'test-account-password'

export interface TestAccount {
  /** 1-based. */
  index: number
  /** Display name, written as `full_name` on creation like EmailPasswordAuth's username. */
  name: string
  email: string
}

/**
 * How many test accounts this build offers — 0 when the feature is off:
 * `VITE_TEST_ACCOUNTS` unset or not a positive number, or a production build.
 */
export function testAccountCount(
  setting: string | undefined = import.meta.env.VITE_TEST_ACCOUNTS,
  environment: string | undefined = import.meta.env.VITE_ENVIRONMENT,
): number {
  if (isProductionBuild(environment)) return 0
  const raw = setting?.trim().toLowerCase() ?? ''
  if (raw === 'true') return 4
  const count = Number.parseInt(raw, 10)
  if (!Number.isFinite(count) || count <= 0) return 0
  return Math.min(count, MAX_TEST_ACCOUNTS)
}

/** The test accounts this build offers, in order. */
export function testAccounts(count = testAccountCount()): TestAccount[] {
  return Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    name: `Tester ${i + 1}`,
    email: `tester${i + 1}@example.com`,
  }))
}

function testAccountPassword(): string {
  return import.meta.env.VITE_TEST_ACCOUNT_PASSWORD?.trim() || DEFAULT_PASSWORD
}

/**
 * Signs in as a test account, creating it on first use. Throws if test
 * accounts are off in this build, so a stray call can't sign anyone in.
 */
export async function signInAsTestAccount(account: TestAccount) {
  if (account.index < 1 || account.index > testAccountCount()) throw new Error('Test accounts are not available in this build')
  const password = testAccountPassword()

  const signIn = await supabase.auth.signInWithPassword({ email: account.email, password })
  if (!signIn.error) return
  if (signIn.error.code === 'email_not_confirmed') throw unconfirmedError(account)
  if (signIn.error.code !== 'invalid_credentials') throw signIn.error

  // Either the account doesn't exist yet (create it) or its password differs
  // from this build's — signUp tells the two apart.
  const signUp = await supabase.auth.signUp({
    email: account.email,
    password,
    options: { data: { full_name: account.name } },
  })
  if (signUp.error) {
    if (signUp.error.code === 'user_already_exists') {
      throw new Error(`${account.name} (${account.email}) already exists with a different password than this build's VITE_TEST_ACCOUNT_PASSWORD.`)
    }
    throw signUp.error
  }
  if (!signUp.data.session) {
    // With confirmation on, signUp of an existing address also returns no
    // session (and an obfuscated user with no identities) instead of an error.
    if (signUp.data.user && signUp.data.user.identities?.length === 0) {
      throw new Error(`${account.name} (${account.email}) already exists with a different password than this build's VITE_TEST_ACCOUNT_PASSWORD.`)
    }
    throw unconfirmedError(account)
  }
}

function unconfirmedError(account: TestAccount): Error {
  return new Error(
    `${account.name} (${account.email}) needs email confirmation before it can sign in. Turn off "Confirm email" for this Supabase project, or confirm the user in its dashboard (Authentication → Users).`,
  )
}
