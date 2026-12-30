// Small icons drawn in the text colour, where an emoji would look different
// on every device (Lior, 17 Dec 2026: no emoji in the game).

import type { ReactNode } from 'react'

function Icon({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  )
}

/** A rolled sheet with writing on it: the chronicle. */
export function ScrollIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M3 5.5H1.5v-2a1.5 1.5 0 0 1 3 0v9A1.5 1.5 0 0 0 6 14h7a1.5 1.5 0 0 0 1.5-1.5V11h-7v1.5A1.5 1.5 0 0 1 6 14M3 2h8a1.5 1.5 0 0 1 1.5 1.5V11M7.5 5.5h2.5M7.5 8h2.5M3 5.5h1.5" />
    </Icon>
  )
}

/** A folded map. */
export function MapIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M1.5 4 6 2l4 2 4.5-2v10L10 14l-4-2-4.5 2ZM6 2v10M10 4v10" />
    </Icon>
  )
}

/** A pencil: write, or read, your notes. */
export function PencilIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="m2.5 13.5.8-3.3 7.9-7.9 2.5 2.5-7.9 7.9ZM9.4 4.1l2.5 2.5" />
    </Icon>
  )
}

/** Two arrows, one each way: move something to the other side. */
export function SwapSidesIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M2 5.5h11M10 2.5l3 3-3 3M14 10.5H3M6 7.5l-3 3 3 3" />
    </Icon>
  )
}

/** A framed picture. */
export function PictureIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <rect x="1.5" y="2.5" width="13" height="11" rx="1" />
      <path d="m1.5 11.5 4-4 3 3 2-2 4 4" />
      <circle cx="10.5" cy="5.5" r="1" />
    </Icon>
  )
}

/** A bolt: something that happens at once. */
export function BoltIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M9.5 1 3 9h4l-.5 6L13 7H9Z" fill="currentColor" stroke="none" />
    </Icon>
  )
}

/** The buttons that step and play through history (./table/WorldHistory.tsx). */
export function PlayerIcon({ kind, className }: { kind: 'play' | 'pause' | 'first' | 'back' | 'next' | 'last'; className?: string }) {
  const d = {
    play: 'M4.5 2.5v11l9-5.5Z',
    pause: 'M4 3h3v10H4ZM9 3h3v10H9Z',
    first: 'M3 3h1.5v10H3ZM13 3v10L6 8Z',
    back: 'M11.5 3v10l-7-5Z',
    next: 'M4.5 3v10l7-5Z',
    last: 'M11.5 3H13v10h-1.5ZM3 3v10l7-5Z',
  }[kind]
  return (
    <Icon className={className}>
      <path d={d} fill="currentColor" stroke="none" />
    </Icon>
  )
}

/** A thumb down: that was a bad move. */
export function ThumbDownIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M5 2.5h5.8a1.3 1.3 0 0 1 1.3 1l1 4.2a1.3 1.3 0 0 1-1.3 1.6H9l.6 2.9c.2 1-.4 1.8-1.4 1.8L5 9.3ZM2.5 2.5H5v6.8H2.5Z" />
    </Icon>
  )
}

/** A star: the best move. */
export function StarIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="m8 1.8 1.9 4 4.3.5-3.2 3 .9 4.3L8 11.4l-3.9 2.2.9-4.3-3.2-3 4.3-.5Z" />
    </Icon>
  )
}

/** A clock turning back: what happened. */
export function PastIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M2.2 9.5a6 6 0 1 0 1-5M2 2v3.2h3.2M8 5v3.3l2.2 1.4" />
    </Icon>
  )
}
