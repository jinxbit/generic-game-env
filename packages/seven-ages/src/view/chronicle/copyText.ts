// Copy a prompt or brief to the clipboard, or say why not. Lior (9 Dec 2026)
// pressed "Copy prompt (1 of 2: critique)" and the clipboard stayed empty with
// nothing on screen to say so. The browser can refuse the clipboard: a long
// brief built inside the click can use up the moment of "user activation", and
// some browsers or frames don't allow the clipboard at all. So this tries the
// Clipboard API, then the older copy command, and if both fail it opens a
// small window with the text selected, to copy by hand. An empty text opens
// that window too, saying there is nothing to copy, so a silent nothing can't
// happen again. The promise rejects when nothing reached the clipboard, so a
// caller's "Copied" only shows on success.

function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}

/** A window with the text selected (or a note that there is none), closed by its button or Escape. */
export function showCopyFallback(text: string, why: string): void {
  if (typeof document === 'undefined') return
  document.getElementById('copy-fallback')?.remove()
  const shade = document.createElement('div')
  shade.id = 'copy-fallback'
  shade.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center'
  const box = document.createElement('div')
  box.style.cssText = 'background:#171717;color:#e5e5e5;border:1px solid #404040;border-radius:6px;padding:12px;width:min(720px,92vw);display:flex;flex-direction:column;gap:8px;font:14px system-ui'
  const note = document.createElement('div')
  note.textContent = why
  box.appendChild(note)
  if (text) {
    const area = document.createElement('textarea')
    area.value = text
    area.readOnly = true
    area.style.cssText = 'height:50vh;background:#0a0a0a;color:#e5e5e5;border:1px solid #404040;font:12px monospace;padding:6px'
    box.appendChild(area)
    setTimeout(() => (area.focus(), area.select()), 0)
  }
  const close = document.createElement('button')
  close.textContent = 'Close'
  close.style.cssText = 'align-self:flex-end;background:#b45309;color:white;border-radius:4px;padding:4px 12px'
  const done = () => (shade.remove(), document.removeEventListener('keydown', onKey))
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && done()
  close.onclick = done
  shade.onclick = (e) => e.target === shade && done()
  document.addEventListener('keydown', onKey)
  box.appendChild(close)
  shade.appendChild(box)
  document.body.appendChild(shade)
}

/** Copy `text`; resolves when it is on the clipboard, otherwise shows the fallback window and rejects. */
export async function copyText(text: string): Promise<void> {
  if (!text) {
    showCopyFallback('', 'There is nothing to copy here yet.')
    throw new Error('Nothing to copy.')
  }
  try {
    if (!navigator.clipboard) throw new Error('No clipboard.')
    await navigator.clipboard.writeText(text)
    return
  } catch {
    if (legacyCopy(text)) return
  }
  showCopyFallback(text, `The browser didn’t let the page copy this (${text.length.toLocaleString()} characters). It’s selected below: press Ctrl+C (⌘C on a Mac), then close.`)
  throw new Error('The browser refused the clipboard.')
}
