// Markdown shown formatted where a lab file is read, not edited (Lior, 11 Dec
// 2026: "can md files be rendered? (not when edited)"). A small renderer for
// what the lab's files hold: headings, paragraphs, lists, block quotes, code
// blocks, tables, rules, and inline bold, italic, code and links. It builds
// React elements, never HTML strings, so a file's text cannot inject markup.
// The cache mark between prompt blocks (<!-- cache -->) shows as a thin rule.
// A Narrow button (Lior: "reduce the width of the text box, so it is better
// fitting reading") sets a reading-width column, remembered in this browser.
import { useState, type ReactNode } from 'react'

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\s][^*]*\*)|(_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let rest = text
  let k = 0
  while (rest) {
    const m = INLINE.exec(rest)
    if (!m) {
      out.push(rest)
      break
    }
    if (m.index) out.push(rest.slice(0, m.index))
    const t = m[0]
    if (m[1]) out.push(<code key={k++}>{t.slice(1, -1)}</code>)
    else if (m[2] || m[3]) out.push(<strong key={k++}>{inline(t.slice(2, -2))}</strong>)
    else if (m[4] || m[5]) out.push(<em key={k++}>{inline(t.slice(1, -1))}</em>)
    else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(t)!
      out.push(/^(https?:|#)/.test(href) ? <a key={k++} href={href} target={href.startsWith('#') ? undefined : '_blank'} rel="noreferrer">{inline(label)}</a> : <span key={k++}>{inline(label)}</span>)
    }
    rest = rest.slice(m.index + t.length)
  }
  return out
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
const isRule = (l: string) => /^\s*([-*_])(\s*\1){2,}\s*$/.test(l)
const listItem = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/

const NARROW = 'lab.markdownNarrow'

/** `extra`: more to do with the text, beside Copy text. */
export function Markdown({ text, extra }: { text: string; extra?: ReactNode }) {
  const [narrow, setNarrow] = useState(() => localStorage.getItem(NARROW) === '1')
  const toggle = () => {
    localStorage.setItem(NARROW, narrow ? '0' : '1')
    setNarrow(!narrow)
  }
  return (
    <div className={`md-frame ${narrow ? 'narrow' : ''}`}>
      <span className="md-width">
        {extra}
        <CopyText text={text} />{' '}
        <button className="link small" onClick={toggle} title={narrow ? 'Use the full width' : 'A narrower column, easier to read'}>
          {narrow ? 'Full width' : 'Narrow'}
        </button>
      </span>
      <MarkdownBody text={text} />
    </div>
  )
}

function MarkdownBody({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let k = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    if (/^\s*<!--\s*cache\s*-->\s*$/.test(line)) {
      blocks.push(<hr key={k++} className="cache-mark" title="cache mark: the prompt is split here into cached blocks" />)
      i++
      continue
    }
    const fence = /^\s*(```|~~~)/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++])
      i++
      blocks.push(<pre key={k++} className="text">{body.join('\n')}</pre>)
      continue
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
    if (h) {
      const Tag = `h${Math.min(6, h[1].length + 1)}` as 'h2'
      blocks.push(<Tag key={k++}>{inline(h[2])}</Tag>)
      i++
      continue
    }
    if (isRule(line)) {
      blocks.push(<hr key={k++} />)
      i++
      continue
    }
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      const head = cells(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]))
      blocks.push(
        <table key={k++} className="md-table">
          <thead>
            <tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={n}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      )
      continue
    }
    if (/^\s*>/.test(line)) {
      const body: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''))
      blocks.push(<blockquote key={k++}><MarkdownBody text={body.join('\n')} /></blockquote>)
      continue
    }
    if (listItem.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: string[][] = []
      const indent = listItem.exec(line)![1].length
      while (i < lines.length) {
        const m = listItem.exec(lines[i])
        if (m && m[1].length <= indent) items.push([m[3]])
        else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) items.at(-1)!.push(lines[i].slice(Math.min(indent + 2, lines[i].search(/\S/))))
        else break
        i++
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={k++}>
          {items.map((it, n) => (
            <li key={n}>{it.length === 1 ? inline(it[0]) : <><span>{inline(it[0])}</span><MarkdownBody text={it.slice(1).join('\n')} /></>}</li>
          ))}
        </List>,
      )
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*~~~|\s*>)/.test(lines[i]) && !listItem.test(lines[i]) && !isRule(lines[i]) && !/^\s*<!--\s*cache\s*-->/.test(lines[i])) para.push(lines[i++])
    if (!para.length) para.push(lines[i++])
    blocks.push(<p key={k++}>{para.flatMap((l, n) => (n ? [<br key={`b${n}`} />, ...inline(l)] : inline(l)))}</p>)
  }
  return <div className="md">{blocks}</div>
}

/** A file's text: formatted when it is Markdown (by its name), as it is otherwise. */
export function FileText({ path, text, extra }: { path: string | null; text: string; extra?: ReactNode }) {
  if (path?.endsWith('.md')) return <Markdown text={text} extra={extra} />
  return (
    <div className="md-frame">
      <span className="md-width">
        <CopyText text={text} />
      </span>
      <pre className="text">{text}</pre>
    </div>
  )
}

/**
 * Puts text on the clipboard. The Clipboard API exists only in a secure
 * context (https, or localhost), and the lab is also opened over plain http
 * from another machine on the network (Lior, 11 Dec 2026: Copy text did
 * nothing there), so it falls back to selecting a hidden textarea and the
 * older copy command. Rejects when neither works.
 */
export async function copyToClipboard(text: string): Promise<void> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      return await navigator.clipboard.writeText(text)
    } catch {
      // fall through to the old way
    }
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  document.body.appendChild(area)
  area.select()
  try {
    if (!document.execCommand('copy')) throw new Error('The browser refused to copy.')
  } finally {
    area.remove()
  }
}

/** Copies a file's raw text (as on disk, not as shown) to the clipboard (Lior, 11 Dec 2026). */
export function CopyText({ text, label = 'Copy text' }: { text: string; label?: string }) {
  const [done, setDone] = useState<'copied' | 'failed' | null>(null)
  const copy = () =>
    copyToClipboard(text).then(
      () => setDone('copied'),
      () => setDone('failed'),
    ).finally(() => setTimeout(() => setDone(null), 2500))
  return (
    <button className="link small" onClick={copy} title="Copy the raw text to the clipboard">
      {done === 'copied' ? 'Copied' : done === 'failed' ? 'Copy failed: select the text and copy it' : label}
    </button>
  )
}
