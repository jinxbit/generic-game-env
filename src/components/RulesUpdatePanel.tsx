import { useState } from 'react'
import type { AvailableRules } from '@game-platform/sdk'

/**
 * Newer rules for a running game (@game-platform/sdk's changeRules.ts): the
 * banner GamePage shows the room's owner when a newer version is out, and,
 * opened (`choosing`), what "Change rules version" in the room menu shows:
 * which version to move to and what each one changes.
 */
export function RulesUpdatePanel({
  title,
  current,
  available,
  takesHold,
  choosing = false,
  busy,
  onApply,
  onDismiss,
}: {
  title: string
  /** The rules version the game plays by now. */
  current: number
  /** The versions it can move to, oldest first; never empty. */
  available: AvailableRules[]
  /** When new rules start to count (RulesUpdates.takesHold). */
  takesHold: string
  /** Opened from the menu, with the choice laid out, rather than shown as the banner. */
  choosing?: boolean
  busy: boolean
  onApply: (version: number) => void
  /** Ignores the banner, or closes the opened choice. */
  onDismiss: () => void
}) {
  const newest = available[available.length - 1].version
  const [picked, setPicked] = useState(newest)
  const [details, setDetails] = useState(false)
  const open = choosing || details
  // A pick that is gone (someone else applied it meanwhile) falls back to the newest.
  const version = available.some((r) => r.version === picked) ? picked : newest
  const button = 'rounded-md border border-sky-700 px-3 py-1 hover:border-sky-400 disabled:opacity-50'
  return (
    <section aria-label="Rules update" className="flex flex-col gap-2 rounded-md border border-sky-800 bg-sky-950/90 p-3 text-sm text-sky-100">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-48 flex-1">
          {choosing ? `This game plays by rules version ${current}.` : `${title} has new rules: version ${newest}. This game plays by version ${current}.`}
        </span>
        {!choosing && (
          <button type="button" aria-expanded={details} onClick={() => setDetails(!details)} className={button}>
            What changes
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => onApply(version)} className={`${button} bg-sky-800/60 font-medium`}>
          {open ? `Apply version ${version}` : 'Apply'}
        </button>
        <button type="button" onClick={onDismiss} title={choosing ? undefined : 'Keep the rules this game has. You can still change them from the room menu.'} className={button}>
          {choosing ? 'Close' : 'Ignore'}
        </button>
      </div>
      {open && (
        <>
          <ul className="flex max-h-60 flex-col gap-1 overflow-auto">
            {[...available].reverse().map((r) => (
              <li key={r.version} className={r.version > version ? 'opacity-50' : ''}>
                <label className="flex cursor-pointer gap-2">
                  <input type="radio" name="rules-version" checked={r.version === version} onChange={() => setPicked(r.version)} />
                  <span>
                    <span className="font-medium">Version {r.version}</span>
                    {r.note && <> · {r.note}</>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-sky-300">A version includes the ones before it. The new rules count {takesHold}; what has been played stays as it was. Undo takes the change back.</p>
        </>
      )}
    </section>
  )
}
