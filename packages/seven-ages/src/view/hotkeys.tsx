// Keyboard shortcuts on the map table, from one registry: each entry is a
// key, what it does (its label) and where it applies (its scope), with a
// handler — or none, for the mouse gestures and held keys listed beside them
// (wheel, drag, right-click, Shift). The overlay shown while ? is held is
// generated from the same list, so it cannot fall out of step with what the
// keys do.
//
// Keys are ignored while typing (input, textarea, select, contenteditable —
// the chat) and with Ctrl, Alt or Meta held, so the browser's and the
// platform's own shortcuts keep working. The overlay is not a tooltip: Shift
// (which hides tooltips, ./tooltip.tsx) does not hide it — ? is Shift+/ on
// most keyboards.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface Hotkey {
  /** The key as `KeyboardEvent.key` reads it ('h', 'Escape', '?'); letters match either case. Display-only entries may use any text. */
  key: string
  /** What the overlay shows for the key, when not the key itself ('Esc', 'Wheel'). */
  keyLabel?: string
  label: string
  /** Where it applies, the overlay's group heading. */
  scope: string
  /** Absent for an entry that is only listed (a mouse gesture, a held key handled elsewhere). */
  run?: () => void
}

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

const matches = (k: Hotkey, e: KeyboardEvent) => (k.key.length === 1 ? k.key.toLowerCase() === e.key.toLowerCase() : k.key === e.key)

/** Runs the registry's keys; returns whether the ? overlay is held open. */
export function useHotkeys(keys: Hotkey[]): boolean {
  const ref = useRef(keys)
  ref.current = keys
  const [held, setHeld] = useState(false)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Already taken (a key badge's button, ./keyHints.tsx): one key press does one thing.
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return
      if (e.key === '?') {
        e.preventDefault()
        setHeld(true)
        return
      }
      if (e.repeat) return
      const k = ref.current.find((x) => x.run && matches(x, e))
      if (!k) return
      e.preventDefault()
      k.run!()
    }
    // Released: the ? itself (its key reads '/' if Shift went first).
    const up = (e: KeyboardEvent) => {
      if (e.key === '?' || e.key === '/' || e.code === 'Slash') setHeld(false)
    }
    const blur = () => setHeld(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
  return held
}

/** Every shortcut, grouped by scope — shown while ? is held. */
export function HotkeyOverlay({ keys }: { keys: Hotkey[] }) {
  const scopes = [...new Set(keys.map((k) => k.scope))]
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-black/50" role="dialog" aria-label="Keyboard shortcuts">
      <div className="w-[26rem] max-w-[92vw] rounded-lg border border-neutral-700 bg-neutral-950/95 p-4 text-sm text-neutral-200 shadow-2xl">
        <div className="mb-2 flex items-baseline justify-between">
          <strong className="text-neutral-50">Shortcuts</strong>
          <span className="text-xs text-neutral-500">release ? to close</span>
        </div>
        {scopes.map((s) => (
          <section key={s} className="mb-2 last:mb-0">
            <h3 className="mb-1 text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">{s}</h3>
            <ul className="flex flex-col gap-1">
              {keys
                .filter((k) => k.scope === s)
                .map((k) => (
                  <li key={k.key + k.label} className="flex items-center gap-3">
                    <kbd className="min-w-16 rounded border border-neutral-600 bg-neutral-800 px-1.5 py-0.5 text-center font-mono text-xs text-neutral-100">{k.keyLabel ?? k.key.toUpperCase()}</kbd>
                    <span>{k.label}</span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>,
    document.body,
  )
}
