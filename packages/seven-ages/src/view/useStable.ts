import { useRef } from 'react'

/** Deep equality for plain data: arrays, plain objects, Sets and Maps of primitives or such data. Functions compare by reference. */
export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameData(x, b[i]))
  if (a instanceof Set) return b instanceof Set && a.size === b.size && [...a].every((x) => b.has(x))
  if (a instanceof Map) return b instanceof Map && a.size === b.size && [...a].every(([k, v]) => b.has(k) && sameData(v, b.get(k)))
  if (Array.isArray(b) || b instanceof Set || b instanceof Map) return false
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/**
 * The value from the last render while it holds the same data: a list or a record rebuilt on every render keeps its
 * identity, so a memoised child (the map drawing, thousands of SVG nodes) skips the render when nothing it shows changed.
 */
export function useStable<T>(value: T): T {
  const kept = useRef(value)
  if (!sameData(kept.current, value)) kept.current = value
  return kept.current
}

/** A function whose identity never changes and that always calls the latest `fn`: a click handler rebuilt on every render that does not break a memoised child. */
export function useLatest<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn)
  latest.current = fn
  const stable = useRef((...args: A) => latest.current(...args))
  return stable.current
}
