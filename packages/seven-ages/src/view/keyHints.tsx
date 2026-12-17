// Keyboard play: every button in a keyed region (the Orders panel first) that
// changes your plan shows a small key badge, and pressing that key presses the
// button. Nothing is declared per button: the region is scanned whenever its
// content or size changes, so a new flow in Orders gets keys without touching
// it, and the badge on screen is always the key that works (the rules already
// hide or disable what they would refuse, so only legal choices get a key).
//
// The keys follow the buttons' layout on screen, like the keyboard: the first
// row of buttons gets 1 2 3…, the second Q W E…, the third A S D…, the fourth
// Z X C… (keyedButtons). A section can pin its buttons to one keyboard row
// instead (`data-key-row`: 0 the digits, 1 Q W E, 2 A S D, 3 Z X C), so their
// keys hold when other rows come and go above them (the battle board's units:
// ./table/CombatBoard.tsx); the other rows then skip that one. They are physical keys (KeyboardEvent.code), so the
// grid holds on any layout, and each badge shows what your keyboard prints on
// that key where the browser can tell (navigator.keyboard's layout map: Z on
// the German key Y, say), else the US letter.
//
// Buttons have a role (`data-key-role` on the button or an ancestor):
//  - main: changes the plan (an action, a face, Lock in) — the grid keys;
//  - info: only shows something (the Harvest standings, a tab) — keys of their
//    own, the punctuation keys [ ] ; ' , . , on a dimmer badge;
//  - none: opens or folds a section (a <summary>, anything with
//    aria-expanded) — no key.
// Unmarked, a button is main, a fold is none, a tab is info. A button with a
// natural key (a marker face: S, P, T…) asks for it with `data-key-prefer`.
//
// Enter presses the button that sends the plan: the first one inside a
// `data-key-submit` area (the plan dock's send row, ./table/PlanDock.tsx), or
// a button marked so itself. Its badge adds ↵.
//
// Shift + a button's key shows that button's tooltip instead of pressing it
// (its hover card and its title), for as long as Shift is held — and lifts
// the rule that Shift keeps tooltips shut (../tooltip.tsx) for that one.
//
// Keys are ignored while typing (notes, chat, any input), with Ctrl, Alt or
// Meta held (browser and platform shortcuts keep working), and while a modal
// window is open (aria-modal) or anything marked `data-keys-pause` shows (the
// full Harvest report; the stance window in the plan, which catches its own
// 0–5 and Enter first anyway). H stays the table's homeland key
// (../hotkeys.tsx) and K turns the badges and keys on and off (also the ⌨
// switch in the top bar; remembered in this browser), so the grid skips both.
// Only one region is keyed at a time: the last one mounted, so a window that
// opens over another takes the keys and the one under it loses its badges
// until it closes. A window that must win whatever mounts after it (the
// battle board over the Orders, which remount on a reload or a panel moved)
// passes a higher priority.
//
// The badge is drawn by CSS from `data-key` (its label; `data-key-code` holds
// the physical key) as a ::before inside the button, so a scrolling panel
// never clips it. A button marked `data-key-corner` (a unit shield
// on the battle board) wears it on its top right corner instead, over the
// picture rather than beside it; the button must be positioned. React does not own those attributes, so setting them from
// here is safe. Hidden on touch-only screens (no keyboard).

import { useEffect, useSyncExternalStore, type RefObject } from 'react'
import { holdTooltipsOpen } from './tooltip.tsx'

const letters = (s: string) => [...s].map((c) => (/\d/.test(c) ? `Digit${c}` : `Key${c.toUpperCase()}`))
/** The keyboard's rows (physical keys), as handed to the rows of main buttons on screen. H (homeland), K (the switch) and M (the Treasury window) are left out. */
export const KEY_ROWS = [letters('1234567890'), letters('qwertyuiop'), letters('asdfgjl'), letters('zxcvbn')]
/** Every main key, in keyboard order. */
export const KEY_ORDER = KEY_ROWS.flat()
/** The information buttons' keys, in reading order. Not Minus or Slash: Shift on those is ? on US and German keyboards (the shortcut list). */
export const INFO_KEYS = ['BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period']
const US: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.' }

/** The characters that zoom the map (../Board.tsx); no button key types one. */
export const MAP_ZOOM_CHARS = ['+', '=', '-', '_']

export type KeyRole = 'main' | 'info' | 'none'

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

// ---------------------------------------------------------------- the keyboard's own labels

let layout: Map<string, string> | null = null
let layoutAsked = false
function askLayout() {
  if (layoutAsked) return
  layoutAsked = true
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard
  kb?.getLayoutMap?.()
    .then((m) => {
      layout = m
      rescanAll()
    })
    .catch(() => {})
}

/** What the badge shows for a physical key: the keyboard's own character where known and plain, else the US one. */
export function keyLabel(code: string): string {
  const own = layout?.get(code)
  const fallback = code.startsWith('Digit') ? code.slice(5) : code.startsWith('Key') ? code.slice(3) : (US[code] ?? code)
  if (!own || own.length !== 1 || /\s/.test(own)) return fallback
  // Letters and digits only from the Latin set (a Hebrew layout map would relabel them all); punctuation as printed.
  if (code.startsWith('Key') || code.startsWith('Digit')) return /^[a-z0-9]$/i.test(own) ? own.toUpperCase() : fallback
  return own.toUpperCase()
}

/** The physical key that prints this character (a preferred letter), on this keyboard. */
function codeFor(char: string): string | null {
  const c = char.toLowerCase()
  for (const [code, own] of layout ?? []) if (own.toLowerCase() === c && KEY_ORDER.includes(code)) return code
  const us = /\d/.test(c) ? `Digit${c}` : /[a-z]/.test(c) ? `Key${c.toUpperCase()}` : null
  return us && KEY_ORDER.includes(us) ? us : null
}

/** The physical key of an event (number-pad digits as the top row's); from its character when the event carries no code (synthetic events). */
function codeOf(e: KeyboardEvent): string {
  // The number pad's digits count as the top row's.
  if (/^Numpad\d$/.test(e.code)) return `Digit${e.code.slice(6)}`
  if (e.code) return e.code
  if (e.key === 'Enter') return 'Enter'
  const k = e.key.toLowerCase()
  if (/^[0-9]$/.test(k)) return `Digit${k}`
  if (/^[a-z]$/.test(k)) return `Key${k.toUpperCase()}`
  return Object.keys(US).find((c) => US[c] === k) ?? ''
}

// ---------------------------------------------------------------- which buttons, which keys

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

const asRole = (x: string | null | undefined): KeyRole | null => (x === 'main' || x === 'info' || x === 'none' ? x : null)

/** A button's role: its own mark; else a fold has none; else its section's mark; else a tab is info and the rest main. */
export function keyRole(el: HTMLElement): KeyRole {
  const own = asRole(el.getAttribute('data-key-role'))
  if (own) return own
  if (el.tagName === 'SUMMARY' || el.hasAttribute('aria-expanded')) return 'none'
  const section = asRole(el.parentElement?.closest('[data-key-role]')?.getAttribute('data-key-role'))
  if (section) return section
  return el.getAttribute('role') === 'tab' ? 'info' : 'main'
}

/**
 * The region's keyed buttons, each with its physical key (`code`) and role.
 * Main buttons are laid out like the keyboard: grouped into the rows they form
 * on screen, the first row takes 1 2 3…, the next Q W E…, then A S D…, then
 * Z X C…, left to right. One with `data-key-prefer` gets that letter when no
 * other took it first, and the row keys skip it. A row longer than its
 * keyboard row, and every row past the fourth, takes the keys still free, in
 * reading order. Information buttons take INFO_KEYS in reading order. Past
 * the last key, buttons go unkeyed.
 */
export function keyedButtons(root: HTMLElement): { code: string; el: HTMLElement; role: KeyRole }[] {
  // On another layout a row key can type h, k or m (Dvorak: J and V; AZERTY: m on ;) or + − (AZERTY: 6 and 8),
  // which the table's own hotkeys (./hotkeys.tsx) and the map zoom (../Board.tsx) read by character: never badge those.
  const reserved = (k: string) => ['h', 'k', 'm', ...MAP_ZOOM_CHARS].includes((layout?.get(k) ?? keyLabel(k)).toLowerCase())
  const all = [...root.querySelectorAll<HTMLElement>(CLICKABLE)].filter(usable).map((el) => ({ el, role: keyRole(el) }))
  const main = all.filter((x) => x.role === 'main').map((x) => x.el)
  const info = all.filter((x) => x.role === 'info').map((x) => x.el)
  const taken = new Set<string>()
  const code = new Map<HTMLElement, string>()
  for (const el of main) {
    const want = el.getAttribute('data-key-prefer')
    const c = want && want.length === 1 ? codeFor(want) : null
    if (!c || taken.has(c) || reserved(c)) continue
    taken.add(c)
    code.set(el, c)
  }
  // Buttons pinned to a keyboard row (`data-key-row`, on them or a section) take that row's keys, in reading order, wherever they sit on screen.
  // A pinned row is kept even while its section is empty, so the other rows' keys don't move as it fills.
  const pinned = new Map<number, HTMLElement[]>()
  for (const sec of root.querySelectorAll('[data-key-row]')) {
    const n = Number(sec.getAttribute('data-key-row'))
    if (Number.isInteger(n) && KEY_ROWS[n]) pinned.set(n, [])
  }
  for (const el of main) {
    if (code.has(el)) continue
    const n = Number(el.closest('[data-key-row]')?.getAttribute('data-key-row'))
    if (Number.isInteger(n) && KEY_ROWS[n]) pinned.set(n, [...(pinned.get(n) ?? []), el])
  }
  const overflow: HTMLElement[] = []
  for (const [n, els] of pinned) {
    const keys = KEY_ROWS[n].filter((k) => !taken.has(k) && !reserved(k))
    for (const el of screenRows(els).flat()) {
      const k = keys.shift()
      if (!k) {
        overflow.push(el)
        continue
      }
      taken.add(k)
      code.set(el, k)
    }
  }
  // The rest follow the rows on screen, over the keyboard rows nothing is pinned to.
  const rowsLeft = KEY_ROWS.filter((_, i) => !pinned.has(i))
  let r = 0
  for (const row of screenRows(main.filter((el) => !code.has(el) && !overflow.includes(el)))) {
    const keys = (rowsLeft[r++] ?? []).filter((k) => !taken.has(k) && !reserved(k))
    for (const el of row) {
      const k = keys.shift()
      if (!k) {
        overflow.push(el)
        continue
      }
      taken.add(k)
      code.set(el, k)
    }
  }
  const free = KEY_ORDER.filter((k) => !taken.has(k) && !reserved(k))
  for (const el of main.filter((x) => overflow.includes(x))) {
    const k = free.shift()
    if (k) code.set(el, k)
  }
  // Not a key that types + or − on this keyboard (German: the ] key is +): those zoom the map (../Board.tsx).
  const infoKeys = INFO_KEYS.filter((k) => !reserved(k))
  info.forEach((el, i) => {
    if (infoKeys[i]) code.set(el, infoKeys[i])
  })
  return all.flatMap(({ el, role }) => (code.has(el) ? [{ code: code.get(el)!, el, role }] : []))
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

// ---------------------------------------------------------------- Shift + key: the button's tooltip

let peeked: { el: HTMLElement; bubble: HTMLElement | null; release: () => void } | null = null

/** Shows a button's tooltip as if hovered: its hover card (the panels open theirs on mousemove), and its title (which the browser shows only to a mouse) in a small bubble under it. */
function peek(el: HTMLElement) {
  endPeek()
  const doc = el.ownerDocument
  const view = doc.defaultView ?? window
  const r = el.getBoundingClientRect()
  const release = holdTooltipsOpen()
  el.dispatchEvent(new view.MouseEvent('mousemove', { bubbles: true, clientX: r.left + Math.min(24, r.width / 2), clientY: r.bottom - 4 }))
  let bubble: HTMLElement | null = null
  const text = el.getAttribute('title')
  if (text && text !== el.textContent?.trim()) {
    bubble = doc.createElement('div')
    bubble.setAttribute('role', 'tooltip')
    bubble.textContent = text
    bubble.style.cssText = `position:fixed;z-index:120;left:${Math.max(4, r.left)}px;top:${r.bottom + 6}px;max-width:20rem;padding:4px 8px;border-radius:6px;border:1px solid rgb(82 82 82);background:rgb(10 10 10 / .95);color:rgb(229 229 229);font-size:12px;pointer-events:none`
    doc.body.appendChild(bubble)
  }
  peeked = { el, bubble, release }
}

function endPeek() {
  if (!peeked) return
  const { el, bubble, release } = peeked
  peeked = null
  const view = el.ownerDocument.defaultView ?? window
  el.dispatchEvent(new view.MouseEvent('mouseout', { bubbles: true, relatedTarget: el.ownerDocument.body }))
  bubble?.remove()
  release()
}

// ---------------------------------------------------------------- regions

interface Region {
  root: () => HTMLElement | null
  rescan: () => void
  priority: number
}
const regions: Region[] = []
/** The keyed region: the highest priority, and among those the last mounted. */
const top = () => regions.reduce<Region | undefined>((best, r) => (!best || r.priority >= best.priority ? r : best), undefined)
const rescanAll = () => regions.forEach((r) => r.rescan())

function clear(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-key], [data-key-enter]').forEach((el) => {
    el.removeAttribute('data-key')
    el.removeAttribute('data-key-code')
    el.removeAttribute('data-key-kind')
    el.removeAttribute('data-key-enter')
  })
}

/** The button Enter presses: the first usable main button in a `data-key-submit` area (or marked so itself). */
export function submitButton(root: HTMLElement): HTMLElement | null {
  const els = [...root.querySelectorAll<HTMLElement>('[data-key-submit] button, button[data-key-submit]')]
  return els.find((el) => usable(el) && keyRole(el) === 'main') ?? null
}

function label(region: Region) {
  const root = region.root()
  if (!root) return
  clear(root)
  if (region !== top()) return
  for (const { code, el, role } of keyedButtons(root)) {
    el.setAttribute('data-key', keyLabel(code))
    el.setAttribute('data-key-code', code)
    el.setAttribute('data-key-kind', role)
  }
  const submit = submitButton(root)
  if (submit) {
    submit.setAttribute('data-key-enter', '')
    if (!submit.hasAttribute('data-key')) submit.setAttribute('data-key', '')
  }
}

function paused(doc: Document): boolean {
  const modal = '[aria-modal="true"], [data-keys-pause]'
  return Boolean(doc.querySelector(modal) ?? document.querySelector(modal))
}

/** Whether a key is not for the table's own keys: already handled, typing, with Ctrl/Alt/Meta, or under a modal window. */
export function keyBlocked(e: KeyboardEvent): boolean {
  const doc = (e.target as Node | null)?.ownerDocument ?? document
  return e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || typing(e.target) || paused(doc)
}

/**
 * Keys the buttons inside `ref`: badges on them, and their keys pressed from
 * anywhere on the page (and from a popped-out panel's own window). Pass
 * `on: false` to stand the region down. A higher `priority` keeps the keys
 * from regions of a lower one, whichever mounted last.
 */
export function useKeyHints(ref: RefObject<HTMLElement | null>, on = true, priority = 0): void {
  const [enabled] = useKeyHintsSetting()
  useEffect(() => {
    const root = ref.current
    if (!on || !enabled || !root) return
    const doc = root.ownerDocument
    injectStyle(doc)
    askLayout()
    let frame = 0
    const region: Region = {
      root: () => ref.current,
      priority,
      rescan: () => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => label(region))
      },
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endPeek()
      if (region !== top() || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || typing(e.target) || paused(doc)) return
      const code = codeOf(e)
      if (!code) return
      // The button wearing that badge: what you see is what you press. Enter: the one wearing ↵.
      const enter = code === 'Enter' || code === 'NumpadEnter'
      const hit = enter ? [...root.querySelectorAll<HTMLElement>('[data-key-enter]')].find(usable) : [...root.querySelectorAll<HTMLElement>('[data-key-code]')].find((el) => el.getAttribute('data-key-code') === code && usable(el))
      if (!hit) return
      // Enter on another focused button (tabbed to, or left focused by a click) presses that one, as the browser would; it doesn't send the plan.
      if (enter && e.target instanceof Element && e.target !== hit && e.target.closest('button, a[href], summary, [role="button"]')) return
      e.preventDefault()
      if (e.shiftKey) peek(hit)
      else {
        endPeek()
        hit.click()
      }
    }
    // Shift let go (or the window left): the tooltip it held goes.
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') endPeek()
    }
    regions.push(region)
    rescanAll()
    // Content, a button enabled or disabled, a <details> opened: re-key. Our own attributes are not watched.
    const observer = new MutationObserver(region.rescan)
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'open', 'hidden', 'class', 'style', 'data-key-role', 'data-key-prefer', 'data-key-submit'] })
    // The panel resized (rows rewrap): re-key, since keys follow the rows on screen.
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(region.rescan) : null
    resized?.observe(root)
    const views = [...new Set([window, doc.defaultView ?? window])]
    views.forEach((v) => {
      v.addEventListener('keydown', onKey)
      v.addEventListener('keyup', onUp)
      v.addEventListener('blur', endPeek)
    })
    return () => {
      observer.disconnect()
      resized?.disconnect()
      cancelAnimationFrame(frame)
      views.forEach((v) => {
        v.removeEventListener('keydown', onKey)
        v.removeEventListener('keyup', onUp)
        v.removeEventListener('blur', endPeek)
      })
      if (peeked && root.contains(peeked.el)) endPeek()
      regions.splice(regions.indexOf(region), 1)
      clear(root)
      rescanAll()
    }
  }, [ref, on, enabled, priority])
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
[data-key-enter]::before {
  content: attr(data-key) " ↵";
}
[data-key-enter][data-key=""]::before {
  content: "↵";
}
[data-key-corner][data-key]::before {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 1;
  margin: 0;
}
[data-key-kind="info"]::before {
  border-style: dashed;
  border-bottom-width: 1px;
  background: transparent;
  color: rgb(140 140 140);
  font-weight: 500;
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
