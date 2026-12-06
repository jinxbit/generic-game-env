// The note on a plan panel opened again from a plan an Undo took back (../undone.ts).

/** A plan an Undo took back, opened again for editing. */
export function Restored({ show, onClear }: { show: boolean; onClear: () => void }) {
  if (!show) return null
  return (
    <p className="mb-2 rounded border border-sky-800/60 bg-sky-950/40 px-2 py-1 text-xs text-sky-200">
      Restored from your undone plan — change it, or{' '}
      <button type="button" className="underline hover:text-white" onClick={onClear}>
        clear it
      </button>
      .
    </p>
  )
}
