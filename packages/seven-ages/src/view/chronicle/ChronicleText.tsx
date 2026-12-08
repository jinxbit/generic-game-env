// Chapter and retelling text with its entity links live: `[Tamar](leader:l7)`
// shows as "Tamar", a button that opens Tamar's follow page. Paragraphs are
// kept (blank lines); everything else is shown as written. Plus the chip a
// scene's tags show as.

import { Fragment, type ReactNode } from 'react'
import { entityLinks } from '../../chronicleRegistry.ts'

const link = 'text-amber-200 underline decoration-amber-700 underline-offset-2 hover:text-amber-100'

/** `text` with its `[Name](id)` links as buttons calling `onOpen(id)`. */
/** `linkClass`: a link's classes by entity id, for a look of its own (the encyclopedia's blue and red links). */
export function ChronicleText({ text, onOpen, className = '', linkClass }: { text: string; onOpen: (id: string) => void; className?: string; linkClass?: (id: string) => string }) {
  const parts: ReactNode[] = []
  let at = 0
  for (const l of entityLinks(text)) {
    if (l.start > at) parts.push(text.slice(at, l.start))
    parts.push(
      <button key={`${l.start}`} type="button" className={linkClass ? linkClass(l.id) : link} title={l.id} onClick={() => onOpen(l.id)}>
        {l.name}
      </button>,
    )
    at = l.end
  }
  if (at < text.length) parts.push(text.slice(at))
  return <p className={`whitespace-pre-wrap ${className}`}>{parts.map((p, i) => (typeof p === 'string' ? <Fragment key={`t${i}`}>{p}</Fragment> : p))}</p>
}

/** An entity as a small clickable chip. */
export function EntityChip({ id, name, onOpen, count }: { id: string; name: string; onOpen: (id: string) => void; count?: number }) {
  return (
    <button type="button" title={id} onClick={() => onOpen(id)} className="rounded-full border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-xs text-neutral-200 hover:border-amber-600 hover:text-amber-100">
      {name}
      {count !== undefined && <span className="ml-1 text-neutral-500">{count}</span>}
    </button>
  )
}
