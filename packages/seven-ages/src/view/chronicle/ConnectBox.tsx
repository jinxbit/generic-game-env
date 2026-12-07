// "Connect your own Claude": the room's private connector link
// (supabase/functions/chronicle-mcp), for claude.ai's Settings > Connectors >
// Add custom connector. Read-only tools over this game's chronicle, so a
// player can ask their own Claude about the story (Lior, 8 Dec 2026).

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
    void navigator.clipboard.writeText(url).then(() => setCopied(true), () => setError('Couldn’t copy: select the link and copy it.'))
  }
  return (
    <section>
      <h3 className="mb-1 font-semibold">Connect your own Claude</h3>
      {!url ? (
        <>
          <p className="mb-1 text-xs text-neutral-500">Ask your own Claude about this game’s story. It can read the chronicle but can’t change anything.</p>
          <button type="button" className={button} disabled={busy} onClick={get}>
            {busy ? 'Getting the link…' : 'Get this room’s connector link'}
          </button>
        </>
      ) : (
        <div className="space-y-1 text-xs text-neutral-300">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 font-mono text-[11px] text-neutral-100" />
          <button type="button" className={button} onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <p>In claude.ai, open Settings, then Connectors, choose “Add custom connector”, give it a name (say, the room’s name) and paste this link. Then turn it on in a chat and ask away.</p>
          <p className="text-neutral-500">Keep the link to yourself: anyone who has it can read this room’s chronicle, including private notes.</p>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </section>
  )
}
