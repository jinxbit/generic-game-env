// Keyboard play, part one: every enabled, visible button in a keyed region
// (the Orders panel first) shows a small key badge, and pressing that key
// presses the button. The keys follow the buttons' layout on screen, like the
// keyboard: the first row of buttons gets 1 2 3…, the second Q W E…, the third
// A S D…, the fourth Z X C… (keyedButtons). Nothing is declared per button:
// the region is scanned whenever its content or size changes, so a
// new flow in Orders gets keys without touching it, and the badge on screen
// is always the key that works (the rules already hide or disable what they
// would refuse, so only legal choices ever get a key).
//
// The badge is drawn by CSS from a `data-key` attribute on the button (a
// ::before inside it, so a scrolling panel never clips it); React does not own
// that attribute, so setting it from here is safe, and a re-rendered button is
// re-keyed on the next scan. Hidden on touch-only screens (no keyboard).
//
// A button that has a natural key (a marker face: S, P, T…) asks for it with
// `data-key-prefer`, so the badge and the letter on the button agree.
//
// Keys are ignored while typing (notes, chat, any input), with Ctrl, Alt or
// Meta held, and while a modal window is open (aria-modal, such as the stance
// window, which catches its own 0–5 first anyway, or anything marked
// `data-keys-pause`, such as the full Harvest report). H stays the table's
// homeland key (../hotkeys.tsx) and K turns the badges and keys on and off
// (also the ⌨ switch in the top bar; remembered in this browser), so letters
// skip both. Only one region is keyed
// at a time: the last one mounted, so a window that opens over another takes
// the keys and the one under it loses its badges until it closes.

import { useEffect, useSyncExternalStore, type RefObject } from 'react'

/** Keys never handed to a button: H is the table's (Go to homeland), K the switch. */
const RESERVED = ['h', 'k']
/** The keyboard's rows, as handed to the rows of buttons on screen. */
export const KEY_ROWS = ['1234567890', 'qwertyuiop', 'asdfgjl', 'zxcvbnm']
/** Every key handed out, in keyboard order. */
export const KEY_ORDER = KEY_ROWS.flatMap((row) => [...row])

// ---------------------------------------------------------------- the switch

const SETTING_KEY = 'seven-ages:keyHints'
const listeners = new Set<() => void>()
let memo: boolean | null = null

/** Whether key badges (and their keys) are on in this browser; on unless switched off. */
export function keyHintsOn(): boolean {
  try {
    return localStorage.getItem(SETTING_KEY) !== '0'
  } catch {
    return true
  }
}

export function setKeyHintsOn(on: boolean): void {
  try {
    localStorage.setItem(SETTING_KEY, on ? '1' : '0')
  } catch {
    // Storage blocked: the switch still holds for this page.
  }
  memo = on
  listeners.forEach((l) => l())
}

const read = () => (memo ??= keyHintsOn())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The switch, re-rendering when it flips. */
export function useKeyHintsSetting(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, read), setKeyHintsOn]
}

const CLICKABLE = 'button, summary, [role="button"]'

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

function visible(el: HTMLElement): boolean {
  if (el.closest('[hidden], [data-keys-skip]')) return false
  // Inside a closed <details>, only its summary shows.
  const closed = el.closest('details:not([open])')
  if (closed && !(el.tagName === 'SUMMARY' && el.parentElement === closed)) return false
  const check = (el as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility
  return typeof check === 'function' ? check.call(el) : true
}

function usable(el: HTMLElement): boolean {
  return !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true' && visible(el)
}

/**
 * The region's pressable elements, each with its key, laid out like the
 * keyboard: the buttons are grouped into the rows they form on screen, and
 * the first row takes 1 2 3…, the next Q W E…, then A S D…, then Z X C…, left
 * to right. A button may ask for a key of its own with `data-key-prefer` (a
 * marker face its letter); it gets it when no other button took it first, and
 * the row keys skip it. A row longer than its keyboard row, and every row past
 * the fourth, takes the keys still free, in reading order; past the last key,
 * buttons go unkeyed.
 */
export function keyedButtons(root: HTMLElement): { key: string; el: HTMLElement }[] {
  const els = [...root.querySelectorAll<HTMLElement>(CLICKABLE)].filter(usable)
  const taken = new Set<string>()
  const key = new Map<HTMLElement, string>()
  for (const el of els) {
    const want = el.getAttribute('data-key-prefer')?.toLowerCase()
    if (!want || want.length !== 1 || RESERVED.includes(want) || taken.has(want)) continue
    taken.add(want)
    key.set(el, want)
  }
  const overflow: HTMLElement[] = []
  let r = 0
  for (const row of screenRows(els.filter((el) => !key.has(el)))) {
    const keys = (KEY_ROWS[r++] ?? '').split('').filter((k) => !taken.has(k))
    for (const el of row) {
      const k = keys.shift()
      if (!k) {
        overflow.push(el)
        continue
      }
      taken.add(k)
      key.set(el, k)
    }
  }
  const free = KEY_ORDER.filter((k) => !taken.has(k))
  for (const el of els.filter((x) => overflow.includes(x))) {
    const k = free.shift()
    if (k) key.set(el, k)
  }
  return els.flatMap((el) => (key.has(el) ? [{ key: key.get(el)!, el }] : []))
}

/** Elements grouped into the rows they form on screen, top to bottom, each left to right: one joins a row when its middle lies within that row's height. */
export function screenRows(els: HTMLElement[]): HTMLElement[][] {
  const boxes = els.map((el, i) => ({ el, i, r: el.getBoundingClientRect() }))
  boxes.sort((a, b) => a.r.top - b.r.top || a.i - b.i)
  const rows: { top: number; bottom: number; items: typeof boxes }[] = []
  for (const b of boxes) {
    const mid = (b.r.top + b.r.bottom) / 2
    const row = rows[rows.length - 1]
    if (row && mid >= row.top && mid <= row.bottom) {
      row.items.push(b)
      row.bottom = Math.max(row.bottom, b.r.bottom)
    } else rows.push({ top: b.r.top, bottom: b.r.bottom, items: [b] })
  }
  return rows.map((row) => row.items.sort((a, b) => a.r.left - b.r.left || a.i - b.i).map((b) => b.el))
}

// ---------------------------------------------------------------- regions

interface Region {
  root: () => HTMLElement | null
  rescan: () => void
}
const regions: Region[] = []
const top = () => regions[regions.length - 1]
const rescanAll = () => regions.forEach((r) => r.rescan())

function clear(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => el.removeAttribute('data-key'))
}

function label(region: Region) {
  const root = region.root()
  if (!root) return
  clear(root)
  if (region !== top()) return
  for (const { key, el } of keyedButtons(root)) el.setAttribute('data-key', key.toUpperCase())
}

function paused(doc: Document): boolean {
  const modal = '[aria-modal="true"], [data-keys-pause]'
  return Boolean(doc.querySelector(modal) ?? document.querySelector(modal))
}

/**
 * Keys the buttons inside `ref`: badges on them, and their keys pressed from
 * anywhere on the page (and from a popped-out panel's own window). Pass
 * `on: false` to stand the region down.
 */
export function useKeyHints(ref: RefObject<HTMLElement | null>, on = true): void {
  const [enabled] = useKeyHintsSetting()
  useEffect(() => {
    const root = ref.current
    if (!on || !enabled || !root) return
    const doc = root.ownerDocument
    injectStyle(doc)
    let frame = 0
    const region: Region = {
      root: () => ref.current,
      rescan: () => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => label(region))
      },
    }
    const onKey = (e: KeyboardEvent) => {
      if (region !== top() || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1 || typing(e.target) || paused(doc)) return
      // The button wearing that badge: what you see is what you press.
      const hit = [...root.querySelectorAll<HTMLElement>('[data-key]')].find((el) => el.getAttribute('data-key') === e.key.toUpperCase() && usable(el))
      if (!hit) return
      e.preventDefault()
      hit.click()
    }
    regions.push(region)
    rescanAll()
    // Content, a button enabled or disabled, a <details> opened: re-key. Our own data-key is not watched.
    const observer = new MutationObserver(region.rescan)
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'open', 'hidden', 'class', 'style'] })
    // The panel resized (rows rewrap): re-key, since keys follow the rows on screen.
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(region.rescan) : null
    resized?.observe(root)
    const views = [...new Set([window, doc.defaultView ?? window])]
    views.forEach((v) => v.addEventListener('keydown', onKey))
    return () => {
      observer.disconnect()
      resized?.disconnect()
      cancelAnimationFrame(frame)
      views.forEach((v) => v.removeEventListener('keydown', onKey))
      regions.splice(regions.indexOf(region), 1)
      clear(root)
      rescanAll()
    }
  }, [ref, on, enabled])
}

// ---------------------------------------------------------------- badge

const STYLE_ID = 'seven-ages-key-hints'
const CSS = `
[data-key]::before {
  content: attr(data-key);
  display: inline-block;
  min-width: 1.05em;
  margin-right: 0.35em;
  padding: 0 0.2em;
  border: 1px solid rgb(115 115 115 / 0.7);
  border-bottom-width: 2px;
  border-radius: 3px;
  background: rgb(23 23 23 / 0.85);
  color: rgb(212 212 212);
  font: 600 9px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace;
  text-align: center;
  vertical-align: 0.15em;
  text-decoration: none;
  pointer-events: none;
}
@media (hover: none) and (pointer: coarse) {
  [data-key]::before { display: none; }
}`

function injectStyle(doc: Document) {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  doc.head.appendChild(style)
}
