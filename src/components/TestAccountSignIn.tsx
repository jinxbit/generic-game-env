import { useState } from 'react'
import { signInAsTestAccount, testAccounts } from '../lib/testAccounts'
import { toAppError, type AppError } from '../lib/errors'

/**
 * "Tester 1", "Tester 2", … buttons for test builds — renders nothing unless
 * the build turns them on. See src/lib/testAccounts.ts.
 */
export function TestAccountSignIn({ onError }: { onError?: (error: AppError) => void }) {
  const accounts = testAccounts()
  const [busy, setBusy] = useState<number | null>(null)
  if (accounts.length === 0) return null

  async function handleClick(index: number) {
    const account = accounts.find((a) => a.index === index)
    if (!account) return
    setBusy(index)
    try {
      await signInAsTestAccount(account)
    } catch (err) {
      onError?.(toAppError(err, `Failed to sign in as ${account.name}`))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-amber-300">Test accounts</p>
      <div className="flex flex-wrap justify-center gap-2">
        {accounts.map((account) => (
          <button
            key={account.index}
            onClick={() => void handleClick(account.index)}
            disabled={busy !== null}
            className="rounded-md border border-amber-500/40 px-3 py-1.5 text-sm text-amber-200 hover:border-amber-400 hover:text-white disabled:opacity-50"
          >
            {busy === account.index ? 'Signing in…' : account.name}
          </button>
        ))}
      </div>
    </div>
  )
}
