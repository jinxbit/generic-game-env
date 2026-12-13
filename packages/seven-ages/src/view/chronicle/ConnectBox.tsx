// "Connect your own Claude": the player's private connector link
// (supabase/functions/chronicle-mcp), for claude.ai's Settings > Connectors >
// Add custom connector. Read-only tools over the chronicles of every game they
// play or host, so one connector serves them all (Lior, 8 Dec 2026).

import { copyText } from '../copyText.ts'
import { useState } from 'react'

const button = 'rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'

export function ConnectBox({ connectorLink }: { connectorLink: () => Promise<{ ok: true; url: string } | { ok: false; error: string }> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const get = () => {
    setBusy(true)
    setError(null)
    void connectorLink()
      .then((r) => (r.ok ? setUrl(r.url) : setError(r.error)))
      .finally(() => setBusy(false))
  }
  const copy = () => {
    if (!url) return
    void copyText(url).then(() => setCopied(true), () => setError('Couldn’t copy: select the link and copy it.'))
  }
  return (
    <section>
      <h3 className="mb-1 font-semibold">Connect your own Claude</h3>
      {!url ? (
        <>
          <p className="mb-1 text-xs text-neutral-500">Ask your own Claude about your games’ stories. One link covers all your games; Claude can read their chronicles but can’t change anything.</p>
          <button type="button" className={button} disabled={busy} onClick={get}>
            {busy ? 'Getting the link…' : 'Get your connector link'}
          </button>
        </>
      ) : (
        <div className="space-y-1 text-xs text-neutral-300">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 font-mono text-[11px] text-neutral-100" />
          <button type="button" className={button} onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <p>In claude.ai, open Settings, then Connectors, choose “Add custom connector”, give it a name (say, “My game chronicles”) and paste this link. You only do this once: it reaches every game you play. Then turn it on in a chat and ask, naming the game if you have several.</p>
          <p className="text-neutral-500">Keep the link to yourself: anyone who has it can read your games’ chronicles, including private notes.</p>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </section>
  )
}
