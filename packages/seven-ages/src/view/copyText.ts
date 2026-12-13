/**
 * Puts text on the clipboard. The Clipboard API exists only in a secure
 * context (https, or localhost), and the game is also played over plain http
 * from a phone on the home network (Lior, 13 Dec 2026: tapping a wiki image
 * frame copied nothing there), so this falls back to selecting a hidden
 * textarea and the older copy command. iOS Safari selects a textarea's text
 * only through setSelectionRange, and only inside the tap itself, so call this
 * straight from the click handler, before any await. Rejects when neither way
 * works.
 */
export function copyText(text: string): Promise<void> {
  if (window.isSecureContext && navigator.clipboard) {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text))
  }
  try {
    legacyCopy(text)
    return Promise.resolve()
  } catch (e) {
    return Promise.reject(e)
  }
}

function legacyCopy(text: string): void {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  // 16px stops iOS zooming in on it; off-screen so nothing flashes.
  area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;font-size:16px'
  document.body.appendChild(area)
  const active = document.activeElement as HTMLElement | null
  area.focus()
  area.select()
  area.setSelectionRange(0, text.length)
  try {
    if (!document.execCommand('copy')) throw new Error('The browser refused to copy.')
  } finally {
    area.remove()
    active?.focus?.()
  }
}
