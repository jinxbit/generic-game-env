// The encyclopedia's Markdown: Claude writes article text as Markdown, and the
// wiki shows it as a page would, not as raw asterisks. A small renderer rather
// than a library, because it only needs what an article uses and because its
// links are not URLs: `[Tamar](leader:l7)` is an entity link that opens that
// article (chronicleRegistry.ts entityLinks), while `[text](https://…)` is an
// ordinary external link.
//
// Blocks: paragraphs (blank lines), `###`/`####` sub-headings, `-`/`*` and
// `1.` lists, `>` quotations, `---` rules. Inline: **bold**, *italic* / _italic_,
// `code`, entity and external links, and footnote marks `[3]` as superscript
// links to the article's References. Anything else shows as written.

import { Fragment, type ReactNode } from 'react'
import { entityLinks } from '../../chronicleRegistry.ts'

type Block = { kind: 'p'; text: string } | { kind: 'quote'; text: string } | { kind: 'h'; level: number; text: string } | { kind: 'ul' | 'ol'; items: string[] } | { kind: 'hr' }

/** Markdown text as blocks. */
export function markdownBlocks(text: string): Block[] {
  const out: Block[] = []
  let para: string[] = []
  let quote: string[] = []
  let list: { kind: 'ul' | 'ol'; items: string[] } | null = null
  const flush = () => {
    if (para.length) out.push({ kind: 'p', text: para.join('\n') })
    if (quote.length) out.push({ kind: 'quote', text: quote.join('\n') })
    if (list) out.push(list)
    para = []
    quote = []
    list = null
  }
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trimEnd()
    const t = line.trim()
    let m: RegExpExecArray | null
    if (!t) flush()
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(t))) {
      flush()
      out.push({ kind: 'h', level: m[1].length, text: m[2] })
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      flush()
      out.push({ kind: 'hr' })
    } else if ((m = /^[-*•]\s+(.*)$/.exec(t))) {
      if (list?.kind !== 'ul') {
        flush()
        list = { kind: 'ul', items: [] }
      }
      list!.items.push(m[1])
    } else if ((m = /^\d+[.)]\s+(.*)$/.exec(t))) {
      if (list?.kind !== 'ol') {
        flush()
        list = { kind: 'ol', items: [] }
      }
      list!.items.push(m[1])
    } else if ((m = /^>\s?(.*)$/.exec(t))) {
      if (!quote.length) flush()
      quote.push(m[1])
    } else if (list && /^\s{2,}/.test(raw)) list.items[list.items.length - 1] += ` ${t}`
    else {
      if (list || quote.length) flush()
      para.push(t)
    }
  }
  flush()
  return out
}

const INLINE = /\[(\d{1,3})\](?!\()|\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)|(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g

/** Bold, italic, code and external links in a run of plain text. */
function styled(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0
    if (i > at) out.push(text.slice(at, i))
    const k = `${key}-${i}`
    if (m[1])
      out.push(
        <sup key={k}>
          <a href={`#cite-note-${m[1]}`} className="text-[#36c] hover:underline" onClick={(e) => (e.preventDefault(), document.getElementById(`cite-note-${m[1]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))}>
            [{m[1]}]
          </a>
        </sup>,
      )
    else if (m[2] ?? m[3]) out.push(<b key={k}>{styled(m[2] ?? m[3], k)}</b>)
    else if (m[4] ?? m[5]) out.push(<i key={k}>{styled(m[4] ?? m[5], k)}</i>)
    else if (m[6]) out.push(<code key={k} className="rounded-sm bg-[#f8f9fa] px-1 text-[0.92em]">{m[6]}</code>)
    else if (m[7] && m[8]) out.push(<a key={k} href={m[8]} target="_blank" rel="noopener noreferrer" className="text-[#36c] hover:underline">{m[7]}</a>)
    at = i + m[0].length
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}

/** One line of Markdown: entity links live, the rest styled. */
export function WikiInline({ text, onOpen, linkClass }: { text: string; onOpen: (id: string) => void; linkClass: (id: string) => string }) {
  const parts: ReactNode[] = []
  let at = 0
  for (const l of entityLinks(text)) {
    if (l.start > at) parts.push(...styled(text.slice(at, l.start), `t${at}`))
    parts.push(
      <button key={`l${l.start}`} type="button" className={linkClass(l.id)} title={l.id} onClick={() => onOpen(l.id)}>
        {styled(l.name, `n${l.start}`)}
      </button>,
    )
    at = l.end
  }
  if (at < text.length) parts.push(...styled(text.slice(at), `t${at}`))
  return <>{parts.map((p, i) => (typeof p === 'string' ? <Fragment key={`s${i}`}>{p}</Fragment> : p))}</>
}

/** A run of article text (a lead or a section) as Markdown. */
export function WikiMarkdown({ text, onOpen, linkClass, serif }: { text: string; onOpen: (id: string) => void; linkClass: (id: string) => string; serif: string }) {
  const inline = (t: string) => <WikiInline text={t} onOpen={onOpen} linkClass={linkClass} />
  return (
    <>
      {markdownBlocks(text).map((b, i) => {
        if (b.kind === 'p') return <p key={i} className="mb-2 whitespace-pre-line text-[14px] leading-[1.6]">{inline(b.text)}</p>
        if (b.kind === 'quote') return <blockquote key={i} className="mb-2 ml-4 border-l-2 border-[#c8ccd1] pl-3 text-[14px] leading-[1.6] whitespace-pre-line">{inline(b.text)}</blockquote>
        if (b.kind === 'hr') return <hr key={i} className="my-3 border-[#a2a9b1]" />
        if (b.kind === 'h') return <h3 key={i} className={`mb-1 mt-3 font-bold ${b.level <= 3 ? 'text-[1.15em]' : 'text-[1em]'}`} style={b.level <= 3 ? { fontFamily: serif } : undefined}>{inline(b.text)}</h3>
        const List = b.kind === 'ul' ? 'ul' : 'ol'
        return (
          <List key={i} className={`mb-2 ml-6 space-y-0.5 text-[14px] leading-[1.6] ${b.kind === 'ul' ? 'list-disc' : 'list-decimal'}`}>
            {b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}
          </List>
        )
      })}
    </>
  )
}
